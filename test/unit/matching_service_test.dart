import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/services/matching_service.dart';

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
    canBid: true,
    canReceiveScheduledJobs: true,
    serviceCategories: const ['Elektrik'],
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    createdAt: DateTime(2024),
  );
}

JobCard _elektrikKonakJob({JobType jobType = JobType.onarim}) {
  return JobCard(
    id: 'job1',
    customerId: 'customer1',
    title: 'Elektrik arızası',
    description: 'Test',
    category: 'Elektrik',
    status: JobStatus.pending,
    jobType: jobType,
    urgency: JobUrgency.planli,
    location: 'Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    createdAt: DateTime.now(),
  );
}

void main() {
  const matchingService = MatchingService();

  group('MatchingService marketplace eligibility', () {
    test('approved Elektrik/Konak provider matches Elektrik/Konak pending job', () {
      final provider = _approvedElektrikKonakProvider();
      final job = _elektrikKonakJob();

      expect(matchingService.canProviderMatchJob(provider, job), isTrue);
      expect(matchingService.explainProviderJobMismatch(provider, job), isNull);
    });

    test('provider outside category does not match', () {
      final provider = _approvedElektrikKonakProvider().copyWith(
        serviceCategories: const ['Su Tesisatı'],
      );
      final job = _elektrikKonakJob();

      expect(matchingService.canProviderMatchJob(provider, job), isFalse);
      expect(
        matchingService.explainProviderJobMismatch(provider, job),
        anyOf('capability_not_approved', 'wrong_category'),
      );
    });

    test('provider outside district does not match', () {
      final provider = _approvedElektrikKonakProvider().copyWith(
        serviceDistricts: const ['Bornova'],
      );
      final job = _elektrikKonakJob();

      expect(matchingService.canProviderMatchJob(provider, job), isFalse);
      expect(
        matchingService.explainProviderJobMismatch(provider, job),
        anyOf('outside_service_area', 'wrong_district'),
      );
    });

    test('JobType.ariza alone is not treated as emergency for scheduled permissions', () {
      final provider = _approvedElektrikKonakProvider();
      final job = _elektrikKonakJob(jobType: JobType.ariza);

      expect(matchingService.isEmergencyJob(job), isFalse);
      expect(matchingService.canProviderMatchJob(provider, job), isTrue);
    });

    test('urgent priority job requires emergency permission', () {
      final provider = _approvedElektrikKonakProvider();
      final job = _elektrikKonakJob().copyWith(priority: JobPriority.urgent);

      expect(matchingService.isEmergencyJob(job), isTrue);
      expect(matchingService.canProviderMatchJob(provider, job), isFalse);
    });

    test('category match is case-insensitive', () {
      final provider = _approvedElektrikKonakProvider().copyWith(
        serviceCategories: const ['elektrik'],
      );
      final job = _elektrikKonakJob();

      expect(matchingService.canProviderMatchJob(provider, job), isTrue);
    });
  });
}
