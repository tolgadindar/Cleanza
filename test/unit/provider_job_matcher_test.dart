import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _approvedElektrikKonakProvider() {
  return UserModel(
    uid: 'provider1',
    email: 'usta@test.com',
    userType: 'provider',
    roles: const ['provider'],
    isProvider: true,
    isCustomer: false,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    canBid: true,
    canReceiveScheduledJobs: true,
    serviceCategories: const ['Elektrik'],
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    createdAt: DateTime(2024),
  );
}

JobCard _elektrikKonakJob({String status = 'open'}) {
  return JobCard(
    id: 'job1',
    customerId: 'customer1',
    title: 'Elektrik arızası',
    description: 'Test',
    category: 'Elektrik',
    serviceType: 'Arıza',
    status: JobStatus.pending,
    firestoreStatus: status,
    jobType: JobType.onarim,
    urgency: JobUrgency.planli,
    location: 'Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    createdAt: DateTime.now(),
  );
}

void main() {
  group('ProviderJobMatcher', () {
    test('approved elektrik provider in Konak sees Elektrik/Konak open job', () {
      final provider = _approvedElektrikKonakProvider();
      final job = _elektrikKonakJob();

      expect(ProviderJobMatcher.canProviderSeeJob(provider, job), isTrue);
      expect(ProviderJobMatcher.explainHiddenReason(provider, job), isNull);
    });

    test('approved elektrik provider does not see Su Tesisatı job', () {
      final provider = _approvedElektrikKonakProvider();
      final job = _elektrikKonakJob().copyWith(category: 'Su Tesisatı');

      expect(ProviderJobMatcher.canProviderSeeJob(provider, job), isFalse);
      expect(
        ProviderJobMatcher.explainHiddenReason(provider, job),
        contains('category mismatch'),
      );
    });

    test('pending provider sees no jobs', () {
      final provider = _approvedElektrikKonakProvider().copyWith(
        providerStatus: 'pending_review',
        isProviderApproved: false,
        canReceiveJobs: false,
        canSubmitOffers: false,
      );
      final job = _elektrikKonakJob();

      expect(ProviderJobMatcher.canProviderSeeJob(provider, job), isFalse);
      expect(
        ProviderJobMatcher.explainHiddenReason(provider, job),
        contains('provider not approved'),
      );
    });

    test('provider with missing service area gets clear reason', () {
      final provider = UserModel(
        uid: 'no-area',
        email: 'noarea@test.com',
        userType: 'provider',
        isProvider: true,
        providerStatus: 'approved',
        isProviderApproved: true,
        canReceiveJobs: true,
        canSubmitOffers: true,
        canReceiveScheduledJobs: true,
        serviceCategories: const ['Elektrik'],
        createdAt: DateTime(2024),
      );
      final job = _elektrikKonakJob();

      expect(ProviderJobMatcher.hasServiceAreaConfigured(provider), isFalse);
      expect(
        ProviderJobMatcher.explainHiddenReason(provider, job),
        contains('service area missing'),
      );
    });

    test('open statuses are accepted', () {
      final provider = _approvedElektrikKonakProvider();
      for (final status in [
        'open',
        'pending',
        'waiting_offers',
        'pending_offers',
        'published',
      ]) {
        final job = _elektrikKonakJob(status: status);
        expect(
          ProviderJobMatcher.canProviderSeeJob(provider, job),
          isTrue,
          reason: 'status=$status should be visible',
        );
      }
    });

    test('legacy categories and city/district fields are supported', () {
      final provider = UserModel(
        uid: 'provider-legacy',
        email: 'legacy@test.com',
        userType: 'provider',
        isProvider: true,
        providerStatus: 'approved',
        isProviderApproved: true,
        canReceiveJobs: true,
        canSubmitOffers: true,
        canReceiveScheduledJobs: true,
        legacyCategories: const ['Elektrik'],
        city: 'İzmir',
        district: 'Konak',
        createdAt: DateTime(2024),
      );
      final job = _elektrikKonakJob();

      expect(ProviderJobMatcher.canProviderSeeJob(provider, job), isTrue);
    });
  });
}
