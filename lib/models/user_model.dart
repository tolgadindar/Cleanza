import 'address_model.dart';
import '../core/firestore/firestore_timestamp.dart';
import '../core/roles/cleanza_roles.dart';
import '../core/roles/role_resolution_service.dart';
import '../core/users/public_display_name.dart';
import '../core/users/real_name_validation.dart';
import '../utils/turkish_cities.dart';

/// Provider onay kademeleri ve Türkçe etiketler.
class ProviderTier {
  static const String applicant = 'applicant';
  static const String approved = 'approved';
  static const String verified = 'verified';
  static const String discovery = 'discovery';
  static const String emergency = 'emergency';

  static const Map<String, String> labels = {
    applicant: 'Yeni Başvuru',
    approved: 'Onaylı Usta',
    verified: 'Rozetli Usta',
    discovery: 'Saha Keşif Operatörü',
    emergency: 'Acil Durum Ustası',
  };

  static String labelFor(String? tier) {
    if (tier == null) return labels[applicant]!;
    return labels[tier] ?? labels[applicant]!;
  }
}

class UserModel {
  final String uid;
  final String email;
  final String? phoneNumber;
  final bool? phoneVerified;
  final DateTime? phoneVerifiedAt;
  final bool? phoneVerificationRequired;
  final String? displayName;
  final String? firstName;
  final String? lastName;
  final String? publicDisplayName;
  final bool? profileCompleted;
  final String? photoUrl;

  /// 'individual' | 'corporate' — asked once, right after a brand-new
  /// customer's first successful auth (see account_type_choice_sheet.dart);
  /// null means the question hasn't been answered yet (guest-provisioned
  /// account, or an existing account predating this field, 2026-09-28).
  /// Never re-ask once set — see job_intake_wizard_screen.dart's submit path.
  final String? customerType;
  final String
  userType; // Aktif oturum rolü; geriye dönük uyumluluk için korunur
  final List<String>? roles; // Örn: ['customer', 'provider']
  final bool? isCustomer;
  final bool? isProvider;
  final DateTime createdAt;
  final DateTime? updatedAt;

  // Provider-specific fields (sadece provider ise dolu olur)
  final String? profession;
  final String? bio;
  final double? rating;
  final int? totalJobs;
  final List<String>? serviceCategories;
  /// Ustanın sahip olduğu ekipman listesi (self-declared, yumuşak
  /// eşleştirme sinyali — bkz. ServiceTypeConfig.requiredEquipment).
  final List<String>? equipmentCapabilities;
  /// Admin onaylı kategori belgeleri — functions/src/admin/
  /// provider_capability_admin.ts setProviderCapabilityStatus tarafından
  /// denormalize edilir (yalnızca kategori adı, hiçbir belge dosyası/numarası
  /// yok — müşteri profilinde güvenle gösterilebilir).
  final List<String>? approvedCapabilityCategories;
  final List<String>? serviceIds;
  final List<String>? categoryIds;
  final List<String>? tradeIds;
  final List<String>? services;
  final List<String>? subSkills; // alt uzmanlıklar
  final List<String>? serviceAreas; // il/ilçe listesi (legacy)
  final List<Map<String, dynamic>>? serviceAreaObjects;
  final String? serviceCity;
  final List<String>? serviceDistricts;
  final List<String>? serviceNeighborhoods;
  final bool? acceptsEmergencyJobs;
  final bool? acceptsDiscoveryJobs;
  final bool? acceptsScheduledJobs;
  final String? tier; // kademe: kademeUsta, rozetliUsta, kesifAcilEkip
  final double? minJobPrice;
  final int? performanceScore; // 0-100
  final int? avgResponseMinutes; // ortalama dönüş süresi
  final String? workHours; // çalışma saatleri
  final String? address;
  final Map<String, double>? location; // {lat: 38.4192, lng: 27.1287}
  final String? iban; // IBAN bilgisi (para çekme için)
  final bool? isTaxPayer; // Vergi mükellefi mi?
  final String? taxNumber; // Vergi numarası
  final String? taxOffice; // Vergi dairesi
  final String? companyName; // Şirket ünvanı (vergi mükellefi ise)
  final String? identityNumber; // TCKN (vergi mükellefi değilse)

  // Customer-specific fields (sadece customer ise dolu olur)
  final String? city;
  final String? district;
  final List<String>? favoriteProviders; // Favori ustaların UID listesi
  final List<AddressModel>? savedAddresses; // Kayıtlı adresler

  // Provider onboarding / approval
  final String? providerStatus; // pending_review, approved, rejected
  final bool? isProviderApproved;
  final String? providerTier;
  final bool? canBid;
  final bool? canReceiveJobs;
  final bool? canSubmitOffers;
  final bool? canDoDiscovery;
  final bool? canReceiveEmergencyJobs;
  final bool? canReceiveScheduledJobs;
  final bool? canProposeDiscovery;
  final bool? canHandleDiscovery;
  final bool? isDiscoveryProvider;
  final bool? isDiscoveryOperator;
  final bool? canSubmitDiscoveryOffers;
  final bool? canSubmitNormalOffers;
  final bool? canPerformImplementationJobs;
  final bool? isEmergencyProvider;
  final bool? canHandleEmergency;
  final bool? isBadged;
  final String? badgeLevel;
  final List<String>? legacyCategories;
  final List<String>? legacyServiceTypes;
  final List<String>? legacyApprovedDistricts;
  final List<String>? legacyDistricts;

  /// Province an usta works in while away from home, and since when. Read it
  /// through [activeTravelCity]. Not in [toMap]: a profile save must not touch it.
  final String? travelCity;
  final DateTime? travelCityAt;

  /// Earned badge, written by the server only (`usta_tier.dart`). Not in [toMap].
  final String? ustaTier;
  final List<String>? legacyCities;
  final String? primaryCategory;
  final int? experienceYears;
  final bool? documentsRequired;
  final bool? interviewCompleted;
  final Map<String, dynamic>? providerDocuments;
  final Map<String, dynamic>? providerVerification;
  /// Real uploaded verification files: {docType: {url, uploadedAt, status}}.
  final Map<String, dynamic>? verificationDocuments;
  final bool? isTestAccount;
  final bool? isSuperTestAccount;
  final bool? isTestData;
  /// The account's own seeded sandbox run id (e.g. TEST_ACTORS.md accounts).
  /// Distinct from [activeSuperTestRunId], which is for a live/dual account
  /// temporarily running a Super Test persona — plain sandbox actors never
  /// set that field, so callables that gate on environment isolation need
  /// this one to resolve their own testRunId.
  final String? testRunId;
  final String? activeTestPersona;
  final String? activeWorkspace;
  final String? activeSuperTestRunId;
  final String? activeSuperTestParentJobId;
  final String? activeTestTeamId;
  final String? profilePhotoUrl;
  final String? operatorSummary;
  final DateTime? discoveryOperatorApprovedAt;
  final DateTime? discoveryOperatorStartedAt;
  final int? completedDiscoveryCount;
  final double? averageDiscoveryRating;
  final bool? trainingCompleted;
  final bool? isVerifiedDiscoveryOperator;
  final List<String>? languages;
  final String? createdFor;

