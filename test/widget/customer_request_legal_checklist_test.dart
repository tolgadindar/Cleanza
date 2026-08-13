import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_prepared_document.dart';
import 'package:cleanza/screens/legal/legal_accept_continue_screen.dart';
import 'package:cleanza/screens/legal/legal_document_viewer_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

LegalPreparedDocument _doc({
  required String id,
  required String title,
  bool alreadyAccepted = false,
  // termsOfUse stays approved_for_test in the catalog by design — its real
  // content lives in the release-track system instead (see
  // legal_template_catalog.dart's approvedForTestTemplates() comment) — so
  // it's a stable fixture for "still draft" scenarios, unlike document
  // types that get promoted to real content over time.
  String documentType = 'terms_of_use',
}) {
  return LegalPreparedDocument(
    documentType: documentType,
    documentInstanceId: id,
    documentHash: 'hash_$id',
    title: title,
    summary: 'Özet $title',
    fullText: 'Tam metin içeriği: $title\nMadde 1\nMadde 2',
    alreadyAccepted: alreadyAccepted,
  );
}

void main() {
  testWidgets('checklist shows only provided missing documents', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Müşteri Çerçeve Sözleşmesi'),
            _doc(id: 'b', title: 'Hizmet Talebi Özeti'),
          ],
          isTestData: true,
        ),
      ),
    );

    expect(find.text('Müşteri Çerçeve Sözleşmesi'), findsOneWidget);
    expect(find.text('Hizmet Talebi Özeti'), findsOneWidget);
    expect(find.text('Okudum ve kabul ediyorum'), findsNWidgets(2));
    expect(find.text('İncele'), findsNWidgets(2));
    expect(find.text('Sözleşmeleri Kabul Et'), findsOneWidget);
    expect(find.textContaining('TEST TASLAĞI'), findsOneWidget);
    expect(find.textContaining('HUKUKÇU ONAYI BEKLENİYOR'), findsOneWidget);
  });

  testWidgets('primary button stays disabled until all boxes checked', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Belge A'),
            _doc(id: 'b', title: 'Belge B'),
          ],
        ),
      ),
    );

    final button = tester.widget<ElevatedButton>(
      find.widgetWithText(ElevatedButton, 'Sözleşmeleri Kabul Et'),
    );
    expect(button.onPressed, isNull);

    await tester.tap(find.byType(CheckboxListTile).at(0));
    await tester.pump();
    expect(
      tester
          .widget<ElevatedButton>(
            find.widgetWithText(ElevatedButton, 'Sözleşmeleri Kabul Et'),
          )
          .onPressed,
      isNull,
    );

    await tester.tap(find.byType(CheckboxListTile).at(1));
    await tester.pump();
    expect(
      tester
          .widget<ElevatedButton>(
            find.widgetWithText(ElevatedButton, 'Sözleşmeleri Kabul Et'),
          )
          .onPressed,
      isNotNull,
    );
  });

  testWidgets('İncele opens full text and checkbox state is preserved', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: LegalAcceptContinueScreen(
          documents: [_doc(id: 'a', title: 'Belge A')],
          isTestData: true,
        ),
      ),
    );

    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
      isTrue,
    );

    await tester.tap(find.text('İncele'));
    await tester.pumpAndSettle();
    expect(find.byType(LegalDocumentViewerScreen), findsOneWidget);
    expect(find.textContaining('Tam metin içeriği: Belge A'), findsOneWidget);

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(LegalAcceptContinueScreen), findsOneWidget);
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
      isTrue,
    );
  });

  testWidgets('only-missing-documents: single doc list has one row', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: LegalAcceptContinueScreen(
          documents: [_doc(id: 'only', title: 'Yalnızca eksik belge')],
        ),
      ),
    );
    expect(find.text('Yalnızca eksik belge'), findsOneWidget);
    expect(find.text('Okudum ve kabul ediyorum'), findsOneWidget);
    expect(find.text('İncele'), findsOneWidget);
  });

  testWidgets('request draft preservation: screen keeps provided titles', (
    tester,
  ) async {
    const docs = [
      // Titles mirror intake-linked legal titles; draft itself stays in wizard.
    ];
    await tester.pumpWidget(
      MaterialApp(
        home: LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'fw', title: 'Müşteri Çerçeve Sözleşmesi'),
            _doc(id: 'sum', title: 'Hizmet Talebi Özeti'),
          ],
        ),
      ),
    );
    expect(find.text('Müşteri Çerçeve Sözleşmesi'), findsOneWidget);
    expect(find.text('Hizmet Talebi Özeti'), findsOneWidget);
    expect(docs, isEmpty);
  });

  testWidgets(
    'lawyer-approved production documents (e.g. discovery operator '
    'framework agreement) never show the draft/test-only warning banner, '
    'even for a sandbox test account',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: LegalAcceptContinueScreen(
            documents: [
              _doc(
                id: 'a',
                title: 'Keşif Operatörü Çerçeve Sözleşmesi',
                documentType: LegalDocumentType.discoveryOperatorFrameworkAgreement,
              ),
            ],
            isTestData: true,
          ),
        ),
      );

      expect(find.textContaining('TEST TASLAĞI'), findsNothing);
      expect(find.textContaining('HUKUKÇU ONAYI BEKLENİYOR'), findsNothing);
      expect(
        find.textContaining('hukukçu incelemesinden geçmemiştir'),
        findsNothing,
      );
    },
  );

  testWidgets(
    'a document without real production content still shows the warning, '
    'even outside a test account (draft status is what matters, not the actor)',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: LegalAcceptContinueScreen(
            documents: [_doc(id: 'a', title: 'Belge A')],
            isTestData: false,
          ),
        ),
      );

      expect(
        find.textContaining('hukukçu incelemesinden geçmemiştir'),
        findsOneWidget,
      );
    },
  );

  testWidgets('already accepted docs start checked', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Belge A', alreadyAccepted: true),
            _doc(id: 'b', title: 'Belge B'),
          ],
        ),
      ),
    );
    final tiles = tester
        .widgetList<CheckboxListTile>(find.byType(CheckboxListTile))
        .toList();
    expect(tiles[0].value, isTrue);
    expect(tiles[1].value, isFalse);
  });
}
