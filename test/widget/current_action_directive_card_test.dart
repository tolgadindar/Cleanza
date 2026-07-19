import 'package:cleanza/core/orchestration/current_action_resolver.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/widgets/orchestration/current_action_directive_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('exactly one primary button when executable', (tester) async {
    final result = CurrentActionResolver.resolve(
      const CurrentActionResolveContext(
        actorKey: 'supertest:customer',
        workspace: 'customer',
        canonicalStateKey: 'payment_pending',
        subjectType: 'job',
        subjectId: 'j1',
      ),
    );
    // Force payment via fromCanonical by using resolve with job-less state —
    // use an explicit result for UI.
    final pay = CurrentActionResult(
      actorKey: 'supertest:customer',
      workspace: 'customer',
      subjectType: 'job',
      currentStateKey: 'payment_pending',
      currentPrimaryActionKey: CurrentActionKeys.completePayment,
      labelTr: 'Ödeme Yap',
      descriptionTr: 'Ödemeyi açıkça onaylayın.',
      isExecutable: true,
      paymentPrerequisite: PrerequisiteStatus.missing,
    );

    var taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CurrentActionDirectiveCard(
            result: pay,
            onPrimaryAction: () => taps++,
          ),
        ),
      ),
    );

    expect(find.byKey(const Key('current_action_primary')), findsOneWidget);
    expect(find.byType(FilledButton), findsOneWidget);
    await tester.tap(find.byKey(const Key('current_action_primary')));
    expect(taps, 1);
    expect(find.textContaining('secret'), findsNothing);
    expect(result.labelTr, isNotEmpty);
  });

  testWidgets('waiting shows no primary button', (tester) async {
    final wait = CurrentActionResult(
      actorKey: 'supertest:customer',
      workspace: 'customer',
      subjectType: 'job',
      currentStateKey: 'waiting_offers',
      currentPrimaryActionKey: CurrentActionKeys.waitForOffers,
      labelTr: 'Teklif bekleniyor',
      descriptionTr: 'Sağlayıcılardan teklif bekleniyor.',
      isExecutable: false,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CurrentActionDirectiveCard(result: wait)),
      ),
    );

    expect(find.byKey(const Key('current_action_primary')), findsNothing);
    expect(find.text('Teklif bekleniyor'), findsOneWidget);
  });

  testWidgets('blocked reason shown safely without ids', (tester) async {
    final blocked = CurrentActionResolver.resolve(
      const CurrentActionResolveContext(
        actorKey: 'supertest:customer',
        workspace: 'customer',
        conflictDetected: true,
        authenticatedUid: 'uid-should-not-show',
        subjectId: 'job-should-not-show',
        testRunId: 'run-should-not-show',
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CurrentActionDirectiveCard(result: blocked)),
      ),
    );

    expect(find.textContaining('uid-should-not-show'), findsNothing);
    expect(find.textContaining('job-should-not-show'), findsNothing);
    expect(find.textContaining('run-should-not-show'), findsNothing);
    expect(find.textContaining('tutarsızlık'), findsOneWidget);
  });

  testWidgets('maps utilities only when address authorized', (tester) async {
    final locked = CurrentActionResult(
      actorKey: 'supertest:provider',
      workspace: 'provider',
      subjectType: 'job',
      currentStateKey: 'waiting_offers',
      currentPrimaryActionKey: CurrentActionKeys.offerSubmit,
      labelTr: 'Teklif gönder',
      descriptionTr: 'Teklif',
      isExecutable: true,
      addressAccess: AddressAccessClassification.localityOnly,
      secondaryUtilityIds: const [
        CurrentActionKeys.secondaryDetail,
        CurrentActionKeys.secondaryMapsGoogle,
      ],
    );
    final open = CurrentActionResult(
      actorKey: 'supertest:provider',
      workspace: 'provider',
      subjectType: 'job',
      currentStateKey: 'offer_accepted',
      currentPrimaryActionKey: CurrentActionKeys.travelToJob,
      labelTr: 'Yola Çık',
      descriptionTr: 'Yola çıkın',
      isExecutable: true,
      addressAccess: AddressAccessClassification.fullAuthorized,
      secondaryUtilityIds: const [
        CurrentActionKeys.secondaryDetail,
        CurrentActionKeys.secondaryMapsGoogle,
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CurrentActionDirectiveCard(result: locked)),
      ),
    );
    expect(find.text('Google Haritalar'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CurrentActionDirectiveCard(result: open)),
      ),
    );
    expect(find.text('Google Haritalar'), findsOneWidget);
  });
}
