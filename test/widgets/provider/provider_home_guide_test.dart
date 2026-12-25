import 'dart:io';

import 'package:cleanza/config/legal_company_config.dart';
import 'package:cleanza/core/services/provider_onboarding_guide.dart';
import 'package:cleanza/widgets/provider/provider_home_guide.dart';
import 'package:cleanza/widgets/provider/provider_training_video_card.dart';
import 'package:cleanza/widgets/support/company_facts_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

String _src(String path) => File(path).readAsStringSync().replaceAll('\r\n', '\n');

Future<void> _pump(WidgetTester tester, {required bool approved, Size size = const Size(390, 3000)}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ProviderHomeGuide(isApprovedProvider: approved),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('Usta ana sayfası: video, güven ve adımlar', () {
    testWidgets('eğitim videosu afişiyle birlikte her zaman görünür', (tester) async {
      await _pump(tester, approved: true);
      expect(find.byType(ProviderTrainingVideoCard), findsOneWidget);
      expect(find.byKey(const Key('provider_training_video_poster')), findsOneWidget);
      expect(find.text('Eğitim videosunu izle'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('güven bölümü: dört söz, hesap uyarısı ve arama düğmesi', (tester) async {
      await _pump(tester, approved: true);
      expect(find.text(ProviderOnboardingGuide.trustTitle), findsOneWidget);
      for (final point in ProviderOnboardingGuide.trustPoints) {
        expect(find.text(point.title), findsOneWidget);
        expect(find.text(point.body), findsOneWidget);
      }
      expect(find.text(ProviderOnboardingGuide.accountSafetyNote), findsOneWidget);
      // The call button under the points; the company block is not in here.
      expect(find.textContaining('Sorularınız için arayın'), findsOneWidget);
      expect(find.byKey(const Key('company_facts_card')), findsNothing);
    });

    testWidgets('şirket bilgileri ayrı bir blok: her değer sözleşmelerdeki kaynaktan', (tester) async {
      tester.view.physicalSize = const Size(390, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        const MaterialApp(home: Scaffold(body: Padding(padding: EdgeInsets.all(20), child: CompanyFactsCard()))),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      // Folded by default: one quiet row, no heading, no company name, no numbers.
      final card = find.byKey(const Key('company_facts_card'));
      // Every text inside the card (the chevron icon is not a Text).
      String shownText() => tester
          .widgetList<Text>(find.descendant(of: card, matching: find.byType(Text)))
          .map((t) => t.data ?? t.textSpan!.toPlainText())
          .join('\n');
      expect(shownText(), 'Şirket bilgileri');
      expect(find.byKey(const Key('company_facts_details')), findsNothing);
      expect(find.text(LegalCompanyConfig.legalEntityTitle), findsNothing);
      expect(find.textContaining(LegalCompanyConfig.mersisNumber), findsNothing);
      expect(tester.getSize(card).height, lessThanOrEqualTo(48));
      expect(tester.getSize(find.byKey(const Key('company_facts_toggle'))).height, greaterThanOrEqualTo(44));

      // A tap opens the details in place.
      await tester.tap(find.byKey(const Key('company_facts_toggle')));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Cleanza\'yı işleten şirket'), findsNothing);
      expect(find.text(LegalCompanyConfig.legalEntityTitle), findsOneWidget);
      final company = find.descendant(
        of: find.byKey(const Key('company_facts_card')),
        matching: find.byType(RichText),
      );
      final shown = tester.widgetList<RichText>(company).map((t) => t.text.toPlainText()).join('\n');
      expect(shown, contains('Ticaret sicili: ${LegalCompanyConfig.tradeRegistryOffice} — Sicil No: ${LegalCompanyConfig.tradeRegistryNumber}'));
      expect(shown, contains('MERSİS: ${LegalCompanyConfig.mersisNumber}'));
      expect(shown, contains('Vergi dairesi: ${LegalCompanyConfig.taxOffice} — Vergi No: ${LegalCompanyConfig.taxNumber}'));
      expect(shown, contains('ETBİS kaydı: ${LegalCompanyConfig.etbisReference}'));
      expect(shown, contains('Adres: ${LegalCompanyConfig.registeredAddress}'));
      expect(shown, contains('Telefon: ${LegalCompanyConfig.supportPhoneDisplay}'));
      expect(shown, contains('E-posta: ${LegalCompanyConfig.legalEmail}'));

      // A second tap folds it back to the single row.
      await tester.tap(find.byKey(const Key('company_facts_toggle')));
      await tester.pumpAndSettle();
      expect(shownText(), 'Şirket bilgileri');
    });

    testWidgets('onaylı usta işin nasıl ilerlediğini, onaysız usta başlama adımlarını görür', (tester) async {
      await _pump(tester, approved: true);
      expect(find.text('İş nasıl ilerler?'), findsOneWidget);
      for (final step in ProviderOnboardingGuide.workSteps) {
        expect(find.text(step.title), findsOneWidget);
      }
      expect(find.text(ProviderOnboardingGuide.steps.first.title), findsNothing);

      await _pump(tester, approved: false);
      expect(find.text('Başlamak için adımlar'), findsOneWidget);
      for (final step in ProviderOnboardingGuide.steps) {
        expect(find.text(step.title), findsOneWidget);
      }
      expect(find.text(ProviderOnboardingGuide.workSteps.first.title), findsNothing);
    });

    testWidgets('bölüm kapatılabilir, seçim cihazda kalır; video kapanmaz', (tester) async {
      await _pump(tester, approved: true);
      await tester.tap(find.text('İş nasıl ilerler?'));
      await tester.pumpAndSettle();
      expect(find.text(ProviderOnboardingGuide.workSteps.first.title), findsNothing);
      expect(find.text('İş nasıl ilerler?'), findsOneWidget);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getBool(ProviderHomeGuide.stepsPrefKey), isFalse);

      // Next visit: steps stay folded, trust stays open, the video is there.
      await _pump(tester, approved: true);
      expect(find.text(ProviderOnboardingGuide.workSteps.first.title), findsNothing);
      expect(find.text(ProviderOnboardingGuide.trustPoints.first.title), findsOneWidget);
      expect(find.byType(ProviderTrainingVideoCard), findsOneWidget);
    });

    testWidgets('dar telefonda ve geniş tarayıcıda taşma yok', (tester) async {
      for (final size in const [Size(320, 3000), Size(1920, 3000)]) {
        await _pump(tester, approved: true, size: size);
        expect(tester.takeException(), isNull, reason: 'genişlik ${size.width}');
      }
    });

    test('adımlar gerçek akışı anlatır ve sözler tek kaynaktan gelir', () {
      final work = ProviderOnboardingGuide.workSteps;
      expect(work.map((s) => s.title).toList(), [
        'İlanı açın',
        'Teklifinizi verin',
        'Müşteri seçer ve öder',
        'İşi yapın ve teslim edin',
        'Ödemeniz hesabınıza aktarılır',
      ]);
      // The payment promise is the one already in the usta agreement screen.
      expect(work[2].body, contains('Müşteri ödemeyi yapmadan işe yönlendirilmezsiniz.'));
      expect(_src('lib/screens/contract_screen.dart'), contains('Müşteri ödemeyi yapmadan işe yönlendirilmezsiniz.'));
      // The application screen and the home page share the four points.
      final lead = _src('lib/screens/provider_quick_lead_screen.dart');
      expect(lead, contains('for (final point in ProviderOnboardingGuide.trustPoints)'));
      expect(lead, isNot(contains("title: 'Ustalar için ücretsiz'")));
      // The home page shows the guide above the listing header.
      final home = _src('lib/screens/provider_home_screen.dart');
      expect(home.indexOf('ProviderHomeGuide('), greaterThan(0));
      expect(home.indexOf('ProviderHomeGuide('), lessThan(home.indexOf("'Yeni teklifler'")));
      // Order on the page: guide, listings, then the company details last.
      final list = home.indexOf('childCount: visibleJobs.length');
      final company = home.indexOf('child: CompanyFactsCard(),');
      expect(list, greaterThan(home.indexOf("'Yeni teklifler'")));
      expect(company, greaterThan(list));
      expect(company, lessThan(home.indexOf('loading: () => Center(', list)));
      // The poster is bundled, not fetched.
      expect(File(ProviderTrainingVideoCard.posterAsset).existsSync(), isTrue);
      expect(_src('pubspec.yaml'), contains('    - assets/images/\n'));
    });
  });
}
