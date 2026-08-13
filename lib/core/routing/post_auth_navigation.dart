import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../auth/app_mode.dart';
import '../payment/mock_payment_policy.dart';
import '../super_test/super_test_gate.dart';
import '../super_test/super_test_login_diagnostics.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/strict_super_test_canonical_state.dart';
import '../workspace/canonical_workspace.dart';
import '../../services/push_notification_service.dart';
import 'app_routes.dart';
import 'pending_return_route.dart';
import 'post_login_route_resolver.dart';
import 'staff_routing.dart';

const _customerStaffSkipped = StaffRouteResolution(
  uid: '',
  staffDocPath: 'staff/<customer-path-skipped>',
  staffDocExists: false,
  isStaff: false,
  canAccessCrm: false,
  finalRoute: 'customer',
  readSource: 'skipped',
);

/// Resolves post-login / post-register destination with staff-first priority.
class PostAuthNavigation {
  PostAuthNavigation._();

  static StrictSuperTestPublicLoginResolution?
  resolveStrictSuperTestPublicLogin(UserModel userModel) {
    final persona = PostLoginRouteResolver.strictSuperTestPersona(userModel);
    if (persona == null) {
      return null;
    }
    final mode = switch (persona) {
      SuperTestPersona.customer => AppUserMode.customer,
      SuperTestPersona.corporateRequester => AppUserMode.corporate,
      _ => AppUserMode.provider,
    };
    return StrictSuperTestPublicLoginResolution(
      persona: persona,
      mode: mode,
      persistedWorkspace: CanonicalWorkspaceX.fromAppUserMode(mode),
    );
  }

  static bool shouldAlignPublicLoginPersona({
    required StrictSuperTestPublicLoginResolution? strictResolution,
    required SuperTestPersona? storedPersona,
    required SuperTestPersona resolvedPersona,
  }) {
    if (strictResolution != null) {
      return false;
    }
    return storedPersona == null ||
        SuperTestPersonaX.canonicalize(storedPersona) != resolvedPersona;
  }

  static StrictSuperTestPublicLoginResolution?
  effectiveStrictResolutionForPublicEntry({
    required StrictSuperTestPublicLoginResolution? strictResolution,
    required CanonicalWorkspace? intendedWorkspace,
  }) {
    // An explicit public entry card is a real user choice. The server remains
    // authoritative for Super Test eligibility, but the stored persona must
    // not override the workspace the user just selected.
    return intendedWorkspace == null ? strictResolution : null;
  }

  static bool appearsStrictSuperTestIdentity(UserModel userModel) {
    return StrictSuperTestCanonicalState.appearsToBeStrictIdentity(userModel);
  }

