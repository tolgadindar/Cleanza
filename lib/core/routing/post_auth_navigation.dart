import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../auth/app_mode.dart';
import '../payment/mock_payment_policy.dart';
import '../super_test/super_test_gate.dart';
import '../super_test/super_test_login_diagnostics.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../workspace/canonical_workspace.dart';
import 'post_login_route_resolver.dart';

/// Resolves post-login / post-register destination with staff-first priority.
class PostAuthNavigation {
  PostAuthNavigation._();

  static Future<void> navigateAfterAuth(
    BuildContext context,
    WidgetRef ref,
    UserModel userModel, {
    CanonicalWorkspace? intendedWorkspace,
  }) async {
    try {
      await _navigateAfterAuthBody(
        context,
        ref,
        userModel,
        intendedWorkspace: intendedWorkspace,
      );
    } catch (e, st) {
      debugPrint('[PostAuthNavigation] failed: $e\n$st');
      SuperTestLoginDiagnostics.log(
        stage: 'post_auth_failed',
        email: FirebaseAuth.instance.currentUser?.email,
        uid: FirebaseAuth.instance.currentUser?.uid,
        authSucceeded: true,
        failureKind: 'workspace_persona_routing_failure',
        intendedWorkspace: intendedWorkspace?.storageKey,
        error: e,
      );
      // Auth already succeeded — still try a safe home route.
      if (!context.mounted) return;
      final fallbackMode =
          intendedWorkspace?.asAppUserMode ??
          ref.read(selectedAppModeProvider) ??
          AppUserMode.customer;
      final authUser = FirebaseAuth.instance.currentUser;
      if (authUser == null) return;
      final decision = await PostLoginRouteResolver.resolvePostLoginRoute(
        authUser,
        userModel: userModel,
        selectedMode: fallbackMode,
      );
      if (!context.mounted) return;
      await PostLoginRouteResolver.navigateToDecision(context, decision);
    }
  }

  static Future<void> _navigateAfterAuthBody(
    BuildContext context,
    WidgetRef ref,
    UserModel userModel, {
    CanonicalWorkspace? intendedWorkspace,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null) {
      debugPrint(
        '[PostLoginRoute][PostAuthNavigation] no authenticated user after sign-in',
      );
      return;
    }

    AppUserMode? selectedMode;

    if (SuperTestGate.isEligibleUser(userModel)) {
      final persona = SuperTestLoginDiagnostics.personaForPublicEntry(
        intended:
            intendedWorkspace ??
            CanonicalWorkspaceX.tryParse(userModel.activeWorkspace) ??
            CanonicalWorkspace.customer,
        storedPersonaRaw: userModel.activeTestPersona,
      );

      ref.read(activeSuperTestPersonaProvider.notifier).state = persona;
      SuperTestSession.activePersona = persona;
      selectedMode = switch (persona) {
        SuperTestPersona.customer => AppUserMode.customer,
        SuperTestPersona.corporateRequester => AppUserMode.corporate,
        _ => AppUserMode.provider,
      };
      ref.read(selectedAppModeProvider.notifier).state = selectedMode;
      ref.read(activeWorkspaceProvider.notifier).state =
          CanonicalWorkspaceX.fromAppUserMode(selectedMode);
      if (intendedWorkspace != null) {
        await WorkspaceAccess.persist(intendedWorkspace);
      }

      SuperTestLoginDiagnostics.log(
        stage: 'post_auth_persona',
        email: authUser.email,
        uid: authUser.uid,
        authSucceeded: true,
        activeTestPersona: userModel.activeTestPersona,
        intendedWorkspace: intendedWorkspace?.storageKey,
        resolvedPersona: persona.storageValue,
        activeWorkspace: selectedMode.name,
      );

      final stored = SuperTestPersonaX.tryParse(userModel.activeTestPersona);
      final needsAlign =
          stored == null || SuperTestPersonaX.canonicalize(stored) != persona;
      if (needsAlign) {
        // Soft align only — full switchPersona invalidates providers and races
        // AuthGate while LoginScreen is still navigating.
        await ref
            .read(superTestPersonaServiceProvider)
            .alignPublicLoginPersona(ref, persona);
      }

      // Best-effort context reload; never block login.
      try {
        await ref
            .read(superTestPersonaServiceProvider)
            .reloadSuperTestContext(authUser.uid);
      } catch (e) {
        debugPrint('[PostAuthNavigation] context reload skipped: $e');
      }

      if (MockPaymentPolicy.isLocalhostOrDebug()) {
        debugPrint(
          '[PostAuthNavigation] SUPER_TEST email=${authUser.email} '
          'uid=${authUser.uid} persona=${persona.storageValue} '
          'mode=${selectedMode.name} intended=${intendedWorkspace?.storageKey}',
        );
      }
    } else {
      final workspace =
          intendedWorkspace ??
          ref.read(activeWorkspaceProvider) ??
          await WorkspaceAccess.loadPersisted();
      if (workspace != null) {
        selectedMode = workspace.asAppUserMode;
        ref.read(selectedAppModeProvider.notifier).state = selectedMode;
        ref.read(activeWorkspaceProvider.notifier).state = workspace;
        await WorkspaceAccess.persist(workspace);
      } else {
        selectedMode = ref.read(selectedAppModeProvider);
      }
    }

    final decision = await PostLoginRouteResolver.resolvePostLoginRoute(
      authUser,
      userModel: userModel,
      selectedMode: selectedMode,
    );
    decision.logDebug(source: 'PostAuthNavigation');

    if (!context.mounted) {
      SuperTestLoginDiagnostics.log(
        stage: 'post_auth_context_unmounted',
        email: authUser.email,
        uid: authUser.uid,
        authSucceeded: true,
        failureKind: 'context_unmounted_after_auth',
        resolvedPersona: selectedMode?.name,
      );
      return;
    }
    await PostLoginRouteResolver.navigateToDecision(context, decision);
  }
}
