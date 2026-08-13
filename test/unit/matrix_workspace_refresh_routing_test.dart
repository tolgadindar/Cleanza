import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/core/test_accounts/test_account_constants.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:flutter_test/flutter_test.dart';

UserModel _matrixDualRoleUser({
  String email = TestAccountConstants.customerEmail,
}) {
  return UserModel(
    uid: 'matrix-uid',
    email: email,
    userType: 'provider',
    createdAt: DateTime(2026, 1, 1),
    isCustomer: true,
    isProvider: true,
    isActive: true,
    serviceCategories: const ['temizlik'],
    interviewCompleted: true,
  );
}

void main() {
  group('MATRIX-WORKSPACE-REFRESH: matrix account mode-aware home routing', () {
    test(
      'restored customer session mode routes a matrix dual-role account to '
      'customer home (regression: used to always fall back to provider home '
      'on a full page reload, ignoring the session mode)',
      () {
        final decision = PostLoginRouteResolver.resolveNonStaffRoute(
          _matrixDualRoleUser(),
          selectedMode: AppUserMode.customer,
        );
        expect(decision.route, PostLoginRoutes.customerHome);
      },
    );

    test('restored provider session mode still routes to provider home', () {
      final decision = PostLoginRouteResolver.resolveNonStaffRoute(
        _matrixDualRoleUser(),
        selectedMode: AppUserMode.provider,
      );
      expect(decision.route, PostLoginRoutes.providerHome);
    });

    test(
      'no session mode available (nothing persisted yet) keeps the existing '
      'default of provider home',
      () {
        final decision = PostLoginRouteResolver.resolveNonStaffRoute(
          _matrixDualRoleUser(),
          selectedMode: null,
        );
        expect(decision.route, PostLoginRoutes.providerHome);
      },
    );

    test(
      'discovery matrix account is not routed through the customer/provider '
      'mode fast path',
      () {
        final decision = PostLoginRouteResolver.resolveNonStaffRoute(
          _matrixDualRoleUser(email: TestAccountConstants.discoveryEmail),
          selectedMode: AppUserMode.customer,
        );
        expect(decision.route, isNot(PostLoginRoutes.customerHome));
      },
    );

    test(
      'non-matrix accounts are unaffected — the matrix session-mode fast '
      'path never applies to them',
      () {
        final decision = PostLoginRouteResolver.resolveNonStaffRoute(
          _matrixDualRoleUser(email: 'real.dual.role@example.com'),
          selectedMode: AppUserMode.customer,
        );
        expect(decision.route, PostLoginRoutes.providerHome);
      },
    );
  });
}
