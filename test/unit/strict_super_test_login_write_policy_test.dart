import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/core/super_test/strict_super_test_login_write_policy.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:flutter_test/flutter_test.dart';

UserModel _user({
  String userType = 'provider',
  List<String> roles = const ['customer', 'provider'],
  bool isTestAccount = true,
  bool isSuperTestAccount = true,
  bool isTestData = true,
  String persona = 'discovery_operator',
  String workspace = 'discovery_operator',
  String runId = 'phase11-run',
  DateTime? updatedAt,
}) {
  return UserModel(
    uid: 'strict-super-test',
    email: 'strict@example.test',
    userType: userType,
    roles: roles,
    isCustomer: true,
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    createdAt: DateTime.utc(2026),
    updatedAt: updatedAt ?? DateTime.utc(2026, 7, 21, 4, 26, 3),
    isTestAccount: isTestAccount,
    isSuperTestAccount: isSuperTestAccount,
    isTestData: isTestData,
    activeTestPersona: persona,
    activeWorkspace: workspace,
    activeSuperTestRunId: runId,
  );
}

void main() {
  group('strict Super Test login role-write boundary', () {
    test('discovery operator customer entry performs zero writes', () async {
      final stored = _user();
      var reads = 0;
      final writes = <Map<String, dynamic>>[];

      final result = await StrictSuperTestLoginWritePolicy.resolveAndApply(
        loginUser: _user(isTestData: false, userType: 'customer'),
        requestedUserType: 'customer',
        readAuthoritativeUser: () async {
          reads += 1;
          return stored;
        },
        writeUserFields: (fields) async => writes.add(fields),
      );

      expect(reads, 1);
      expect(writes, isEmpty);
      expect(result.userType, 'provider');
      expect(result.updatedAt, stored.updatedAt);
      // Persona/workspace is discovery_operator — routes to its dedicated
      // home, not the generic provider home, even though userType broadly
      // resolves to 'provider'.
      expect(
        PostLoginRouteResolver.canonicalHomeRouteForStrictSuperTest(result),
        '/discovery-home',
      );
    });

    test('canonical customer provider entry performs zero writes', () async {
      final stored = _user(
        userType: 'customer',
        persona: 'customer',
        workspace: 'customer',
      );
      var writes = 0;

      final result = await StrictSuperTestLoginWritePolicy.resolveAndApply(
        loginUser: stored,
        requestedUserType: 'provider',
        readAuthoritativeUser: () async => stored,
        writeUserFields: (_) async => writes += 1,
      );

      expect(writes, 0);
      expect(result.userType, 'customer');
      expect(result.updatedAt, stored.updatedAt);
      expect(
        PostLoginRouteResolver.canonicalHomeRouteForStrictSuperTest(result),
        '/customer-home',
      );
    });

    test(
      'authoritative read failure for apparent strict identity fails closed',
      () async {
        var writes = 0;

        await expectLater(
          StrictSuperTestLoginWritePolicy.resolveAndApply(
            loginUser: _user(),
            requestedUserType: 'customer',
            readAuthoritativeUser: () async => throw StateError('offline'),
            writeUserFields: (_) async => writes += 1,
          ),
          throwsA(isA<StrictSuperTestLoginVerificationException>()),
        );
        expect(writes, 0);
      },
    );

    test('missing authoritative strict document fails closed', () async {
      var writes = 0;

      await expectLater(
        StrictSuperTestLoginWritePolicy.resolveAndApply(
          loginUser: _user(),
          requestedUserType: 'customer',
          readAuthoritativeUser: () async => null,
          writeUserFields: (_) async => writes += 1,
        ),
        throwsA(isA<StrictSuperTestLoginVerificationException>()),
      );
      expect(writes, 0);
    });

    test('normal dual-role user persists selected public role', () async {
      final normal = _user(
        isTestAccount: false,
        isSuperTestAccount: false,
        isTestData: false,
      );
      final writes = <Map<String, dynamic>>[];

      final result = await StrictSuperTestLoginWritePolicy.resolveAndApply(
        loginUser: normal,
        requestedUserType: 'customer',
        readAuthoritativeUser: () async => normal,
        writeUserFields: (fields) async => writes.add(fields),
      );

      expect(writes, hasLength(1));
      expect(writes.single['userType'], 'customer');
      expect(writes.single['updatedAt'], isA<DateTime>());
      expect(result.userType, 'customer');
    });

    test(
      'ordinary and incomplete test accounts retain existing behavior',
      () async {
        for (final user in [
          _user(isSuperTestAccount: false),
          _user(isTestData: false),
          _user(runId: ''),
          _user(workspace: 'customer'),
        ]) {
          var writes = 0;
          await StrictSuperTestLoginWritePolicy.resolveAndApply(
            loginUser: user,
            requestedUserType: 'customer',
            readAuthoritativeUser: () async => user,
            writeUserFields: (_) async => writes += 1,
          );
          expect(writes, 1);
        }
      },
    );

    test(
      'repeated strict resolution performs no reads beyond one per call and no writes',
      () async {
        final stored = _user();
        var reads = 0;
        var writes = 0;

        for (var i = 0; i < 2; i += 1) {
          await StrictSuperTestLoginWritePolicy.resolveAndApply(
            loginUser: stored,
            requestedUserType: 'customer',
            readAuthoritativeUser: () async {
              reads += 1;
              return stored;
            },
            writeUserFields: (_) async => writes += 1,
          );
        }

        expect(reads, 2);
        expect(writes, 0);
      },
    );

    test(
      'provider capability remains intact when strict write is skipped',
      () async {
        final stored = _user();

        final result = await StrictSuperTestLoginWritePolicy.resolveAndApply(
          loginUser: stored,
          requestedUserType: 'customer',
          readAuthoritativeUser: () async => stored,
          writeUserFields: (_) async => fail('must not write'),
        );

        expect(result.hasProviderCapability, isTrue);
        expect(result.isProviderRole, isTrue);
        expect(result.providerStatus, 'approved');
        expect(result.isProviderApproved, isTrue);
      },
    );
  });
}
