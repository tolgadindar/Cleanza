import 'package:flutter/foundation.dart';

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

  static const String crmDashboardRoute = '/crm/dashboard';
  static const String crmProviderReviewRoute = '/crm/provider-review';

  /// Legacy dev route — redirects staff users to CRM provider review.
  static const String adminProviderReviewRoute = '/dev/admin/provider-review';

  static bool isCrmRoute(String? route) {
    if (route == null || route.isEmpty) return false;
    final normalized = route.startsWith('/') ? route : '/$route';
    final path = normalized.split('?').first;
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
    debugPrint('AppRoutes.captureStartupRoute route=${readWebRouteFromBrowser()}');
  }

  static void syncFromBrowser() {
    readWebRouteFromBrowser();
  }

  static String normalizeRouteName(String? routeName) {
    if (routeName == null || routeName.isEmpty || routeName == '/') {
      return readWebRouteFromBrowser() ?? '/';
    }

    return routeName.startsWith('/') ? routeName : '/$routeName';
  }

  static String? readWebRouteFromBrowser() {
    if (!kIsWeb) return null;
    return browser.readBrowserRouteImpl();
  }
}