  // Centralized role + provider workflow fields
  final String? primaryRole;
  final String? providerRole;
  final bool? isActive;
  final bool? interviewApproved;
  final bool? documentsApprovedFlag;
  final List<String>? serviceNames;
  final List<String>? categoryNames;
  final String? staffRole;
  final List<String>? staffPermissions;
  final String? activeJobId;
  final bool? isLockedByActiveJob;

  /// Müşteri tek aktif akış kilidi.
  final bool? hasActiveCustomerFlow;
  final String? activeCustomerJobId;
  final String? activeCustomerProjectId;
  final String? activeCustomerFlowType;
  final int? completedJobCount;
  final double? ratingAverage;
  final int? reviewCount;
  final int? loyaltyScore;
  final String? commissionTier;

  UserModel({
    required this.uid,
    required this.email,
    this.phoneNumber,
    this.phoneVerified,
    this.phoneVerifiedAt,
    this.phoneVerificationRequired,
    this.displayName,
    this.firstName,
    this.lastName,
    this.publicDisplayName,
    this.profileCompleted,
    this.photoUrl,
    this.customerType,
    required this.userType,
    this.roles,
    this.isCustomer,
    this.isProvider,
    required this.createdAt,
    this.updatedAt,
    this.profession,
    this.bio,
    this.rating,
    this.totalJobs,
    this.serviceCategories,
    this.equipmentCapabilities,
    this.approvedCapabilityCategories,
    this.serviceIds,
    this.categoryIds,
    this.tradeIds,
    this.services,
    this.subSkills,
    this.serviceAreas,
    this.serviceAreaObjects,
    this.serviceCity,
    this.serviceDistricts,
    this.serviceNeighborhoods,
    this.acceptsEmergencyJobs,
    this.acceptsDiscoveryJobs,
    this.acceptsScheduledJobs,
    this.tier,
    this.minJobPrice,
    this.performanceScore,
    this.avgResponseMinutes,
    this.workHours,
    this.address,
    this.location,
    this.iban,
    this.isTaxPayer,
    this.taxNumber,
    this.taxOffice,
    this.companyName,
    this.identityNumber,
    this.city,
    this.district,
    this.favoriteProviders,
    this.savedAddresses,
    this.providerStatus,
    this.isProviderApproved,
    this.providerTier,
    this.canBid,
    this.canReceiveJobs,
    this.canSubmitOffers,
    this.canDoDiscovery,
    this.canReceiveEmergencyJobs,
    this.canReceiveScheduledJobs,
    this.canProposeDiscovery,
    this.canHandleDiscovery,
    this.isDiscoveryProvider,
    this.isDiscoveryOperator,
    this.canSubmitDiscoveryOffers,
    this.canSubmitNormalOffers,
    this.canPerformImplementationJobs,
    this.isEmergencyProvider,
    this.canHandleEmergency,
    this.isBadged,
    this.badgeLevel,
    this.legacyCategories,
    this.legacyServiceTypes,
    this.legacyApprovedDistricts,
    this.legacyDistricts,
    this.travelCity,
    this.travelCityAt,
    this.ustaTier,
    this.legacyCities,
    this.primaryCategory,
    this.experienceYears,
    this.documentsRequired,
    this.interviewCompleted,
    this.providerDocuments,
    this.providerVerification,
    this.verificationDocuments,
    this.isTestAccount,
    this.isSuperTestAccount,
    this.isTestData,
    this.testRunId,
    this.activeTestPersona,
    this.activeWorkspace,
    this.activeSuperTestRunId,
    this.activeSuperTestParentJobId,
    this.activeTestTeamId,
    this.profilePhotoUrl,
    this.operatorSummary,
    this.discoveryOperatorApprovedAt,
    this.discoveryOperatorStartedAt,
    this.completedDiscoveryCount,
    this.averageDiscoveryRating,
    this.trainingCompleted,
    this.isVerifiedDiscoveryOperator,
    this.languages,
    this.createdFor,
    this.primaryRole,
    this.providerRole,
    this.isActive,
    this.interviewApproved,
    this.documentsApprovedFlag,
    this.serviceNames,
    this.categoryNames,
    this.staffRole,
    this.staffPermissions,
    this.activeJobId,
    this.isLockedByActiveJob,
    this.hasActiveCustomerFlow,
    this.activeCustomerJobId,
    this.activeCustomerProjectId,
    this.activeCustomerFlowType,
    this.completedJobCount,
    this.ratingAverage,
    this.reviewCount,
    this.loyaltyScore,
    this.commissionTier,
  });

  bool hasRole(String role) {
    if (roles != null && roles!.contains(role)) return true;
    if (role == 'customer' && isCustomer == true) return true;
    if (role == 'provider' && isProvider == true) return true;
    return userType == role;
  }

  bool get isProviderRole =>
      userType == 'provider' || hasRole('provider') || isProvider == true;

  bool get hasCustomerCapability => true;

  bool get hasProviderCapability =>
      isProvider == true ||
      hasRole('provider') ||
      userType == 'provider' ||
      providerStatus != null ||
      (serviceCategories != null && serviceCategories!.isNotEmpty);

  bool get isPhoneVerified => parseBool(phoneVerified) == true;

  /// Seeded test matrix accounts with pre-verified phone skip SMS gates.
  bool get bypassesPhoneVerificationGate =>
      parseBool(isTestAccount) == true && isPhoneVerified;

  /// Guest quick-start customers (kayıtsız iş oluşturma, 2026-09-28) have a
  /// verified phone but no name yet — mirrors the backend's identical
  /// relaxation in create_customer_job_request.ts's isProfileComplete(), so
  /// they are never blocked here asking for a name right after having just
  /// cleared the phone verification step with zero friction.
  bool get isProfileComplete =>
      isPhoneVerified ||
      RealNameValidation.isProfileComplete(
        firstName: firstName,
        lastName: lastName,
        profileCompleted: profileCompleted,
      );

  String get abbreviatedPublicName => PublicDisplayName.forUser(this);

  String get legalFullName =>
      PublicDisplayName.fullLegalName(this, fallback: displayName ?? email);

  bool get needsPhoneVerificationForActions => bypassesPhoneVerificationGate
      ? false
      : (!isPhoneVerified ||
            phoneNumber == null ||
            phoneNumber!.trim().isEmpty);

  static bool? parseBool(dynamic value) {
    if (value == null) return null;
    if (value is bool) return value;
    if (value is num) {
      if (value == 1) return true;
      if (value == 0) return false;
    }
    if (value is String) {
      final normalized = value.trim().toLowerCase();
      if (normalized == 'true') return true;
      if (normalized == 'false') return false;
    }
    return null;
  }

  bool get isApprovedProvider {
    if (!isProviderRole) return false;

    final status = providerStatus?.trim();
    if (status == 'rejected' || status == 'suspended') return false;

    if (parseBool(isProviderApproved) == true) return true;
    if (status == 'approved') return true;
    if (providerTier == ProviderTier.approved) return true;
    if (parseBool(canReceiveJobs) == true &&
        parseBool(canSubmitOffers) == true) {
      return true;
    }

    return false;
  }

  bool get shouldShowProviderPendingScreen =>
      isProviderRole &&
      providerStatus == 'pending_review' &&
      !isApprovedProvider;

  bool get isPendingProviderApplication {
    if (!shouldShowProviderPendingScreen) return false;
    final tier = providerTier ?? ProviderTier.applicant;
    return tier == ProviderTier.applicant;
  }

