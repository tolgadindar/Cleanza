import 'package:cleanza/core/legal/legal_prepared_document.dart';
import 'package:cleanza/core/legal/legal_prerequisite_gate.dart';
import 'package:cleanza/screens/legal/legal_accept_continue_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('legal screen CTA is Sözleşmeleri Kabul Et only', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: LegalAcceptContinueScreen(
            documents: [
              LegalPreparedDocument(
                documentType: 'service_request_summary',
                documentInstanceId: 'i1',
                documentHash: 'h1',
                title: 'Hizmet Talebi Özeti',
                summary: 'özet',
                fullText: 'tam metin',
              ),
            ],
          ),
        ),
      ),
    );
    expect(find.text('Sözleşmeleri Kabul Et'), findsOneWidget);
    expect(find.textContaining('Onayla ve'), findsNothing);
    expect(find.textContaining('Talebi Oluştur'), findsNothing);
    expect(find.textContaining('Ödeme'), findsNothing);
    expect(find.textContaining('Teklif'), findsNothing);
  });

  test('justAccepted must not be treated as business-ready by callers', () {
    // Contract for business screens: only alreadySatisfied may execute.
    LegalGateOutcome outcome = LegalGateOutcome.justAccepted;
    final mayExecuteBusiness = outcome == LegalGateOutcome.alreadySatisfied;
    expect(mayExecuteBusiness, isFalse);

    outcome = LegalGateOutcome.alreadySatisfied;
    expect(outcome == LegalGateOutcome.alreadySatisfied, isTrue);
  });
}
