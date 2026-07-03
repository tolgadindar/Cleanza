import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../screens/onboarding_screen.dart';
import '../../screens/role_selection_screen.dart';
import 'app_routes.dart';
import '../../screens/auth_wrapper.dart';

/// Central auth guard for web deep links and app startup.
class AuthRouteGuard {
  AuthRouteGuard._();

  static void log({
    required String requestedRoute,
    required String decision,
    String? authUid,
    String? authEmail,
  }) {
    final message =
        '[AuthRouteGuard] route=$requestedRoute authUid=${authUid ?? 'null'} '
        'authEmail=${authEmail ?? 'null'} decision=$decision';
    debugPrint(message);
    if (kDebugMode || kIsWeb) {
      print(message);
    }
  }
}

class AuthGateScreen extends ConsumerWidget {
  const AuthGateScreen({
    super.key,
    required this.requestedRoute,
  });

  final String requestedRoute;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final normalized = AppRoutes.normalizePath(requestedRoute);
    final authAsync = ref.watch(currentUserProvider);

    if (authAsync.isLoading) {
      AuthRouteGuard.log(
        requestedRoute: normalized,
        decision: 'loading-auth',
      );
      return const AuthLoadingScaffold();
    }

    if (authAsync.hasError) {
      AuthRouteGuard.log(
        requestedRoute: normalized,
        decision: 'auth-stream-error',
      );
      return PublicAuthEntryScreen(
        requestedRoute: normalized,
        reason: 'auth-stream-error',
      );
    }

    final authUser = authAsync.valueOrNull;
    if (authUser == null) {
      if (AppRoutes.isProtectedRoute(normalized)) {
        AuthRouteGuard.log(
          requestedRoute: normalized,
          decision: 'redirect-login-protected-route',
        );
        WidgetsBinding.instance.addPostFrameCallback((_) {
          AppRoutes.replaceBrowserRoute(AppRoutes.loginRoute);
        });
        return PublicAuthEntryScreen(
          requestedRoute: normalized,
          reason: 'protected-without-auth',
        );
      }

      AuthRouteGuard.log(
        requestedRoute: normalized,
        decision: 'public-entry-no-auth',
      );
      return _buildPublicEntry(normalized);
    }

    AuthRouteGuard.log(
      requestedRoute: normalized,
      authUid: authUser.uid,
      authEmail: authUser.email,
      decision: 'authenticated-resolver',
    );

    return AuthenticatedRouteResolver(requestedRoute: normalized);
  }

  Widget _buildPublicEntry(String normalized) {
    switch (normalized) {
      case AppRoutes.loginRoute:
      case AppRoutes.roleSelectionRoute:
        return const RoleSelectionScreen();
      case AppRoutes.onboardingRoute:
        return const OnboardingScreen();
      case '/':
      default:
        return const OnboardingScreen();
    }
  }
}

class PublicAuthEntryScreen extends StatelessWidget {
  const PublicAuthEntryScreen({
    super.key,
    required this.requestedRoute,
    required this.reason,
  });

  final String requestedRoute;
  final String reason;

  @override
  Widget build(BuildContext context) {
    AuthRouteGuard.log(
      requestedRoute: requestedRoute,
      decision: 'render-public-entry reason=$reason',
    );
    return const RoleSelectionScreen();
  }
}

class AuthLoadingScaffold extends StatelessWidget {
  const AuthLoadingScaffold({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: CircularProgressIndicator()),
    );
  }
}

/// Resolves authenticated destination; never queries Firestore when auth is null.
class AuthenticatedRouteResolver extends ConsumerWidget {
  const AuthenticatedRouteResolver({
    super.key,
    required this.requestedRoute,
  });

  final String requestedRoute;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authUser = ref.watch(currentUserProvider).valueOrNull;
    if (authUser == null) {
      AuthRouteGuard.log(
        requestedRoute: requestedRoute,
        decision: 'resolver-fallback-public',
      );
      return PublicAuthEntryScreen(
        requestedRoute: requestedRoute,
        reason: 'resolver-lost-auth',
      );
    }

    return AuthWrapper(requestedRoute: requestedRoute);
  }
}
