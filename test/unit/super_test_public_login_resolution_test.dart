import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/post_auth_navigation.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/core/super_test/super_test_login_diagnostics.dart';
import 'package:cleanza/core/super_test/super_test_persona.dart';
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
}) {
  return UserModel(
    uid: 'strict-super-test',
    email: 'strict@example.test',
    userType: 'provider',
    createdAt: DateTime.utc(2026),
    updatedAt: DateTime.utc(2026),
    isProvider: true,
    providerStatus: 'approved',
    interviewCompleted: true,
    isTestAccount: isTestAccount,
    isSuperTestAccount: isSuperTestAccount,
    isTestData: isTestData,
    activeTestPersona: persona,
    activeWorkspace: workspace,
    activeSuperTestRunId: runId,
  );
}

void main() {
  group('strict Super Test public login resolution', () {
    test(
      'stale login model uses fresh discovery persona and skips alignment',
      () async {
        final stale = _user(
          isTestData: false,
          persona: 'customer',
          workspace: 'customer',
        );
        var reads = 0;

        final decision =
            await PostAuthNavigation.resolveServerAuthoritativePublicLogin(
              loginUserModel: stale,
              readServerUser: () async {
                reads += 1;
                return _user();
              },
            );

        expect(reads, 1);
        expect(decision.strictResolution, isNotNull);
        expect(
          decision.strictResolution!.persona,
          SuperTestPersona.discoveryOperator,
        );
        expect(decision.strictResolution!.mode, AppUserMode.provider);
        expect(decision.permitsPersonaAlignment, isFalse);
        expect(
          PostLoginRouteResolver.canonicalHomeRouteForStrictSuperTest(
            decision.userModel,
          ),
          AppRoutes.discoveryHomeRoute,
        );
      },
    );

    test('fresh canonical customer defeats provider login state', () async {
      final stale = _user(persona: 'provider_normal', workspace: 'provider');
      final decision =
          await PostAuthNavigation.resolveServerAuthoritativePublicLogin(
            loginUserModel: stale,
            readServerUser: () async =>
                _user(persona: 'customer', workspace: 'customer'),
          );

      expect(decision.strictResolution!.persona, SuperTestPersona.customer);
      expect(decision.strictResolution!.mode, AppUserMode.customer);
      expect(decision.permitsPersonaAlignment, isFalse);
    });

    test('strict identity server read failure fails closed', () async {
      var writes = 0;

      await expectLater(
        PostAuthNavigation.resolveServerAuthoritativePublicLogin(
          loginUserModel: _user(),
          readServerUser: () async {
            throw StateError('offline');
          },
        ),
        throwsA(isA<ServerAuthoritativeLoginException>()),
      );

      expect(writes, 0);
    });

    test(
      'invalid authoritative data retains existing alignment behavior',
      () async {
        final decision =
            await PostAuthNavigation.resolveServerAuthoritativePublicLogin(
              loginUserModel: _user(),
              readServerUser: () async => _user(workspace: 'customer'),
            );

        expect(decision.strictResolution, isNull);
        expect(decision.permitsPersonaAlignment, isTrue);
      },
    );

    test(
      'ordinary and production users retain public login behavior',
      () async {
        for (final user in [
          _user(isSuperTestAccount: false),
          _user(
            isTestAccount: false,
            isSuperTestAccount: false,
            isTestData: false,
          ),
        ]) {
          final decision =
              await PostAuthNavigation.resolveServerAuthoritativePublicLogin(
                loginUserModel: user,
                readServerUser: () async => user,
              );
          expect(decision.strictResolution, isNull);
          expect(decision.permitsPersonaAlignment, isTrue);
        }
      },
    );

    test(
      'one resolution performs one read and remains side-effect free',
      () async {
        final user = _user();
        final before = Map<String, dynamic>.from(user.toMap());
        var reads = 0;

        final decision =
            await PostAuthNavigation.resolveServerAuthoritativePublicLogin(
              loginUserModel: user,
              readServerUser: () async {
                reads += 1;
                return user;
              },
            );

        expect(reads, 1);
        expect(decision.permitsPersonaAlignment, isFalse);
        expect(user.toMap(), before);
      },
    );

    test('discovery operator ignores customer public entry', () {
      final user = _user();
      final result = PostAuthNavigation.resolveStrictSuperTestPublicLogin(user);

      expect(result, isNotNull);
      expect(result!.persona, SuperTestPersona.discoveryOperator);
      expect(result.mode, AppUserMode.provider);
      expect(result.persistedWorkspace, CanonicalWorkspace.provider);
      expect(
        PostLoginRouteResolver.canonicalHomeRouteForStrictSuperTest(user),
        AppRoutes.discoveryHomeRoute,
      );
    });

    test('valid strict resolution never aligns or writes persona', () {
      final user = _user();
      final result = PostAuthNavigation.resolveStrictSuperTestPublicLogin(user);

      expect(
        PostAuthNavigation.shouldAlignPublicLoginPersona(
          strictResolution: result,
          storedPersona: SuperTestPersona.discoveryOperator,
          resolvedPersona: SuperTestPersona.discoveryOperator,
        ),
        isFalse,
      );
      expect(user.activeTestPersona, 'discovery_operator');
      expect(user.activeWorkspace, 'discovery_operator');
      expect(user.activeSuperTestRunId, 'phase11-run');
    });

    test('customer persona ignores provider public entry', () {
      final user = _user(persona: 'customer', workspace: 'customer');
      final result = PostAuthNavigation.resolveStrictSuperTestPublicLogin(user);

      expect(result, isNotNull);
      expect(result!.persona, SuperTestPersona.customer);
      expect(result.mode, AppUserMode.customer);
      expect(result.persistedWorkspace, CanonicalWorkspace.customer);
      expect(
        PostLoginRouteResolver.canonicalHomeRouteForStrictSuperTest(user),
        AppRoutes.customerHomeRoute,
      );
    });

    test('stale local preference cannot override canonical persona', () {
      final result = PostAuthNavigation.resolveStrictSuperTestPublicLogin(
        _user(),
      );
      const staleMode = AppUserMode.customer;

      expect(staleMode, isNot(result!.mode));
      expect(result.mode, AppUserMode.provider);
    });

    test('incomplete isolation receives no strict resolution', () {
      final users = [
        _user(isTestAccount: false),
        _user(isSuperTestAccount: false),
        _user(isTestData: false),
        _user(runId: ''),
      ];

      for (final user in users) {
        expect(
          PostAuthNavigation.resolveStrictSuperTestPublicLogin(user),
          isNull,
        );
      }
    });

    test('invalid persona or workspace uses existing safe behavior', () {
      final invalidPersona = _user(persona: 'unknown');
      final mismatchedWorkspace = _user(workspace: 'customer');

      expect(
        PostAuthNavigation.resolveStrictSuperTestPublicLogin(invalidPersona),
        isNull,
      );
      expect(
        PostAuthNavigation.resolveStrictSuperTestPublicLogin(
          mismatchedWorkspace,
        ),
        isNull,
      );
      expect(
        SuperTestLoginDiagnostics.personaForPublicEntry(
          intended: CanonicalWorkspace.customer,
          storedPersonaRaw: invalidPersona.activeTestPersona,
        ),
        SuperTestPersona.customer,
      );
    });

    test('normal users still follow selected public login entry', () {
      final normal = _user(
        isTestAccount: false,
        isSuperTestAccount: false,
        isTestData: false,
      );

      expect(
        PostAuthNavigation.resolveStrictSuperTestPublicLogin(normal),
        isNull,
      );
      expect(
        SuperTestLoginDiagnostics.personaForPublicEntry(
          intended: CanonicalWorkspace.customer,
          storedPersonaRaw: normal.activeTestPersona,
        ),
        SuperTestPersona.customer,
      );
    });

    test('repeated resolution is stable and side-effect free', () {
      final user = _user();
      final before = Map<String, dynamic>.from(user.toMap());

      final first = PostAuthNavigation.resolveStrictSuperTestPublicLogin(user);
      final second = PostAuthNavigation.resolveStrictSuperTestPublicLogin(user);

      expect(second!.persona, first!.persona);
      expect(second.mode, first.mode);
      expect(second.persistedWorkspace, first.persistedWorkspace);
      expect(user.toMap(), before);
    });
  });
}
