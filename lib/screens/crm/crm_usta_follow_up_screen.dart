import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/app_theme.dart';
import '../../features/usta_follow_up/usta_follow_up.dart';
import '../../models/staff_model.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import 'crm_provider_360_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

enum _View {
  today('Bugün'),
  waiting('Sonra'),
  cleanUp('Ulaşılamayan');

  const _View(this.label);
  final String label;

  bool shows(UstaFollowUp u) => switch (this) {
        today => u.due,
        waiting => !u.due,
        cleanUp => u.unreachable,
      };
}

/// CRM "Bugün kime ulaşalım": ustas stuck at sign-up, documents or tax/IBAN,
/// with a ready WhatsApp text. Nothing is sent by itself; staff write or call
/// and mark the result, which sets the next date.
class CrmUstaFollowUpScreen extends ConsumerStatefulWidget {
  const CrmUstaFollowUpScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<CrmUstaFollowUpScreen> createState() => _CrmUstaFollowUpScreenState();
}

class _CrmUstaFollowUpScreenState extends ConsumerState<CrmUstaFollowUpScreen> {
  _View _view = _View.today;
  String? _savingId;

  Future<void> _record(UstaFollowUp usta, UstaFollowUpResult result) async {
    if (result == UstaFollowUpResult.stop) {
      final sure = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Artık yazılmasın mı?'),
          content: Text('${usta.name} bir daha aranmaz, hatırlatma da almaz.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Evet, yazılmasın')),
          ],
        ),
      );
      if (sure != true || !mounted) return;
    }
    setState(() => _savingId = usta.providerId);
    try {
      await ref.read(ustaFollowUpServiceProvider).record(usta.providerId, result);
      ref.invalidate(ustaFollowUpsProvider);
      await ref.read(ustaFollowUpsProvider.future);
    } catch (_) {
      if (mounted) {
        showThemedSnackBar(context, 'Kaydedilemedi. Listeyi yenileyip tekrar deneyin.', type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _savingId = null);
    }
  }

  Future<void> _open(Uri uri) async {
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && mounted) {
      showThemedSnackBar(context, 'Açılamadı.', type: FeedbackType.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(ustaFollowUpsProvider);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Bugün kime ulaşalım'),
      body: list.when(
        skipLoadingOnRefresh: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Padding(
          padding: const EdgeInsets.all(16),
          child: CrmQueryErrorCard(
            queryName: 'Usta takip listesi',
            error: error,
            onRetry: () => ref.invalidate(ustaFollowUpsProvider),
          ),
        ),
        data: _list,
      ),
    );
  }

  Widget _list(List<UstaFollowUp> all) {
    final visible = all.where(_view.shows).toList();
    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () => ref.refresh(ustaFollowUpsProvider.future),
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: visible.isEmpty ? 2 : visible.length + 1,
        itemBuilder: (context, i) {
          if (i == 0) return _header(all);
          if (visible.isEmpty) return const CrmEmptyState(message: 'Bu seçimde usta yok.');
          return _tile(visible[i - 1]);
        },
      ),
    );
  }

  Widget _header(List<UstaFollowUp> all) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Kaydı, belgesi ya da vergi/IBAN bilgisi eksik ustalar. Mesaj kendiliğinden gitmez: '
              'siz yazar ya da ararsınız, sonucu işaretlersiniz. Fiyatı eksik ustalar "Sabit fiyat girişleri"nde.',
              style: TextStyle(color: AppTheme.secondaryGrey, height: 1.4),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final view in _View.values)
                  ChoiceChip(
                    label: Text('${view.label} (${all.where(view.shows).length})'),
                    labelStyle: Theme.of(context).textTheme.bodyMedium!.copyWith(color: AppTheme.textCream),
                    selected: _view == view,
                    onSelected: (_) => setState(() => _view = view),
                  ),
              ],
            ),
          ],
        ),
      );

  static String _date(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')}.${d.month.toString().padLeft(2, '0')}.${d.year}';

  Widget _tile(UstaFollowUp usta) {
    final muted = TextStyle(color: AppTheme.secondaryGrey, height: 1.4);
    final last = usta.lastContactAt;
    final saving = _savingId == usta.providerId;
    return Card(
      key: ValueKey('usta-follow-up-${usta.providerId}'),
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              [usta.name, if (usta.city.isNotEmpty) usta.city].join(' • '),
              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(usta.need, style: muted),
            Text(
              last == null
                  ? 'Ekip henüz ulaşmadı'
                  : '${usta.contactCount} kez denendi, son: ${_date(last)} ${usta.lastResult?.past ?? ''}',
              style: muted,
            ),
            if (!usta.due) Text('Sıradaki gün: ${_date(usta.nextContactAt)}', style: muted),
            if (usta.sameNameApproved)
              Text(
                'Aynı adla onaylı bir hesap var. Önce kaydı kontrol edin.',
                style: muted.copyWith(color: Colors.orange),
              ),
            if (usta.phone.isEmpty)
              Text(
                usta.email.isEmpty ? 'Telefon yok' : 'Telefon yok, e-posta: ${usta.email}',
                style: muted.copyWith(color: Colors.orange),
              ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                if (usta.phone.isNotEmpty) ...[
                  FilledButton.icon(
                    onPressed: () => _open(Uri.parse(
                      'https://wa.me/${usta.phone.substring(1)}?text=${Uri.encodeComponent(usta.message)}',
                    )),
                    icon: const Icon(Icons.chat_outlined, size: 18),
                    label: const Text('WhatsApp\'ta yaz'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () => _open(Uri(scheme: 'tel', path: usta.phone)),
                    icon: const Icon(Icons.call_outlined, size: 18),
                    label: const Text('Ara'),
                  ),
                ],
                TextButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CrmProvider360Screen(
                        staff: widget.staff,
                        providerId: usta.providerId,
                        initialName: usta.name,
                      ),
                    ),
                  ),
                  child: const Text('Ustayı aç'),
                ),
              ],
            ),
            const Divider(height: 20),
            Text('Sonuç', style: muted),
            Wrap(
              spacing: 4,
              children: [
                for (final result in UstaFollowUpResult.values)
                  TextButton(
                    onPressed: saving ? null : () => _record(usta, result),
                    child: Text(result.action),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
