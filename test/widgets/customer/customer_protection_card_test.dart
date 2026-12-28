import 'dart:io';

import 'package:cleanza/config/legal_company_config.dart';
import 'package:cleanza/core/payment/payment_messages.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/widgets/customer/customer_intro_video_card.dart';
import 'package:cleanza/widgets/customer/customer_protection_card.dart';
import 'package:cleanza/widgets/support/company_facts_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

String _src(String path) => File(path).readAsStringSync().replaceAll('\r\n', '\n');

Future<void> _pump(WidgetTester tester, Size size) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pumpWidget(
    const MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          padding: EdgeInsets.all(14),
          child: Column(children: [CustomerProtectionCard(), SizedBox(height: 20), CompanyFactsCard()]),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  group('Müşteri ana sayfası: ödeme koruması ve şirket bilgileri', () {
    testWidgets('koruma kartı beş güvenceyi ve dolandırıcılık uyarısını gösterir', (tester) async {
      await _pump(tester, const Size(390, 2400));
      expect(tester.takeException(), isNull);
      expect(find.text(CustomerProtectionCard.title), findsOneWidget);
      expect(find.text(CustomerProtectionCard.subtitle), findsOneWidget);
      expect(CustomerProtectionCard.points, hasLength(5));
      for (final point in CustomerProtectionCard.points) {
        expect(find.text(point.title), findsOneWidget);
        expect(find.text(point.body), findsOneWidget);
      }
      final warning = find.byKey(const Key('customer_protection_scam_warning'));
      expect(find.descendant(of: warning, matching: find.text(CustomerProtectionCard.scamWarningTitle)), findsOneWidget);
      expect(find.descendant(of: warning, matching: find.text(CustomerProtectionCard.scamWarning)), findsOneWidget);
    });

    test('sözler uygulamanın yaptığı şeyi anlatır; uydurma oran ya da garanti yok', () {
      final all = [
        CustomerProtectionCard.title,
        CustomerProtectionCard.subtitle,
        CustomerProtectionCard.chipLabel,
        CustomerProtectionCard.scamWarning,
        for (final p in CustomerProtectionCard.points) ...[p.title, p.body],
      ].join('\n');
      expect(all, isNot(contains('%')));
      expect(all.toLowerCase(), isNot(contains('garanti')));
      // Card wording is the checkout screen's own sentence, not a copy.
      expect(CustomerProtectionCard.points.map((p) => p.body), contains(PaymentMessages.secureCheckoutInfo));
      // Same promises the offer acceptance dialog makes.
      final dialog = _src('lib/widgets/customer/incoming_provider_offer_card.dart');
      expect(dialog, contains('İş bittiğinde ödemeyi onaylayıp ustaya aktarırsınız.'));
      expect(dialog, contains('İtiraz durumunda fiziki keşif yapılır; gerekirse ödeme kasada blokede kalır.'));
      expect(all, contains('İş bittiğinde ödemeyi onaylayıp ustaya aktarırsınız.'));
      expect(all, contains('İtiraz durumunda fiziki keşif yapılır; gerekirse ödeme kasada blokede kalır.'));
    });

    testWidgets('dar telefonda ve geniş ekranda taşma yok; gündüz ve gece temasında çizilir', (tester) async {
      final before = AppThemeMode.brightness.value;
      addTearDown(() => AppThemeMode.brightness.value = before);
      for (final brightness in [Brightness.light, Brightness.dark]) {
        AppThemeMode.brightness.value = brightness;
        for (final size in const [Size(320, 2800), Size(1920, 1400)]) {
          await _pump(tester, size);
          expect(tester.takeException(), isNull, reason: '$brightness $size');
          // Company details are folded into one row until it is tapped.
          expect(find.text('Şirket bilgileri'), findsOneWidget);
          expect(find.text(LegalCompanyConfig.legalEntityTitle), findsNothing);
          await tester.tap(find.byKey(const Key('company_facts_toggle')));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull, reason: 'açık $brightness $size');
          expect(find.text(LegalCompanyConfig.legalEntityTitle), findsOneWidget);
        }
      }
    });

    testWidgets('tanıtım videosu kartı: kapak görseli, başlık ve müşteri sayfasının adresi', (tester) async {
      tester.view.physicalSize = const Size(320, 700);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        const MaterialApp(home: Scaffold(body: Padding(padding: EdgeInsets.all(14), child: CustomerIntroVideoCard()))),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text(CustomerIntroVideoCard.title), findsOneWidget);
      expect(find.text(CustomerIntroVideoCard.subtitle), findsOneWidget);
      expect(find.byKey(const Key('customer_intro_video_poster')), findsOneWidget);
      expect(find.byIcon(Icons.play_arrow_rounded), findsOneWidget);

      // The card opens the static player page; page, video and poster exist.
      expect(CustomerIntroVideoCard.videoUrl, 'https://app.cleanza.com.tr/musteri-tanitim.html');
      final page = _src('web/musteri-tanitim.html');
      expect(page, contains('src="/videos/musteri-tanitim.mp4"'));
      expect(page, contains('poster="/videos/musteri-tanitim-poster.jpg"'));
      expect(page, contains(LegalCompanyConfig.supportPhoneDisplay));
      expect(page, contains(LegalCompanyConfig.mersisNumber));
      expect(File('web/videos/musteri-tanitim.mp4').lengthSync(), greaterThan(500000));
      expect(File('web/videos/musteri-tanitim-poster.jpg').existsSync(), isTrue);
      expect(File(CustomerIntroVideoCard.posterAsset).existsSync(), isTrue);
    });

    test('video sahneleri uygulamadaki sözlerle aynı vaatleri taşır; yasak ifade yok', () {
      final scenes = _src('tool/social_media/musteri_tanitim_video/engine.html');
      for (final text in const [
        'İş bitene kadar güvenli kasada bekler',
        'İş bittiğinde ödemeyi siz onaylarsınız',
        'Gerekçeli itiraz açarsınız',
        'Gerekirse ödeme kasada kalır',
        'Açık adresiniz ödeme yapılana kadar gizli kalır',
        'Usta ek işi uygulamadan önerir',
        'www.cleanza.com.tr',
      ]) {
        expect(scenes, contains(text));
      }
      expect(scenes, contains(LegalCompanyConfig.supportPhoneDisplay));
      expect(scenes.toLowerCase(), isNot(contains('temsili')));
      expect(scenes, isNot(contains('%100')));
      expect(scenes.toLowerCase(), isNot(contains('garanti')));
      // On screen the brand is written "Cleanza"; "Kliinza" is for the voice only.
      expect(scenes, isNot(contains('Kliinza')));
      // The app really has the extra-work proposal the video describes.
      expect(_src('lib/widgets/customer/change_order_banner.dart'), contains('Usta ek iş öneriyor'));
    },
        // The video source lives on the office PC, not in the repository.
        skip: File('tool/social_media/musteri_tanitim_video/engine.html').existsSync()
            ? false
            : 'video source is not in the repository');

    test('ana sayfada sıra: üstte güven işareti, katalogdan sonra koruma kartı, en altta şirket', () {
      final home = _src('lib/screens/home_screen.dart');
      final chipInStrip = home.indexOf('        _buildPaymentSafetyChip(),');
      final strip = home.indexOf('Widget _buildHeroTrustStrip()');
      expect(chipInStrip, greaterThan(strip));
      expect(home, contains("key: const Key('home_payment_safety_chip')"));
      expect(home, contains('CustomerProtectionCard.chipLabel'));
      expect(home, contains('_protectionKey.currentContext'));

      // The video card sits right under the hero, above the catalogue.
      final video = home.indexOf('              const CustomerIntroVideoCard(),');
      expect(video, greaterThan(home.indexOf('_buildHeroTrustStrip(),')));
      expect(video, lessThan(home.indexOf("'Ne yapılması gerekiyor?'")));

      final trust = home.indexOf('              _buildSalesTrustSection(),');
      final card = home.indexOf('CustomerProtectionCard(key: _protectionKey),');
      final company = home.indexOf('              const CompanyFactsCard(),');
      final call = home.indexOf('              const SupportCallChip(),');
      expect(trust, greaterThan(0));
      expect(card, greaterThan(trust));
      expect(company, greaterThan(card));
      expect(call, greaterThan(company));
      // Existing storefront wording is untouched.
      expect(home, contains('Neden Cleanza üzerinden talep oluşturmalısınız?'));
      expect(home, contains("'Usta profillerini inceleyin'"));
    });
  });
}