  /// Signed up as an usta by e-mail or Google and has not sent the category
  /// and city form yet: `providerStatus` is written only with that form, so
  /// the account is in no approval list.
  bool get isUnfinishedProviderSignup =>
      isProviderRole &&
      (providerStatus ?? '').trim().isEmpty &&
      !isApprovedProvider &&
      parseBool(isTestAccount) != true &&
      parseBool(isTestData) != true;

  bool get isProviderActive {
    if (providerStatus == 'suspended' || providerStatus == 'rejected') {
      return false;
    }
    return isApprovedProvider;
  }

  bool get documentsUploaded {
    if (UserModel.parseBool(providerDocuments?['documentsUploaded']) == true) {
      return true;
    }
    final docs = providerDocuments;
    if (docs == null) return false;
    return UserModel.parseBool(docs['identityDocumentConfirmed']) == true ||
        UserModel.parseBool(docs['qualificationDocumentConfirmed']) == true;
  }

  bool get documentsApproved {
    if (UserModel.parseBool(documentsApprovedFlag) == true) return true;
    if (UserModel.parseBool(providerDocuments?['documentsApproved']) == true) {
      return true;
    }
    if (isApprovedProvider && providerStatus == 'approved') return true;
    final docs = providerDocuments;
    if (docs == null) return false;
    return UserModel.parseBool(docs['identityDocumentConfirmed']) == true &&
        UserModel.parseBool(docs['qualificationDocumentConfirmed']) == true &&
        UserModel.parseBool(docs['portfolioPhotosConfirmed']) == true;
  }

  bool get needsInterviewApproval {
    if (UserModel.parseBool(interviewCompleted) == true) return false;
    return providerStatus == 'pending_review';
  }

  String get resolvedProviderTier {
    if (providerTier != null && providerTier!.isNotEmpty) return providerTier!;
    if (isApprovedProvider) return ProviderTier.approved;
    if (providerStatus == 'pending_review' ||
        parseBool(isProviderApproved) == false) {
      return ProviderTier.applicant;
    }
    return ProviderTier.applicant;
  }

  String get providerTierLabel => ProviderTier.labelFor(resolvedProviderTier);

  bool get canBidResolved {
    final parsed = parseBool(canBid);
    if (parsed != null) return parsed;
    if (isApprovedProvider) return true;
    return false;
  }

  bool get canReceiveScheduledJobsResolved {
    final parsed = parseBool(canReceiveScheduledJobs);
    if (parsed != null) return parsed;
    if (isApprovedProvider) return true;
    return false;
  }

  bool get canDoDiscoveryResolved {
    final parsed = parseBool(canDoDiscovery);
    if (parsed != null) return parsed;
    if (isApprovedProvider && resolvedProviderTier == ProviderTier.discovery) {
      return true;
    }
    return false;
  }

  bool get canReceiveEmergencyJobsResolved {
    final parsed = parseBool(canReceiveEmergencyJobs);
    if (parsed != null) return parsed;
    if (isApprovedProvider && resolvedProviderTier == ProviderTier.emergency) {
      return true;
    }
    return false;
  }

  bool get resolvedCanBid => canBidResolved;

  bool get resolvedCanReceiveJobs {
    final parsed = parseBool(canReceiveJobs);
    if (parsed != null) return parsed;
    if (isApprovedProvider) return true;
    return false;
  }

  bool get resolvedCanSubmitOffers {
    final parsed = parseBool(canSubmitOffers);
    if (parsed != null) return parsed;
    return resolvedCanBid;
  }

  bool get resolvedCanReceiveScheduledJobs => canReceiveScheduledJobsResolved;

  bool get resolvedCanDoDiscovery => canDoDiscoveryResolved;

  bool get resolvedCanReceiveEmergencyJobs => canReceiveEmergencyJobsResolved;

  bool get resolvedIsActive {
    if (parseBool(isActive) == false) return false;
    if (providerStatus == 'suspended' || providerStatus == 'rejected') {
      return false;
    }
    return true;
  }

  bool get interviewApprovedResolved {
    if (parseBool(interviewApproved) == true) return true;
    if (parseBool(interviewCompleted) == true) return true;
    if (isApprovedProvider) return true;
    return false;
  }

  /// Saha Keşif Operatörü — yalnızca keşif/veri toplama rolü.
  ///
  /// Geriye dönük uyum: eski `isDiscoveryProvider` / roles içinde `discovery`.
  bool get isDiscoveryOperatorRole {
    if (parseBool(isDiscoveryOperator) == true) return true;
    if (CleanzaRoles.isDiscoveryOperatorRole(providerRole)) return true;
    if (parseBool(isDiscoveryProvider) == true) return true;
    if (roles?.contains('discovery') == true ||
        roles?.contains('discovery_operator') == true ||
        roles?.contains('provider_discovery') == true) {
      return true;
    }
    if (resolvedProviderTier == ProviderTier.discovery) return true;
    return false;
  }

  /// Operatör normal/uygulama işine teklif veremez (varsayılan güvenlik kuralı).
  bool get canSubmitNormalOffersResolved {
    if (isDiscoveryOperatorRole) {
      return parseBool(canSubmitNormalOffers) == true;
    }
    final parsed = parseBool(canSubmitNormalOffers);
    if (parsed != null) return parsed;
    return true;
  }

  bool get canPerformImplementationJobsResolved {
    if (isDiscoveryOperatorRole) {
      return parseBool(canPerformImplementationJobs) == true;
    }
    final parsed = parseBool(canPerformImplementationJobs);
    if (parsed != null) return parsed;
    return true;
  }

  bool get canSubmitDiscoveryOffersResolved {
    final parsed = parseBool(canSubmitDiscoveryOffers);
    if (parsed != null) return parsed;
    return isDiscoveryOperatorRole;
  }

  String? get resolvedProviderRoleKey {
    final normalized = CleanzaRoles.normalizeProviderRole(providerRole);
    if (normalized != null && CleanzaRoles.providerRoles.contains(normalized)) {
      return normalized;
    }
    if (isDiscoveryOperatorRole) {
      return CleanzaRoles.discoveryOperator;
    }
    if (resolvedProviderTier == ProviderTier.emergency ||
        parseBool(isEmergencyProvider) == true ||
        parseBool(isBadged) == true ||
        resolvedProviderTier == ProviderTier.verified) {
      return CleanzaRoles.providerBadgedEmergency;
    }
    if (isProviderRole) return CleanzaRoles.providerNormal;
    return null;
  }

  String get providerRoleBadgeLabel {
    switch (resolvedProviderRoleKey) {
      case CleanzaRoles.providerBadgedEmergency:
      case CleanzaRoles.providerBadged:
        return 'Rozetli Usta';
      case CleanzaRoles.providerEmergency:
        return 'Acil Destek Ustası';
      case CleanzaRoles.providerDiscovery:
      case CleanzaRoles.discoveryOperator:
        return 'Saha Keşif Operatörü';
      case CleanzaRoles.providerNormal:
        return 'Normal Usta';
      default:
        return ProviderTier.labelFor(resolvedProviderTier);
    }
  }

  bool get isProviderLockedByActiveJob =>
      UserModel.parseBool(isLockedByActiveJob) == true;

