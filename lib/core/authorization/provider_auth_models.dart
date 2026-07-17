import '../services/pest_control_catalog.dart';

/// Canonical provider authorization reason codes (server + client).
class ProviderAuthReason {
  ProviderAuthReason._();

  static const roleNotApproved = 'ROLE_NOT_APPROVED';
  static const capabilityNotApproved = 'CAPABILITY_NOT_APPROVED';
  static const serviceNotApproved = 'SERVICE_NOT_APPROVED';
  static const riskLevelTooHigh = 'RISK_LEVEL_TOO_HIGH';
  static const documentExpired = 'DOCUMENT_EXPIRED';
  static const trainingIncomplete = 'TRAINING_INCOMPLETE';
  static const outsideServiceArea = 'OUTSIDE_SERVICE_AREA';
  static const providerUnavailable = 'PROVIDER_UNAVAILABLE';
  static const activeAssignmentConflict = 'ACTIVE_ASSIGNMENT_CONFLICT';
  static const emergencyPermissionMissing = 'EMERGENCY_PERMISSION_MISSING';
  static const emergencyEquipmentMissing = 'EMERGENCY_EQUIPMENT_MISSING';
  static const discoveryPermissionMissing = 'DISCOVERY_PERMISSION_MISSING';
  static const discoveryConflictOfInterest = 'DISCOVERY_CONFLICT_OF_INTEREST';
  static const workPackageDependencyBlocked = 'WORK_PACKAGE_DEPENDENCY_BLOCKED';
  static const teamMembershipInactive = 'TEAM_MEMBERSHIP_INACTIVE';
  static const teamAssignmentNotAccepted = 'TEAM_ASSIGNMENT_NOT_ACCEPTED';
  static const accountSuspended = 'ACCOUNT_SUSPENDED';
  static const teamOnlyPackage = 'TEAM_ONLY_PACKAGE';
  static const notPublished = 'WORK_PACKAGE_NOT_PUBLISHED';
  static const badgeScopeMismatch = 'BADGE_SCOPE_MISMATCH';
  static const travelBufferConflict = 'TRAVEL_BUFFER_CONFLICT';
  static const dailyCapacityFull = 'DAILY_CAPACITY_FULL';
  static const softReservationExpired = 'SOFT_RESERVATION_EXPIRED';
  static const rosterNotConfirmed = 'ROSTER_NOT_CONFIRMED';
  static const pestLicenseRequired = 'PEST_LICENSE_REQUIRED';
  static const pestPermitExpired = 'PEST_PERMIT_EXPIRED';
  static const pestScopeDenied = 'PEST_SCOPE_DENIED';
  static const specialistAuthorizationRequired =
      'SPECIALIST_AUTHORIZATION_REQUIRED';

