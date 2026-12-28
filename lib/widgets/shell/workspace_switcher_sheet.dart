import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/routing/app_mode_navigation.dart';
import '../../core/routing/app_routes.dart';
import '../../core/routing/staff_routing.dart';
import '../../core/theme/app_theme.dart';
import '../../core/workspace/canonical_workspace.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../utils/feedback_utils.dart';

/// Account-menu workspace switcher — same Firebase session, no logout.
Future<void> showWorkspaceSwitcherSheet(
  BuildContext context,
  WidgetRef ref,
) async {
  final user = ref.read(currentUserModelProvider).valueOrNull;
  if (user == null) return;

  final options = WorkspaceAccess.authorizedWorkspaces(user);
  final current = ref.read(activeWorkspaceProvider);

  await showModalBottomSheet<void>(
    context: context,
    backgroundColor: AppTheme.surfaceOlive,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
    ),
    builder: (ctx) {
      return SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(20, 16, 20, 8),
              child: Text(
                'Çalışma Alanını Değiştir',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                ),
              ),
            ),
            Text(
              'Oturum korunur. Yetkiniz olmayan alanlar listelenmez.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 12,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            for (final ws in options)
              ListTile(
                leading: Icon(
                  ws == CanonicalWorkspace.customer
                      ? Icons.person_outline
                      : ws == CanonicalWorkspace.provider
                      ? Icons.handyman_outlined
                      : Icons.apartment_outlined,
                  color: AppTheme.accentMustard,
                ),
                title: Text(
                  ws.loginEntryLabelTr,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                trailing: current == ws
                    ? Icon(Icons.check, color: AppTheme.accentMustard)
                    : null,
                onTap: () async {
                  Navigator.pop(ctx);
                  if (!context.mounted) return;
                  final ok = await AppModeNavigation.openWorkspace(
                    context,
                    ref,
                    workspace: ws,
                    user: user,
                  );
                  if (!ok && context.mounted) {
                    showThemedSnackBar(
                      context,
                      'Bu çalışma alanına geçiş yapılamadı.',
                      type: FeedbackType.error,
                    );
                  }
                },
              ),
            // Staff can go back to the CRM from here.
            Consumer(
              builder: (_, sheetRef, __) {
                final staff = sheetRef
                    .watch(staffRouteResolutionProvider)
                    .valueOrNull;
                if (staff?.canAccessCrm != true) return const SizedBox.shrink();
                return ListTile(
                  leading: Icon(
                    Icons.admin_panel_settings_outlined,
                    color: AppTheme.accentMustard,
                  ),
                  title: Text(
                    'Yönetim Paneli',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    Navigator.of(
                      context,
                      rootNavigator: true,
                    ).pushNamedAndRemoveUntil(
                      AppRoutes.crmDashboardRoute,
                      (_) => false,
                    );
                  },
                );
              },
            ),
            const SizedBox(height: 12),
          ],
        ),
      );
    },
  );
}
