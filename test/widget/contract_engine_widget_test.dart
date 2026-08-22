import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_public_policy_links.dart';
import 'package:cleanza/core/legal/legal_template_catalog.dart';
import 'package:cleanza/screens/legal/public_legal_documents_screen.dart';
import 'package:cleanza/screens/legal/contract_review_screen.dart';

void main() {
  testWidgets(
    'public constitution screen no longer shows attorney warning (lawyer-approved, operator-confirmed 2026-08-03)',
    (tester) async {
      await tester.pumpWidget(
        const MaterialApp(home: CleanzaConstitutionScreen()),
      );
      expect(find.textContaining('hukukçu incelemesinden'), findsNothing);
      expect(find.textContaining('Cleanza İlkeleri'), findsWidgets);
    },
  );

  testWidgets('public legal list contains constitution and terms', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: PublicLegalDocumentsScreen()),
    );
    expect(find.text('Cleanza İlkeleri'), findsOneWidget);
    expect(find.text('Kullanım Koşulları'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Çerez Politikası'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Çerez Politikası'), findsOneWidget);
  });

  testWidgets('login/register policy links expose public docs', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: Center(child: LegalPublicPolicyLinks())),
      ),
    );
    expect(find.textContaining('Kullanım Koşulları'), findsOneWidget);
    expect(find.textContaining('Gizlilik'), findsOneWidget);
    expect(find.textContaining('Çerez'), findsOneWidget);
    expect(find.textContaining('Şikâyet Politikası'), findsOneWidget);
  });

  testWidgets('contract review has separate checkboxes', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: ContractReviewScreen(
            documentInstanceId: 'test',
            title: 'İş Paketi Hizmet Sözleşmesi',
            summary: 'Özet metin',
            fullText:
                LegalTemplateCatalog.byDocumentType(
                  LegalDocumentType.workPackageServiceAgreement,
                )?.contentTemplate ??
                'tam',
            documentHash: 'abc123',
            requireEarlyPerformance: true,
          ),
        ),
      ),
    );
    expect(find.textContaining('İş kapsamını ve bedeli'), findsOneWidget);
    expect(find.textContaining('erken başlamasını'), findsOneWidget);
    expect(find.textContaining('Ticari ileti'), findsOneWidget);
    expect(find.text('Sözleşmeleri Kabul Et'), findsOneWidget);
    expect(find.text('Sözleşmenin Tamamını Gör'), findsOneWidget);
  });
}