  static String turkish(String code) {
    switch (code) {
      case roleNotApproved:
        return 'Bu rol için yetkiniz onaylı değil.';
      case capabilityNotApproved:
      case serviceNotApproved:
        return 'Bu hizmet için yetkiniz bulunmuyor.';
      case riskLevelTooHigh:
        return 'Bu işin risk seviyesi yetkinizin üzerinde.';
      case documentExpired:
      case pestPermitExpired:
        return 'Gerekli belgenizin süresi dolmuş.';
      case pestLicenseRequired:
        return 'İlaçlama işleri için yetkili ilaçlama işletmesi / uygulayıcı belgesi gerekir.';
      case pestScopeDenied:
        return 'Bu haşere hizmeti izin kapsamınızda değil.';
      case specialistAuthorizationRequired:
        return 'Resmi periyodik kontrol için uzman yetkiniz gerekli.';
      case trainingIncomplete:
        return 'Gerekli eğitim tamamlanmamış.';
      case outsideServiceArea:
        return 'Bu bölge hizmet alanınızda değil.';
      case providerUnavailable:
        return 'Usta bu tarih için müsait değil.';
      case activeAssignmentConflict:
        return 'Bu usta aynı saatlerde başka bir projede görevli.';
      case travelBufferConflict:
        return 'İki görev arasındaki ulaşım süresi yetersiz.';
      case dailyCapacityFull:
        return 'Ustanın günlük çalışma kapasitesi dolu.';
      case emergencyPermissionMissing:
        return 'Bu hizmette yalnızca normal usta yetkiniz var; acil destek yetkiniz yok.';
      case emergencyEquipmentMissing:
        return 'Acil destek için gerekli ekipman doğrulanmamış.';
      case discoveryPermissionMissing:
        return 'Keşif operatörü yetkiniz bulunmuyor.';
      case discoveryConflictOfInterest:
        return 'Bu projede keşif operatörü çıkar çatışması bulunuyor.';
      case workPackageDependencyBlocked:
        return 'İş paketi önceki aşama tamamlanmadığı için kapalı.';
      case teamMembershipInactive:
        return 'Ekip üyeliğiniz aktif değil.';
      case teamAssignmentNotAccepted:
      case rosterNotConfirmed:
        return 'Proje kadrosu usta tarafından onaylanmadı.';
      case accountSuspended:
        return 'Hesabınız askıya alınmış.';
      case teamOnlyPackage:
        return 'Bu paket yalnızca ekip tekliflerine açıktır.';
      case notPublished:
        return 'İş paketi teklif almaya açılmamış.';
      case badgeScopeMismatch:
        return 'Rozetiniz bu hizmet kapsamını karşılamıyor.';
      case softReservationExpired:
        return 'Geçici rezervasyon süresi dolmuş.';
      default:
        return 'Yetkilendirme başarısız ($code).';
    }
  }
}

enum ProviderRoleType {
  approvedProvider,
  badgedProvider,
  emergencyProvider,
  discoveryOperator,
  teamOwner,
  teamManager,
  teamLeader,
  teamMember,
}

extension ProviderRoleTypeX on ProviderRoleType {
  String get key {
    switch (this) {
      case ProviderRoleType.approvedProvider:
        return 'approved_provider';
      case ProviderRoleType.badgedProvider:
        return 'badged_provider';
      case ProviderRoleType.emergencyProvider:
        return 'emergency_provider';
      case ProviderRoleType.discoveryOperator:
        return 'discovery_operator';
      case ProviderRoleType.teamOwner:
        return 'team_owner';
      case ProviderRoleType.teamManager:
        return 'team_manager';
      case ProviderRoleType.teamLeader:
        return 'team_leader';
      case ProviderRoleType.teamMember:
        return 'team_member';
    }
  }

  String get labelTr {
    switch (this) {
      case ProviderRoleType.approvedProvider:
        return 'Onaylı Usta';
      case ProviderRoleType.badgedProvider:
        return 'Rozetli Usta';
      case ProviderRoleType.emergencyProvider:
        return 'Acil Destek Ustası';
      case ProviderRoleType.discoveryOperator:
        return 'Keşif Operatörü';
      case ProviderRoleType.teamOwner:
        return 'Ekip Sahibi';
      case ProviderRoleType.teamManager:
        return 'Ekip Yöneticisi';
      case ProviderRoleType.teamLeader:
        return 'Ekip Lideri';
      case ProviderRoleType.teamMember:
        return 'Ekip Üyesi';
    }
  }
}

enum CapabilityLevel { basic, standard, advanced, specialist }

enum CapabilityStatus {
  applied,
  pendingReview,
  approved,
  restricted,
  suspended,
  revoked,
  expired,
}

/// Input for [ProviderAuthorizationService].
class ProviderAuthorizationRequest {
  const ProviderAuthorizationRequest({
    required this.userId,
    this.requestedRole = ProviderRoleType.approvedProvider,
    this.projectId,
    this.workPackageId,
    this.categoryId,
    this.subcategoryId,
    this.serviceId,
    this.requestType,
    this.fulfillmentModel,
    this.riskLevel = 'standard',
    this.requiredDocuments = const [],
    this.requiredTraining = const [],
    this.city,
    this.district,
    this.scheduledStart,
    this.scheduledEnd,
    this.urgency,
    this.teamId,
    this.discoveryOperatorId,
    this.requiredCapabilityLevel = CapabilityLevel.basic,
    this.isEmergency = false,
    this.isDiscovery = false,
    this.visibleToNormalProviders = true,
    this.visibleToTeams = false,
    this.dependenciesSatisfied = true,
    this.customerApprovedForPublishing = true,
    this.isTestData = false,
  });