  /// Yeni başvuru / ön inceleme varsayılan izinleri.
  static Map<String, dynamic> applicantPermissionDefaults() {
    return {
      'providerStatus': 'pending_review',
      'providerTier': ProviderTier.applicant,
      'isProviderApproved': false,
      'canBid': false,
      'canDoDiscovery': false,
      'canReceiveEmergencyJobs': false,
      'canReceiveScheduledJobs': false,
    };
  }

  /// Admin onayı sonrası yazılacak alanlar.
  static Map<String, dynamic> approvedProviderReviewFields() {
    return {
      'providerStatus': 'approved',
      'status': 'approved',
      'reviewStatus': 'approved',
      'providerTier': ProviderTier.approved,
      'isProviderApproved': true,
      'canBid': true,
      'canSubmitOffers': true,
      'canReceiveJobs': true,
      'canReceiveScheduledJobs': true,
      'canDoDiscovery': false,
      'canReceiveEmergencyJobs': false,
      'documentsApproved': true,
      'documentsUploaded': true,
    };
  }

  static Map<String, dynamic> rejectedProviderReviewFields() {
    return {
      'providerStatus': 'rejected',
      'status': 'rejected',
      'reviewStatus': 'rejected',
      'isProviderApproved': false,
      'canBid': false,
      'canSubmitOffers': false,
      'canReceiveJobs': false,
      'canReceiveScheduledJobs': false,
      'canDoDiscovery': false,
      'canReceiveEmergencyJobs': false,
    };
  }

  static Map<String, dynamic> suspendedProviderReviewFields() {
    return {
      'providerStatus': 'suspended',
      'status': 'suspended',
      'reviewStatus': 'suspended',
      'isProviderApproved': false,
      'canBid': false,
      'canSubmitOffers': false,
      'canReceiveJobs': false,
      'canReceiveScheduledJobs': false,
      'canDoDiscovery': false,
      'canReceiveEmergencyJobs': false,
    };
  }

  List<String> get extraServiceCategories {
    final primary = primaryCategory ?? profession;
    final categories = serviceCategories ?? [];
    if (primary == null) return categories;
    return categories.where((c) => c != primary).toList();
  }

  bool get needsProviderInterview {
    if (interviewCompleted == true) return false;
    return serviceCategories == null || serviceCategories!.isEmpty;
  }

  bool servesJobLocation({String? city, String? district}) {
    if (serviceCity != null && city != null && city.isNotEmpty) {
      if (serviceCity!.toLowerCase().trim() != city.toLowerCase().trim()) {
        return false;
      }
    }
    if (serviceDistricts != null && serviceDistricts!.isNotEmpty) {
      if (district == null || district.isEmpty) return false;
      return serviceDistricts!.any(
        (d) => d.toLowerCase().trim() == district.toLowerCase().trim(),
      );
    }
    if (serviceAreas != null && serviceAreas!.isNotEmpty) {
      final cityOk =
          city == null ||
          city.isEmpty ||
          serviceAreas!.any(
            (area) => area.toLowerCase().contains(city.toLowerCase()),
          );
      final districtOk =
          district == null ||
          district.isEmpty ||
          serviceAreas!.any(
            (area) => area.toLowerCase().contains(district.toLowerCase()),
          );
      return cityOk && districtOk;
    }
    return true;
  }

  static List<String>? _stringListFrom(dynamic raw) {
    if (raw is! List) return null;
    final values = raw
        .whereType<String>()
        .map((value) => value.trim())
        .where((value) => value.isNotEmpty)
        .toList();
    return values.isEmpty ? null : values;
  }

  static List<String>? _mergeStringLists(List<String>? a, List<String>? b) {
    final values = <String>{};
    if (a != null) values.addAll(a);
    if (b != null) values.addAll(b);
    return values.isEmpty ? null : values.toList();
  }

  static List<String>? _mergedServiceCategories(Map<String, dynamic> map) {
    final values = <String>{};
    for (final key in [
      'serviceCategories',
      'categories',
      'serviceTypes',
      'services',
      'serviceNames',
      'categoryNames',
    ]) {
      final parsed = _stringListFrom(map[key]);
      if (parsed != null) values.addAll(parsed);
    }
    return values.isEmpty ? null : values.toList();
  }

  static ({List<String>? strings, List<Map<String, dynamic>>? objects})
  _parseServiceAreasField(dynamic raw) {
    if (raw is! List || raw.isEmpty) {
      return (strings: null, objects: null);
    }

    final strings = <String>[];
    final objects = <Map<String, dynamic>>[];
    for (final item in raw) {
      if (item is String && item.trim().isNotEmpty) {
        strings.add(item.trim());
        continue;
      }
      if (item is Map) {
        objects.add(Map<String, dynamic>.from(item));
        final city = item['city']?.toString().trim();
        final district = item['district']?.toString().trim();
        final neighborhood = item['neighborhood']?.toString().trim();
        if (neighborhood != null && neighborhood.isNotEmpty) {
          strings.add(neighborhood);
        }
        if (district != null && district.isNotEmpty) strings.add(district);
        if (city != null && city.isNotEmpty) strings.add(city);
      }
    }

    return (
      strings: strings.isEmpty ? null : strings,
      objects: objects.isEmpty ? null : objects,
    );
  }

  factory UserModel.fromMergedMaps({
    required String uid,
    required Map<String, dynamic> userData,
    Map<String, dynamic>? providerData,
    Map<String, dynamic>? staffData,
  }) {
    final merged = RoleResolutionService.mergeProfileMaps(
      uid: uid,
      userData: userData,
      providerData: providerData,
      staffData: staffData,
    );
    return UserModel.fromMap(merged);
  }

  // Firestore'dan veri okurken kullanılır (fromMap)
  /// Days a travel province stays open; the server applies the same rule
  /// (`TRAVEL_CITY_DAYS` in functions/src/marketplace/provider_match_helpers.ts).
  static const travelCityDays = 7;

  DateTime? get travelCityUntil =>
      travelCityAt?.add(const Duration(days: travelCityDays));

  /// The province this usta may also bid in now, or null.
  String? get activeTravelCity {
    final city = travelCity?.trim() ?? '';
    final until = travelCityUntil;
    if (city.isEmpty || until == null) return null;
    return DateTime.now().isBefore(until) ? city : null;
  }

