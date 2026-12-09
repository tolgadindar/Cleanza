import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_session_service.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/super_test/super_test_gate.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_registry.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/user_model.dart';
import '../../screens/account_settings_screen.dart';
import '../../screens/auth/change_password_screen.dart';
import '../../screens/legal/my_legal_documents_screen.dart';
import '../../screens/teams/team_system_test_center_screen.dart';
import 'workspace_switcher_sheet.dart';

/// Reusable avatar + popup account menu available on every authenticated shell.
class GlobalAccountMenu extends ConsumerWidget {
  const GlobalAccountMenu({
    super.key,
    required this.workspace,
    this.onOpenAccount,
    this.onSwitchWorkspace,
  });

  final WorkspaceKind workspace;
  final VoidCallback? onOpenAccount;
  final VoidCallback? onSwitchWorkspace;

  static String maskEmail(String? email) {
    final e = (email ?? '').trim();
    if (e.isEmpty) return '—';
    final at = e.indexOf('@');
    if (at <= 1) return '***';
    return '${e.substring(0, 2)}***${e.substring(at)}';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final photo = user?.profilePhotoUrl;
    final name = (user?.publicDisplayName ?? user?.displayName ?? 'Kullanıcı')
        .trim();

    return PopupMenuButton<_AccountAction>(
      tooltip: 'Hesap menüsü',
      offset: const Offset(0, 48),
      color: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      onSelected: (action) => _handle(context, ref, action, user),
      itemBuilder: (context) => [
        PopupMenuItem(
          enabled: false,
          child: _Header(
            name: name.isEmpty ? 'Kullanıcı' : name,
            emailMasked: maskEmail(user?.email),
            roleLabel: workspace.chipLabelTr,
            photoUrl: photo,
          ),
        ),
        const PopupMenuDivider(),
        const PopupMenuItem(
          value: _AccountAction.switchWorkspace,
          child: _Item(
            icon: Icons.swap_horiz,
            label: 'Çalışma Alanını Değiştir',
          ),
        ),
        const PopupMenuItem(
          value: _AccountAction.account,
          child: _Item(icon: Icons.person_outline, label: 'Hesabım'),
        ),
        const PopupMenuItem(
          value: _AccountAction.contracts,
          child: _Item(
            icon: Icons.description_outlined,
            label: 'Sözleşmelerim ve Belgelerim',
          ),
        ),
        // Ürün + montaj pazaryeri (Faz A: İzmir, avize).
        if (workspace == WorkspaceKind.customer)
          const PopupMenuItem(
            value: _AccountAction.productOrders,
            child: _Item(icon: Icons.light_outlined, label: 'Ürün Siparişlerim'),
          ),
        if (workspace == WorkspaceKind.provider)
          const PopupMenuItem(
            value: _AccountAction.sellerProducts,
            child: _Item(icon: Icons.storefront_outlined, label: 'Ürünlerim (Montaj Dahil Satış)'),
          ),
        const PopupMenuItem(
          value: _AccountAction.notifications,
          child: _Item(
            icon: Icons.notifications_outlined,
            label: 'Bildirimler',
          ),
        ),
        const PopupMenuItem(
          value: _AccountAction.help,
          child: _Item(icon: Icons.help_outline, label: 'Yardım ve Destek'),
        ),
        const PopupMenuItem(
          value: _AccountAction.changePassword,
          child: _Item(icon: Icons.lock_reset_rounded, label: 'Şifre Değiştir'),
        ),
        if (SuperTestGate.isEligibleUser(user)) ...[
          const PopupMenuDivider(),
          const PopupMenuItem(
            value: _AccountAction.testTools,
            child: _Item(icon: Icons.science_outlined, label: 'Test Araçları'),
          ),
          const PopupMenuItem(
            value: _AccountAction.switchTestRole,
            child: _Item(
              icon: Icons.theater_comedy_outlined,
              label: 'Test Rolünü Değiştir',
            ),
          ),
        ],
        const PopupMenuDivider(),
        const PopupMenuItem(
          value: _AccountAction.logout,
          child: _Item(
            icon: Icons.logout,
            label: 'Çıkış Yap',
            destructive: true,
          ),
        ),
      ],
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircleAvatar(
              radius: 16,
              backgroundColor: AppTheme.accentMustard.withValues(alpha: 0.25),
              backgroundImage: (photo != null && photo.isNotEmpty)
                  ? NetworkImage(photo)
                  : null,
              child: (photo == null || photo.isEmpty)
                  ? Text(
                      name.isNotEmpty ? name[0].toUpperCase() : '?',
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                      ),
                    )
                  : null,
            ),
            const SizedBox(width: 4),
            Icon(
              Icons.arrow_drop_down,
              color: AppTheme.textCream,
              size: 20,
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _handle(
    BuildContext context,
    WidgetRef ref,
    _AccountAction action,
    UserModel? user,
  ) async {
    switch (action) {
      case _AccountAction.switchWorkspace:
        if (onSwitchWorkspace != null) {
          onSwitchWorkspace!();
        } else {
          await showWorkspaceSwitcherSheet(context, ref);
        }
        break;
      case _AccountAction.account:
        if (onOpenAccount != null) {
          onOpenAccount!();
        } else {
          await Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => const AccountSettingsScreen()),
          );
        }
        break;
      case _AccountAction.contracts:
        await Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const MyLegalDocumentsScreen()),
        );
        break;
      case _AccountAction.notifications:
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Bildirim ayarları Hesap sekmesinde.')),
        );
        if (onOpenAccount != null) onOpenAccount!();
        break;
      case _AccountAction.help:
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Yardım: destek için Hesap → Yardım ve Destek'),
          ),
        );
        break;
      case _AccountAction.productOrders:
        await Navigator.of(context).pushNamed('/my_product_orders');
        break;
      case _AccountAction.sellerProducts:
        await Navigator.of(context).pushNamed('/provider_products');
        break;
      case _AccountAction.changePassword:
        await Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const ChangePasswordScreen()),
        );
        break;
      case _AccountAction.testTools:
        await Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const TeamSystemTestCenterScreen()),
        );
        break;
      case _AccountAction.switchTestRole:
        await _showPersonaPicker(context, ref);
        break;
      case _AccountAction.logout:
        await AuthSessionService.confirmSignOut(
          context: context,
          ref: ref,
          title: 'Çıkış Yap',
          message:
              'Cleanza hesabınızdan çıkış yapmak istediğinize emin misiniz?',
          confirmLabel: 'Çıkış Yap',
        );
        break;
    }
  }

  Future<void> _showPersonaPicker(BuildContext context, WidgetRef ref) async {
    final selected = await showModalBottomSheet<SuperTestPersona>(
      context: context,
      backgroundColor: AppTheme.surfaceOlive,
      builder: (ctx) {
        return SafeArea(
          child: ListView(
            shrinkWrap: true,
            children: [
              Padding(
                padding: EdgeInsets.all(16),
                child: Text(
                  'Test Rolünü Değiştir',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ),
              for (final p in SuperTestPersonaRegistry.profileSwitchOrder)
                ListTile(
                  title: Text(
                    p.labelTr,
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    SuperTestPersonaRegistry.switchButtonLabel(p),
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.65),
                      fontSize: 12,
                    ),
                  ),
                  onTap: () => Navigator.pop(ctx, p),
                ),
            ],
          ),
        );
      },
    );
    if (selected == null || !context.mounted) return;
    await ref
        .read(superTestPersonaServiceProvider)
        .routeToPersonaHome(context, ref, persona: selected);
  }
}