  static Future<ServerAuthoritativePublicLoginDecision>
  resolveServerAuthoritativePublicLogin({
    required UserModel loginUserModel,
    required Future<UserModel?> Function() readServerUser,
  }) async {
    UserModel? serverUser;
    try {
      serverUser = await readServerUser();
    } catch (_) {
      if (appearsStrictSuperTestIdentity(loginUserModel)) {
        throw const ServerAuthoritativeLoginException();
      }
    }

    if (serverUser == null && appearsStrictSuperTestIdentity(loginUserModel)) {
      throw const ServerAuthoritativeLoginException();
    }

    final authoritativeUser = serverUser ?? loginUserModel;
    final strictResolution = resolveStrictSuperTestPublicLogin(
      authoritativeUser,
    );
    return ServerAuthoritativePublicLoginDecision(
      userModel: authoritativeUser,
      strictResolution: strictResolution,
    );
  }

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
      if (e is ServerAuthoritativeLoginException) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Test hesabı bilgileri sunucudan doğrulanamadı. Lütfen kısa süre sonra tekrar deneyin.',
              ),
            ),
          );
        }
        return;
      }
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
    var routingUserModel = userModel;

    if (SuperTestGate.isEligibleUser(userModel)) {
      final authoritative = await resolveServerAuthoritativePublicLogin(
        loginUserModel: userModel,
        readServerUser: () async {
          final data = await ref
              .read(firestoreServiceProvider)
              .getUserDocMapFromServer(authUser.uid);
          if (data == null) return null;
          return UserModel.fromMap({...data, 'uid': authUser.uid});
        },
      );
      routingUserModel = authoritative.userModel;
      final strictResolution = authoritative.strictResolution;
      final effectiveStrictResolution = effectiveStrictResolutionForPublicEntry(
        strictResolution: strictResolution,
        intendedWorkspace: intendedWorkspace,
      );
      final persona =
          effectiveStrictResolution?.persona ??
          SuperTestLoginDiagnostics.personaForPublicEntry(
            intended:
                intendedWorkspace ??
                CanonicalWorkspaceX.tryParse(
                  routingUserModel.activeWorkspace,
                ) ??
                CanonicalWorkspace.customer,
            storedPersonaRaw: routingUserModel.activeTestPersona,
          );

      ref.read(activeSuperTestPersonaProvider.notifier).state = persona;
      SuperTestSession.activePersona = persona;
      selectedMode =
          effectiveStrictResolution?.mode ??
          switch (persona) {
            SuperTestPersona.customer => AppUserMode.customer,
            SuperTestPersona.corporateRequester => AppUserMode.corporate,
            _ => AppUserMode.provider,
          };
      ref.read(selectedAppModeProvider.notifier).state = selectedMode;
      ref.read(activeWorkspaceProvider.notifier).state =
          CanonicalWorkspaceX.fromAppUserMode(selectedMode);
      if (effectiveStrictResolution != null) {
        await WorkspaceAccess.persist(
          effectiveStrictResolution.persistedWorkspace,
        );
      } else if (intendedWorkspace != null) {
        await WorkspaceAccess.persist(intendedWorkspace);
      }

      SuperTestLoginDiagnostics.log(
        stage: 'post_auth_persona',
        email: authUser.email,
        uid: authUser.uid,
        authSucceeded: true,
        activeTestPersona: routingUserModel.activeTestPersona,
        intendedWorkspace: intendedWorkspace?.storageKey,
        resolvedPersona: persona.storageValue,
        activeWorkspace: selectedMode.name,
      );

      final stored = SuperTestPersonaX.tryParse(
        routingUserModel.activeTestPersona,
      );
      final needsAlign = shouldAlignPublicLoginPersona(
        strictResolution: effectiveStrictResolution,
        storedPersona: stored,
        resolvedPersona: persona,
      );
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

    final pendingReturn = await PendingReturnRoute.consume();
    final returningToCrm = AppRoutes.isCrmRoute(pendingReturn ?? '');
    var decision = await PostLoginRouteResolver.resolvePostLoginRoute(
      authUser,
      userModel: routingUserModel,
      selectedMode: selectedMode,
      // Ordinary customer/provider login avoids an unnecessary staff read.
      // A CRM return must perform the server-authoritative staff resolution;
      // otherwise valid staff briefly land on the customer home and only a
      // manual CRM reload repairs the route.
      staffResolution: returningToCrm ? null : _customerStaffSkipped,
    );
    if (pendingReturn != null && AppRoutes.isProtectedRoute(pendingReturn)) {
      decision = PostLoginRouteResolver.applyRequestedRoute(
        decision,
        requestedRoute: pendingReturn,
      );
    }
    if (AppRoutes.isCrmRoute(decision.route) ||
        AppRoutes.isCrmRoute(pendingReturn ?? '')) {
      decision.logDebug(source: 'PostAuthNavigation');
    }

    if (!context.mounted) {
      SuperTestLoginDiagnostics.log(
        stage: 'post_auth_context_unmounted',
        email: authUser.email,
        uid: authUser.uid,
        authSucceeded: true,
        failureKind: 'context_unmounted_after_auth',
        resolvedPersona: selectedMode?.name,
      );
      final navContext =
          PushNotificationService.instance.navigatorKey.currentContext;
      if (navContext != null && navContext.mounted) {
        debugPrint(
          '[PostAuthNavigation] context unmounted — retrying navigation via '
          'root navigator (route=${decision.route})',
        );
        await PostLoginRouteResolver.navigateToDecision(navContext, decision);
      } else {
        debugPrint(
          '[PostAuthNavigation] context unmounted — no root navigator; '
          'relying on CRM auth gate rebuild (route=${decision.route})',
        );
      }
      return;
    }
    await PostLoginRouteResolver.navigateToDecision(context, decision);
  }
}

class StrictSuperTestPublicLoginResolution {
  const StrictSuperTestPublicLoginResolution({
    required this.persona,
    required this.mode,
    required this.persistedWorkspace,
  });

  final SuperTestPersona persona;
  final AppUserMode mode;
  final CanonicalWorkspace persistedWorkspace;
}

class ServerAuthoritativePublicLoginDecision {
  const ServerAuthoritativePublicLoginDecision({
    required this.userModel,
    required this.strictResolution,
  });

  final UserModel userModel;
  final StrictSuperTestPublicLoginResolution? strictResolution;

  bool get permitsPersonaAlignment => strictResolution == null;
}

class ServerAuthoritativeLoginException implements Exception {
  const ServerAuthoritativeLoginException();
}
