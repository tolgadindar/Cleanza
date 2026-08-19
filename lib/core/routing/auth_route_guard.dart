import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../auth/login_preferences.dart';
import '../../screens/login_screen.dart';
import '../../screens/onboarding_screen.dart';
import '../../screens/role_selection_screen.dart';
import '../constants/app_constants.dart';
import '../theme/app_theme.dart';
import '../legal/release/legal_release_route_widget.dart';
import 'app_routes.dart';
import 'pending_return_route.dart';
import '../../screens/auth_wrapper.dart';
import '../../screens/crm/crm_access_denied_panel.dart';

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
  const AuthGateScreen({super.key, required this.requestedRoute});

  final String requestedRoute;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final normalized = AppRoutes.normalizePath(requestedRoute);
    final authAsync = ref.watch(currentUserProvider);

    if (authAsync.isLoading) {
      AuthRouteGuard.log(requestedRoute: normalized, decision: 'loading-auth');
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
      if (AppRoutes.isCrmRoute(normalized)) {
        AuthRouteGuard.log(
          requestedRoute: normalized,
          decision: 'crm-staff-login-required',
        );
        WidgetsBinding.instance.addPostFrameCallback((_) async {
          await PendingReturnRoute.save(normalized);
          AppRoutes.replaceBrowserRoute(normalized);
        });
        return CrmStaffLoginEntryScreen(requestedRoute: normalized);
      }

      if (AppRoutes.isProtectedRoute(normalized)) {
        AuthRouteGuard.log(
          requestedRoute: normalized,
          decision: 'redirect-login-protected-route',
        );
        WidgetsBinding.instance.addPostFrameCallback((_) async {
          await PendingReturnRoute.save(normalized);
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

    if (AppRoutes.isLegalRoute(normalized)) {
      return LegalReleaseRouteWidget(route: normalized);
    }

    return AuthenticatedRouteResolver(requestedRoute: normalized);
  }

  Widget _buildPublicEntry(String normalized) {
    if (AppRoutes.isLegalRoute(normalized)) {
      return LegalReleaseRouteWidget(route: normalized);
    }
    switch (normalized) {
      case AppRoutes.loginRoute:
        return const LoginEntryScreen();
      case AppRoutes.roleSelectionRoute:
        // Explicit legacy route only — not the default logged-out entry.
        return const RoleSelectionScreen();
      case AppRoutes.onboardingRoute:
        return const OnboardingScreen();
      case '/':
      default:
        // İlk ziyarette karşılama sihirbazını göster; bu cihazda daha önce
        // tamamlanmışsa (bkz. main.dart'taki senkron önbellek okuması)
        // doğrudan rol seçimine geç.
        return LoginPreferences.onboardingCompletedSync
            ? const LoginEntryScreen()
            : const OnboardingScreen();
    }
  }
}

/// Logged-out entry — müşteri, usta/keşif veya kurumsal giriş seçimi.
class LoginEntryScreen extends StatelessWidget {
  const LoginEntryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final viewportWidth = MediaQuery.sizeOf(context).width;
    final logoSize = (viewportWidth * 0.22).clamp(156.0, 220.0);

    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 24),
              Center(
                child: Image.asset(
                  AppConstants.logoPath,
                  width: logoSize,
                  height: logoSize,
                  fit: BoxFit.contain,
                  filterQuality: FilterQuality.high,
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                "Cleanza'ya Giriş",
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: CleanzaColors.textPrimary,
                  fontSize: 24,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Devam etmek istediğiniz çalışma alanını seçin.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: CleanzaColors.textPrimary.withValues(alpha: 0.8),
                  fontSize: 14,
                ),
              ),
              const SizedBox(height: 32),
              Expanded(
                child: ListView(
                  children: [
                    _entryCard(
                      context,
                      title: 'Müşteri',
                      subtitle:
                          'Hizmet talebi oluşturun ve işlerinizi takip edin.',
                      icon: Icons.person_outline,
                      userType: 'customer',
                    ),
                    const SizedBox(height: 16),
                    _entryCard(
                      context,
                      title: 'Usta / Keşif Operatörü',
                      subtitle:
                          'İşleri görüntüleyin, teklif verin veya saha görevlerinizi yönetin.',
                      icon: Icons.handyman_outlined,
                      userType: 'provider',
                    ),
                    const SizedBox(height: 16),
                    _entryCard(
                      context,
                      title: 'Kurumsal Müşteri',
                      subtitle:
                          'Kurumsal talep, onay ve organizasyon çalışma alanı.',
                      icon: Icons.apartment_outlined,
                      userType: 'corporate',
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _entryCard(
    BuildContext context, {
    required String title,
    required String subtitle,
    required IconData icon,
    required String userType,
  }) {
    return Material(
      color: CleanzaColors.surface,
      borderRadius: BorderRadius.circular(AppTheme.cardRadius),
      child: InkWell(
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => LoginScreen(userType: userType)),
        ),
        borderRadius: BorderRadius.circular(AppTheme.cardRadius),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Row(
            children: [
              Icon(icon, color: CleanzaColors.accentOrange, size: 32),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        color: CleanzaColors.textPrimary,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      subtitle,
                      style: TextStyle(
                        color: CleanzaColors.textPrimary.withValues(
                          alpha: 0.75,
                        ),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.arrow_forward_ios,
                color: CleanzaColors.textPrimary.withValues(alpha: 0.5),
                size: 16,
              ),
            ],
          ),
        ),
      ),
    );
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
    return const LoginEntryScreen();
  }
}

class AuthLoadingScaffold extends StatelessWidget {
  const AuthLoadingScaffold({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(body: Center(child: CircularProgressIndicator()));
  }
}

/// Resolves authenticated destination; never queries Firestore when auth is null.
class AuthenticatedRouteResolver extends ConsumerWidget {
  const AuthenticatedRouteResolver({super.key, required this.requestedRoute});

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