  final String userId;
  final ProviderRoleType requestedRole;
  final String? projectId;
  final String? workPackageId;
  final String? categoryId;
  final String? subcategoryId;
  final String? serviceId;
  final String? requestType;
  final String? fulfillmentModel;
  final String riskLevel;
  final List<String> requiredDocuments;
  final List<String> requiredTraining;
  final String? city;
  final String? district;
  final DateTime? scheduledStart;
  final DateTime? scheduledEnd;
  final String? urgency;
  final String? teamId;
  final String? discoveryOperatorId;
  final CapabilityLevel requiredCapabilityLevel;
  final bool isEmergency;
  final bool isDiscovery;
  final bool visibleToNormalProviders;
  final bool visibleToTeams;
  final bool dependenciesSatisfied;
  final bool customerApprovedForPublishing;
  final bool isTestData;
}

/// Snapshot of provider auth state (from user doc + optional capability docs).
class ProviderAuthContext {
  const ProviderAuthContext({
    required this.userId,
    required this.accountActive,
    required this.accountApproved,
    required this.accountSuspended,
    required this.documentsApproved,
    required this.interviewApproved,
    required this.lockedByActiveJob,
    this.activeJobId,
    this.serviceIds = const [],
    this.categoryIds = const [],
    this.city,
    this.districts = const [],
    this.isDiscoveryOperator = false,
    this.hasEmergencyPermission = false,
    this.emergencyServiceIds = const [],
    this.badges = const [],
    this.capabilities = const [],
    this.teamMemberships = const [],
    this.reservations = const [],
    this.unavailableRanges = const [],
    this.dailyCapacityHours = 10,
    this.maxParallelAssignments = 1,
    this.discoveryConflictUserIds = const [],
    this.isFinancialTeamBeneficiaryOfDiscovery = false,
    this.pestControlVerification,
    this.documentExpiryById = const {},
    this.specialistCapabilityIds = const [],
    this.allowGlobalTestCoverage = false,
  });

  final String userId;
  final bool accountActive;
  final bool accountApproved;
  final bool accountSuspended;
  final bool documentsApproved;
  final bool interviewApproved;
  final bool lockedByActiveJob;
  final String? activeJobId;
  final List<String> serviceIds;
  final List<String> categoryIds;
  final String? city;
  final List<String> districts;
  final bool isDiscoveryOperator;
  final bool hasEmergencyPermission;
  final List<String> emergencyServiceIds;
  final List<ProviderBadgeSnapshot> badges;
  final List<ProviderCapabilitySnapshot> capabilities;
  final List<TeamMembershipSnapshot> teamMemberships;
  final List<ProviderReservationSnapshot> reservations;
  final List<DateTimeRangeSnapshot> unavailableRanges;
  final double dailyCapacityHours;
  final int maxParallelAssignments;
  final List<String> discoveryConflictUserIds;
  final bool isFinancialTeamBeneficiaryOfDiscovery;

  /// Optional verified pest-control credentials (regulated category).
  final PestControlVerification? pestControlVerification;

  /// Document id → expiry. Missing/past expiry fails regulated checks.
  final Map<String, DateTime> documentExpiryById;

  /// Capability ids for official periodic inspection packages.
  final List<String> specialistCapabilityIds;

  /// Super Test only — location freedom for isolated test jobs.
  final bool allowGlobalTestCoverage;
}

class ProviderCapabilitySnapshot {
  const ProviderCapabilitySnapshot({
    required this.capabilityId,
    required this.categoryId,
    this.subcategoryId,
    this.serviceId,
    this.status = CapabilityStatus.approved,
    this.level = CapabilityLevel.standard,
    this.maxRiskLevel = 'high',
    this.directServiceEligible = true,
    this.projectWorkPackageEligible = true,
    this.teamProjectEligible = true,
    this.emergencyEligible = false,
    this.discoveryAssessmentEligible = false,
    this.approvedDocumentIds = const [],
    this.completedTrainingIds = const [],
  });

