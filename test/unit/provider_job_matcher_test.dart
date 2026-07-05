import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _openJob({String status = 'waiting_offers'}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Elektrik',
    description: 'Açıklama yeterince uzun metin',
    category: 'Elektrik',
    location: 'Alsancak, Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    createdAt: DateTime.now(),
    firestoreStatus: status,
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
  group('ProviderJobMatcher', () {
    test('provider listing hides cancelled jobs', () {
      final provider = _provider();
      final jobs = [
        _openJob(),
        _openJob(status: JobLifecycleStatus.cancelled),
      ];

      final visible = ProviderJobMatcher.filterVisibleJobs(
        provider: provider,
        rawJobs: jobs,
      );

      expect(visible.length, 1);
      expect(visible.first.firestoreStatus, JobLifecycleStatus.waitingOffers);
    });

    test('isVisibleInActiveProviderListings excludes cancelled jobs', () {
      expect(
        JobStatusMapper.isVisibleInActiveProviderListings(
          _openJob(status: JobLifecycleStatus.cancelled),
        ),
        isFalse,
      );
      expect(
        JobStatusMapper.isVisibleInActiveProviderListings(_openJob()),
        isTrue,
      );
    });
  });
}
