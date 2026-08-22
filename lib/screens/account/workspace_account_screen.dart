import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_session_service.dart';
import '../../models/staff_model.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/super_test/super_test_gate.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_registry.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../widgets/shell/global_account_menu.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../widgets/shell/workspace_switcher_sheet.dart';
import '../account_settings_screen.dart';
import '../legal/my_legal_documents_screen.dart';
import '../legal/prohibited_conduct_policy_screen.dart';
import '../notification_settings_screen.dart';
import '../profile_screen.dart' show SupportScreen;
import '../teams/team_system_test_center_screen.dart';

/// Shared "Hesap" destination for every adaptive workspace.
class WorkspaceAccountScreen extends ConsumerWidget {
  const WorkspaceAccountScreen({
    super.key,
    required this.workspace,
    this.embedded = true,
  });

  final WorkspaceKind workspace;
  final bool embedded;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final name = (user?.publicDisplayName ?? user?.displayName ?? 'Kullanıcı')
        .trim();
    final email = GlobalAccountMenu.maskEmail(user?.email);

    final content = ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: AppTheme.surfaceOlive,
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: AppTheme.accentMustard.withValues(alpha: 0.3),
              child: Text(
                name.isNotEmpty ? name[0].toUpperCase() : '?',
                style: const TextStyle(color: AppTheme.textCream),
              ),
            ),
            title: Text(
              name.isEmpty ? 'Kullanıcı' : name,
              style: const TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
              ),
            ),
            subtitle: Text(
              '$email\nÇalışma alanı: ${workspace.chipLabelTr}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                height: 1.35,
              ),
            ),
            isThreeLine: true,
          ),
        ),
        const SizedBox(height: 12),
        _tile(
          context,
          icon: Icons.swap_horiz,
          title: 'Çalışma Alanını Değiştir',
          onTap: () => showWorkspaceSwitcherSheet(context, ref),
        ),
        _tile(
          context,
          icon: Icons.badge_outlined,
          title: 'Roller ve Yetkiler',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const AccountSettingsScreen()),
            );
          },
        ),
        _tile(
          context,
          icon: Icons.description_outlined,
          title: 'Sözleşmelerim ve Belgelerim',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const MyLegalDocumentsScreen()),
            );
          },
        ),
        _tile(
          context,
          icon: Icons.gavel_outlined,
          title: 'Yasaklı Davranış ve Yaptırımlar',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => ProhibitedConductPolicyScreen(
                  initialRoleHint: _roleHintForWorkspace(workspace),
                ),
              ),
            );
          },
        ),
        _tile(
          context,
          icon: Icons.notifications_outlined,
          title: 'Bildirimler',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => const NotificationSettingsScreen(),
              ),
            );
          },
        ),
        _tile(
          context,
          icon: Icons.help_outline,
          title: 'Yardım ve Destek',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const SupportScreen()),
            );
          },
        ),
        if (SuperTestGate.isEligibleUser(user)) ...[
          const SizedBox(height: 8),
          Text(
            'Süper Test',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontWeight: FontWeight.w600,
            ),
          ),
          _tile(
            context,
            icon: Icons.science_outlined,
            title: 'Test Araçları',
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const TeamSystemTestCenterScreen(),
                ),
              );
            },
          ),
          _tile(
            context,
            icon: Icons.theater_comedy_outlined,
            title: 'Test Rolünü Değiştir',
            onTap: () async {
              final p = await showModalBottomSheet(
                context: context,
                backgroundColor: AppTheme.surfaceOlive,
                builder: (ctx) => ListView(
                  shrinkWrap: true,
                  children: [
                    for (final persona
                        in SuperTestPersonaRegistry.profileSwitchOrder)
                      ListTile(
                        title: Text(
                          persona.labelTr,
                          style: const TextStyle(color: AppTheme.textCream),
                        ),
                        onTap: () => Navigator.pop(ctx, persona),
                      ),
                  ],
                ),
              );
              if (p == null || !context.mounted) return;
              await ref
                  .read(superTestPersonaServiceProvider)
                  .routeToPersonaHome(context, ref, persona: p);
            },
          ),
        ],
        if (user?.uid == StaffModel.protectedSuperAdminUid)
          _tile(
            context,
            icon: Icons.verified_user_outlined,
            title: 'Bu Hesabı Kalıcı Olarak Canlıya Geçir',
            onTap: () => _confirmClearOwnTestFlag(context),
          ),
        const SizedBox(height: 24),
        FilledButton.icon(
          style: FilledButton.styleFrom(
            backgroundColor: Colors.redAccent.withValues(alpha: 0.9),
            foregroundColor: Colors.white,
            minimumSize: const Size.fromHeight(48),
          ),
          onPressed: () {
            AuthSessionService.confirmSignOut(
              context: context,
              ref: ref,
              title: 'Çıkış Yap',
              message:
                  'Cleanza hesabınızdan çıkış yapmak istediğinize emin misiniz?',
              confirmLabel: 'Çıkış Yap',
            );
          },
          icon: const Icon(Icons.logout),
          label: const Text('Çıkış Yap'),
        ),
      ],
    );

    if (embedded) return content;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(workspace: workspace, title: 'Hesap'),
      body: content,
    );
  }

  Future<void> _confirmClearOwnTestFlag(BuildContext context) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Bu hesabı kalıcı olarak canlıya geçir',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: const Text(
          'Bu işlem geri alınamaz: bu hesap müşteri tarafında artık her '
          'zaman canlı (live) ortamda davranacak. Süper Test özelliklerini '
          '(Test Rolünü Değiştir, Test Araçları vb.) bu hesapla bir daha '
          'kullanamazsınız. Devam edilsin mi?',
          style: TextStyle(color: AppTheme.secondaryGrey),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Canlıya Geçir'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('clearOwnTestAccountFlag').call();
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Hesap canlıya geçirildi. Test işareti kaldırıldı.'),
        ),
      );
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('İşlem başarısız oldu: $e')),
      );
    }
  }

  Widget _tile(
    BuildContext context, {
    required IconData icon,
    required String title,
    required VoidCallback onTap,
  }) {
    return Card(
      color: AppTheme.surfaceOlive,
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(icon, color: AppTheme.accentMustard),
        title: Text(title, style: const TextStyle(color: AppTheme.textCream)),
        trailing: const Icon(Icons.chevron_right, color: AppTheme.textCream),
        onTap: onTap,
      ),
    );
  }

  static String _roleHintForWorkspace(WorkspaceKind workspace) {
    switch (workspace) {
      case WorkspaceKind.provider:
      case WorkspaceKind.discoveryOperator:
        return 'provider';
      case WorkspaceKind.corporate:
        return 'corporate';
      case WorkspaceKind.teamOwner:
      case WorkspaceKind.teamManager:
      case WorkspaceKind.teamLeader:
        return 'team_leader';
      case WorkspaceKind.teamMember:
        return 'team_member';
      case WorkspaceKind.customer:
      case WorkspaceKind.admin:
        return 'customer';
    }
  }
}
