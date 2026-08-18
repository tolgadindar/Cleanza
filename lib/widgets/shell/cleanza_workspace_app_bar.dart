import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/app_mode.dart';
import '../../core/routing/app_routes.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../branding/cleanza_home_logo.dart';
import 'global_account_menu.dart';

/// Canonical authenticated header for screens that live outside a workspace
/// shell. The brand mark always returns to the actor's workspace root and the
/// account menu keeps profile/session actions in the same top-right position.
class CleanzaWorkspaceAppBar extends ConsumerWidget
    implements PreferredSizeWidget {
  const CleanzaWorkspaceAppBar({
    super.key,
    this.workspace,
    this.title = '',
    this.titleWidget,
    this.actions = const [],
    this.onHome,
    this.onOpenAccount,
    this.showBack = true,
    this.subtitle,
    this.bottom,
    this.onBack,
  });

  final WorkspaceKind? workspace;
  final String title;
  final Widget? titleWidget;
  final String? subtitle;
  final List<Widget> actions;
  final VoidCallback? onHome;
  final VoidCallback? onOpenAccount;
  final bool showBack;
  final PreferredSizeWidget? bottom;
  final VoidCallback? onBack;

  @override
  Size get preferredSize => Size.fromHeight(
    (subtitle == null ? 64 : 72) + (bottom?.preferredSize.height ?? 0),
  );

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final resolvedWorkspace =
        workspace ??
        switch (ref.watch(selectedAppModeProvider)) {
          AppUserMode.provider => WorkspaceKind.provider,
          AppUserMode.corporate => WorkspaceKind.corporate,
          AppUserMode.customer || null => WorkspaceKind.customer,
        };
    return AppBar(
      toolbarHeight: preferredSize.height,
      automaticallyImplyLeading: false,
      backgroundColor: AppTheme.surfaceOlive,
      foregroundColor: AppTheme.textCream,
      elevation: 0,
      bottom: bottom,
      titleSpacing: 12,
      title: Row(
        children: [
          CleanzaHomeLogo(
            onTap: onHome ?? () => _goHome(context, resolvedWorkspace),
          ),
          if (showBack && Navigator.canPop(context)) ...[
            const SizedBox(width: 4),
            IconButton(
              tooltip: 'Geri',
              onPressed: onBack ?? () => Navigator.maybePop(context),
              icon: const Icon(Icons.arrow_back_rounded),
            ),
          ],
          const SizedBox(width: 8),
          Expanded(
            child:
                titleWidget ??
                Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if ((subtitle ?? '').trim().isNotEmpty)
                      Text(
                        subtitle!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.72),
                          fontSize: 11,
                        ),
                      ),
                  ],
                ),
          ),
        ],
      ),
      actions: [
        ...actions,
        GlobalAccountMenu(
          workspace: resolvedWorkspace,
          onOpenAccount: onOpenAccount,
        ),
        const SizedBox(width: 4),
      ],
    );
  }

  void _goHome(BuildContext context, WorkspaceKind resolvedWorkspace) {
    final route = switch (resolvedWorkspace) {
      WorkspaceKind.customer => AppRoutes.customerHomeRoute,
      WorkspaceKind.provider => AppRoutes.providerHomeRoute,
      WorkspaceKind.corporate => AppRoutes.corporateHomeRoute,
      WorkspaceKind.discoveryOperator => AppRoutes.discoveryHomeRoute,
      WorkspaceKind.teamOwner ||
      WorkspaceKind.teamManager ||
      WorkspaceKind.teamLeader ||
      WorkspaceKind.teamMember => AppRoutes.teamWorkspaceRoute,
      WorkspaceKind.admin => AppRoutes.crmDashboardRoute,
    };
    Navigator.of(context).pushNamedAndRemoveUntil(route, (route) => false);
  }
}
