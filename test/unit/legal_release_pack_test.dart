import 'dart:convert';
import 'dart:io';

import 'package:cleanza/config/legal_company_config.dart';
import 'package:cleanza/core/legal/release/cookie_preferences_service.dart';
import 'package:cleanza/core/legal/release/legal_release_document.dart';
import 'package:cleanza/core/legal/release/legal_release_readiness.dart';
import 'package:cleanza/core/legal/release/legal_release_registry.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/widgets/legal/registration_legal_consent_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('LegalCompanyConfig canonical', () {
    late Map<String, dynamic> json;

    setUp(() {
      final raw = File('config/legal_company_config.json').readAsStringSync();
      json = jsonDecode(raw) as Map<String, dynamic>;
    });

    test('dart config matches canonical JSON', () {
      expect(LegalCompanyConfig.legalEntityTitle, json['legalEntityTitle']);
      expect(LegalCompanyConfig.mersisNumber, json['mersisNumber']);
      expect(LegalCompanyConfig.taxOffice, json['taxOffice']);
      expect(LegalCompanyConfig.taxNumber, json['taxNumber']);
      expect(LegalCompanyConfig.registeredAddress, json['registeredAddress']);
      expect(
        LegalCompanyConfig.tradeRegistryOffice,
        json['tradeRegistryOffice'],
      );
      expect(
        LegalCompanyConfig.tradeRegistryNumber,
        json['tradeRegistryNumber'],
      );
      expect(LegalCompanyConfig.legalEmail, json['legalEmail']);
      expect(
        LegalCompanyConfig.supportPhoneDisplay,
        json['supportPhoneDisplay'],
      );
      expect(
        LegalCompanyConfig.supportPhoneNormalized,
        json['supportPhoneNormalized'],
      );
    });

    test('verified company identity is complete', () {
      expect(LegalCompanyConfig.isVerifiedCompanyIdentityComplete, isTrue);
      expect(LegalCompanyConfig.missingVerifiedCompanyFields(), isEmpty);
    });

    test('KEP and ETBIS verified release fields are complete', () {
      expect(LegalCompanyConfig.kepAddress, 'tdibilisim@hs01.kep.tr');
      expect(LegalCompanyConfig.etbisConfirmed, isTrue);
      expect(LegalCompanyConfig.etbisReference, '2669147301');
      expect(LegalCompanyConfig.missingPendingReleaseFields(), isEmpty);
    });
  });

  group('LegalReleaseRegistry', () {
    test('has five active release documents', () {
      expect(LegalReleaseRegistry.activeDocuments().length, 5);
    });

    test('each document has checksum and route', () {
      for (final doc in LegalReleaseRegistry.activeDocuments()) {
        expect(doc.checksum.length, 64);
        expect(doc.route.startsWith('/legal/'), isTrue);
      }
    });

    test(
      'all five release documents are lawyer-approved (operator-confirmed 2026-08-03)',
      () {
        // Every release-track document carries real, substantive content
        // (not placeholder text) and no longer ends with a "pending lawyer
        // review" disclaimer sentence — see kvkk/privacy-cookie/
        // pre-information-cancellation/marketing-consent content files.
        for (final doc in LegalReleaseRegistry.activeDocuments()) {
          expect(
            doc.lawyerApprovalStatus,
            LegalReleaseLawyerApprovalStatus.approved,
            reason: doc.documentType,
          );
          expect(
            doc.content.toLowerCase(),
            isNot(contains('avukat')),
            reason:
                '${doc.documentType} must not mention pending lawyer review',
          );
        }
      },
    );

    test('routes resolve by path', () {
      expect(
        LegalReleaseRegistry.byRoute(
          AppRoutes.legalPlatformTermsRoute,
        )?.version,
        'platform_terms_v2',
      );
      expect(
        LegalReleaseRegistry.byRoute(AppRoutes.legalKvkkRoute)?.version,
        'kvkk_notice_v1',
      );
    });

    test('platform terms requires acceptance; kvkk does not', () {
      final terms = LegalReleaseRegistry.byDocumentType(
        LegalReleaseDocumentType.platformUserAgreement,
      );
      final kvkk = LegalReleaseRegistry.byDocumentType(
        LegalReleaseDocumentType.kvkkInformationNotice,
      );
      expect(terms?.requiresAcceptance, isTrue);
      expect(kvkk?.requiresAcceptance, isFalse);
    });

    test('all active documents embed verified legal entity title', () {
      for (final doc in LegalReleaseRegistry.activeDocuments()) {
        expect(doc.content, contains(LegalCompanyConfig.legalEntityTitle));
      }
    });

    test('kvkk and pre-information include MERSIS and phone from config', () {
      final kvkk = LegalReleaseRegistry.byRoute('/legal/kvkk');
      final pre = LegalReleaseRegistry.byRoute(
        '/legal/pre-information-cancellation',
      );
      expect(kvkk?.content, contains(LegalCompanyConfig.mersisNumber));
      expect(pre?.content, contains(LegalCompanyConfig.mersisNumber));
      expect(kvkk?.content, contains(LegalCompanyConfig.supportPhoneDisplay));
    });
  });

  group('LegalReleaseReadiness', () {
    test('sandbox is not blocked by missing company data', () {
      final report = LegalReleaseReadiness.evaluate(
        isSandbox: true,
        isTestData: true,
      );
      expect(report.allowsSandbox, isTrue);
      expect(report.blockProductionPayment, isFalse);
    });

    test('production legal readiness is complete', () {
      final report = LegalReleaseReadiness.evaluate(
        isSandbox: false,
        isTestData: false,
      );
      expect(report.blockProductionPayment, isFalse);
      expect(report.missingCompanyFields, isEmpty);
      expect(report.allowsProductionPaidLaunch, isTrue);
    });
  });

  group('CookiePreferences', () {
    test('default optional cookies model is off', () {
      const prefs = CookiePreferences(
        analyticsEnabled: false,
        preferencesEnabled: false,
        hasDecided: false,
      );
      expect(prefs.allowsOptionalCookies, isFalse);
    });
  });

  group('RegistrationLegalConsentSection', () {
    testWidgets('marketing consent starts unchecked', (tester) async {
      var platform = false;
      var marketing = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: RegistrationLegalConsentSection(
              platformTermsAccepted: platform,
              marketingConsent: marketing,
              onPlatformTermsChanged: (v) => platform = v,
              onMarketingConsentChanged: (v) => marketing = v,
            ),
          ),
        ),
      );
      expect(find.textContaining('ticari elektronik ileti'), findsOneWidget);
      final marketingBox = tester.widget<CheckboxListTile>(
        find.byType(CheckboxListTile).last,
      );
      expect(marketingBox.value, isFalse);
    });

    testWidgets('kvkk is informational link not mandatory checkbox', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: RegistrationLegalConsentSection(
              platformTermsAccepted: false,
              marketingConsent: false,
              onPlatformTermsChanged: (_) {},
              onMarketingConsentChanged: (_) {},
            ),
          ),
        ),
      );
      expect(find.textContaining('KVKK Aydınlatma Metni'), findsOneWidget);
      expect(find.textContaining('kabul ediyorum'), findsOneWidget);
      expect(find.textContaining('KVKK metnini kabul'), findsNothing);
    });
  });

  group('Turkish legal copy', () {
    test('documents use Turkish titles not raw enum keys', () {
      for (final doc in LegalReleaseRegistry.activeDocuments()) {
        expect(doc.title.toLowerCase(), isNot(contains('_')));
        expect(doc.title, isNot(contains('platform_user_agreement')));
      }
    });
  });
}
