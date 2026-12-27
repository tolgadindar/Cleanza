import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:cleanza/core/legal/release/cookie_preferences_service.dart';
import 'package:cleanza/widgets/legal/cookie_consent_banner.dart';

Widget _host() => const MaterialApp(
  home: Scaffold(
    body: Stack(
      children: [
        SizedBox.expand(),
        Positioned(left: 0, right: 0, bottom: 0, child: CookieConsentBanner()),
      ],
    ),
  ),
);

void main() {
  testWidgets('karar yokken banner görünür, Kabul et analitiği açar ve kapanır', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(_host());
    await tester.pumpAndSettle();

    expect(find.text('Çerez tercihleriniz'), findsOneWidget);

    await tester.tap(find.text('Kabul et'));
    await tester.pumpAndSettle();

    final prefs = await CookiePreferencesService.load();
    expect(prefs.hasDecided, isTrue);
    expect(prefs.analyticsEnabled, isTrue);
    expect(find.text('Çerez tercihleriniz'), findsNothing);
  });

  testWidgets('Yalnızca zorunlu analitiği kapalı tutar ve banner kapanır', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(_host());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Yalnızca zorunlu'));
    await tester.pumpAndSettle();

    final prefs = await CookiePreferencesService.load();
    expect(prefs.hasDecided, isTrue);
    expect(prefs.analyticsEnabled, isFalse);
    expect(find.text('Çerez tercihleriniz'), findsNothing);
  });

  testWidgets('daha önce karar verilmişse banner hiç görünmez', (tester) async {
    SharedPreferences.setMockInitialValues({
      'cleanza_cookie_decided': true,
      'cleanza_cookie_analytics': false,
    });
    await tester.pumpWidget(_host());
    await tester.pumpAndSettle();

    expect(find.text('Çerez tercihleriniz'), findsNothing);
  });

  testWidgets(
    'iPhone uygulaması çerez ya da reklam ölçümü izni istemez',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      await tester.pumpWidget(_host());
      await tester.pumpAndSettle();

      expect(find.text('Kullanım ölçümü'), findsOneWidget);
      expect(find.textContaining('Meta Pixel'), findsNothing);
      expect(find.textContaining('reklam'), findsNothing);
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );
}
