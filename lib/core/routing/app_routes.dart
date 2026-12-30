import 'package:flutter/foundation.dart';

import 'route_sanitizer.dart';
import 'app_routes_browser.dart' as browser;

class AppRouteController extends ChangeNotifier {
  AppRouteController._();

  static final AppRouteController instance = AppRouteController._();

  void refreshFromBrowser() {
    AppRoutes.syncFromBrowser();
    notifyListeners();
  }
}

class AppRoutes {
  AppRoutes._();

  static const String loginRoute = '/login';
  static const String roleSelectionRoute = '/role-selection';
  static const String onboardingRoute = '/onboarding';

  static const String customerHomeRoute = '/customer-home';
  static const String providerHomeRoute = '/provider-home';
  static const String discoveryHomeRoute = '/discovery-home';
  static const String corporateHomeRoute = '/corporate-home';
  static const String teamWorkspaceRoute = '/team-workspace';
  static const String providerInterviewRoute = '/provider-interview';
  static const String messagesRoute = '/messages';
  static const String offersRoute = '/offers';
  static const String notificationsRoute = '/notifications';
  static const String profileRoute = '/profile';
  static const String jobsRoute = '/jobs';
  static const String addressesRoute = '/addresses';
  static const String settingsRoute = '/settings';
  static const String accountSettingsRoute = '/account/settings';
  static const String jobCreateRoute = '/job-create';
  static const String priceResearchRoute = '/price-research';
  static const String providerEntryRoute = '/provider-entry';
  /// Public corporate acquisition entry. It reuses the canonical corporate
  /// LoginScreen; no parallel onboarding or screen-local workflow is created.
  static const String corporateEntryRoute = '/corporate-entry';
  /// Kayıt olmadan, yalnızca telefon doğrulamasıyla doğrudan talep akışı —
  /// web sitesinden derin bağlantı için (2026-11-22). Her zaman herkese
  /// açık: GuestJobStartScreen zaten kendi telefon/OTP doğrulamasını yapar.
  static const String guestJobStartRoute = '/guest-job-start';
  /// Personal SMS link after Elif's call (web/t.html): PhoneRequestScreen,
  /// signed in or not.
  static const String phoneRequestRoute = '/phone-request';
  static const String accessDeniedRoute = '/access-denied';
  static const String accountInactiveRoute = '/account-inactive';
  static const String notFoundRoute = '/not-found';

  /// Kamuya açık hukuki metinler — oturum gerektirmez.
  static const String legalRoute = '/legal';
  static const String legalPlatformTermsRoute = '/legal/platform-terms';
  static const String legalKvkkRoute = '/legal/kvkk';
  static const String legalPrivacyCookiesRoute = '/legal/privacy-cookies';
  static const String legalPreInformationRoute =
      '/legal/pre-information-cancellation';
  static const String legalMarketingConsentRoute = '/legal/marketing-consent';
  static const String legalCancellationRoute = '/legal/cancellation-request';

  static const Set<String> legalRoutes = {
    legalRoute,
    legalPlatformTermsRoute,
    legalKvkkRoute,
    legalPrivacyCookiesRoute,
    legalPreInformationRoute,
    legalMarketingConsentRoute,
    legalCancellationRoute,
  };

  static const String crmDashboardRoute = '/crm/dashboard';
  static const String crmProviderReviewRoute = '/crm/provider-review';

  /// One usta's record (Usta 360); the uid travels as the route argument.
  static const String crmProviderRoute = '/crm/provider';

  /// Shorthand web entry — normalized to [crmDashboardRoute].
  static const String crmRootRoute = '/crm';

  /// Legacy dev route — redirects staff users to CRM provider review.
  static const String adminProviderReviewRoute = '/dev/admin/provider-review';

  static const Set<String> publicRoutes = {
    '/',
    loginRoute,
    roleSelectionRoute,
    onboardingRoute,
    guestJobStartRoute,
    phoneRequestRoute,
    corporateEntryRoute,
    ...legalRoutes,
  };

