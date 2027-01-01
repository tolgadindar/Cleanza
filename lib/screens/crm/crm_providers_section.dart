import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/services/provider_onboarding_guide.dart';
import '../../core/theme/app_theme.dart';
import '../../core/time/turkish_relative_time.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../../utils/feedback_utils.dart';
import '../admin_provider_review_screen.dart';
import 'crm_fixed_prices_screen.dart';
import 'crm_provider_360_screen.dart';
import 'crm_usta_follow_up_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';
import 'widgets/crm_expandable_list.dart';
import 'widgets/crm_lead_tile.dart';
import 'widgets/crm_signup_sms_card.dart';

Future<void> _openWhatsAppChat(
  BuildContext context,
  String phoneE164, {
  String? message,
}) async {
  final digits = phoneE164.replaceAll(RegExp(r'[^0-9]'), '');
  final uri = Uri.parse(
    message == null
        ? 'https://wa.me/$digits'
        : 'https://wa.me/$digits?text=${Uri.encodeComponent(message)}',
  );
  final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!opened && context.mounted) {
    showThemedSnackBar(
      context,
      'WhatsApp açılamadı.',
      type: FeedbackType.error,
    );
  }
}

/// Whether staff already phoned this applicant. Elif, the backup caller, does
/// not ring someone marked as called (provider_lead_follow_up.ts,
/// provider_outreach.ts).
bool isQuickLeadCalled(Map<String, dynamic> lead) =>
    lead['calledAt'] != null || lead['status'] == 'contacted';

/// The write behind the "Arandı" chip. `status` 'registered' is set by the
/// server when the usta opens an account with the application phone and is never
/// flipped back by hand, so the mark also lives in `calledAt`.
Map<String, Object?> quickLeadCalledUpdate(Map<String, dynamic> lead) {
  final called = isQuickLeadCalled(lead);
  return {
    if (lead['status'] != 'registered') 'status': called ? 'new' : 'contacted',
    'calledAt': called ? FieldValue.delete() : FieldValue.serverTimestamp(),
  };
}

Future<void> _toggleQuickLeadCalled(Map<String, dynamic> lead) {
  return FirebaseFirestore.instance
      .collection('provider_quick_leads')
      .doc(lead['id'] as String)
      .update(quickLeadCalledUpdate(lead));
}

Future<void> _deleteQuickLead(BuildContext context, String leadId) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Başvuruyu sil'),
      content: const Text(
        'Bu başvuru listeden kalıcı olarak kaldırılacak. Emin misiniz?',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: const Text('Vazgeç'),
        ),
        TextButton(
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Sil', style: TextStyle(color: Colors.redAccent)),
        ),
      ],
    ),
  );
  if (confirmed != true) return;
  await FirebaseFirestore.instance
      .collection('provider_quick_leads')
      .doc(leadId)
      .delete();
}

class CrmProvidersSection extends ConsumerWidget {
  const CrmProvidersSection({super.key, required this.staff});

