import 'dart:io';
import 'dart:async';

import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/auth/login_preferences.dart';
import 'package:cleanza/core/routing/auth_route_guard.dart';
import 'package:cleanza/core/routing/pending_return_route.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/core/routing/route_sanitizer.dart';
import 'package:cleanza/core/routing/staff_routing.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/auth_wrapper.dart';
import 'package:cleanza/screens/crm/crm_access_denied_panel.dart';
import 'package:cleanza/screens/crm/crm_dashboard_screen.dart';
import 'package:cleanza/screens/onboarding_screen.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeAuthUser extends Fake implements User {
  _FakeAuthUser({required this.uid, this.email});

  @override
  final String uid;

  @override
  final String? email;
}

StaffRouteResolution _staffResolution({
  required bool canAccessCrm,
  bool staffDocExists = false,
  StaffModel? staff,
}) {
  return StaffRouteResolution(
    uid: 'crm-test-uid',
    email: 'staff@example.com',
    staffDocPath: 'staff/crm-test-uid',
    staffDocExists: staffDocExists,
    staff: staff,
    isStaff: canAccessCrm,
    canAccessCrm: canAccessCrm,
    finalRoute: canAccessCrm ? AppRoutes.crmDashboardRoute : 'denied',
  );
}

StaffModel _activeStaff() {
  return const StaffModel(
    uid: 'crm-test-uid',
    email: 'staff@example.com',
    role: 'admin',
    isActive: true,
    permissions: StaffPermissions(
      scopes: {'crm.access': true, 'dashboard.read': true},
    ),
  );
}

Widget _app(Widget home, {List<Override> overrides = const []}) {
  return ProviderScope(
    overrides: overrides,
    child: ScreenUtilInit(
      designSize: const Size(375, 812),
      minTextAdapt: true,
      splitScreenMode: true,
      builder: (_, __) => MaterialApp(home: home),
    ),
  );
}

