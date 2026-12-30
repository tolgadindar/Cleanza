import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/legal_prerequisite_gate.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/phone_verification_gate.dart';
import '../../widgets/provider/job_media_thumbnail.dart';
import '../../widgets/provider/payout_readiness_gate.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../auth/controller/auth_provider.dart';
import '../auth/controller/firestore_provider.dart';
import '../job_create/widgets/intake_scheduling_step.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import 'fixed_price_order.dart';
import 'fixed_price_service.dart';

/// The usta's open orders at their own fixed prices.
final providerFixedOrdersProvider = FutureProvider.autoDispose<ProviderFixedOrders>((ref) {
  // Another account, another list.
  ref.watch(currentUserModelProvider.select((user) => user.valueOrNull?.uid));
  return ref.watch(fixedPriceServiceProvider).myOrders();
});

/// On the usta's home and offers pages; nothing is shown without an order.
class ProviderFixedOrdersBanner extends ConsumerWidget {
  const ProviderFixedOrdersBanner({super.key, this.margin = const EdgeInsets.only(bottom: 16)});

  final EdgeInsets margin;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final orders = ref.watch(providerFixedOrdersProvider).valueOrNull?.orders ?? const [];
    final waiting = orders.where((o) => o.waiting).length;
    if (waiting == 0) return const SizedBox.shrink();
    return Padding(
      padding: margin,
      child: Material(
        color: AppTheme.surfaceOlive,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: AppTheme.accentMustard),
        ),
        child: ListTile(
          leading: Icon(Icons.shopping_bag_outlined, color: AppTheme.accentMustard),
          title: Text(
            'Yazdığınız fiyattan $waiting sipariş onayınızı bekliyor',
            style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
          ),
          trailing: Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
          onTap: () => Navigator.of(context).pushNamed(ProviderFixedOrders.route),
        ),
      ),
    );
  }
}

class ProviderFixedOrdersScreen extends ConsumerWidget {
  const ProviderFixedOrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Hazır fiyat siparişleri'),
      body: ref.watch(providerFixedOrdersProvider).when(
            skipLoadingOnRefresh: true,
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, __) => Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  mutedText('Siparişler şu an yüklenemedi.'),
                  TextButton(
                    onPressed: () => ref.invalidate(providerFixedOrdersProvider),
                    child: const Text('Tekrar dene'),
                  ),
                ],
              ),
            ),
            data: (data) => Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 640),
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (data.orders.isEmpty) mutedText('Şu an onayınızı bekleyen sipariş yok.'),
                    for (final order in data.orders) ...[
                      ProviderFixedOrderCard(
                        key: ValueKey(order.jobId),
                        order: order,
                        declineReasons: data.declineReasons,
                      ),
                      const SizedBox(height: 12),
                    ],
                  ],
                ),
              ),
            ),
          ),
    );
  }
}

class ProviderFixedOrderCard extends ConsumerStatefulWidget {
  const ProviderFixedOrderCard({super.key, required this.order, required this.declineReasons});

  final ProviderFixedOrder order;
  final Map<String, String> declineReasons;

  @override
  ConsumerState<ProviderFixedOrderCard> createState() => _ProviderFixedOrderCardState();
}

class _ProviderFixedOrderCardState extends ConsumerState<ProviderFixedOrderCard> {
  bool _busy = false;