  final StaffModel staff;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pendingAsync = ref.watch(pendingProviderApplicationsProvider);
    final activeAsync = ref.watch(adminLiveProvidersProvider);
    final quickLeadsAsync = ref.watch(providerQuickLeadsProvider);
    final unfinishedAsync = ref.watch(unfinishedProviderSignupsProvider);
    final unfinished = unfinishedAsync.valueOrNull ?? const <UserModel>[];

    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () async {
        ref.invalidate(pendingProviderApplicationsProvider);
        ref.invalidate(adminLiveProvidersProvider);
        ref.invalidate(providerQuickLeadsProvider);
        ref.invalidate(unfinishedProviderSignupsProvider);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const CrmSignupSmsCard(),
          const SizedBox(height: 8),
          Card(
            margin: EdgeInsets.zero,
            child: ListTile(
              leading: const Icon(Icons.today_outlined),
              title: const Text('Bugün kime ulaşalım'),
              subtitle: const Text('Kaydı, belgesi ya da vergi/IBAN bilgisi eksik ustalar'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => CrmUstaFollowUpScreen(staff: staff)),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Card(
            margin: EdgeInsets.zero,
            child: ListTile(
              leading: const Icon(Icons.sell_outlined),
              title: const Text('Sabit fiyat girişleri'),
              subtitle: const Text('Kim fiyat girdi, kim girmedi'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => CrmFixedPricesScreen(staff: staff)),
              ),
            ),
          ),
          const SizedBox(height: 16),
          // Above the long ad list: these people are in no other usta list.
          if (unfinishedAsync.hasError) ...[
            CrmQueryErrorCard(
              queryName: 'Kaydını bitirmeyen ustalar',
              error: unfinishedAsync.error!,
              onRetry: () => ref.invalidate(unfinishedProviderSignupsProvider),
            ),
            const SizedBox(height: 16),
          ] else if (unfinished.isNotEmpty) ...[
            CrmSectionCard(
              title: 'Kaydını bitirmeyen ustalar (${unfinished.length})',
              subtitle:
                  'Hesap açtılar ama hizmet kategorisi ve şehir seçmediler. '
                  'Seçince "Bekleyen başvurular"a geçerler.',
              child: Material(
                type: MaterialType.transparency,
                child: CrmExpandableList(
                  initialCount: 20,
                  children: [for (final p in unfinished) _unfinishedTile(context, p)],
                ),
              ),
            ),
            const SizedBox(height: 16),
          ],
          CrmSectionCard(
            title: 'Hızlı Başvurular (Reklam)',
            subtitle:
                'Arayın, belgeleri isteyin. "Arandı" işaretlenmeyen yeni '
                'başvuruyu 1 saat sonra (09:00-19:00) Elif arar.',
            child: quickLeadsAsync.when(
              loading: () => Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
              ),
              error: (error, _) => CrmQueryErrorCard(
                queryName: 'Hızlı Başvurular',
                error: error,
                onRetry: () => ref.invalidate(providerQuickLeadsProvider),
              ),
              data: (leads) {
                if (leads.isEmpty) {
                  return const CrmEmptyState(message: 'Henüz kayıt yok.');
                }
                return Column(
                  children: leads
                      .map((lead) => _quickLeadTile(context, lead))
                      .toList(),
                );
              },
            ),
          ),
          const SizedBox(height: 16),
          CrmSectionCard(
            title: 'Bekleyen başvurular',
            subtitle: 'Onay / red işlemleri',
            trailing: TextButton(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const AdminProviderReviewScreen(),
                  ),
                );
              },
              child: Text(
                'Tümünü gör',
                style: TextStyle(color: AppTheme.accentMustard),
              ),
            ),
            child: pendingAsync.when(
              loading: () => Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
              ),
              error: (error, _) => CrmQueryErrorCard(
                queryName: 'Başvurular',
                error: error,
                onRetry: () =>
                    ref.invalidate(pendingProviderApplicationsProvider),
              ),
              data: (pending) {
                if (pending.isEmpty) {
                  return const CrmEmptyState(message: 'Henüz kayıt yok.');
                }
                return CrmExpandableList(
                  initialCount: 8,
                  children: [for (final p in pending) _providerTile(context, p)],
                );
              },
            ),
          ),
          const SizedBox(height: 16),
          CrmSectionCard(
            title: 'Onaylı ustalar',
            child: activeAsync.when(
              loading: () => Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
              ),
              error: (error, _) => CrmQueryErrorCard(
                queryName: 'Ustalar',
                error: error,
                onRetry: () => ref.invalidate(adminLiveProvidersProvider),
              ),
              data: (providers) {
                if (providers.isEmpty) {
                  return const CrmEmptyState(message: 'Henüz kayıt yok.');
                }
                return CrmExpandableList(
                  initialCount: 12,
                  children: [for (final p in providers) _providerTile(context, p)],
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _quickLeadTile(BuildContext context, Map<String, dynamic> lead) {
    final id = lead['id'] as String;
    final name = (lead['fullName'] as String?)?.trim();
    final phone = (lead['phone'] as String?)?.trim() ?? '';
    final called = isQuickLeadCalled(lead);
    final registered = lead['status'] == 'registered';
    final registeredUid = (lead['registeredUid'] as String?)?.trim();
    // Trade + experience come from the usta landing form (2026-10-03) so staff
    // can qualify a lead before calling; older leads simply have neither.
    final trades = (lead['trades'] is List)
        ? (lead['trades'] as List).whereType<String>().toList()
        : const <String>[];
    final experience = (lead['experienceBand'] as String?)?.trim();
    // Province from the form (2026-12-21); older leads have none.
    final city = (lead['city'] as String?)?.trim() ?? '';
    final details = <String>[
      if (city.isNotEmpty) city,
      if (trades.isNotEmpty) trades.join(', '),
      if (experience != null && experience.isNotEmpty) '$experience yıl',
    ];
    // "Nereden geldi": the backend already saves this on every lead
    // (submitProviderQuickLeadHandler), the CRM just never showed it.
    final attribution = lead['attribution'] is Map
        ? Map<String, dynamic>.from(lead['attribution'] as Map)
        : null;
    final source = (attribution?['utm_source'] as String?)?.trim();
    final campaign = (attribution?['utm_campaign'] as String?)?.trim();
    final sourceLine = (source == null || source.isEmpty)
        ? null
        : 'Kaynak: $source'
              '${(campaign != null && campaign.isNotEmpty) ? ' · $campaign' : ''}';
    final sourceDisplay = sourceLine ?? 'Kaynak: bilinmiyor (organik/doğrudan)';
    final followUpLine = quickLeadFollowUpLabel(lead);
    return CrmLeadTile(
      // The quick-leads stream rebuilds every few seconds (live Firestore
      // listener); without a stable key Flutter can recreate this tile's
      // Element mid-tap and the gesture never completes.
      key: ValueKey('quick_lead_$id'),
      title: (name == null || name.isEmpty) ? 'İsimsiz başvuru' : name,
      subtitle:
          '${details.isEmpty ? phone : '$phone  •  ${details.join('  •  ')}'}\n$sourceDisplay'
          '${followUpLine == null ? '' : '\n$followUpLine'}',
      actions: [
        if (registered) ...[
          const CrmStatusChip(label: 'Kayıt oldu', color: Colors.teal),
          const SizedBox(width: 4),
        ],
        GestureDetector(
          onTap: () => _toggleQuickLeadCalled(lead),
          child: CrmStatusChip(
            label: called ? 'Arandı' : 'Beklemede',
            color: called ? Colors.green : Colors.orange,
          ),
        ),
        // "Nereye gitti": the row's own onTap kept failing to fire on a
        // tile this live-stream rebuilds every few seconds (ListTile's
        // InkWell loses the gesture mid-tap); a dedicated IconButton here
        // uses the same mechanism that already works reliably for
        // WhatsApp/Sil on this row.
        IconButton(
          tooltip: registeredUid == null
              ? 'Henüz usta hesabına bağlanmadı'
              : 'Usta hesabını aç',
          icon: Icon(
            Icons.chevron_right,
            color: registeredUid == null
                ? AppTheme.secondaryGrey.withValues(alpha: 0.4)
                : AppTheme.accentMustard,
          ),
          onPressed: registeredUid == null
              ? null
              : () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => CrmProvider360Screen(
                      staff: staff,
                      providerId: registeredUid,
                      initialName: name,
                    ),
                  ),
                ),
        ),
        if (phone.isNotEmpty) ...[
          CrmCallButton(phone: phone),
          IconButton(
            tooltip: 'WhatsApp\'tan yaz',
            icon: const Icon(Icons.chat, color: Color(0xFF25D366)),
            onPressed: () => _openWhatsAppChat(
              context,
              phone,
              message: ProviderOnboardingGuide.whatsappMessage(
                name: name,
                askEmail:
                    registeredUid == null &&
                    (lead['email'] as String? ?? '').trim().isEmpty,
              ),
            ),
          ),
        ],
        IconButton(
          tooltip: 'Sil',
          icon: Icon(Icons.delete_outline, color: AppTheme.secondaryGrey),
          onPressed: () => _deleteQuickLead(context, id),
        ),
      ],
    );
  }

  Widget _unfinishedTile(BuildContext context, UserModel provider) {
    final name = (provider.displayName ?? '').trim();
    final phone = (provider.phoneNumber ?? '').trim();
    return ListTile(
      key: ValueKey('unfinished_provider_${provider.uid}'),
      contentPadding: EdgeInsets.zero,
      title: Text(
        name.isEmpty ? 'İsimsiz usta' : name,
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
      subtitle: Text(
        '${phone.isEmpty ? provider.email : phone}  •  '
        '${TurkishRelativeTime.format(provider.createdAt)}',
        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
      ),
      trailing: const CrmStatusChip(
        label: 'Kaydını bitirmedi',
        color: Colors.orange,
      ),
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => CrmProvider360Screen(
            staff: staff,
            providerId: provider.uid,
            initialName: name.isEmpty ? null : name,
          ),
        ),
      ),
    );
  }

  Widget _providerTile(BuildContext context, UserModel provider) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(
        provider.displayName ?? provider.email,
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
      subtitle: Text(
        '${provider.primaryCategory ?? "—"} • ${provider.serviceCity ?? "—"} • ${provider.providerStatus ?? "—"}',
        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
      ),
      trailing: provider.isLockedByActiveJob == true
          ? const CrmStatusChip(label: 'Kilitli', color: Colors.orange)
          : Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
      onTap: () {
        Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) => CrmProvider360Screen(
              staff: staff,
              providerId: provider.uid,
              initialName: provider.displayName,
            ),
          ),
        );
      },
    );
  }
}

/// One-line state of the automatic usta follow-up (backend
/// `functions/src/marketplace/provider_lead_follow_up.ts`, field `followUp`),
/// or null when the lead was never in it.
String? quickLeadFollowUpLabel(Map<String, dynamic> lead) {
  final followUp = lead['followUp'];
  if (followUp is! Map) return null;
  final state = followUp['state'];
  final calls = followUp['calls'] is List
      ? (followUp['calls'] as List).whereType<Map>().toList()
      : const <Map>[];
  final reached = calls.any((c) => c['result'] == 'reached');
  if (reached || state == 'reached') {
    return 'Elif ulaştı, hesap açması bekleniyor';
  }
  if (state == 'unreached') {
    return calls.isEmpty
        ? 'Elif arayamadı — elle arayın'
        : 'Elif ${calls.length} kez aradı, ulaşamadı — elle arayın';
  }
  if (state == 'skipped') return null;
  if (calls.isNotEmpty) return 'Elif ${calls.length} kez aradı';
  return state == 'active' ? 'Elif arıyor' : null;
}
