import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../analytics/attribution_capture_service.dart';
import '../analytics/install_referrer_service.dart';
import '../auth/login_preferences.dart';
import '../../screens/login_screen.dart';
import '../../screens/onboarding_screen.dart';
import '../../screens/role_selection_screen.dart';
import '../constants/app_constants.dart';
import '../theme/app_theme.dart';
import '../legal/release/legal_release_route_widget.dart';
import 'app_routes.dart';
import 'customer_job_link.dart';
import 'pending_return_route.dart';
import '../../screens/auth/app_handoff_screen.dart';
import '../../screens/auth/customer_job_link_gate.dart';
import '../../screens/auth_wrapper.dart';
import '../../screens/crm/crm_access_denied_panel.dart';
import '../../screens/guest_job_start_screen.dart';
import '../../screens/home_screen.dart';
import '../../screens/provider_quick_lead_screen.dart';
import '../../services/analytics_service.dart';
import 'app_host_context.dart';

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
  }
}

class AuthGateScreen extends ConsumerWidget {
  const AuthGateScreen({super.key, required this.requestedRoute});

  final String requestedRoute;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final normalized = AppRoutes.normalizePath(requestedRoute);
    final authAsync = ref.watch(currentUserProvider);
    unawaited(AttributionCaptureService.captureFromCurrentUrl());
    if (AppHostContext.isProviderOnlyHost) {
      unawaited(AnalyticsService.instance.logProviderLandingViewOnce());
    }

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

      if (normalized == AppRoutes.customerHomeRoute &&
          CustomerJobLink.pending != null) {
        AuthRouteGuard.log(
          requestedRoute: normalized,
          decision: 'job-link-login',
        );
        return const CustomerJobLinkLoginScreen();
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

    final resolver = AuthenticatedRouteResolver(requestedRoute: normalized);
    if (AppRoutes.isCrmRoute(normalized)) return resolver;
    return CustomerJobLinkGate(
      uid: authUser.uid,
      accountLabel: authUser.email ?? authUser.phoneNumber,
      child: resolver,
    );
  }

  /// The single "which logged-out account-entry screen" decision, shared by
  /// every fallback path (_buildPublicEntry's login route AND
  /// PublicAuthEntryScreen's protected/CRM/auth-error fallbacks) — added
  /// 2026-09-29 after PublicAuthEntryScreen was found bypassing the host
  /// split entirely (a provider hitting a protected deep link on
  /// cleanza-app-35ca2.web.app while logged out saw the full Müşteri/Usta/
  /// Kurumsal picker instead of a provider-only screen). Never re-derive
  /// this decision inline elsewhere — call this.
  static Widget resolveAccountEntryScreen() {
    if (AppHostContext.isProviderOnlyHost) {
      return const LoginScreen(userType: 'provider');
    }
    return LoginEntryScreen(
      showProviderCard: !AppHostContext.isCustomerOnlyHost,
    );
  }

  Widget _buildPublicEntry(String normalized) {
    if (AppRoutes.isLegalRoute(normalized)) {
      return LegalReleaseRouteWidget(route: normalized);
    }

    // cleanza-app-35ca2.web.app artık yalnızca usta girişi/kaydı için —
    // müşteri vitrini veya rol seçimi hiç gösterilmez (domain ayrımı,
    // 2026-09-28). Android ve diğer web host'ları (localhost dahil)
    // etkilenmez — bkz. AppHostContext.
    //
    // Usta reklamı buraya düşer — tam kayıt/mülakat akışı yerine en basit
    // ad+telefon başvuru formu önde (ProviderQuickLeadScreen, 2026-10-01):
    // personel CRM'den WhatsApp ile arayıp belgeleri manuel topluyor. Dönen
    // ustalar "Zaten hesabım var" linkiyle hâlâ LoginScreen'e ulaşabiliyor.
    if (AppHostContext.isProviderOnlyHost) {
      return const ProviderQuickLeadScreen();
    }

    // The public customer domains are the product entry point, not a
    // marketing/onboarding surface. A first-time visitor must reach the same
    // guest-capable HomeScreen immediately; authentication is requested only
    // when the job flow reaches its protected step.
    if (AppHostContext.isCustomerOnlyHost && normalized == '/') {
      return const HomeScreen();
    }

    switch (normalized) {
      case AppRoutes.loginRoute:
        // cleanza.com.tr sadece müşteri kullanımı için: usta kartı
        // gizlenir, müşteri + kurumsal müşteri girişleri kalır.
        return AuthGateScreen.resolveAccountEntryScreen();
      case AppRoutes.roleSelectionRoute:
        // Explicit legacy route only — not the default logged-out entry.
        return const RoleSelectionScreen();
      case AppRoutes.onboardingRoute:
        return const OnboardingScreen();
      case AppRoutes.guestJobStartRoute:
        // Web sitesinden ("kayıt olmadan iş aç") doğrudan bağlantı hedefi —
        // host/platform ayrımı yok, her zaman kayıtsız hızlı talep akışı.
        return const GuestJobStartScreen();
      case AppRoutes.corporateEntryRoute:
        // Public corporate acquisition link. Reuse the canonical corporate
        // login/register flow so role resolution stays backend-authoritative.
        return const LoginScreen(userType: 'corporate');
      case '/':
      default:
        // Play Store reklamından gelen ilk açılış (Android, 2026-10-05):
        // karşılama sihirbazı ve rol seçimi atlanır, reklamın istediği ekran
        // doğrudan açılır — usta reklamı → hızlı başvuru, müşteri reklamı →
        // misafir ana ekran (kategori → talep). Sadece o oturumda geçerli.
        if (!kIsWeb) {
          final handoff = InstallReferrerService.sessionHandoffToken;
          if (handoff != null) return AppHandoffScreen(token: handoff);
          switch (InstallReferrerService.sessionIntent) {
            case InstallIntent.provider:
              return const ProviderQuickLeadScreen();
            case InstallIntent.customer:
              return const HomeScreen();
            case InstallIntent.none:
              break;
          }
        }
        // İlk ziyarette karşılama sihirbazını göster; bu cihazda daha önce
        // tamamlanmışsa GERÇEK müşteri ana ekranına (HomeScreen — aynen
        // authenticated müşterinin gördüğü ekran, ayrı bir "vitrin" DEĞİL)
        // geç. currentUserModelProvider misafirken temiz AsyncData(null)
        // döndürüyor (bkz. auth_provider.dart) — HomeScreen'in kendi null
        // fallback'leri (başlık/konum) zaten bunu güvenle karşılıyor.
        // Kategori kartına dokunmak zaten job_intake_wizard_screen.dart'ın
        // kendi kendini onaran OTP/Google auth-gate'ine düşüyor — auth
        // duvarı burada değil, "İşi Yayınla" anında (2026-09-28).
        return LoginPreferences.onboardingCompletedSync
            ? const HomeScreen()
            : const OnboardingScreen();
    }
  }
}