  factory UserModel.fromMap(Map<String, dynamic> map) {
    final userType = map['userType'] ?? 'customer';
    final roles = map['roles'] != null ? List<String>.from(map['roles']) : null;
    final location = TurkishCities.normalizeLocationPair(
      city: map['city'] as String?,
      district: map['district'] as String?,
    );
    final normalizedServiceCity = TurkishCities.normalizeCity(
      map['serviceCity'] as String?,
    );
    final parsedServiceAreas = _parseServiceAreasField(map['serviceAreas']);

    return UserModel(
      uid: map['uid'] ?? '',
      email: map['email'] ?? '',
      phoneNumber: map['phoneNumber'],
      phoneVerified: parseBool(map['phoneVerified']),
      phoneVerifiedAt: firestoreTimestampToDate(map['phoneVerifiedAt']),
      phoneVerificationRequired: parseBool(map['phoneVerificationRequired']),
      displayName: map['displayName'],
      firstName: map['firstName'] as String?,
      lastName: map['lastName'] as String?,
      publicDisplayName: map['publicDisplayName'] as String?,
      profileCompleted: parseBool(map['profileCompleted']),
      photoUrl: map['photoUrl'],
      customerType: map['customerType'] as String?,
      userType: userType,
      roles: roles,
      isCustomer:
          parseBool(map['isCustomer']) ??
          roles?.contains('customer') ??
          userType == 'customer',
      isProvider:
          parseBool(map['isProvider']) ??
          roles?.contains('provider') ??
          userType == 'provider',
      createdAt: firestoreTimestampToDateOrNow(map['createdAt']),
      updatedAt: firestoreTimestampToDate(map['updatedAt']),
      profession: map['profession'],
      bio: map['bio'],
      rating: map['rating']?.toDouble(),
      totalJobs: map['totalJobs']?.toInt(),
      serviceCategories: _mergedServiceCategories(map),
      equipmentCapabilities: _stringListFrom(map['equipmentCapabilities']),
      approvedCapabilityCategories: _stringListFrom(
        map['approvedCapabilityCategories'],
      ),
      serviceIds: _stringListFrom(map['serviceIds']),
      categoryIds: _mergeStringLists(
        _stringListFrom(map['categoryIds']),
        _stringListFrom(map['categoryNames']),
      ),
      tradeIds: _stringListFrom(map['tradeIds']),
      serviceNames: _stringListFrom(map['serviceNames']),
      categoryNames: _stringListFrom(map['categoryNames']),
      services: _stringListFrom(map['services']),
      legacyCategories: _stringListFrom(map['categories']),
      legacyServiceTypes: _stringListFrom(map['serviceTypes']),
      legacyApprovedDistricts: _stringListFrom(map['approvedDistricts']),
      legacyDistricts: _stringListFrom(map['districts']),
      travelCity: map['travelCity'] is String
          ? map['travelCity'] as String
          : null,
      travelCityAt: firestoreTimestampToDate(map['travelCityAt']),
      ustaTier: map['ustaTier'] is String ? map['ustaTier'] as String : null,
      legacyCities: _stringListFrom(map['cities']),
      subSkills: map['subSkills'] != null
          ? List<String>.from(map['subSkills'])
          : null,
      serviceAreas:
          parsedServiceAreas.strings ??
          (map['serviceAreas'] is List
              ? List<String>.from(map['serviceAreas'].whereType<String>())
              : null),
      serviceAreaObjects: parsedServiceAreas.objects,
      serviceCity: normalizedServiceCity,
      serviceDistricts: map['serviceDistricts'] != null
          ? List<String>.from(map['serviceDistricts'])
                .map(
                  (d) =>
                      TurkishCities.normalizeDistrict(normalizedServiceCity, d),
                )
                .whereType<String>()
                .toList()
          : null,
      serviceNeighborhoods: map['serviceNeighborhoods'] != null
          ? List<String>.from(map['serviceNeighborhoods'])
          : null,
      acceptsEmergencyJobs: parseBool(map['acceptsEmergencyJobs']),
      acceptsDiscoveryJobs: parseBool(map['acceptsDiscoveryJobs']),
      acceptsScheduledJobs: parseBool(map['acceptsScheduledJobs']),
      tier: map['tier'],
      minJobPrice: map['minJobPrice']?.toDouble(),
      performanceScore: map['performanceScore']?.toInt(),
      avgResponseMinutes: map['avgResponseMinutes']?.toInt(),
      workHours: map['workHours'],
      address: map['address'],
      location: map['location'] != null
          ? {
              'lat': (map['location'] as Map)['lat']?.toDouble(),
              'lng': (map['location'] as Map)['lng']?.toDouble(),
            }
          : null,
      iban: map['iban'],
      isTaxPayer: map['isTaxPayer'],
      taxNumber: map['taxNumber'],
      taxOffice: map['taxOffice'],
      companyName: map['companyName'],
      identityNumber: map['identityNumber'],
      city: location.city,
      district: location.district,
      favoriteProviders: map['favoriteProviders'] != null
          ? List<String>.from(map['favoriteProviders'])
          : null,
      savedAddresses: map['savedAddresses'] != null
          ? (map['savedAddresses'] as List)
                .map((x) => AddressModel.fromMap(x))
                .toList()
          : null,
      providerStatus: map['providerStatus'] as String?,
      isProviderApproved: parseBool(map['isProviderApproved']),
      providerTier: map['providerTier'] as String?,
      canBid: parseBool(map['canBid']),
      canReceiveJobs: parseBool(map['canReceiveJobs']),
      canSubmitOffers: parseBool(map['canSubmitOffers']),
      canDoDiscovery: parseBool(map['canDoDiscovery']),
      canReceiveEmergencyJobs: parseBool(map['canReceiveEmergencyJobs']),
      canReceiveScheduledJobs: parseBool(map['canReceiveScheduledJobs']),
      canProposeDiscovery: parseBool(map['canProposeDiscovery']),
      canHandleDiscovery: parseBool(
        map['canHandleDiscovery'] ?? map['canHandleDiscoveryJobs'],
      ),
      isDiscoveryProvider: parseBool(map['isDiscoveryProvider']),
      isDiscoveryOperator: parseBool(map['isDiscoveryOperator']),
      canSubmitDiscoveryOffers: parseBool(map['canSubmitDiscoveryOffers']),
      canSubmitNormalOffers: parseBool(map['canSubmitNormalOffers']),
      canPerformImplementationJobs: parseBool(
        map['canPerformImplementationJobs'],
      ),
      isEmergencyProvider: parseBool(map['isEmergencyProvider']),
      canHandleEmergency: parseBool(
        map['canHandleEmergency'] ?? map['canHandleEmergencyJobs'],
      ),
      isBadged: parseBool(map['isBadged']),
      badgeLevel: map['badgeLevel'] as String?,
      primaryCategory:
          map['primaryCategory'] as String? ?? map['profession'] as String?,
      experienceYears: map['experienceYears']?.toInt(),
      documentsRequired: parseBool(map['documentsRequired']),
      interviewCompleted: parseBool(map['interviewCompleted']),
      providerDocuments: map['providerDocuments'] != null
          ? Map<String, dynamic>.from(map['providerDocuments'] as Map)
          : null,
      providerVerification: map['providerVerification'] != null
          ? Map<String, dynamic>.from(map['providerVerification'] as Map)
          : null,
      verificationDocuments: map['verificationDocuments'] != null
          ? Map<String, dynamic>.from(map['verificationDocuments'] as Map)
          : null,
      isTestAccount: parseBool(map['isTestAccount']),
      isSuperTestAccount: parseBool(map['isSuperTestAccount']),
      isTestData: parseBool(map['isTestData']),
      testRunId: map['testRunId'] as String?,
      activeTestPersona: map['activeTestPersona'] as String?,
      activeWorkspace: map['activeWorkspace'] as String?,
      activeSuperTestRunId: map['activeSuperTestRunId'] as String?,
      activeSuperTestParentJobId: map['activeSuperTestParentJobId'] as String?,
      activeTestTeamId:
          (map['activeTestTeamId'] ?? map['activeSuperTestTeamId']) as String?,
      profilePhotoUrl: map['profilePhotoUrl'] as String?,
      operatorSummary: map['operatorSummary'] as String?,
      discoveryOperatorApprovedAt: firestoreTimestampToDate(
        map['discoveryOperatorApprovedAt'],
      ),
      discoveryOperatorStartedAt: firestoreTimestampToDate(
        map['discoveryOperatorStartedAt'],
      ),
      completedDiscoveryCount: map['completedDiscoveryCount']?.toInt(),
      averageDiscoveryRating: map['averageDiscoveryRating']?.toDouble(),
      trainingCompleted: parseBool(map['trainingCompleted']),
      isVerifiedDiscoveryOperator: parseBool(
        map['isVerifiedDiscoveryOperator'],
      ),
      languages: map['languages'] != null
          ? List<String>.from(map['languages'])
          : null,
      createdFor: map['createdFor'] as String?,
      primaryRole: map['primaryRole'] as String?,
      providerRole: map['providerRole'] as String?,
      isActive: parseBool(map['isActive']),
      interviewApproved: parseBool(map['interviewApproved']),
      documentsApprovedFlag: parseBool(map['documentsApproved']),
      staffRole: map['staffRole'] as String?,
      staffPermissions: map['staffPermissions'] != null
          ? List<String>.from(map['staffPermissions'])
          : null,
      activeJobId: map['activeJobId'] as String?,
      isLockedByActiveJob: parseBool(map['isLockedByActiveJob']),
      hasActiveCustomerFlow: parseBool(map['hasActiveCustomerFlow']),
      activeCustomerJobId: map['activeCustomerJobId'] as String?,
      activeCustomerProjectId: map['activeCustomerProjectId'] as String?,
      activeCustomerFlowType: map['activeCustomerFlowType'] as String?,
      completedJobCount: map['completedJobCount']?.toInt(),
      ratingAverage:
          map['ratingAverage']?.toDouble() ?? map['rating']?.toDouble(),
      reviewCount: map['reviewCount']?.toInt(),
      loyaltyScore: map['loyaltyScore']?.toInt(),
      commissionTier: map['commissionTier'] as String?,
    );
  }

