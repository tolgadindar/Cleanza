import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_prepared_document.dart';
import 'package:cleanza/screens/legal/legal_accept_continue_screen.dart';
import 'package:cleanza/screens/legal/legal_document_viewer_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _app(Widget home) => ProviderScope(child: MaterialApp(home: home));

LegalPreparedDocument _doc({
  required String id,
  required String title,
  bool alreadyAccepted = false,
  // prohibitedConductPolicy is still approved_for_test in the catalog, so it
  // is the fixture for "still draft" scenarios. (termsOfUse used to be this
  // fixture until it was bound to the lawyer-approved release text on
  // 2026-10-03 — pick a type that has not been promoted yet.)
  String documentType = LegalDocumentType.prohibitedConductPolicy,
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

// The screen presents all documents as ONE combined card (a bulleted title
// list, one "Tüm Sözleşmeleri Oku" link and a single acceptance checkbox)
// instead of one row + checkbox per document.
const _acceptLabel = 'Yukarıdaki tüm sözleşmeleri okudum ve kabul ediyorum';

ElevatedButton _primary(WidgetTester tester) => tester.widget<ElevatedButton>(
  find.widgetWithText(ElevatedButton, 'Sözleşmeleri Kabul Et'),
);

void main() {
  testWidgets('combined card lists every provided document title', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Müşteri Çerçeve Sözleşmesi'),
            _doc(id: 'b', title: 'Hizmet Talebi Özeti'),
          ],
          isTestData: true,
        ),
      ),
    );

    expect(find.text('• Müşteri Çerçeve Sözleşmesi'), findsOneWidget);
    expect(find.text('• Hizmet Talebi Özeti'), findsOneWidget);
    expect(find.text(_acceptLabel), findsOneWidget);
    expect(find.byType(CheckboxListTile), findsOneWidget);
    expect(find.text('Tüm Sözleşmeleri Oku'), findsOneWidget);
    expect(find.text('Sözleşmeleri Kabul Et'), findsOneWidget);
    expect(find.textContaining('TEST TASLAĞI'), findsOneWidget);
    expect(find.textContaining('HUKUKÇU ONAYI BEKLENİYOR'), findsOneWidget);
  });

  testWidgets('primary button stays disabled until the box is checked', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Belge A'),
            _doc(id: 'b', title: 'Belge B'),
          ],
        ),
      ),
    );

    expect(_primary(tester).onPressed, isNull);

    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    expect(_primary(tester).onPressed, isNotNull);

    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    expect(_primary(tester).onPressed, isNull);
  });

  testWidgets('reading the combined text keeps the checkbox state', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Belge A'),
            _doc(id: 'b', title: 'Belge B'),
          ],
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

    await tester.tap(find.text('Tüm Sözleşmeleri Oku'));
    await tester.pumpAndSettle();
    expect(find.byType(LegalDocumentViewerScreen), findsOneWidget);
    expect(find.textContaining('Tam metin içeriği: Belge A'), findsOneWidget);
    expect(find.textContaining('Tam metin içeriği: Belge B'), findsOneWidget);

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(LegalAcceptContinueScreen), findsOneWidget);
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
      isTrue,
    );
  });

  testWidgets('a single missing document is listed once', (tester) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [_doc(id: 'only', title: 'Yalnızca eksik belge')],
        ),
      ),
    );
    expect(find.text('• Yalnızca eksik belge'), findsOneWidget);
    expect(find.byType(CheckboxListTile), findsOneWidget);
    expect(find.text('Tüm Sözleşmeleri Oku'), findsOneWidget);
  });

  testWidgets('lawyer-approved production documents (e.g. discovery operator '
      'framework agreement) never show the draft/test-only warning banner, '
      'even for a sandbox test account', (tester) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [
            _doc(
              id: 'a',
              title: 'Keşif Operatörü Çerçeve Sözleşmesi',
              documentType:
                  LegalDocumentType.discoveryOperatorFrameworkAgreement,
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
  });

  testWidgets(
    'a document without real production content still shows the warning, '
    'even outside a test account (draft status is what matters, not the actor)',
    (tester) async {
      await tester.pumpWidget(
        _app(
          LegalAcceptContinueScreen(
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

  testWidgets('the box starts checked only when every document was accepted', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Belge A', alreadyAccepted: true),
            _doc(id: 'b', title: 'Belge B'),
          ],
        ),
      ),
    );
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
      isFalse,
    );
  });

  testWidgets('the box starts checked when all documents were accepted', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        LegalAcceptContinueScreen(
          documents: [
            _doc(id: 'a', title: 'Belge A', alreadyAccepted: true),
            _doc(id: 'b', title: 'Belge B', alreadyAccepted: true),
          ],
        ),
      ),
    );
    await tester.pump();
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
      isTrue,
    );
  });
}
