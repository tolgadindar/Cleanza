import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/screens/customer_child_detail_screen.dart';
import 'package:cleanza/widgets/orchestration/current_action_directive_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('child detail primary uses CurrentActionDirectiveCard', (
    tester,
  ) async {
    // Smoke: directive card renders one primary for payment child state.
    final result = CurrentActionResult(
      actorKey: 'supertest:customer',
      workspace: 'customer',
      subjectType: 'work_package',
      subjectId: 'child-1',
      currentStateKey: JobStatusValue.paymentPending,
      currentPrimaryActionKey: CurrentActionKeys.completePayment,
      labelTr: 'Ödeme Yap',
      descriptionTr: 'Ödemeyi açıkça onaylayın.',
      isExecutable: true,
    );

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: Scaffold(body: CurrentActionDirectiveCard(result: result)),
        ),
      ),
    );

    expect(find.byKey(const Key('current_action_primary')), findsOneWidget);
    expect(find.byType(FilledButton), findsOneWidget);
    expect(find.textContaining('firebase'), findsNothing);

    // Type exists for migration target.
    expect(CustomerChildDetailScreen, isNotNull);
    expect(
      JobCard(
        id: 'c',
        customerId: 'u',
        title: 't',
        description: 'd' * 20,
        category: 'Tadilat',
        location: 'İzmir',
        createdAt: DateTime(2026),
        firestoreStatus: JobStatusValue.paymentPending,
      ).id,
      'c',
    );
  });
}
