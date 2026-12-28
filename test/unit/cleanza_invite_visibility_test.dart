import 'package:cleanza/core/marketplace/job_visibility_service.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/core/marketplace/provider_offer_eligibility.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/crm/widgets/crm_cleanza_invite.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// "Cleanza Halletsin": a managed job is never visible to ustas. The single
/// exception is the usta staff invited to Cleanza's own booking.
JobCard _job({
  bool managed = true,
  bool operational = true,
  String? invited,
  bool visibleToNormal = false,
  String status = 'open',
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'cleanza-account',
    title: 'Elektrik',
    description: 'Açıklama yeterince uzun metin',
    category: 'Elektrik',
    location: 'Alsancak, Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    createdAt: DateTime.now(),
    firestoreStatus: status,
    cleanzaManaged: managed,
    cleanzaOperationalJob: operational,
    invitedProviderId: invited,
    visibleToNormalProviders: visibleToNormal,
  );
}

UserModel _provider(String uid, {bool approved = true}) {
  return UserModel(
    uid: uid,
    email: '$uid@test.com',
    userType: 'provider',
    createdAt: DateTime(2024),
    isProvider: true,
    providerStatus: approved ? 'approved' : 'pending_review',
    isProviderApproved: approved,
    canReceiveJobs: approved,
    canSubmitOffers: approved,
    city: 'İzmir',
    district: 'Konak',
    serviceCategories: const ['Elektrik'],
  );
}

void main() {
  final invitee = _provider('usta-1');
  final other = _provider('usta-2');

  group('managed job visibility', () {
    test('is closed to every usta until one is invited', () {
      // Even if some other flow re-opened visibleToNormalProviders.
      for (final visibleToNormal in [false, true]) {
        final job = _job(visibleToNormal: visibleToNormal);
        expect(
          JobVisibilityService.explainProviderRejection(invitee, job),
          'cleanza_managed',
        );
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: invitee,
          rawJobs: [job],
        );
        expect(feed.jobs, isEmpty);
      }
    });

    test('lets only the invited usta see and bid', () {
      final job = _job(invited: 'usta-1');

      expect(JobVisibilityService.canProviderSeeJob(invitee, job), isTrue);
      expect(JobVisibilityService.canProviderOffer(invitee, job), isTrue);
      expect(
        ProviderOfferEligibility.evaluate(provider: invitee, job: job).allowed,
        isTrue,
      );

      expect(JobVisibilityService.canProviderSeeJob(other, job), isFalse);
      expect(JobVisibilityService.canProviderOffer(other, job), isFalse);
      expect(
        ProviderJobMatcher.filterBrowsableJobs(
          provider: other,
          rawJobs: [job],
        ).jobs,
        isEmpty,
      );
    });

    test('keeps the other gates for the invitee', () {
      final job = _job(invited: 'usta-1', status: 'completed');
      expect(JobVisibilityService.canProviderOffer(invitee, job), isFalse);
    });

    test('is never previewed to an unapproved usta', () {
      final pending = _provider('usta-3', approved: false);
      final preview = ProviderJobMatcher.previewJobsForPendingProvider(
        provider: pending,
        rawJobs: [_job(visibleToNormal: true)],
      );
      expect(preview, isEmpty);
    });

    test('model reads the invite fields and copies keep them', () {
      final job = JobCard.fromMap({
        'id': 'job-1',
        'customerId': 'cleanza-account',
        'cleanzaManaged': true,
        'cleanzaOperationalJob': true,
        'invitedProviderId': 'usta-1',
      });
      final copy = job.copyWith(location: 'x');
      expect(copy.cleanzaOperationalJob, isTrue);
      expect(copy.invitedProviderId, 'usta-1');
    });
  });

  test('provider feed merge keeps a managed doc only for its invitee', () async {
    final db = FakeFirebaseFirestore();
    await db.collection('jobs').doc('managed').set({
      'cleanzaManaged': true,
      'invitedProviderId': 'usta-1',
      'createdAt': Timestamp.fromMillisecondsSinceEpoch(1000),
    });
    final docs = (await db.collection('jobs').get()).docs;
    int count(String? viewerUid) => FirestoreService.mergeOpenJobDocs(
      docs,
      includeCleanzaManaged: false,
      viewerUid: viewerUid,
    ).length;

    expect(count('usta-1'), 1);
    expect(count('usta-2'), 0);
    expect(count(null), 0);
  });

  group('CRM invite action', () {
    test("is offered only on Cleanza's own open, unassigned bookings", () {
      expect(canInviteProviderToJob(_job()), isTrue);
      expect(
        canInviteProviderToJob(_job(status: 'discovery_request_open')),
        isTrue,
      );
      expect(canInviteProviderToJob(_job(operational: false)), isFalse);
      expect(canInviteProviderToJob(_job(managed: false)), isFalse);
      expect(canInviteProviderToJob(_job(status: 'payment_pending')), isFalse);
      expect(
        canInviteProviderToJob(_job().copyWith(providerId: 'usta-9')),
        isFalse,
      );
    });

    test('warns when the usta app would still hide the job', () {
      expect(inviteVisibilityWarning(invitee, _job()), isNull);
      expect(
        inviteVisibilityWarning(
          _provider('usta-3', approved: false),
          _job(),
        ),
        isNotNull,
      );
    });

    testWidgets('dialog returns the picked usta', (tester) async {
      List<String>? picked;
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                picked = await showDialog<List<String>>(
                  context: context,
                  builder: (_) => CrmInviteProviderDialog(
                    job: _job(),
                    candidates: [
                      CrmInviteCandidate(provider: invitee, name: 'Ali Usta'),
                      CrmInviteCandidate(provider: other, name: 'Veli Usta'),
                    ],
                  ),
                );
              },
              child: const Text('aç'),
            ),
          ),
        ),
      );
      await tester.tap(find.text('aç'));
      await tester.pumpAndSettle();

      // Nothing can be sent before a usta is chosen.
      expect(
        tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
        isNull,
      );
      await tester.tap(find.text('Ali Usta'));
      await tester.pump();
      await tester.tap(find.text('Veli Usta'));
      await tester.pump();
      await tester.tap(find.text('Davet Et'));
      await tester.pumpAndSettle();

      expect(picked, ['usta-2']);
    });
  });
}
