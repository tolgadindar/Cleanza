import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../marketplace/service_coverage_service.dart';
import 'super_test_constants.dart';
import 'super_test_persona.dart';
import 'super_test_persona_service.dart';

/// Central Super Test eligibility — production restrictions stay intact.
///
/// Widgets must not scatter `isTestAccount` checks; call this resolver.
class TestEligibilityResolver {
  TestEligibilityResolver._();

  /// Full isolation for writes / self-offer (requires active run).
  static bool isIsolatedSuperTestActor({
    required UserModel? user,
    String? activeRunId,
  }) {
    if (!_isSuperTestIdentity(user)) return false;
    final run =
        (activeRunId ??
                SuperTestSession.activeSuperTestRunId ??
                user!.activeSuperTestRunId)
            ?.trim();
    return run != null && run.isNotEmpty;
  }

  /// Identity-only Super Test recognition (location/category freedom).
  static bool _isSuperTestIdentity(UserModel? user) {
    if (user == null) return false;
    if (!SuperTestConstants.isTestRuntime()) return false;
    if (UserModel.parseBool(user.isTestAccount) != true) return false;
    if (UserModel.parseBool(user.isSuperTestAccount) != true &&
        !SuperTestConstants.isSuperTestEmail(user.email)) {
      return false;
    }
    return true;
  }

  /// All 81 provinces / districts / neighborhoods for Super Test only.
  static bool hasGlobalLocationFreedom({required UserModel? user}) {
    return _isSuperTestIdentity(user);
  }

  /// Every canonical category/subservice for Super Test only.
  static bool hasGlobalCategoryFreedom({required UserModel? user}) {
    return _isSuperTestIdentity(user);
  }

  static bool isIsolatedTestRecord({
    required bool? isTestData,
    required String? testRunId,
    String? activeRunId,
  }) {
    if (UserModel.parseBool(isTestData) != true) return false;
    final run = testRunId?.trim();
    if (run == null || run.isEmpty) return false;
    final active = (activeRunId ?? SuperTestSession.activeSuperTestRunId)
        ?.trim();
    if (active == null || active.isEmpty) return false;
    return active == run;
  }

  static bool isIsolatedTestJob(JobCard job, {String? activeRunId}) {
    return isIsolatedTestRecord(
      isTestData: job.isTestData,
      testRunId: job.testRunId,
      activeRunId: activeRunId,
    );
  }

  /// Customer home: do not block with “Bölgede usta yok” inside Super Test.
  static ServiceAvailabilityResult? customerAvailabilityOverride({
    required UserModel? user,
    required bool requiresDiscovery,
  }) {
    if (!hasGlobalLocationFreedom(user: user) ||
        !hasGlobalCategoryFreedom(user: user)) {
      return null;
    }
    return ServiceAvailabilityResult(
      available: true,
      reasonCode: ServiceAvailabilityReasonCode.available,
      matchedProviderCount: 1,
      matchedDiscoveryProviderCount: requiresDiscovery ? 1 : 0,
      requiresDiscovery: requiresDiscovery,
      message: 'Süper Test — tüm lokasyonlar ve kategoriler açık',
    );
  }

  static bool providerCoversAnyLocation({required UserModel? provider}) {
    return hasGlobalLocationFreedom(user: provider);
  }

  static bool providerServesAnyCategory({required UserModel? provider}) {
    return hasGlobalCategoryFreedom(user: provider);
  }

  /// Same-UID self-offer: requester and provider actor keys must differ.
  static bool canSelfOffer({
    required UserModel? user,
    required JobCard job,
    required SuperTestPersona? activePersona,
    String? requesterActorKey,
    String? offeredByActorKey,
  }) {
    if (!isIsolatedSuperTestActor(user: user)) return false;
    if (UserModel.parseBool(user!.isSuperTestAccount) != true &&
        !SuperTestConstants.isSuperTestEmail(user.email)) {
      return false;
    }
    if (!isIsolatedTestJob(job)) return false;
    if (job.customerId != user.uid) return false;

    final persona =
        activePersona ??
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(user.activeTestPersona);
    if (persona == null) return false;
    if (!persona.isProviderWorkspace &&
        persona != SuperTestPersona.discoveryOperator &&
        !persona.isTeamWorkspace) {
      return false;
    }

    final reqKey =
        (requesterActorKey ??
                job.requesterActorKey ??
                job.customerActorKey ??
                SuperTestConstants.actorCustomer)
            .trim();
    final offerKey = (offeredByActorKey ?? persona.actorKey).trim();
    if (!SuperTestConstants.isRequesterActorKey(reqKey)) return false;
    if (!SuperTestConstants.isProviderSideActorKey(offerKey)) return false;
    if (reqKey == offerKey) return false;
    return true;
  }

  /// Production users never get Super Test freedom.
  static bool productionRestrictionsApply(UserModel? user) {
    return !_isSuperTestIdentity(user);
  }

  static Map<String, dynamic> actorStamp({
    required SuperTestPersona persona,
    String? createdByActorKey,
    String? requesterActorKey,
    String? offeredByActorKey,
    String? acceptedByActorKey,
    String? assignedActorKey,
  }) {
    return {
      'testActorKey': persona.actorKey,
      'testActorPersona': persona.storageValue,
      if (createdByActorKey != null) 'createdByActorKey': createdByActorKey,
      if (requesterActorKey != null) 'requesterActorKey': requesterActorKey,
      if (offeredByActorKey != null) 'offeredByActorKey': offeredByActorKey,
      if (acceptedByActorKey != null) 'acceptedByActorKey': acceptedByActorKey,
      if (assignedActorKey != null) 'assignedActorKey': assignedActorKey,
      'isTestData': true,
    };
  }
}
