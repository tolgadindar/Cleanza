import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../marketplace/provider_permission_resolver.dart';
import '../services/pest_control_catalog.dart';
import '../super_test/test_eligibility_resolver.dart';
import 'provider_auth_models.dart';

/// Builds [ProviderAuthContext] from legacy [UserModel] (+ optional overlays).
class ProviderAuthContextFactory {
  ProviderAuthContextFactory._();

  static List<String> _list(List<String>? raw) =>
      raw == null ? const [] : List<String>.from(raw);

  static PestControlVerification? _pestFromUser(UserModel user) {
    final raw = user.providerVerification;
    if (raw == null || raw.isEmpty) return null;
    final hasPermit =
        UserModel.parseBool(raw['hasApplicationPermit']) == true ||
        UserModel.parseBool(raw['applicationPermit']) == true;
    if (!hasPermit && raw['approvedDocumentIds'] == null) return null;

    DateTime? expiry;
    final expiryRaw = raw['permitExpiryDate'];
    if (expiryRaw is DateTime) {
      expiry = expiryRaw;
    } else if (expiryRaw is String && expiryRaw.trim().isNotEmpty) {
      expiry = DateTime.tryParse(expiryRaw);
    }

    List<String> stringList(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    final approved = stringList(raw['approvedDocumentIds']);
    return PestControlVerification(
      providerId: user.uid,
      hasApplicationPermit: hasPermit,
      permitExpiryDate: expiry,
      responsibleManager: raw['responsibleManager']?.toString(),
      applicatorIdentity: raw['applicatorIdentity']?.toString(),
      productAuthorizationRecords: stringList(
        raw['productAuthorizationRecords'],
      ),
      permittedServiceScope: stringList(raw['permittedServiceScope']),
      approvedDocumentIds: approved.isNotEmpty
          ? approved
          : PestControlCatalog.requiredDocuments
                .where(
                  (id) =>
                      UserModel.parseBool(user.providerDocuments?[id]) == true,
                )
                .toList(),
    );
  }

  static List<String> _specialistIds(UserModel user) {
    final fromVerification =
        user.providerVerification?['specialistCapabilityIds'];
    if (fromVerification is List) {
      return fromVerification
          .map((e) => e.toString())
          .where((e) => e.isNotEmpty)
          .toList();
    }
    final roles = user.roles ?? const <String>[];
    return roles
        .where((r) => r.contains('periodic') || r.contains('specialist'))
        .toList();
  }

  static ProviderAuthContext fromUser(
    UserModel user, {
    List<ProviderCapabilitySnapshot> capabilities = const [],
    List<ProviderBadgeSnapshot> badges = const [],
    List<TeamMembershipSnapshot> teamMemberships = const [],
    List<ProviderReservationSnapshot> reservations = const [],
    List<DateTimeRangeSnapshot> unavailableRanges = const [],
    List<String> discoveryConflictUserIds = const [],
    List<String>? emergencyServiceIds,
    bool isFinancialTeamBeneficiaryOfDiscovery = false,
    PestControlVerification? pestControlVerification,
    /// The usta has opened the province of the job while travelling.
    bool ignoreServiceArea = false,
  }) {
    final serviceIds = _list(user.serviceIds);
    // Legacy profiles often store trades only on serviceCategories.
    final categoryIds = <String>{
      ..._list(user.categoryIds),
      ..._list(user.serviceCategories),
    }.toList(growable: false);
    final derivedBadges = badges.isNotEmpty
        ? badges
        : (ProviderPermissionResolver.isBadged(user)
              ? [
                  for (final c in categoryIds)
                    ProviderBadgeSnapshot(
                      badgeId: 'legacy_${user.uid}_$c',
                      categoryId: c,
                      status: 'active',
                    ),
                ]
              : const <ProviderBadgeSnapshot>[]);

    final derivedCaps = capabilities.isNotEmpty
        ? capabilities
        : _legacyCapabilities(
            user,
            serviceIds: serviceIds,
            categoryIds: categoryIds,
          );

    final resolvedCity =
        (user.serviceCity != null && user.serviceCity!.trim().isNotEmpty)
        ? user.serviceCity
        : user.city;

    return ProviderAuthContext(
      userId: user.uid,
      accountActive: user.resolvedIsActive,
      accountApproved: user.isApprovedProvider,
      accountSuspended: user.providerStatus == 'suspended',
      documentsApproved: user.documentsApproved,
      interviewApproved: user.interviewApprovedResolved,
      lockedByActiveJob: UserModel.parseBool(user.isLockedByActiveJob) == true,
      activeJobId: user.activeJobId,
      serviceIds: serviceIds,
      categoryIds: categoryIds,
      city: ignoreServiceArea ? null : resolvedCity,
      districts: ignoreServiceArea
          ? const []
          : (user.serviceDistricts ?? const <String>[]).isNotEmpty
          ? user.serviceDistricts!
          : (user.district != null && user.district!.isNotEmpty
                ? [user.district!]
                : const []),
      isDiscoveryOperator: user.isDiscoveryOperatorRole,
      hasEmergencyPermission: ProviderPermissionResolver.canHandleEmergency(
        user,
      ),
      emergencyServiceIds:
          emergencyServiceIds ??
          (ProviderPermissionResolver.canHandleEmergency(user)
              ? serviceIds
              : const []),
      badges: derivedBadges,
      capabilities: derivedCaps,
      teamMemberships: teamMemberships,
      reservations: reservations,
      unavailableRanges: unavailableRanges,
      discoveryConflictUserIds: discoveryConflictUserIds,
      isFinancialTeamBeneficiaryOfDiscovery:
          isFinancialTeamBeneficiaryOfDiscovery,
      pestControlVerification: pestControlVerification ?? _pestFromUser(user),
      specialistCapabilityIds: _specialistIds(user),
      allowGlobalTestCoverage: TestEligibilityResolver.hasGlobalLocationFreedom(
        user: user,
      ),
    );
  }

  static List<ProviderCapabilitySnapshot> _legacyCapabilities(
    UserModel user, {
    required List<String> serviceIds,
    required List<String> categoryIds,
  }) {
    final out = <ProviderCapabilitySnapshot>[];
    if (serviceIds.isEmpty && categoryIds.isEmpty) {
      return out;
    }
    if (serviceIds.isNotEmpty) {
      for (final s in serviceIds) {
        final cat = categoryIds.isNotEmpty ? categoryIds.first : s;
        out.add(
          ProviderCapabilitySnapshot(
            capabilityId: '${user.uid}_${cat}_$s',
            categoryId: cat,
            serviceId: s,
            status: CapabilityStatus.approved,
            level: ProviderPermissionResolver.isBadged(user)
                ? CapabilityLevel.advanced
                : CapabilityLevel.standard,
            emergencyEligible: ProviderPermissionResolver.canHandleEmergency(
              user,
            ),
            discoveryAssessmentEligible: user.isDiscoveryOperatorRole,
          ),
        );
      }
    } else {
      for (final c in categoryIds) {
        out.add(
          ProviderCapabilitySnapshot(
            capabilityId: '${user.uid}_$c',
            categoryId: c,
            status: CapabilityStatus.approved,
            level: CapabilityLevel.standard,
          ),
        );
      }
    }
    return out;
  }

  static ProviderAuthorizationRequest requestFromJob({
    required UserModel provider,
    required JobCard job,
    ProviderRoleType role = ProviderRoleType.approvedProvider,
    bool dependenciesSatisfied = true,
  }) {
    final status = job.firestoreStatus.toLowerCase();
    final isDiscovery =
        job.requiresDiscovery ||
        status.contains('discovery') ||
        status.contains('kesif');
    final isEmergency =
        job.urgency == JobUrgency.hemen ||
        status.contains('emergency') ||
        status.contains('acil');
    final risk = job.riskTags.isNotEmpty ? 'high' : 'standard';
    final teamOnly =
        job.visibleToNormalProviders == false &&
        job.customerExecutionModel == 'team';

    return ProviderAuthorizationRequest(
      userId: provider.uid,
      requestedRole: isEmergency
          ? ProviderRoleType.emergencyProvider
          : (isDiscovery ? ProviderRoleType.discoveryOperator : role),
      projectId: job.parentDiscoveryJobId ?? job.id,
      workPackageId: job.id,
      categoryId: job.categoryId ?? job.category,
      serviceId: job.serviceId ?? job.serviceName,
      riskLevel: risk,
      city: job.city,
      district: job.district,
      urgency: job.urgency.name,
      discoveryOperatorId:
          job.assignedDiscoveryOperatorId ?? job.selectedDiscoveryOperatorId,
      isEmergency: isEmergency,
      isDiscovery: isDiscovery,
      visibleToNormalProviders: job.visibleToNormalProviders,
      visibleToTeams: teamOnly || job.customerExecutionModel == 'team',
      dependenciesSatisfied: dependenciesSatisfied,
      customerApprovedForPublishing:
          job.customerApprovedForPublishing || !job.isProjectChild,
      isTestData: UserModel.parseBool(job.isTestData) == true,
    );
  }
}