  static const Set<String> protectedRoutes = {
    customerHomeRoute,
    providerHomeRoute,
    discoveryHomeRoute,
    corporateHomeRoute,
    teamWorkspaceRoute,
    providerInterviewRoute,
    messagesRoute,
    offersRoute,
    notificationsRoute,
    profileRoute,
    jobsRoute,
    addressesRoute,
    settingsRoute,
    accountSettingsRoute,
    jobCreateRoute,
    priceResearchRoute,
    // providerEntryRoute deliberately excluded (2026-11-22): it must stay
    // reachable logged-out — on the provider-only web host it's the quick
    // ad+phone application screen (ProviderQuickLeadScreen), not a gated
    // destination. Listing it here forced AuthGateScreen's
    // protected-without-auth branch, which renders a login form via
    // PublicAuthEntryScreen -> resolveAccountEntryScreen() instead of
    // _buildPublicEntry()'s host-aware ProviderQuickLeadScreen branch.
    accessDeniedRoute,
    accountInactiveRoute,
    crmRootRoute,
    crmDashboardRoute,
    crmProviderReviewRoute,
    adminProviderReviewRoute,
  };

  static String normalizePath(String? routeName) {
    if (routeName == null || routeName.isEmpty || routeName == '/') {
      return readWebRouteFromBrowser() ?? '/';
    }
    final base = routeName.split('?').first.trim();
    final withSlash = base.startsWith('/') ? base : '/$base';
    return RouteSanitizer.sanitizeInternalRoute(withSlash).split('?').first;
  }

  static bool isPublicRoute(String? routeName) {
    final path = normalizePath(routeName);
    return publicRoutes.contains(path);
  }

  static bool isLegalRoute(String? routeName) {
    if (routeName == null || routeName.isEmpty) return false;
    final path = normalizePath(routeName);
    return legalRoutes.contains(path);
  }

  static bool isProtectedRoute(String? routeName) {
    final path = normalizePath(routeName);
    if (isLegalRoute(path)) return false;
    if (protectedRoutes.contains(path)) return true;
    return path.startsWith('/crm/');
  }

  static bool isCrmRoute(String? route) {
    if (route == null || route.isEmpty) return false;
    final path = normalizePath(route);
    return path == crmRootRoute ||
        path == crmDashboardRoute ||
        path == crmProviderReviewRoute ||
        path.startsWith('/crm/');
  }

  static bool isWebCrmUrl() {
    if (!kIsWeb) return false;
    final browserRoute = readWebRouteFromBrowser();
    return isCrmRoute(browserRoute);
  }

  static void captureStartupRoute() {
    if (!kIsWeb) return;
    browser.captureStartupQueryImpl();
    debugPrint(
      'AppRoutes.captureStartupRoute route=${readWebRouteFromBrowser()}',
    );
  }

  static void syncFromBrowser() {
    readWebRouteFromBrowser();
  }

  static String normalizeRouteName(String? routeName) {
    return normalizePath(routeName);
  }

  static String? readWebRouteFromBrowser() {
    if (!kIsWeb) return null;
    return browser.readBrowserRouteImpl();
  }

  static void replaceBrowserRoute(String route) {
    if (!kIsWeb) return;
    final normalized = RouteSanitizer.sanitizeInternalRoute(route);
    browser.writeBrowserRouteImpl(normalized);
    debugPrint('[AppRoutes] replaceBrowserRoute -> $normalized');
  }

  /// Normalizes in-app routes and rejects external-looking CRM URLs.
  static String normalizeInternalRoute(String route) {
    return RouteSanitizer.sanitizeInternalRoute(route);
  }

  static String? decisionRouteToPath(String decisionRoute) {
    switch (decisionRoute) {
      case crmRootRoute:
      case crmDashboardRoute:
      case 'crm/dashboard':
      case 'crm':
        return crmDashboardRoute;
      case customerHomeRoute:
      case 'customer-home':
        return customerHomeRoute;
      case providerHomeRoute:
      case 'provider-home':
        return providerHomeRoute;
      case discoveryHomeRoute:
      case 'discovery-home':
        return discoveryHomeRoute;
      case corporateHomeRoute:
      case 'corporate-home':
        return corporateHomeRoute;
      case teamWorkspaceRoute:
      case 'team-workspace':
        return teamWorkspaceRoute;
      case providerInterviewRoute:
      case 'provider-interview':
        return providerInterviewRoute;
      case priceResearchRoute:
      case 'price-research':
        return priceResearchRoute;
      case providerEntryRoute:
      case 'provider-entry':
        return providerEntryRoute;
      case corporateEntryRoute:
      case 'corporate-entry':
        return corporateEntryRoute;
      case roleSelectionRoute:
      case 'mode-selection':
        return roleSelectionRoute;
      case onboardingRoute:
      case 'onboarding':
        return onboardingRoute;
      case loginRoute:
      case 'login':
        return loginRoute;
      default:
        if (decisionRoute.startsWith('/')) {
          return normalizeInternalRoute(decisionRoute);
        }
        return null;
    }
  }
}
