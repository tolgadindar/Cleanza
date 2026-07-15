import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:cleanza/core/conduct/contextual_conduct_warning_banner.dart';
import 'package:cleanza/core/conduct/contextual_warning_catalog.dart';
import 'package:cleanza/core/conduct/conduct_policy_service.dart';
import 'package:cleanza/screens/legal/prohibited_conduct_policy_screen.dart';
import 'package:cleanza/screens/legal/public_legal_documents_screen.dart';

void main() {
  testWidgets('contextual warning banner shows bullets', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: ContextualConductWarningBanner(
            placement: ConductWarningPlacement.offerSubmission,
          ),
        ),
      ),
    );
    expect(find.text('Teklif kuralları'), findsOneWidget);
    expect(find.textContaining('Platform dışı'), findsOneWidget);
    expect(find.text('Yasaklı Davranış ve Yaptırımlar'), findsOneWidget);
  });

  testWidgets('policy screen shows appeal and hides thresholds', (
    tester,
  ) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(
          home: ProhibitedConductPolicyScreen(initialRoleHint: 'customer'),
        ),
      ),
    );
    await tester.pump();
    expect(find.text('Yasaklı Davranış ve Yaptırımlar'), findsWidgets);
    expect(find.text('İlkeler'), findsOneWidget);
    expect(find.textContaining('anti_fraud'), findsNothing);
    expect(find.textContaining('detection_signal'), findsNothing);

    final view = ConductPolicyService.disclosureForRole('customer');
    expect(view.showsHiddenConstitution, isFalse);
    expect(view.showsInternalThresholds, isFalse);
    expect(view.appealProcessTr, isNotEmpty);
    expect(view.attorneyReviewBanner, contains('hukukçu'));
  });

  testWidgets('public list includes prohibited conduct + sanctions', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: PublicLegalDocumentsScreen()),
    );
    expect(find.text('Yasaklı Davranış Politikası'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Yaptırım Politikası'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Yaptırım Politikası'), findsOneWidget);
  });

  testWidgets('chat and payment placements have copy', (tester) async {
    for (final placement in [
      ConductWarningPlacement.chatMessages,
      ConductWarningPlacement.payment,
      ConductWarningPlacement.addressReveal,
      ConductWarningPlacement.teamLeaderReview,
      ConductWarningPlacement.corporateApproval,
    ]) {
      final warning = ContextualWarningCatalog.forPlacement(placement)!;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ContextualConductWarningBanner(placement: placement),
            ),
          ),
        ),
      );
      expect(find.text(warning.titleTr), findsOneWidget);
      expect(find.text(warning.bulletsTr.first), findsOneWidget);
    }
  });
}