  Future<void> _respond(String done, {String? declineReason}) async {
    setState(() => _busy = true);
    try {
      await ref.read(fixedPriceServiceProvider).respondToOrder(widget.order.jobId, declineReason: declineReason);
      if (mounted) showThemedSnackBar(context, done, type: FeedbackType.success);
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          (e is FirebaseFunctionsException ? e.message : null) ?? SafeUserError.messageFor(e),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        // Also after an error: the customer may have given the order up.
        ref.invalidate(providerFixedOrdersProvider);
      }
    }
  }

  Future<void> _approve() async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null || !await _requirementsMet(user) || !mounted) return;
    await _respond('Siparişi onayladınız. Müşteri ödeyince haber vereceğiz.');
  }

  /// The same questions as a normal offer (provider_job_detail_screen.dart).
  Future<bool> _requirementsMet(UserModel user) async {
    final legal = await LegalPrerequisiteGate.satisfy(
      context,
      ref,
      actionKey: LegalProtectedAction.providerOfferSubmit,
      personaRole: 'provider',
      workspace: 'provider',
      scope: {'jobId': widget.order.jobId},
      placeholderData: {
        'provider.fullName': user.legalFullName,
        'offer.customerTotal': '${widget.order.amount}',
        'workPackage.title': widget.order.title,
      },
    );
    if (!mounted) return false;
    if (legal != LegalGateOutcome.alreadySatisfied && legal != LegalGateOutcome.justAccepted) {
      showThemedSnackBar(context, 'Onaylamak için gerekli sözleşmeleri kabul edin.', type: FeedbackType.warning);
      return false;
    }
    final phoneOk = await requireVerifiedPhoneBefore(
      context: context,
      ref: ref,
      user: user,
      debugPrefix: 'FixedPriceOrder',
      candidatePhone: user.phoneNumber,
    );
    if (!phoneOk || !mounted) return false;
    return PayoutReadinessGate.ensure(context);
  }

  Future<void> _decline() async {
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Siparişi neden alamıyorsunuz?'),
        children: [
          for (final entry in widget.declineReasons.entries)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, entry.key),
              child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(entry.value)),
            ),
        ],
      ),
    );
    if (reason != null && mounted) await _respond('Siparişi almadınız, müşteriye haber verdik.', declineReason: reason);
  }

  @override
  Widget build(BuildContext context) {
    final order = widget.order;
    final job = ref.watch(jobByIdProvider(order.jobId)).valueOrNull;
    final body = TextStyle(color: AppTheme.textCream, height: 1.4);
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText(order.title),
          const SizedBox(height: 4),
          mutedText([order.place, if (job != null) _when(job)].where((s) => s.isNotEmpty).join(' · ')),
          const SizedBox(height: 8),
          for (final line in order.answers) Text(line, style: body),
          if (job != null && job.hasMedia) ...[
            const SizedBox(height: 8),
            FutureBuilder<List<JobMediaDisplayItem>>(
              future: JobMediaResolver.resolve(job),
              builder: (context, snap) => (snap.data ?? const []).isEmpty
                  ? const SizedBox.shrink()
                  : JobMediaGallery(items: snap.data!, jobId: order.jobId),
            ),
          ],
          const SizedBox(height: 12),
          for (final line in order.lines)
            _amount(line.quantity == 1 ? line.title : '${line.title} x ${line.quantity}', line.amount),
          _amount('Servis ücreti', order.serviceFee),
          _amount('Elinize geçecek tutar', order.amount, strong: true),
          const SizedBox(height: 12),
          if (order.waiting) ...[
            mutedText('Son yanıt: ${_time(order.expiresAt)}. Onaylayınca müşteri ödemesini yapar, '
                'adres o zaman açılır. Tutar kapıda değişmez.'),
            const SizedBox(height: 8),
            FilledButton(onPressed: _busy ? null : _approve, child: const Text('Siparişi onayla')),
            TextButton(onPressed: _busy ? null : _decline, child: const Text('Bu işi alamam')),
          ] else
            mutedText('Onayladınız. Müşterinin ödemesi bekleniyor, son zaman: ${_time(order.expiresAt)}.'),
        ],
      ),
    );
  }

  static String _two(int n) => n.toString().padLeft(2, '0');
  static String _day(DateTime d) => '${_two(d.day)}.${_two(d.month)}.${d.year}';
  static String _time(DateTime d) => '${_day(d)} ${_two(d.hour)}:${_two(d.minute)}';

  static String _when(JobCard job) {
    final date = job.scheduledDate;
    return [
      if (date != null) _day(date) else IntakeSchedulingLabels.dateLabel(job.preferredDateType),
      IntakeSchedulingLabels.timeLabel(job.preferredTimeRange),
    ].where((s) => s.isNotEmpty && s != '-').join(', ');
  }

  Widget _amount(String label, num amount, {bool strong = false}) {
    final style = TextStyle(
      color: strong ? AppTheme.accentMustard : AppTheme.textCream,
      fontWeight: strong ? FontWeight.w800 : FontWeight.w400,
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(children: [Expanded(child: Text(label, style: style)), Text(formatTry(amount), style: style)]),
    );
  }
}
