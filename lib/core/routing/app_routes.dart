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
  static const String corporateHomeRoute = '/corporate-home';
  static const String teamWorkspaceRoute = '/team-workspace';
  static const String providerInterviewRoute = '/provider-interview';
  static const String messagesRoute = '/messages';
  static const String offersRoute = '/offers';
  static const String accountSettingsRoute = '/account/settings';
  static const String jobCreateRoute = '/job-create';
  static const String priceResearchRoute = '/price-research';
  static const String providerEntryRoute = '/provider-entry';

  static const String crmDashboardRoute = '/crm/dashboard';
  static const String crmProviderReviewRoute = '/crm/provider-review';

  /// Legacy dev route — redirects staff users to CRM provider review.
  static const String adminProviderReviewRoute = '/dev/admin/provider-review';

  static const Set<String> publicRoutes = {
    '/',
    loginRoute,
    roleSelectionRoute,
    onboardingRoute,
  };

  static const Set<String> protectedRoutes = {
    customerHomeRoute,
    providerHomeRoute,
    corporateHomeRoute,
    teamWorkspaceRoute,
    providerInterviewRoute,
    messagesRoute,
    offersRoute,
    accountSettingsRoute,
    jobCreateRoute,
    priceResearchRoute,
    providerEntryRoute,
    crmDashboardRoute,
    crmProviderReviewRoute,
    adminProviderReviewRoute,
  };

  static String normalizePath(String? routeName) {
    if (routeName == null || routeName.isEmpty || routeName == '/') {
      return readWebRouteFromBrowser() ?? '/';
    }
    final base = routeName.split('?').first.trim();
    return base.startsWith('/') ? base : '/$base';
  }

  static bool isPublicRoute(String? routeName) {
    final path = normalizePath(routeName);
    return publicRoutes.contains(path);
  }

  static bool isProtectedRoute(String? routeName) {
    final path = normalizePath(routeName);
    if (protectedRoutes.contains(path)) return true;
    return path.startsWith('/crm/');
  }

  static bool isCrmRoute(String? route) {
    if (route == null || route.isEmpty) return false;
    final path = normalizePath(route);
    return path == crmDashboardRoute ||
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
      case crmDashboardRoute:
      case '/crm/dashboard':
      case 'crm/dashboard':
        return crmDashboardRoute;
      case customerHomeRoute:
      case 'customer-home':
        return customerHomeRoute;
      case providerHomeRoute:
      case 'provider-home':
        return providerHomeRoute;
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
        if (decisionRoute.startsWith('/'))
          return normalizeInternalRoute(decisionRoute);
        return null;
    }
  }
}
