import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/orchestration/corporate_current_action.dart';
import 'package:cleanza/core/orchestration/current_action_result.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({required String status, String? acceptedProviderId}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Test',
    description: 'Açıklama yeterince uzun',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: DateTime(2026, 1, 1),
    firestoreStatus: status,
    acceptedProviderId: acceptedProviderId,
    isTestData: true,
    testRunId: 'run-1',
  );
}

void main() {
  group('provider current action', () {
    test('Yola Çık before Ulaştım', () {
      final d = JobLifecycle.providerPrimaryDirective(
        _job(status: JobStatusValue.offerAccepted, acceptedProviderId: 'p1'),
        viewerUid: 'p1',
      );
      expect(d.currentPrimaryActionKey, CurrentActionKeys.travelToJob);
      expect(d.isExecutable, isTrue);
      expect(d.labelTr.toLowerCase(), contains('yola'));
    });

    test('wrong provider blocked', () {
      final d = JobLifecycle.providerPrimaryDirective(
        _job(status: JobStatusValue.offerAccepted, acceptedProviderId: 'p1'),
        viewerUid: 'other',
      );
      expect(d.isExecutable, isFalse);
      expect(d.currentPrimaryActionKey, CurrentActionKeys.blockedUnauthorized);
    });

    test('providerActionButtonLabel delegates to resolver', () {
      final label = JobLifecycle.providerActionButtonLabel(
        JobStatusValue.offerAccepted,
        job: _job(
          status: JobStatusValue.offerAccepted,
          acceptedProviderId: 'p1',
        ),
        viewerUid: 'p1',
      );
      expect(label, isNotNull);
      expect(label!.toLowerCase(), contains('yola'));
    });
  });

  group('corporate current action', () {
    test('create request is executable via canonical key', () {
      final d = CorporateCurrentAction.createRequestDirective(
        actorKey: 'supertest:corporate_requester',
      );
      expect(d.isExecutable, isTrue);
      expect(d.currentPrimaryActionKey, 'corporate_request_create');
      expect(d.labelTr, isNotEmpty);
    });

    test('approver gets Talebi onayla when approval pending', () {
      final d = CorporateCurrentAction.forJob(
        actorKey: 'supertest:corporate_approver',
        role: 'approver',
        job: {
          'jobId': 'job-1',
          'organizationId': 'org-1',
          'status': 'approval_required',
          'approvalStatus': 'pending',
        },
      );
      expect(d.isExecutable, isTrue);
      expect(d.currentPrimaryActionKey, 'corporate_approve');
      expect(d.labelTr, contains('onayla'));
    });

    test('requester waits while approval pending', () {
      final d = CorporateCurrentAction.forJob(
        actorKey: 'supertest:corporate_requester',
        role: 'requester',
        job: {
          'jobId': 'job-1',
          'organizationId': 'org-1',
          'status': 'approval_required',
          'approvalStatus': 'pending',
        },
      );
      expect(d.isExecutable, isFalse);
      expect(d.blockingReasonKey, 'awaiting_approval');
    });
  });
}
