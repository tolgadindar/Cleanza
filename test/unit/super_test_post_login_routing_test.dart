import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/canonical_post_auth_resolver.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/post_auth_navigation.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/core/super_test/super_test_persona.dart';
import 'package:cleanza/core/super_test/super_test_persona_service.dart';
import 'package:cleanza/core/workspace/canonical_workspace.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:flutter_test/flutter_test.dart';

UserModel _user({
  bool isTestAccount = true,
  bool isSuperTestAccount = true,
  bool isTestData = true,
  String persona = 'discovery_operator',
  String workspace = 'discovery_operator',
  String runId = 'phase11-run',
  bool provider = true,
  List<String>? roles,
}) {
  return UserModel(
    uid: 'routing-user',
    email: 'routing@example.test',
    userType: provider ? 'provider' : 'customer',
    createdAt: DateTime.utc(2026),
    updatedAt: DateTime.utc(2026),
    isProvider: provider,
    providerStatus: provider ? 'approved' : null,
    interviewCompleted: provider ? true : null,
    roles: roles,
    isTestAccount: isTestAccount,
    isSuperTestAccount: isSuperTestAccount,
    isTestData: isTestData,
    activeTestPersona: persona,
    activeWorkspace: workspace,
    activeSuperTestRunId: runId,
  );
}

PostLoginRouteDecision _fallback(UserModel user, AppUserMode mode) {
  return PostLoginRouteResolver.resolveForMode(user, mode: mode);
}

void main() {
  group('strict Super Test canonical routing precedence', () {
    test('explicit customer entry overrides stored strict team persona', () {
      const strict = StrictSuperTestPublicLoginResolution(
        persona: SuperTestPersona.teamMember,
        mode: AppUserMode.provider,
        persistedWorkspace: CanonicalWorkspace.provider,
      );

      expect(
        PostAuthNavigation.effectiveStrictResolutionForPublicEntry(
          strictResolution: strict,
          intendedWorkspace: CanonicalWorkspace.customer,
        ),
        isNull,
      );
      expect(
        PostAuthNavigation.effectiveStrictResolutionForPublicEntry(
          strictResolution: strict,
          intendedWorkspace: null,
        ),
        same(strict),
      );
    });

    test('customer to discovery succeeds despite stale customer route', () {
      final user = _user();
      final result = PostLoginRouteResolver.applyRequestedRoute(
        _fallback(user, AppUserMode.customer),
        requestedRoute: AppRoutes.customerHomeRoute,
      );

      expect(result.route, AppRoutes.discoveryHomeRoute);
      expect(result.selectedMode, AppUserMode.provider);
      expect(
        PostLoginRouteResolver.shouldReconcileCanonicalHomeRoute(
          user,
          requestedRoute: AppRoutes.customerHomeRoute,
          decision: result,
        ),
        isTrue,
      );
    });

    test('discovery persona survives router rebuild', () {
      final user = _user();
      final mode = PostLoginRouteResolver.effectiveModeForUser(
        user,
        sessionMode: AppUserMode.customer,
      );
      final rebuilt = PostLoginRouteResolver.resolveNonStaffRoute(
        user,
        selectedMode: mode,
      );

      expect(mode, AppUserMode.provider);
      expect(rebuilt.route, AppRoutes.discoveryHomeRoute);
    });

    test('browser refresh resolves canonical discovery workspace', () {
      final user = _user();
      final fallback = PostLoginRouteResolver.resolveNonStaffRoute(
        user,
        selectedMode: PostLoginRouteResolver.effectiveModeForUser(user),
      );
      final result = PostLoginRouteResolver.applyRequestedRoute(
        fallback,
        requestedRoute: AppRoutes.customerHomeRoute,
      );

      expect(result.route, AppRoutes.discoveryHomeRoute);
    });

    test('stale local customer mode cannot override canonical persona', () {
      expect(
        PostLoginRouteResolver.effectiveModeForUser(
          _user(),
          sessionMode: AppUserMode.customer,
        ),
        AppUserMode.provider,
      );
    });

    test('non-conflicting provider route remains available', () {
      final user = _user();
      final result = PostLoginRouteResolver.applyRequestedRoute(
        _fallback(user, AppUserMode.provider),
        requestedRoute: AppRoutes.providerHomeRoute,
      );

      expect(result.route, AppRoutes.discoveryHomeRoute);
      expect(result.selectedMode, AppUserMode.provider);
      expect(
        PostLoginRouteResolver.shouldReconcileCanonicalHomeRoute(
          user,
          requestedRoute: AppRoutes.providerHomeRoute,
          decision: result,
        ),
        isTrue,
      );
    });

    test('customer persona overrides a stale provider route', () {
      final user = _user(
        persona: 'customer',
        workspace: 'customer',
        provider: false,
      );
      final result = PostLoginRouteResolver.applyRequestedRoute(
        _fallback(user, AppUserMode.provider),
        requestedRoute: AppRoutes.providerHomeRoute,
      );

      expect(result.route, AppRoutes.customerHomeRoute);
      expect(result.selectedMode, AppUserMode.customer);
    });

    test('normal users retain existing deep-link behavior', () {
      final customer = _user(
        isTestAccount: false,
        isSuperTestAccount: false,
        isTestData: false,
      );
      final providerResult = PostLoginRouteResolver.applyRequestedRoute(
        _fallback(customer, AppUserMode.provider),
        requestedRoute: AppRoutes.providerHomeRoute,
      );
      final customerResult = PostLoginRouteResolver.applyRequestedRoute(
        _fallback(customer, AppUserMode.customer),
        requestedRoute: AppRoutes.customerHomeRoute,
      );

      expect(providerResult.route, AppRoutes.providerHomeRoute);
      expect(customerResult.route, AppRoutes.customerHomeRoute);
    });

    test('missing isolation flags or run id receive no precedence', () {
      final invalidUsers = [
        _user(isTestAccount: false),
        _user(isSuperTestAccount: false),
        _user(isTestData: false),
        _user(runId: '  '),
        _user(workspace: 'customer'),
      ];

      for (final user in invalidUsers) {
        expect(PostLoginRouteResolver.strictSuperTestPersona(user), isNull);
        expect(
          PostLoginRouteResolver.effectiveModeForUser(
            user,
            sessionMode: AppUserMode.customer,
          ),
          AppUserMode.customer,
        );
      }
    });

    test('routing is pure and performs no backend write', () {
      final user = _user();
      final before = Map<String, dynamic>.from(user.toMap());

      PostLoginRouteResolver.applyRequestedRoute(
        _fallback(user, AppUserMode.customer),
        requestedRoute: AppRoutes.customerHomeRoute,
      );

      expect(user.toMap(), before);
    });

    test('team member overlay removes stale team authority roles', () {
      final storedLeader = _user(
        persona: 'team_member',
        workspace: 'team_member',
        roles: const ['provider', 'team_owner', 'team_leader'],
      );

      final member = SuperTestPersonaService.applyPersonaOverlayTo(
        storedLeader,
        SuperTestPersona.teamMember,
      );

      expect(member.primaryRole, 'team_member');
      expect(member.roles, contains('team_member'));
      expect(member.roles, isNot(contains('team_owner')));
      expect(member.roles, isNot(contains('team_manager')));
      expect(member.roles, isNot(contains('team_leader')));
      expect(
        CanonicalPostAuthResolver.resolveActorRole(member),
        CanonicalActorRole.teamMember,
      );
    });
  });
}
