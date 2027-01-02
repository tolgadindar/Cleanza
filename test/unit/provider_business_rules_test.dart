import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/customer_summary.dart';
import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/core/marketplace/provider_permission_resolver.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _approvedProvider() {
  return UserModel(
    uid: 'provider1',
    email: 'usta@test.com',
    userType: 'provider',
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    canReceiveScheduledJobs: true,
    serviceCategories: const ['Elektrik'],
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    createdAt: DateTime(2024),
  );
}

UserModel _discoveryProvider() {
  return _approvedProvider().copyWith(
    providerTier: ProviderTier.discovery,
    canProposeDiscovery: true,
    canDoDiscovery: true,
  );
}

JobCard _job({DateTime? createdAt, String customerId = 'customer1'}) {
  return JobCard(
    id: 'job1',
    customerId: customerId,
    customerName: 'Ayşe Yılmaz',
    title: 'Elektrik arızası',
    description: 'Salondaki priz çalışmıyor.',
    customerNote: 'Akşam 18:00 sonrası uygun.',
    category: 'Elektrik',
    serviceType: 'Arıza',
    status: JobStatus.pending,
    firestoreStatus: 'open',
    location: 'Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    createdAt: createdAt ?? DateTime.now(),
  );
}

void main() {
  group('ProviderJobMatcher listing window', () {
    final now = DateTime(2026, 6, 24, 12);

    test('hides jobs older than 7 days', () {
      final oldJob = _job(createdAt: now.subtract(const Duration(days: 8)));
      final recentJob = _job(createdAt: now.subtract(const Duration(days: 2)));

      final filtered = ProviderJobMatcher.filterRecentOpenJobs(
        [oldJob, recentJob],
        now: now,
      );

      expect(filtered.length, 1);
      expect(filtered.first.id, recentJob.id);
      expect(ProviderJobMatcher.explainHiddenReason(_approvedProvider(), oldJob), 'older_than_7_days');
    });

    test('hides self-created customer jobs from provider feed', () {
      final provider = _approvedProvider().copyWith(uid: 'mixed-user');
      final ownJob = _job(customerId: 'mixed-user');
      expect(
        ProviderJobMatcher.explainHiddenReason(provider, ownJob),
        'own_job',
      );
    });

    test('shows jobs within 7 days', () {
      final recentJob = _job(createdAt: now.subtract(const Duration(days: 6)));
      final filtered = ProviderJobMatcher.filterRecentOpenJobs([recentJob], now: now);
      expect(filtered, isNotEmpty);
    });
  });

  group('ProviderServiceLimits', () {
    test('max service categories is 3', () {
      expect(ProviderServiceLimits.maxServiceCategories, 3);
      expect(ProviderServiceLimits.limitMessage, 'En fazla 3 hizmet alanı seçebilirsiniz.');
    });
  });

  group('ProviderPermissionResolver', () {
    test('normal approved provider cannot propose discovery', () {
      expect(ProviderPermissionResolver.canProposeDiscovery(_approvedProvider()), isFalse);
    });

    test('discovery provider can propose discovery', () {
      expect(ProviderPermissionResolver.canProposeDiscovery(_discoveryProvider()), isTrue);
    });

    test('only the earned tier reads as a badge, and it grants no right', () {
      String label(UserModel user) => ProviderPermissionResolver.readableTierLabel(user);
      final staffSet = _approvedProvider().copyWith(isBadged: true);
      expect(label(staffSet), 'Onaylı Usta · Acil Müdahale Yetkili');
      final earned = _approvedProvider().copyWith(ustaTier: 'cleanza_ustasi');
      expect(label(earned), 'Cleanza Ustası');
      expect(ProviderPermissionResolver.canHandleEmergency(earned), isFalse);
      expect(earned.resolvedProviderRoleKey, _approvedProvider().resolvedProviderRoleKey);
      expect(earned.toMap().containsKey('ustaTier'), isFalse);
    });

    test('emergency provider has emergency permission', () {
      final provider = _approvedProvider().copyWith(
        providerTier: ProviderTier.emergency,
        canHandleEmergency: true,
      );
      expect(ProviderPermissionResolver.canHandleEmergency(provider), isTrue);
      expect(
        ProviderPermissionResolver.readableTierLabel(provider),
        'Onaylı Usta · Acil Müdahale Yetkili',
      );
    });
  });

  group('CustomerSummary', () {
    test('uses job customer data and not provider bio', () {
      final job = _job();
      final providerLikeUser = UserModel(
        uid: job.customerId,
        email: 'mixed@test.com',
        userType: 'provider',
        isProvider: true,
        isCustomer: true,
        roles: const ['customer', 'provider'],
        displayName: 'Ayşe Yılmaz',
        bio: 'Ben elektrik ustasıyım',
        serviceCategories: const ['Elektrik'],
        profession: 'Usta',
        createdAt: DateTime(2024),
      );

      final summary = CustomerSummary.fromJob(job, customerUser: providerLikeUser);

      expect(summary.displayName, 'Ayşe Yılmaz');
      expect(summary.note, 'Akşam 18:00 sonrası uygun.');
      expect(summary.note, isNot(contains('elektrik ustasıyım')));
    });
  });
}
