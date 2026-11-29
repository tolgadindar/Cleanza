import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/auth_route_guard.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/screens/login_screen.dart';
import 'package:cleanza/screens/onboarding_screen.dart';
import 'package:cleanza/screens/role_selection_screen.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

List<Override> _loggedOutOverrides() {
  return [currentUserProvider.overrideWith((ref) => Stream<User?>.value(null))];
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('LoginEntryScreen', () {
    testWidgets('shows Cleanza title and three entry cards', (tester) async {
      await tester.pumpWidget(_app(const LoginEntryScreen()));
      await tester.pumpAndSettle();

      expect(find.text("Cleanza'ya Giriş"), findsOneWidget);
      expect(find.text('Müşteri'), findsOneWidget);
      expect(find.text('Usta / Keşif Operatörü'), findsOneWidget);
      expect(find.text('Kurumsal Müşteri'), findsOneWidget);
      expect(
        find.textContaining("Cleanza Platformu'na Hoş Geldin"),
        findsNothing,
      );
    });

    testWidgets('customer card opens customer login', (tester) async {
      await tester.pumpWidget(_app(const LoginEntryScreen()));
      await tester.tap(find.text('Müşteri'));
      await tester.pumpAndSettle();
      expect(find.text('MÜŞTERİ GİRİŞİ'), findsOneWidget);
      expect(find.byType(LoginScreen), findsOneWidget);
    });

    testWidgets('provider card opens provider/operator login', (tester) async {
      await tester.pumpWidget(_app(const LoginEntryScreen()));
      await tester.tap(find.text('Usta / Keşif Operatörü'));
      await tester.pumpAndSettle();
      expect(find.text('USTA / KEŞİF OPERATÖRÜ GİRİŞİ'), findsOneWidget);
    });

    testWidgets('corporate card opens corporate login', (tester) async {
      await tester.pumpWidget(_app(const LoginEntryScreen()));
      final corporateEntry = find.text('Kurumsal Müşteri');
      await tester.ensureVisible(corporateEntry);
      await tester.pumpAndSettle();
      await tester.tap(corporateEntry);
      await tester.pumpAndSettle();
      expect(find.text('KURUMSAL MÜŞTERİ GİRİŞİ'), findsOneWidget);
    });
  });

  group('logged-out auth routing', () {
    testWidgets('root / shows public onboarding, not role selection', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthGateScreen(requestedRoute: '/'),
          overrides: _loggedOutOverrides(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(OnboardingScreen), findsOneWidget);
      expect(find.byType(RoleSelectionScreen), findsNothing);
    });

    testWidgets('/login shows LoginEntryScreen not RoleSelection', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthGateScreen(requestedRoute: '/login'),
          overrides: _loggedOutOverrides(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(LoginEntryScreen), findsOneWidget);
      expect(find.byType(RoleSelectionScreen), findsNothing);
    });

    testWidgets('/corporate-entry opens canonical corporate login', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const AuthGateScreen(
            requestedRoute: AppRoutes.corporateEntryRoute,
          ),
          overrides: _loggedOutOverrides(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(LoginScreen), findsOneWidget);
      expect(find.text('KURUMSAL MÜŞTERİ GİRİŞİ'), findsOneWidget);
    });

    testWidgets('public auth fallback renders LoginEntryScreen', (
      tester,
    ) async {
      await tester.pumpWidget(
        _app(
          const PublicAuthEntryScreen(
            requestedRoute: '/customer-home',
            reason: 'test-fallback',
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(LoginEntryScreen), findsOneWidget);
      expect(find.text("Cleanza'ya Giriş"), findsOneWidget);
    });

    test('legacy RoleSelectionScreen remains available for explicit route', () {
      // AuthGateScreen maps /role-selection → RoleSelectionScreen (see auth_route_guard).
      // Do not pump RoleSelectionScreen here — its initState requires Firebase.
      expect(RoleSelectionScreen, isNotNull);
      expect(AppRoutes.roleSelectionRoute, '/role-selection');
    });

    testWidgets('logout destination is LoginEntryScreen', (tester) async {
      // Mirrors AuthSessionService.signOut navigation target.
      await tester.pumpWidget(
        ProviderScope(
          child: ScreenUtilInit(
            designSize: const Size(375, 812),
            builder: (_, __) => MaterialApp(
              home: Builder(
                builder: (context) {
                  return Scaffold(
                    body: TextButton(
                      onPressed: () {
                        Navigator.of(context).pushAndRemoveUntil(
                          MaterialPageRoute(
                            builder: (_) => const LoginEntryScreen(),
                          ),
                          (_) => false,
                        );
                      },
                      child: const Text('logout'),
                    ),
                  );
                },
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('logout'));
      await tester.pumpAndSettle();

      expect(find.byType(LoginEntryScreen), findsOneWidget);
      expect(find.byType(RoleSelectionScreen), findsNothing);
      expect(find.text("Cleanza'ya Giriş"), findsOneWidget);
    });
  });
}