List<Override> _authenticatedOverrides({
  required StaffRouteResolution staffResolution,
  Future<StaffRouteResolution> Function()? staffResolver,
}) {
  final user = _FakeAuthUser(uid: 'crm-test-uid', email: 'staff@example.com');
  return [
    currentUserProvider.overrideWith((ref) => Stream<User?>.value(user)),
    staffRouteResolutionProvider.overrideWith(
      (ref) async => staffResolver != null ? staffResolver() : staffResolution,
    ),
  ];
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    LoginPreferences.resetForTest();
  });

  group('CRM web route normalization', () {
    test('RouteSanitizer maps /crm shorthand to dashboard', () {
      expect(RouteSanitizer.sanitizeInternalRoute('/crm'), '/crm/dashboard');
      expect(RouteSanitizer.sanitizeInternalRoute('crm'), '/crm/dashboard');
      expect(
        RouteSanitizer.sanitizeInternalRoute('crm/dashboard'),
        '/crm/dashboard',
      );
    });

    test('AppRoutes.normalizePath maps /crm to dashboard', () {
      expect(AppRoutes.normalizePath('/crm'), AppRoutes.crmDashboardRoute);
      expect(AppRoutes.normalizePath('crm'), AppRoutes.crmDashboardRoute);
    });

    test('CRM routes are protected and classified as CRM', () {
      expect(AppRoutes.isProtectedRoute('/crm'), isTrue);
      expect(AppRoutes.isProtectedRoute('/crm/dashboard'), isTrue);
      expect(AppRoutes.isCrmRoute('/crm'), isTrue);
      expect(AppRoutes.isCrmRoute('/crm/dashboard'), isTrue);
    });

    test('canonical CRM route constant is dashboard with /crm alias', () {
      expect(AppRoutes.crmDashboardRoute, '/crm/dashboard');
      expect(AppRoutes.crmRootRoute, '/crm');
    });
  });

  group('logged-out CRM auth entry', () {
    testWidgets('AuthGateScreen on /crm shows staff login entry', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthGateScreen(requestedRoute: '/crm'),
          overrides: [
            currentUserProvider.overrideWith(
              (ref) => Stream<User?>.value(null),
            ),
          ],
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(CrmStaffLoginEntryScreen), findsOneWidget);
      expect(find.byType(LoginEntryScreen), findsNothing);
      expect(find.text('Cleanza Personel / CRM'), findsOneWidget);
      expect(find.text('Personel Girişi'), findsOneWidget);

      await tester.tap(find.text('Personel Girişi'));
      await tester.pumpAndSettle();

      expect(find.text('CLEANZA PERSONEL GİRİŞİ'), findsOneWidget);
      expect(find.text('KURUMSAL MÜŞTERİ GİRİŞİ'), findsNothing);
      expect(find.text('Kayıt Ol'), findsNothing);
    });

    testWidgets('AuthGateScreen on /crm/dashboard shows staff login entry', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthGateScreen(requestedRoute: '/crm/dashboard'),
          overrides: [
            currentUserProvider.overrideWith(
              (ref) => Stream<User?>.value(null),
            ),
          ],
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(CrmStaffLoginEntryScreen), findsOneWidget);
      expect(find.byType(LoginEntryScreen), findsNothing);
    });

    testWidgets('root / shows public onboarding, never CRM staff entry', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthGateScreen(requestedRoute: '/'),
          overrides: [
            currentUserProvider.overrideWith(
              (ref) => Stream<User?>.value(null),
            ),
          ],
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(OnboardingScreen), findsOneWidget);
      expect(find.byType(CrmStaffLoginEntryScreen), findsNothing);
    });
  });

  group('CRM route wiring contracts', () {
    test(
      'main.dart and auth guard preserve CRM intent before role selection',
      () {
        final mainDart = File('lib/main.dart').readAsStringSync();
        final guard = File(
          'lib/core/routing/auth_route_guard.dart',
        ).readAsStringSync();
        final routes = File(
          'lib/core/routing/app_routes.dart',
        ).readAsStringSync();

        expect(mainDart, contains('AppRoutes.crmRootRoute'));
        expect(mainDart, contains('AppRoutes.crmDashboardRoute'));
        expect(mainDart, contains('CrmAuthLoadingScaffold'));
        expect(guard, contains('CrmStaffLoginEntryScreen'));
        expect(guard, contains('crm-staff-login-required'));
        expect(routes, contains('RouteSanitizer.sanitizeInternalRoute'));
        expect(routes, contains("crmRootRoute = '/crm'"));
      },
    );

    test('CRM post-auth navigation avoids full stack wipe contract', () {
      final resolver = File(
        'lib/core/routing/post_login_route_resolver.dart',
      ).readAsStringSync();
      expect(resolver, contains('_navigateToCrmDashboard'));
      expect(
        resolver,
        isNot(
          contains(
            'pushNamedAndRemoveUntil(\n          AppRoutes.crmDashboardRoute,\n          (_) => false,',
          ),
        ),
      );
    });

    test('CrmAccessGate does not invalidate staff providers on mount', () {
      final gate = File(
        'lib/screens/crm/crm_access_gate.dart',
      ).readAsStringSync();
      expect(gate.contains('@override\n  void initState()'), isFalse);
    });
  });

  group('CRM post-login staff resolution', () {
    testWidgets('inactive staff document shows access denied on CRM route', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthWrapper(requestedRoute: '/crm/dashboard'),
          overrides: _authenticatedOverrides(
            staffResolution: _staffResolution(
              canAccessCrm: false,
              staffDocExists: true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(CrmAccessDeniedPanel), findsOneWidget);
      expect(
        find.textContaining('aktif değil veya CRM erişiminiz yok'),
        findsOneWidget,
      );
    });

    testWidgets(
      'authenticated OAuth user without staff doc sees access denied',
      (tester) async {
        await tester.pumpWidget(
          _app(
            const AuthWrapper(requestedRoute: '/crm/dashboard'),
            overrides: _authenticatedOverrides(
              staffResolution: _staffResolution(canAccessCrm: false),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(CrmAccessDeniedPanel), findsOneWidget);
        expect(find.byType(CrmDashboardScreen), findsNothing);
      },
    );

    test('authorized staff route decision builds CRM dashboard entry', () {
      final decision = PostLoginRouteDecision(
        route: AppRoutes.crmDashboardRoute,
        reason: 'active staff',
        staffResolution: _staffResolution(
          canAccessCrm: true,
          staffDocExists: true,
          staff: _activeStaff(),
        ),
      );
      expect(
        PostLoginRouteResolver.buildHomeWidget(decision),
        isA<CrmDashboardScreen>(),
      );
    });

    testWidgets('staff lookup failure shows visible retry panel on CRM route', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthWrapper(requestedRoute: '/crm/dashboard'),
          overrides: _authenticatedOverrides(
            staffResolution: _staffResolution(canAccessCrm: false),
            staffResolver: () async => throw StateError('staff-read-failed'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(CrmStaffResolutionErrorPanel), findsOneWidget);
      expect(find.text('Tekrar Dene'), findsOneWidget);
      expect(
        find.textContaining('Personel kaydı doğrulanamadı'),
        findsOneWidget,
      );
    });

    testWidgets('CRM staff loading shows branded scaffold instead of blank', (
      tester,
    ) async {
      final completer = Completer<StaffRouteResolution>();
      addTearDown(() {
        if (!completer.isCompleted) {
          completer.complete(_staffResolution(canAccessCrm: false));
        }
      });

      await tester.pumpWidget(
        _app(
          const AuthWrapper(requestedRoute: '/crm/dashboard'),
          overrides: [
            currentUserProvider.overrideWith(
              (ref) => Stream<User?>.value(
                _FakeAuthUser(uid: 'crm-test-uid', email: 'staff@example.com'),
              ),
            ),
            staffRouteResolutionProvider.overrideWith(
              (ref) => completer.future,
            ),
          ],
        ),
      );
      await tester.pump();

      expect(find.byType(CrmAuthLoadingScaffold), findsOneWidget);
      expect(
        find.textContaining('Personel erişimi doğrulanıyor'),
        findsOneWidget,
      );
      expect(find.byType(Scaffold), findsWidgets);
    });

    test(
      'pending CRM route is preserved and normalized after OAuth return',
      () async {
        await PendingReturnRoute.save('/crm');
        final peeked = await PendingReturnRoute.peek();
        expect(AppRoutes.normalizePath(peeked), AppRoutes.crmDashboardRoute);

        final consumed = await PendingReturnRoute.consume();
        expect(AppRoutes.normalizePath(consumed), AppRoutes.crmDashboardRoute);
        expect(await PendingReturnRoute.peek(), isNull);
      },
    );

    test('CRM post-auth navigation syncs browser hash to dashboard', () {
      final resolver = File(
        'lib/core/routing/post_login_route_resolver.dart',
      ).readAsStringSync();
      expect(
        resolver,
        contains('AppRoutes.replaceBrowserRoute(AppRoutes.crmDashboardRoute)'),
      );
    });

    test('CRM return performs staff resolution before post-auth routing', () {
      final navigation = File(
        'lib/core/routing/post_auth_navigation.dart',
      ).readAsStringSync();
      expect(
        navigation,
        contains("final returningToCrm = AppRoutes.isCrmRoute"),
      );
      expect(
        navigation,
        contains(
          'staffResolution: returningToCrm ? null : _customerStaffSkipped',
        ),
      );
    });

    test('applyRequestedRoute honors CRM deep link only for active staff', () {
      final staff = _staffResolution(
        canAccessCrm: true,
        staffDocExists: true,
        staff: _activeStaff(),
      );
      final base = PostLoginRouteDecision(
        route: AppRoutes.customerHomeRoute,
        reason: 'customer fallback',
        staffResolution: staff,
        userModel: null,
      );

      final crmDecision = PostLoginRouteResolver.applyRequestedRoute(
        base,
        requestedRoute: '/crm/dashboard',
      );
      expect(crmDecision.route, AppRoutes.crmDashboardRoute);

      final denied = PostLoginRouteResolver.applyRequestedRoute(
        PostLoginRouteDecision(
          route: AppRoutes.customerHomeRoute,
          reason: 'non-staff',
          staffResolution: _staffResolution(canAccessCrm: false),
          userModel: null,
        ),
        requestedRoute: '/crm',
      );
      expect(denied.route, AppRoutes.customerHomeRoute);
    });
  });
}