  final String capabilityId;
  final String categoryId;
  final String? subcategoryId;
  final String? serviceId;
  final CapabilityStatus status;
  final CapabilityLevel level;
  final String maxRiskLevel;
  final bool directServiceEligible;
  final bool projectWorkPackageEligible;
  final bool teamProjectEligible;
  final bool emergencyEligible;
  final bool discoveryAssessmentEligible;
  final List<String> approvedDocumentIds;
  final List<String> completedTrainingIds;

  bool get isApproved => status == CapabilityStatus.approved;
}

class ProviderBadgeSnapshot {
  const ProviderBadgeSnapshot({
    required this.badgeId,
    required this.categoryId,
    this.subcategoryId,
    this.serviceId,
    this.status = 'active',
  });

  final String badgeId;
  final String categoryId;
  final String? subcategoryId;
  final String? serviceId;
  final String status;

  bool get isActive => status == 'active';
}

class TeamMembershipSnapshot {
  const TeamMembershipSnapshot({
    required this.teamId,
    required this.userId,
    required this.role,
    required this.status,
    this.canReceiveAssignments = true,
    this.canManageOffers = false,
    this.canViewFinancials = false,
    this.canLeadProjects = false,
  });

  final String teamId;
  final String userId;
  final String role;
  final String status;
  final bool canReceiveAssignments;
  final bool canManageOffers;
  final bool canViewFinancials;
  final bool canLeadProjects;

  bool get isActive => status == 'active';

  /// Deterministic membership id: teamId_userId
  String get membershipId => '${teamId}_$userId';
}

class ProviderReservationSnapshot {
  const ProviderReservationSnapshot({
    required this.reservationId,
    required this.userId,
    required this.status,
    required this.startAt,
    required this.endAt,
    this.teamId,
    this.projectId,
    this.workPackageId,
    this.travelBufferBeforeMinutes = 30,
    this.travelBufferAfterMinutes = 30,
    this.city,
    this.district,
  });

  final String reservationId;
  final String userId;
  final String status;
  final DateTime startAt;
  final DateTime endAt;
  final String? teamId;
  final String? projectId;
  final String? workPackageId;
  final int travelBufferBeforeMinutes;
  final int travelBufferAfterMinutes;
  final String? city;
  final String? district;

  bool get isBlocking =>
      status == 'accepted' || status == 'active' || status == 'pending';
}

class DateTimeRangeSnapshot {
  const DateTimeRangeSnapshot({required this.start, required this.end});
  final DateTime start;
  final DateTime end;
}

class ProviderAuthorizationDecision {
  const ProviderAuthorizationDecision({
    required this.isAuthorized,
    required this.roleAuthorized,
    required this.capabilityAuthorized,
    required this.locationAuthorized,
    required this.availabilityAuthorized,
    required this.documentAuthorized,
    required this.trainingAuthorized,
    required this.riskAuthorized,
    required this.conflictAuthorized,
    required this.activeJobAuthorized,
    required this.reasonCodes,
    required this.providerExplanation,
    required this.customerSafeExplanation,
    required this.adminExplanation,
    required this.evaluatedAt,
    this.decisionVersion = decisionVersionValue,
  });

  static const decisionVersionValue = 'provider_auth_v1';

  final bool isAuthorized;
  final bool roleAuthorized;
  final bool capabilityAuthorized;
  final bool locationAuthorized;
  final bool availabilityAuthorized;
  final bool documentAuthorized;
  final bool trainingAuthorized;
  final bool riskAuthorized;
  final bool conflictAuthorized;
  final bool activeJobAuthorized;
  final List<String> reasonCodes;
  final String providerExplanation;
  final String customerSafeExplanation;
  final String adminExplanation;
  final DateTime evaluatedAt;
  final String decisionVersion;

  String get primaryReasonCode => reasonCodes.isEmpty ? '' : reasonCodes.first;

  String get primaryTurkishReason => reasonCodes.isEmpty
      ? 'Yetkilendirme başarılı.'
      : ProviderAuthReason.turkish(reasonCodes.first);
}