  // Firestore'a veri yazarken kullanılır (toMap)
  Map<String, dynamic> toMap() {
    return {
      'uid': uid,
      'email': email,
      'phoneNumber': phoneNumber,
      if (phoneVerified != null) 'phoneVerified': phoneVerified,
      if (phoneVerifiedAt != null) 'phoneVerifiedAt': phoneVerifiedAt,
      if (phoneVerificationRequired != null)
        'phoneVerificationRequired': phoneVerificationRequired,
      'displayName': displayName,
      if (firstName != null) 'firstName': firstName,
      if (lastName != null) 'lastName': lastName,
      if (publicDisplayName != null) 'publicDisplayName': publicDisplayName,
      if (profileCompleted != null) 'profileCompleted': profileCompleted,
      'photoUrl': photoUrl,
      'userType': userType,
      if (roles != null) 'roles': roles,
      if (isCustomer != null) 'isCustomer': isCustomer,
      if (isProvider != null) 'isProvider': isProvider,
      'createdAt': createdAt,
      'updatedAt': updatedAt ?? DateTime.now(),
      'profession': profession,
      'bio': bio,
      'rating': rating,
      'totalJobs': totalJobs,
      'serviceCategories': serviceCategories,
      'equipmentCapabilities': equipmentCapabilities,
      'approvedCapabilityCategories': approvedCapabilityCategories,
      'subSkills': subSkills,
      'serviceAreas': serviceAreas,
      if (serviceCity != null) 'serviceCity': serviceCity,
      if (serviceDistricts != null) 'serviceDistricts': serviceDistricts,
      if (serviceNeighborhoods != null)
        'serviceNeighborhoods': serviceNeighborhoods,
      if (acceptsEmergencyJobs != null)
        'acceptsEmergencyJobs': acceptsEmergencyJobs,
      if (acceptsDiscoveryJobs != null)
        'acceptsDiscoveryJobs': acceptsDiscoveryJobs,
      if (acceptsScheduledJobs != null)
        'acceptsScheduledJobs': acceptsScheduledJobs,
      'tier': tier,
      'minJobPrice': minJobPrice,
      'performanceScore': performanceScore,
      'avgResponseMinutes': avgResponseMinutes,
      'workHours': workHours,
      'address': address,
      'location': location,
      // Legacy finance fields remain readable for migration only. New writes are
      // exclusively handled by providerFinancePrivate trusted callables.
      'city': city,
      'district': district,
      'favoriteProviders': favoriteProviders,
      'savedAddresses': savedAddresses?.map((x) => x.toMap()).toList(),
      if (providerStatus != null) 'providerStatus': providerStatus,
      if (isProviderApproved != null) 'isProviderApproved': isProviderApproved,
      if (providerTier != null) 'providerTier': providerTier,
      if (canBid != null) 'canBid': canBid,
      if (canReceiveJobs != null) 'canReceiveJobs': canReceiveJobs,
      if (canSubmitOffers != null) 'canSubmitOffers': canSubmitOffers,
      if (canDoDiscovery != null) 'canDoDiscovery': canDoDiscovery,
      if (canReceiveEmergencyJobs != null)
        'canReceiveEmergencyJobs': canReceiveEmergencyJobs,
      if (canReceiveScheduledJobs != null)
        'canReceiveScheduledJobs': canReceiveScheduledJobs,
      if (canProposeDiscovery != null)
        'canProposeDiscovery': canProposeDiscovery,
      if (canHandleDiscovery != null) 'canHandleDiscovery': canHandleDiscovery,
      if (isDiscoveryProvider != null)
        'isDiscoveryProvider': isDiscoveryProvider,
      if (isDiscoveryOperator != null)
        'isDiscoveryOperator': isDiscoveryOperator,
      if (canSubmitDiscoveryOffers != null)
        'canSubmitDiscoveryOffers': canSubmitDiscoveryOffers,
      if (canSubmitNormalOffers != null)
        'canSubmitNormalOffers': canSubmitNormalOffers,
      if (canPerformImplementationJobs != null)
        'canPerformImplementationJobs': canPerformImplementationJobs,
      if (isEmergencyProvider != null)
        'isEmergencyProvider': isEmergencyProvider,
      if (canHandleEmergency != null) 'canHandleEmergency': canHandleEmergency,
      if (isBadged != null) 'isBadged': isBadged,
      if (badgeLevel != null) 'badgeLevel': badgeLevel,
      if (primaryCategory != null) 'primaryCategory': primaryCategory,
      if (experienceYears != null) 'experienceYears': experienceYears,
      if (documentsRequired != null) 'documentsRequired': documentsRequired,
      if (interviewCompleted != null) 'interviewCompleted': interviewCompleted,
      if (providerDocuments != null) 'providerDocuments': providerDocuments,
      if (providerVerification != null)
        'providerVerification': providerVerification,
      if (verificationDocuments != null)
        'verificationDocuments': verificationDocuments,
      if (isTestAccount != null) 'isTestAccount': isTestAccount,
      if (isSuperTestAccount != null) 'isSuperTestAccount': isSuperTestAccount,
      if (isTestData != null) 'isTestData': isTestData,
      if (testRunId != null) 'testRunId': testRunId,
      if (activeTestPersona != null) 'activeTestPersona': activeTestPersona,
      if (activeWorkspace != null) 'activeWorkspace': activeWorkspace,
      if (activeTestTeamId != null) 'activeTestTeamId': activeTestTeamId,
      if (profilePhotoUrl != null) 'profilePhotoUrl': profilePhotoUrl,
      if (operatorSummary != null) 'operatorSummary': operatorSummary,
      if (discoveryOperatorApprovedAt != null)
        'discoveryOperatorApprovedAt': discoveryOperatorApprovedAt,
      if (discoveryOperatorStartedAt != null)
        'discoveryOperatorStartedAt': discoveryOperatorStartedAt,
      if (completedDiscoveryCount != null)
        'completedDiscoveryCount': completedDiscoveryCount,
      if (averageDiscoveryRating != null)
        'averageDiscoveryRating': averageDiscoveryRating,
      if (trainingCompleted != null) 'trainingCompleted': trainingCompleted,
      if (isVerifiedDiscoveryOperator != null)
        'isVerifiedDiscoveryOperator': isVerifiedDiscoveryOperator,
      if (languages != null) 'languages': languages,
      if (createdFor != null) 'createdFor': createdFor,
      if (hasActiveCustomerFlow != null)
        'hasActiveCustomerFlow': hasActiveCustomerFlow,
      if (activeCustomerJobId != null)
        'activeCustomerJobId': activeCustomerJobId,
      if (activeCustomerProjectId != null)
        'activeCustomerProjectId': activeCustomerProjectId,
      if (activeCustomerFlowType != null)
        'activeCustomerFlowType': activeCustomerFlowType,
      if (activeJobId != null) 'activeJobId': activeJobId,
      if (isLockedByActiveJob != null)
        'isLockedByActiveJob': isLockedByActiveJob,
    };
  }