enum _AccountAction {
  switchWorkspace,
  account,
  contracts,
  notifications,
  help,
  changePassword,
  productOrders,
  sellerProducts,
  testTools,
  switchTestRole,
  logout,
}

class _Header extends StatelessWidget {
  const _Header({
    required this.name,
    required this.emailMasked,
    required this.roleLabel,
    this.photoUrl,
  });

  final String name;
  final String emailMasked;
  final String roleLabel;
  final String? photoUrl;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        CircleAvatar(
          radius: 22,
          backgroundColor: AppTheme.accentMustard.withValues(alpha: 0.3),
          backgroundImage: (photoUrl != null && photoUrl!.isNotEmpty)
              ? NetworkImage(photoUrl!)
              : null,
          child: (photoUrl == null || photoUrl!.isEmpty)
              ? Text(
                  name[0].toUpperCase(),
                  style: TextStyle(color: AppTheme.textCream),
                )
              : null,
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                name,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Text(
                emailMasked,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                'Rol: $roleLabel',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Item extends StatelessWidget {
  const _Item({
    required this.icon,
    required this.label,
    this.destructive = false,
  });

  final IconData icon;
  final String label;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    final color = destructive ? Colors.redAccent : AppTheme.textCream;
    return Row(
      children: [
        Icon(icon, color: color, size: 20),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              color: color,
              fontWeight: destructive ? FontWeight.w700 : FontWeight.w500,
            ),
          ),
        ),
      ],
    );
  }
}
