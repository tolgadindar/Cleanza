import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `#/crm?section=urunler`: Navigator rewrites the hash to `#/crm/dashboard`
/// without the query before the CRM shell starts, so the shell must read the
/// query captured at startup (once), not only the live hash.
void main() {
  test('startup query is captured in main and consumed by the CRM shell', () {
    final main = File('lib/main.dart').readAsStringSync();
    final routes = File('lib/core/routing/app_routes.dart').readAsStringSync();
    final web = File('lib/core/routing/app_routes_platform_web.dart').readAsStringSync();
    final stub = File('lib/core/routing/app_routes_platform.dart').readAsStringSync();
    final shell = File('lib/screens/crm/crm_shell_screen.dart').readAsStringSync();

    expect(main, contains('AppRoutes.captureStartupRoute();'));
    expect(routes, contains('browser.captureStartupQueryImpl();'));
    expect(web, contains('void captureStartupQueryImpl()'));
    expect(web, contains('String? takeStartupQueryParamImpl(String key)'));
    expect(stub, contains('String? takeStartupQueryParamImpl(String key) => null;'));
    expect(shell, contains("browser.takeStartupQueryParam('section')"));
    expect(shell, contains("'products' || 'urunler' || 'ürünler' => CrmSection.products"));
  });
}
