import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../../utils/feedback_utils.dart';
import '../auth/app_mode.dart';
import '../workspace/canonical_workspace.dart';
import 'post_login_route_resolver.dart';

class AppModeNavigation {
  AppModeNavigation._();

  static Future<bool> selectMode(
    BuildContext context,
    WidgetRef ref,
    AppUserMode mode, {
    required UserModel user,
  }) async {
    final workspace = CanonicalWorkspaceX.fromAppUserMode(mode);
    return openWorkspace(context, ref, workspace: workspace, user: user);
  }

  /// Switch workspace under the same Firebase Auth session (no logout).
  static Future<bool> openWorkspace(
    BuildContext context,
    WidgetRef ref, {
    required CanonicalWorkspace workspace,
    required UserModel user,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    final selectedBefore = ref.read(selectedAppModeProvider);
    final mode = workspace.asAppUserMode;

    debugPrint('[AppModeNavigation] clicked workspace=${workspace.storageKey}');
    debugPrint('[AppModeNavigation] currentUser.uid=${authUser?.uid}');
    debugPrint('[AppModeNavigation] currentUser.email=${authUser?.email}');
    debugPrint(
      '[AppModeNavigation] user.providerStatus=${user.providerStatus}',
    );
    debugPrint('[AppModeNavigation] user.isProvider=${user.isProvider}');
    debugPrint(
      '[AppModeNavigation] selectedMode before=${selectedBefore?.name ?? 'null'}',
    );

    if (!WorkspaceAccess.canOpen(user, workspace)) {
      debugPrint(
        '[AppModeNavigation] unauthorized workspace=${workspace.storageKey}',
      );
      if (context.mounted) {
        showThemedSnackBar(
          context,
          workspace == CanonicalWorkspace.provider
              ? 'Usta / keşif çalışma alanına yetkiniz yok.'
              : 'Bu çalışma alanına yetkiniz yok.',
          type: FeedbackType.error,
        );
      }
      return false;
    }

    ref.read(selectedAppModeProvider.notifier).state = mode;
    ref.read(activeWorkspaceProvider.notifier).state = workspace;
    await WorkspaceAccess.persist(workspace);

    final selectedAfter = ref.read(selectedAppModeProvider);
    debugPrint(
      '[AppModeNavigation] selectedMode after=${selectedAfter?.name ?? 'null'}',
    );

    final decision = PostLoginRouteResolver.resolveForMode(user, mode: mode);
    decision.logDebug(source: 'AppModeNavigation.openWorkspace');
    debugPrint('[AppModeNavigation] target route=${decision.route}');

    try {
      if (!context.mounted) return false;
      await PostLoginRouteResolver.navigateToDecision(context, decision);
      debugPrint(
        '[AppModeNavigation] navigation executed route=${decision.route}',
      );
      return true;
    } catch (e, stackTrace) {
      debugPrint('[AppModeNavigation] navigation failed: $e');
      debugPrint('[AppModeNavigation] stackTrace=$stackTrace');
      if (context.mounted) {
        showThemedSnackBar(
          context,
          'Geçiş yapılamadı. Lütfen tekrar dene.',
          type: FeedbackType.error,
        );
      }
      return false;
    }
  }

  static Future<bool> openCustomerMode(
    BuildContext context,
    WidgetRef ref, {
    required UserModel user,
  }) {
    return selectMode(context, ref, AppUserMode.customer, user: user);
  }

  static Future<bool> openProviderMode(
    BuildContext context,
    WidgetRef ref, {
    required UserModel user,
  }) {
    return selectMode(context, ref, AppUserMode.provider, user: user);
  }

  static Future<bool> openCorporateMode(
    BuildContext context,
    WidgetRef ref, {
    required UserModel user,
  }) {
    return selectMode(context, ref, AppUserMode.corporate, user: user);
  }

  static void openModeSelection(
    BuildContext context,
    WidgetRef ref,
    UserModel userModel,
  ) {
    ref.read(selectedAppModeProvider.notifier).state = null;
    ref.read(activeWorkspaceProvider.notifier).state = null;
    Navigator.of(
      context,
      rootNavigator: true,
    ).pushNamedAndRemoveUntil('/', (_) => false);
  }
}
