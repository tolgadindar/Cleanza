import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/customer_job_matcher.dart';
import 'package:cleanza/core/marketplace/job_kind.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _job({String status = JobLifecycleStatus.waitingOffers, bool emergency = false}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: emergency ? 'Acil: Elektrik' : 'Elektrik',
    description: 'Açıklama yeterince uzun metin',
    category: 'Elektrik',
    location: 'Alsancak, Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    createdAt: DateTime.now(),
    firestoreStatus: status,
    urgency: emergency ? JobUrgency.hemen : JobUrgency.planli,
  );
}

UserModel _provider() {
  return UserModel(
    uid: 'provider-1',
    email: 'provider@test.com',
    userType: 'provider',
    createdAt: DateTime(2024),
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    city: 'İzmir',
    district: 'Konak',
    serviceCategories: const ['Elektrik'],
  );
}

void main() {
  group('Cancellation policy', () {
    test('customer can cancel normal waiting job', () {
      final job = _job();
      expect(
        JobStatusMapper.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test('customer can cancel emergency waiting job', () {
      final job = _job(emergency: true);
      expect(
        JobStatusMapper.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });

    test('cancelled job disappears from provider active listing', () {
      final provider = _provider();
      final visible = ProviderJobMatcher.filterVisibleJobs(
        provider: provider,
        rawJobs: [_job(), _job(status: JobLifecycleStatus.cancelled)],
      );
      expect(visible.length, 1);
      expect(visible.first.firestoreStatus, JobLifecycleStatus.waitingOffers);
    });

    test('cancelled job remains in customer history', () {
      final cancelled = _job(status: JobLifecycleStatus.cancelled);
      expect(CustomerJobMatcher.isHistoryJob(cancelled), isTrue);
      expect(CustomerJobMatcher.isActiveJob(cancelled), isFalse);
    });

    test('provider on the way cannot be cancelled by customer', () {
      expect(
        JobStatusMapper.canCustomerCancel(_job(status: JobLifecycleStatus.providerOnTheWay)),
        isFalse,
      );
    });
  });
}
