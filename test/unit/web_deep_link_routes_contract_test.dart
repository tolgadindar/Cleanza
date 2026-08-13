import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Web P2 deep link route contracts', () {
    late String routes;
    late String resolver;
    late String mainDart;
    late String siteTs;

    setUp(() {
      routes = File('lib/core/routing/app_routes.dart').readAsStringSync();
      resolver = File(
        'lib/core/routing/canonical_post_auth_resolver.dart',
      ).readAsStringSync();
      mainDart = File('lib/main.dart').readAsStringSync();
      siteTs = File('web-landing/lib/site.ts').readAsStringSync();
    });

    test('canonical price research route is protected', () {
      expect(routes, contains("priceResearchRoute = '/price-research'"));
      expect(routes, contains('priceResearchRoute'));
      expect(mainDart, contains('AppRoutes.priceResearchRoute'));
    });

    test('price research resolves to CustomerPriceResearchScreen', () {
      expect(resolver, contains("reason: 'deep-link price research'"));
      expect(
        File('lib/core/routing/post_login_route_resolver.dart').readAsStringSync(),
        contains('CustomerPriceResearchScreen'),
      );
    });

    test('provider entry route is protected and wired', () {
      expect(routes, contains("providerEntryRoute = '/provider-entry'"));
      expect(resolver, contains('AppRoutes.providerEntryRoute'));
      expect(mainDart, contains('AppRoutes.providerEntryRoute'));
    });

    test('landing CTAs use canonical deep links', () {
      expect(siteTs, contains(r'priceResearch: `${APP_URL}/#/price-research`'));
      expect(siteTs, contains(r'providerEntry: `${APP_URL}/#/provider-entry`'));
      expect(siteTs, isNot(contains('[REGISTERED_LEGAL_ENTITY_NAME]')));

      final fiyat = File('web-landing/app/fiyat-arastir/page.tsx').readAsStringSync();
      expect(fiyat, contains('APP_LINKS.priceResearch'));
    });

    test('pending return route preserves protected deep links through login', () {
      final guard = File('lib/core/routing/auth_route_guard.dart').readAsStringSync();
      final postAuth = File('lib/core/routing/post_auth_navigation.dart').readAsStringSync();
      expect(guard, contains('PendingReturnRoute.save'));
      expect(postAuth, contains('PendingReturnRoute.consume'));
    });
  });
}
