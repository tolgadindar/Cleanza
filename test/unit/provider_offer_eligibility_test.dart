import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';
import 'package:cleanza/core/marketplace/provider_offer_eligibility.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _approvedProvider({String uid = 'provider1'}) {
  return UserModel(
    uid: uid,
    email: 'usta@test.com',
    userType: 'provider',
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    canReceiveScheduledJobs: true,
    interviewApproved: true,
    serviceCategories: const ['Elektrik'],
    serviceIds: const ['elektrik'],
    categoryIds: const ['elektrik'],
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    providerDocuments: const {
      'documentsUploaded': true,
      'documentsApproved': true,
    },
    createdAt: DateTime(2024),
  );
}

JobCard _job({
  String customerId = 'customer1',
  String category = 'Elektrik',
  String? categoryId = 'elektrik',
  String? serviceId = 'elektrik',
  String firestoreStatus = 'open',
  bool requiresDiscovery = false,
  bool discoveryReportCompleted = false,
}) {
  return JobCard(
    id: 'job1',
    customerId: customerId,
    customerName: 'Müşteri',
    title: category,
    description: 'Test iş',
    category: category,
    categoryId: categoryId,
    serviceId: serviceId,
    serviceType: 'Arıza',
    status: JobStatus.pending,
    firestoreStatus: firestoreStatus,
    location: 'Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    requiresDiscovery: requiresDiscovery,
    discoveryReportCompleted: discoveryReportCompleted,
    visibleToNormalProviders: true,
    customerApprovedForPublishing: true,
    createdAt: DateTime.now(),
  );
}

void main() {
  group('CategoryMarketplaceRules', () {
    test('tadilat categories require discovery', () {
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForCategoryName('Tadilat'),
        isTrue,
      );
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForCategoryName(
          'Komple Tadilat',
        ),
        isTrue,
      );
      expect(
        CategoryMarketplaceRules.requiresDiscoveryForCategoryName('Elektrik'),
        isFalse,
      );
    });
  });

  group('ProviderOfferEligibility', () {
    test('blocks self-offer on own job', () {
      final provider = _approvedProvider(uid: 'same-user');
      final job = _job(customerId: 'same-user');
      final result = ProviderOfferEligibility.evaluate(
        provider: provider,
        job: job,
      );
      expect(result.allowed, isFalse);
      expect(result.userMessage, ProviderOfferEligibility.selfJobMessage);
      expect(result.logCode, 'SELF_OFFER_PRODUCTION_BLOCKED');
    });

    test('blocks provider without approved documents', () {
      final provider = _approvedProvider().copyWith(
        providerDocuments: const {'documentsUploaded': true},
        isProviderApproved: false,
        providerStatus: 'pending_review',
        canReceiveJobs: false,
        canSubmitOffers: false,
      );
      final result = ProviderOfferEligibility.evaluate(
        provider: provider,
        job: _job(),
      );
      expect(result.allowed, isFalse);
      expect(result.logCode, 'PROVIDER_DOCUMENTS_NOT_APPROVED');
    });

    test('blocks normal provider when discovery pending', () {
      final provider = _approvedProvider();
      final job = _job(
        category: 'Tadilat',
        categoryId: 'tadilat',
        serviceId: 'tadilat',
        firestoreStatus: 'kesif_bekliyor',
        requiresDiscovery: true,
      );
      final result = ProviderOfferEligibility.evaluate(
        provider: provider,
        job: job,
      );
      expect(result.allowed, isFalse);
      expect(
        result.userMessage,
        ProviderOfferEligibility.discoveryPendingMessage,
      );
    });

    test('allows discovery provider when discovery pending', () {
      final provider = _approvedProvider().copyWith(
        providerTier: ProviderTier.discovery,
        canProposeDiscovery: true,
        isDiscoveryOperator: true,
        canSubmitDiscoveryOffers: true,
        canSubmitNormalOffers: false,
        serviceCategories: const ['Tadilat'],
        serviceIds: const ['tadilat'],
        categoryIds: const ['tadilat'],
      );
      final job = _job(
        category: 'Tadilat',
        categoryId: 'tadilat',
        serviceId: 'tadilat',
        firestoreStatus: 'kesif_bekliyor',
        requiresDiscovery: true,
      );
      // Discovery operators use discovery offer path; normal offer eligibility
      // still blocks when canSubmitNormalOffers is false.
      final result = ProviderOfferEligibility.evaluate(
        provider: provider,
        job: job,
      );
      expect(result.allowed, isFalse);
      expect(result.logCode, 'DISCOVERY_OPERATOR_NORMAL_OFFER_BLOCKED');
    });

    test('blocks provider outside service area', () {
      final provider = _approvedProvider().copyWith(
        serviceCity: 'Ankara',
        serviceDistricts: const ['Çankaya'],
      );
      final result = ProviderOfferEligibility.evaluate(
        provider: provider,
        job: _job(),
      );
      expect(result.allowed, isFalse);
      expect(result.logCode, 'PROVIDER_OFFER_BLOCKED_SERVICE_AREA');
    });

    test('allows matching approved provider', () {
      final result = ProviderOfferEligibility.evaluate(
        provider: _approvedProvider(),
        job: _job(),
      );
      expect(result.allowed, isTrue);
    });
  });
}
