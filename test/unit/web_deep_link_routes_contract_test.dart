import 'dart:convert';
import 'dart:io';

import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/app_host_context.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/models/user_model.dart';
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
        File(
          'lib/core/routing/post_login_route_resolver.dart',
        ).readAsStringSync(),
        contains('CustomerPriceResearchScreen'),
      );
    });

    test('provider entry route is protected and wired', () {
      expect(routes, contains("providerEntryRoute = '/provider-entry'"));
      expect(resolver, contains('AppRoutes.providerEntryRoute'));
      expect(mainDart, contains('AppRoutes.providerEntryRoute'));
    });

    test(
      'public corporate acquisition route uses canonical corporate login',
      () {
        expect(routes, contains("corporateEntryRoute = '/corporate-entry'"));
        expect(routes, contains('corporateEntryRoute'));
        expect(mainDart, contains('AppRoutes.corporateEntryRoute'));
        final guard = File(
          'lib/core/routing/auth_route_guard.dart',
        ).readAsStringSync();
        expect(guard, contains("LoginScreen(userType: 'corporate')"));
        expect(
          siteTs,
          contains(r'corporateEntry: `${CUSTOMER_APP_URL}/#/corporate-entry`'),
        );
        final postLogin = File(
          'lib/core/routing/post_login_route_resolver.dart',
        ).readAsStringSync();
        expect(postLogin, contains('path == AppRoutes.corporateEntryRoute'));
        expect(postLogin, contains('mode: AppUserMode.corporate'));
        expect(postLogin, contains('path == AppRoutes.guestJobStartRoute'));
        expect(postLogin, contains('requestedRoute: AppRoutes.jobCreateRoute'));
      },
    );

    test('main site sends customers to one address, never the usta site', () {
      final customerApp = RegExp(
        'CUSTOMER_APP_URL = "([^"]+)"',
      ).firstMatch(siteTs)!.group(1)!;
      final host = Uri.parse(customerApp).host;
      expect(AppHostContext.isProviderOnlyHostname(host), isFalse);

      final hosting =
          jsonDecode(File('firebase.json').readAsStringSync())['hosting']
              as List;
      final landing = hosting.firstWhere((h) => h['target'] == 'landing');
      final redirects = {
        for (final r in landing['redirects'] as List)
          r['source']: r['destination'],
      };
      // A sign-in is kept per address, so all of these must share one.
      expect(redirects, {
        '/t': '$customerApp/t',
        '/takip': '$customerApp/#/customer-home',
        '/indir': '$customerApp/indir',
        // The two removed Konak pages lead to the general service pages.
        '/izmir/konak-elektrik-ustasi': '/hizmetler/elektrik-ustasi',
        '/izmir/konak-tadilat-ustasi': '/hizmetler/tadilat-onarim',
      });
    });

    test('old customer address moves guests only, to the same new address', () {
      final index = File('web/index.html').readAsStringSync();
      final customerApp = RegExp(
        'CUSTOMER_APP_URL = "([^"]+)"',
      ).firstMatch(siteTs)!.group(1)!;
      expect(index, contains("var target = '$customerApp';"));
      expect(
        index,
        contains("window.location.hostname !== 'cleanza-d4662.web.app'"),
      );
      // CRM, a stored sign-in and a half-filled request keep the visitor there.
      expect(index, contains('(crm|dev)'));
      // Persistence.LOCAL keeps the sign-in in localStorage, not in IndexedDB.
      expect(
        File('lib/core/auth/auth_persistence.dart').readAsStringSync(),
        contains('setPersistence(Persistence.LOCAL)'),
      );
      expect(
        index,
        matches(
          RegExp(
            r"Object\.keys\(localStorage\)\.some\([^\n]*'firebase:authUser:'",
          ),
        ),
      );
      expect(index, contains('flutter.cleanza_job_draft_v1'));
    });

    test('landing CTAs use canonical deep links', () {
      expect(
        siteTs,
        contains(r'priceResearch: `${CUSTOMER_APP_URL}/#/price-research`'),
      );
      expect(siteTs, contains(r'providerEntry: `${APP_URL}/#/provider-entry`'));
      expect(
        siteTs,
        contains(r'guestJobStart: `${CUSTOMER_APP_URL}/#/guest-job-start`'),
      );
      expect(siteTs, isNot(contains('[REGISTERED_LEGAL_ENTITY_NAME]')));

      final fiyat = File(
        'web-landing/app/fiyat-arastir/page.tsx',
      ).readAsStringSync();
      expect(fiyat, contains('APP_LINKS.priceResearch'));
    });

    test(
      'pending return route preserves protected deep links through login',
      () {
        final guard = File(
          'lib/core/routing/auth_route_guard.dart',
        ).readAsStringSync();
        final postAuth = File(
          'lib/core/routing/post_auth_navigation.dart',
        ).readAsStringSync();
        expect(guard, contains('PendingReturnRoute.save'));
        expect(postAuth, contains('PendingReturnRoute.consume'));
      },
    );

    test('signed-in provider-capable user keeps customer CTA intent', () {
      final dualRoleUser = UserModel(
        uid: 'dual-role-customer-cta',
        email: 'dual-role@example.test',
        userType: 'provider',
        isCustomer: true,
        isProvider: true,
        providerStatus: 'approved',
        interviewCompleted: true,
        createdAt: DateTime.utc(2026),
        updatedAt: DateTime.utc(2026),
      );
      final providerFallback = PostLoginRouteResolver.resolveForMode(
        dualRoleUser,
        mode: AppUserMode.provider,
      );

      final decision = PostLoginRouteResolver.applyRequestedRoute(
        providerFallback,
        requestedRoute: AppRoutes.guestJobStartRoute,
      );

      expect(decision.route, AppRoutes.customerHomeRoute);
      expect(decision.selectedMode, AppUserMode.customer);
      expect(decision.shellHint?.openNestedOnStart?.route, 'job_create');
      expect(decision.requestedDeepLink, AppRoutes.jobCreateRoute);
    });
  });
}