  // CopyWith metodu (güncellemeler için)
  UserModel copyWith({
    String? uid,
    String? email,
    String? phoneNumber,
    bool? phoneVerified,
    DateTime? phoneVerifiedAt,
    bool? phoneVerificationRequired,
    String? displayName,
    String? firstName,
    String? lastName,
    String? publicDisplayName,
    bool? profileCompleted,
    String? photoUrl,
    String? customerType,
    String? userType,
    List<String>? roles,
    bool? isCustomer,
    bool? isProvider,
    DateTime? createdAt,
    DateTime? updatedAt,
    String? profession,
    String? bio,
    double? rating,
    int? totalJobs,
    List<String>? serviceCategories,
    List<String>? equipmentCapabilities,
    List<String>? approvedCapabilityCategories,
    List<String>? serviceIds,
    List<String>? categoryIds,
    List<String>? tradeIds,
    List<String>? subSkills,
    List<String>? serviceAreas,
    String? serviceCity,
    List<String>? serviceDistricts,
    List<String>? serviceNeighborhoods,
    bool? acceptsEmergencyJobs,
    bool? acceptsDiscoveryJobs,
    bool? acceptsScheduledJobs,
    String? tier,
    double? minJobPrice,
    int? performanceScore,
    int? avgResponseMinutes,
    String? workHours,
    String? address,
    Map<String, double>? location,
    String? iban,
    bool? isTaxPayer,
    String? taxNumber,
    String? taxOffice,
    String? companyName,
    String? identityNumber,
    String? city,
    String? district,
    List<String>? favoriteProviders,
    List<AddressModel>? savedAddresses,
    String? providerStatus,
    bool? isProviderApproved,
    String? providerTier,
    bool? canBid,
    bool? canReceiveJobs,
    bool? canSubmitOffers,
    bool? canDoDiscovery,
    List<String>? legacyCategories,
    List<String>? legacyServiceTypes,
    List<String>? legacyApprovedDistricts,
    List<String>? legacyDistricts,
    String? travelCity,
    DateTime? travelCityAt,
    String? ustaTier,
    List<String>? legacyCities,
    bool? canReceiveEmergencyJobs,
    bool? canReceiveScheduledJobs,
    bool? canProposeDiscovery,
    bool? canHandleDiscovery,
    bool? isDiscoveryProvider,
    bool? isDiscoveryOperator,
    bool? canSubmitDiscoveryOffers,
    bool? canSubmitNormalOffers,
    bool? canPerformImplementationJobs,
    bool? isEmergencyProvider,
    bool? canHandleEmergency,
    bool? isBadged,
    String? badgeLevel,
    String? primaryCategory,
    int? experienceYears,
    bool? documentsRequired,
    bool? interviewCompleted,
    Map<String, dynamic>? providerDocuments,
    Map<String, dynamic>? providerVerification,
    Map<String, dynamic>? verificationDocuments,
    bool? isTestAccount,
    bool? isSuperTestAccount,
    bool? isTestData,
    String? testRunId,
    String? activeTestPersona,
    String? activeWorkspace,
    String? activeSuperTestRunId,
    String? activeSuperTestParentJobId,
    String? activeTestTeamId,
    String? profilePhotoUrl,
    String? operatorSummary,
    DateTime? discoveryOperatorApprovedAt,
    DateTime? discoveryOperatorStartedAt,
    int? completedDiscoveryCount,
    double? averageDiscoveryRating,
    bool? trainingCompleted,
    bool? isVerifiedDiscoveryOperator,
    List<String>? languages,
    String? createdFor,
    String? activeJobId,
    bool? isLockedByActiveJob,
    bool? hasActiveCustomerFlow,
    String? activeCustomerJobId,
    String? activeCustomerProjectId,
    String? activeCustomerFlowType,
    String? primaryRole,
    String? providerRole,
    bool? isActive,
    bool? interviewApproved,
    bool? documentsApprovedFlag,
    List<String>? serviceNames,
    List<String>? categoryNames,
    String? staffRole,
    List<String>? staffPermissions,
    int? completedJobCount,
    double? ratingAverage,
    int? reviewCount,
    int? loyaltyScore,
    String? commissionTier,
  }) {
    return UserModel(
      uid: uid ?? this.uid,
      email: email ?? this.email,
      phoneNumber: phoneNumber ?? this.phoneNumber,
      phoneVerified: phoneVerified ?? this.phoneVerified,
      phoneVerifiedAt: phoneVerifiedAt ?? this.phoneVerifiedAt,
      phoneVerificationRequired:
          phoneVerificationRequired ?? this.phoneVerificationRequired,
      displayName: displayName ?? this.displayName,
      firstName: firstName ?? this.firstName,
      lastName: lastName ?? this.lastName,
      publicDisplayName: publicDisplayName ?? this.publicDisplayName,
      profileCompleted: profileCompleted ?? this.profileCompleted,
      photoUrl: photoUrl ?? this.photoUrl,
      customerType: customerType ?? this.customerType,
      userType: userType ?? this.userType,
      roles: roles ?? this.roles,
      isCustomer: isCustomer ?? this.isCustomer,
      isProvider: isProvider ?? this.isProvider,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      profession: profession ?? this.profession,
      bio: bio ?? this.bio,
      rating: rating ?? this.rating,
      totalJobs: totalJobs ?? this.totalJobs,
      serviceCategories: serviceCategories ?? this.serviceCategories,
      equipmentCapabilities: equipmentCapabilities ?? this.equipmentCapabilities,
      approvedCapabilityCategories:
          approvedCapabilityCategories ?? this.approvedCapabilityCategories,
      serviceIds: serviceIds ?? this.serviceIds,
      categoryIds: categoryIds ?? this.categoryIds,
      tradeIds: tradeIds ?? this.tradeIds,
      subSkills: subSkills ?? this.subSkills,
      serviceAreas: serviceAreas ?? this.serviceAreas,
      serviceCity: serviceCity ?? this.serviceCity,
      serviceDistricts: serviceDistricts ?? this.serviceDistricts,
      serviceNeighborhoods: serviceNeighborhoods ?? this.serviceNeighborhoods,
      acceptsEmergencyJobs: acceptsEmergencyJobs ?? this.acceptsEmergencyJobs,
      acceptsDiscoveryJobs: acceptsDiscoveryJobs ?? this.acceptsDiscoveryJobs,
      acceptsScheduledJobs: acceptsScheduledJobs ?? this.acceptsScheduledJobs,
      tier: tier ?? this.tier,
      minJobPrice: minJobPrice ?? this.minJobPrice,
      performanceScore: performanceScore ?? this.performanceScore,
      avgResponseMinutes: avgResponseMinutes ?? this.avgResponseMinutes,
      workHours: workHours ?? this.workHours,
      address: address ?? this.address,
      location: location ?? this.location,
      iban: iban ?? this.iban,
      isTaxPayer: isTaxPayer ?? this.isTaxPayer,
      taxNumber: taxNumber ?? this.taxNumber,
      taxOffice: taxOffice ?? this.taxOffice,
      companyName: companyName ?? this.companyName,
      identityNumber: identityNumber ?? this.identityNumber,
      city: city ?? this.city,
      district: district ?? this.district,
      favoriteProviders: favoriteProviders ?? this.favoriteProviders,
      savedAddresses: savedAddresses ?? this.savedAddresses,
      providerStatus: providerStatus ?? this.providerStatus,
      isProviderApproved: isProviderApproved ?? this.isProviderApproved,
      providerTier: providerTier ?? this.providerTier,
      canBid: canBid ?? this.canBid,
      canReceiveJobs: canReceiveJobs ?? this.canReceiveJobs,
      canSubmitOffers: canSubmitOffers ?? this.canSubmitOffers,
      canDoDiscovery: canDoDiscovery ?? this.canDoDiscovery,
      canReceiveEmergencyJobs:
          canReceiveEmergencyJobs ?? this.canReceiveEmergencyJobs,
      canReceiveScheduledJobs:
          canReceiveScheduledJobs ?? this.canReceiveScheduledJobs,
      canProposeDiscovery: canProposeDiscovery ?? this.canProposeDiscovery,
      canHandleDiscovery: canHandleDiscovery ?? this.canHandleDiscovery,
      isDiscoveryProvider: isDiscoveryProvider ?? this.isDiscoveryProvider,
      isDiscoveryOperator: isDiscoveryOperator ?? this.isDiscoveryOperator,
      canSubmitDiscoveryOffers:
          canSubmitDiscoveryOffers ?? this.canSubmitDiscoveryOffers,
      canSubmitNormalOffers:
          canSubmitNormalOffers ?? this.canSubmitNormalOffers,
      canPerformImplementationJobs:
          canPerformImplementationJobs ?? this.canPerformImplementationJobs,
      isEmergencyProvider: isEmergencyProvider ?? this.isEmergencyProvider,
      canHandleEmergency: canHandleEmergency ?? this.canHandleEmergency,
      isBadged: isBadged ?? this.isBadged,
      badgeLevel: badgeLevel ?? this.badgeLevel,
      legacyCategories: legacyCategories ?? this.legacyCategories,
      legacyServiceTypes: legacyServiceTypes ?? this.legacyServiceTypes,
      legacyApprovedDistricts:
          legacyApprovedDistricts ?? this.legacyApprovedDistricts,
      legacyDistricts: legacyDistricts ?? this.legacyDistricts,
      travelCity: travelCity ?? this.travelCity,
      travelCityAt: travelCityAt ?? this.travelCityAt,
      ustaTier: ustaTier ?? this.ustaTier,
      legacyCities: legacyCities ?? this.legacyCities,
      primaryCategory: primaryCategory ?? this.primaryCategory,
      experienceYears: experienceYears ?? this.experienceYears,
      documentsRequired: documentsRequired ?? this.documentsRequired,
      interviewCompleted: interviewCompleted ?? this.interviewCompleted,
      providerDocuments: providerDocuments ?? this.providerDocuments,
      providerVerification: providerVerification ?? this.providerVerification,
      verificationDocuments: verificationDocuments ?? this.verificationDocuments,
      isTestAccount: isTestAccount ?? this.isTestAccount,
      isSuperTestAccount: isSuperTestAccount ?? this.isSuperTestAccount,
      isTestData: isTestData ?? this.isTestData,
      testRunId: testRunId ?? this.testRunId,
      activeTestPersona: activeTestPersona ?? this.activeTestPersona,
      activeWorkspace: activeWorkspace ?? this.activeWorkspace,
      activeSuperTestRunId: activeSuperTestRunId ?? this.activeSuperTestRunId,
      activeSuperTestParentJobId:
          activeSuperTestParentJobId ?? this.activeSuperTestParentJobId,
      activeTestTeamId: activeTestTeamId ?? this.activeTestTeamId,
      profilePhotoUrl: profilePhotoUrl ?? this.profilePhotoUrl,
      operatorSummary: operatorSummary ?? this.operatorSummary,
      discoveryOperatorApprovedAt:
          discoveryOperatorApprovedAt ?? this.discoveryOperatorApprovedAt,
      discoveryOperatorStartedAt:
          discoveryOperatorStartedAt ?? this.discoveryOperatorStartedAt,
      completedDiscoveryCount:
          completedDiscoveryCount ?? this.completedDiscoveryCount,
      averageDiscoveryRating:
          averageDiscoveryRating ?? this.averageDiscoveryRating,
      trainingCompleted: trainingCompleted ?? this.trainingCompleted,
      isVerifiedDiscoveryOperator:
          isVerifiedDiscoveryOperator ?? this.isVerifiedDiscoveryOperator,
      languages: languages ?? this.languages,
      createdFor: createdFor ?? this.createdFor,
      primaryRole: primaryRole ?? this.primaryRole,
      providerRole: providerRole ?? this.providerRole,
      isActive: isActive ?? this.isActive,
      interviewApproved: interviewApproved ?? this.interviewApproved,
      documentsApprovedFlag:
          documentsApprovedFlag ?? this.documentsApprovedFlag,
      serviceNames: serviceNames ?? this.serviceNames,
      categoryNames: categoryNames ?? this.categoryNames,
      staffRole: staffRole ?? this.staffRole,
      staffPermissions: staffPermissions ?? this.staffPermissions,
      activeJobId: activeJobId ?? this.activeJobId,
      isLockedByActiveJob: isLockedByActiveJob ?? this.isLockedByActiveJob,
      hasActiveCustomerFlow:
          hasActiveCustomerFlow ?? this.hasActiveCustomerFlow,
      activeCustomerJobId: activeCustomerJobId ?? this.activeCustomerJobId,
      activeCustomerProjectId:
          activeCustomerProjectId ?? this.activeCustomerProjectId,
      activeCustomerFlowType:
          activeCustomerFlowType ?? this.activeCustomerFlowType,
      completedJobCount: completedJobCount ?? this.completedJobCount,
      ratingAverage: ratingAverage ?? this.ratingAverage,
      reviewCount: reviewCount ?? this.reviewCount,
      loyaltyScore: loyaltyScore ?? this.loyaltyScore,
      commissionTier: commissionTier ?? this.commissionTier,
    );
  }
}
