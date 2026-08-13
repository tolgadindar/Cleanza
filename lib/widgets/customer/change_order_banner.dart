import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/payment/mock_payment_policy.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/job_card.dart';
import '../../services/change_order_service.dart';
import '../../utils/feedback_utils.dart';

/// Customer-facing pending Change Order (ek iş / kapsam değişikliği) list —
/// kabul/red + (fiyat farkı varsa) ödeme. Provider tarafında oluşturulan
/// kayıtlar burada gösterilir; müşteri onaylamadan aktifleşmez.
class ChangeOrderBanner extends ConsumerWidget {
  const ChangeOrderBanner({super.key, required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final service = ChangeOrderService();
    return StreamBuilder<List<Map<String, dynamic>>>(
      stream: service.watchPendingForJob(job.id),
      builder: (context, snapshot) {
        final orders = (snapshot.data ?? const [])
            .where((co) => co['status'] != 'activated')
            .toList();
        if (orders.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: orders
                .map((co) => _ChangeOrderCard(job: job, changeOrder: co, service: service))
                .toList(),
          ),
        );
      },
    );
  }
}

class _ChangeOrderCard extends ConsumerStatefulWidget {
  const _ChangeOrderCard({
    required this.job,
    required this.changeOrder,
    required this.service,
  });

  final JobCard job;
  final Map<String, dynamic> changeOrder;
  final ChangeOrderService service;

  @override
  ConsumerState<_ChangeOrderCard> createState() => _ChangeOrderCardState();
}

class _ChangeOrderCardState extends ConsumerState<_ChangeOrderCard> {
  bool _busy = false;

  double? _amount(String key) {
    final raw = widget.changeOrder[key];
    if (raw is Map) return (raw['amount'] as num?)?.toDouble();
    if (raw is num) return raw.toDouble();
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final co = widget.changeOrder;
    final status = co['status']?.toString() ?? '';
    final changeOrderId = co['changeOrderId']?.toString() ?? '';
    final oldPrice = _amount('oldPriceSnapshot');
    final newPrice = _amount('newPriceSnapshot');
    final delta = (oldPrice != null && newPrice != null) ? newPrice - oldPrice : null;
    final customer = ref.watch(currentUserModelProvider).valueOrNull;
    final canMock = MockPaymentPolicy.canUseMockPayment(customer: customer, job: widget.job);

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Usta ek iş öneriyor',
            style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700, fontSize: 15),
          ),
          const SizedBox(height: 6),
          Text(
            co['changeReason']?.toString() ?? '',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85), height: 1.4),
          ),
          if (delta != null) ...[
            const SizedBox(height: 8),
            Text(
              delta > 0 ? 'Ek ücret: ₺${delta.toStringAsFixed(2)}' : 'Ek ücret gerekmiyor',
              style: const TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w700),
            ),
          ],
          const SizedBox(height: 12),
          if (status == 'awaiting_acceptance') ...[
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : () => _accept(changeOrderId),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                    ),
                    child: const Text('Kabul Et'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy ? null : () => _reject(changeOrderId),
                    child: const Text('Reddet'),
                  ),
                ),
              ],
            ),
          ] else if (status == 'accepted' || status == 'awaiting_mock_payment') ...[
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _busy ? null : () => _pay(changeOrderId, canMock: canMock),
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                ),
                child: const Text('Öde'),
              ),
            ),
          ] else if (status == 'awaiting_payment')
            const Text(
              'Ödeme sayfasına yönlendirildiniz. Tamamlanmadıysa tekrar deneyin.',
              style: TextStyle(color: AppTheme.textCream, fontSize: 12),
            ),
        ],
      ),
    );
  }

  Future<void> _accept(String changeOrderId) async {
    setState(() => _busy = true);
    try {
      await widget.service.acceptChangeOrder(changeOrderId);
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reject(String changeOrderId) async {
    setState(() => _busy = true);
    try {
      await widget.service.rejectChangeOrder(changeOrderId);
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pay(String changeOrderId, {required bool canMock}) async {
    setState(() => _busy = true);
    try {
      if (canMock) {
        await widget.service.activateMockPayment(changeOrderId);
        if (mounted) {
          showThemedSnackBar(context, 'Ek iş ödemesi tamamlandı.', type: FeedbackType.success);
        }
        return;
      }
      final result = await widget.service.createChangeOrderCheckoutSession(changeOrderId);
      final url = result['paymentPageUrl']?.toString();
      if (url == null || url.isEmpty) {
        throw Exception('Ödeme sayfası oluşturulamadı.');
      }
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