/// Logged-out entry — müşteri, usta/keşif veya kurumsal giriş seçimi.
class LoginEntryScreen extends StatelessWidget {
  const LoginEntryScreen({super.key, this.showProviderCard = true});

  /// false on cleanza.com.tr (customer-only domain, 2026-09-28) — usta
  /// kartı gizlenir, müşteri + kurumsal kartları kalır.
  final bool showProviderCard;

  @override
  Widget build(BuildContext context) {
    final viewportWidth = MediaQuery.sizeOf(context).width;
    final logoSize = (viewportWidth * 0.22).clamp(156.0, 220.0);

    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 8),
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
              const SizedBox(height: 24),
              Material(
                color: AppTheme.accentMustard,
                borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                child: InkWell(
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const GuestJobStartScreen(),
                    ),
                  ),
                  borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppTheme.backgroundOlive.withValues(
                              alpha: 0.15,
                            ),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.bolt_rounded,
                            color: AppTheme.backgroundOlive,
                            size: 26,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Hemen Talep Oluştur',
                                style: TextStyle(
                                  color: AppTheme.backgroundOlive,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 16,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Kayıt olmadan — sadece telefon numaranızla',
                                style: TextStyle(
                                  color: AppTheme.backgroundOlive.withValues(
                                    alpha: 0.85,
                                  ),
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Icon(
                          Icons.arrow_forward_ios,
                          color: AppTheme.backgroundOlive,
                          size: 16,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 20),
              Row(
                children: [
                  Expanded(
                    child: Divider(
                      color: CleanzaColors.textPrimary.withValues(alpha: 0.15),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Text(
                      'veya çalışma alanı seçin',
                      style: TextStyle(
                        color: CleanzaColors.textPrimary.withValues(
                          alpha: 0.55,
                        ),
                        fontSize: 12,
                      ),
                    ),
                  ),
                  Expanded(
                    child: Divider(
                      color: CleanzaColors.textPrimary.withValues(alpha: 0.15),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              _entryCard(
                context,
                title: 'Müşteri',
                subtitle: 'Hizmet talebi oluşturun ve işlerinizi takip edin.',
                icon: Icons.person_outline,
                userType: 'customer',
              ),
              if (showProviderCard) ...[
                const SizedBox(height: 16),
                _entryCard(
                  context,
                  title: 'Usta / Keşif Operatörü',
                  subtitle:
                      'İşleri görüntüleyin, teklif verin veya saha görevlerinizi yönetin.',
                  icon: Icons.handyman_outlined,
                  userType: 'provider',
                ),
              ],
              const SizedBox(height: 16),
              _entryCard(
                context,
                title: 'Kurumsal Müşteri',
                subtitle: 'Kurumsal talep, onay ve organizasyon çalışma alanı.',
                icon: Icons.apartment_outlined,
                userType: 'corporate',
              ),
              const SizedBox(height: 16),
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
    bool preferDiscoveryOperator = false,
  }) {
    return Material(
      color: CleanzaColors.surface,
      borderRadius: BorderRadius.circular(AppTheme.cardRadius),
      child: InkWell(
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => LoginScreen(
              userType: userType,
              preferDiscoveryOperator: preferDiscoveryOperator,
            ),
          ),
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
    return AuthGateScreen.resolveAccountEntryScreen();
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
