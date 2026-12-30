import '../core/jobs/job_display_formatter.dart';
import '../core/jobs/job_media_display_item.dart';
import '../core/jobs/job_media_resolver.dart';
import '../core/locality/locality_service.dart';
import '../core/marketplace/job_address_privacy.dart';
import '../core/marketplace/job_status_mapper.dart';

import 'job_workflow.dart';

enum JobStatus {
  pending, // Beklemede (müşteri oluşturdu, teklif bekliyor)
  active, // Aktif (usta seçildi, iş başladı)
  inProgress, // Devam ediyor
  completed, // Tamamlandı
  cancelled, // İptal edildi
}

enum JobPriority { normal, urgent }

enum JobType {
  ariza, // arıza tespit / acil durum
  onarim,
  montaj,
  yenileme,
  proje,
  kesif, // fiziki keşif gerektiren işler
}

enum JobUrgency { hemen, bugun, saat24_48, planli }

enum MaterialStatus { malzemeli, malzemesiz }

enum EquipmentNeed { gerekli, gereksiz }

enum PaymentStatus {
  odemeAlinmadi,
  pending,
  odemeAlindi,
  mockPaid,
  isTamamlandi,
}

enum PaymentStage {
  cleanzaEscrow, // ödeme Cleanza'da bekliyor
  inProgress, // iş devam ediyor
  releaseable, // iş bitti, serbest bırakılabilir
  released, // usta’ya aktarıldı
  dispute, // itiraz / keşif süreci
}

/// Offer lifecycle stored on the job document (`offerStatus` field).
class JobOfferStatus {
  JobOfferStatus._();

  static const waitingOffers = 'waiting_offers';
  static const offersReceived = 'offers_received';
  static const offerAccepted = 'offer_accepted';
  static const accepted = 'accepted';
  static const closed = 'closed';
  static const lockedUntilDiscovery = 'locked_until_discovery';
  static const discoveryOfferPending = 'discovery_offer_pending';
}

class JobCard {
  final String id;
  final String customerId; // İşi oluşturan müşteri ID
  /// individual_customer | organization — omitted on legacy individual jobs.
  final String? requesterType;

  /// Acting requester user id (defaults to customerId when omitted).
  final String? requesterId;
  final String? organizationId;
  final String? serviceLocationId;
  final String? customerName;
  final String? customerPublicName;
  final String? providerId; // İşi alan usta ID (henüz seçilmediyse null)
  final String title;
  final String description;
  final String category; // "Su Tesisatı", "Elektrik", vb.
  final String? categoryId;
  final String? categoryName;
  final String? serviceId;
  final String? serviceName;
  final String? subCategory;
  final String? serviceType;
  final String? preferredDateType;
  final String? preferredTimeRange;
  final String? propertyType;
  final String? floor;
  final String? elevatorAvailable;
  final String? parkingAvailable;
  final String? buildingAge;
  final String? materialProvidedBy;
  final String? invoiceNeeded;
  final String? addressNote;
  final String? siteAccessType;
  final String? photosRequiredStatus;
  final Map<String, dynamic>? answers;
  final Map<String, dynamic>? siteConditions;
  final JobStatus status;
  final JobPriority priority;
  final JobType jobType;
  final JobUrgency urgency;
  final MaterialStatus materialStatus;
  final EquipmentNeed equipmentNeed;
  final PaymentStatus paymentStatus;
  final PaymentStage paymentStage;
  final bool isMockPayment;
  final bool? isTestData;
  final String? testRunId;
  final String? customerActorKey;
  final String? requesterActorKey;
  final String? createdByActorKey;
  final String? paymentProvider;
  final String? paymentIntentId;
  final String? paymentState;
  final String? paymentReleaseStatus;
  final String? payoutStatus;
  final DateTime? mockPaymentConfirmedAt;
  final List<String>
  riskTags; // örn: altKataSu, yanikKokusu, kirmaGerekir, elektrikCarpmaRiski
  final String location; // "Karşıyaka, İzmir"
  final String? fullAddress;
  final String? customerPhone;
  final String? city;
  final String? district;
  final String? neighborhood;
  final Map<String, double>? coordinates; // {lat: 38.4192, lng: 27.1287}
  final double? budgetMin;
  final double? budgetMax;
  final double? agreedPrice; // Usta ve müşteri anlaştığında
  final bool dispatchedToInternalTeam;
  final bool cleanzaManaged;

  /// `product_install` = Ürün + Montaj siparişi (teklifsiz, satıcıya doğrudan
  /// atanmış). Bu işler kendi ekranlarında gösterilir (lib/features/products).
  final String? jobKind;

  /// Ordered at an usta's fixed price: that usta approves first, then the
  /// customer pays (server-written, functions/src/marketplace/fixed_price_orders.ts).
  final bool isFixedPriceOrder;
  bool get isProductInstallOrder => jobKind == 'product_install';

  /// Booked by Cleanza's own account, so staff may invite one usta
  /// (server-written, read-only on the client).
  final bool cleanzaOperationalJob;

  /// The only usta who may see and bid on a managed job (server-written).
  final String? invitedProviderId;
  final bool physicalDiscoveryRequested;
  final double? physicalDiscoveryPrice;
  final bool requiresDiscovery;
  final bool discoveryRequired;
  final bool discoveryReportCompleted;
  final String? discoveryStatus;
  final bool visibleToDiscoveryProviders;
  final bool visibleToNormalProviders;
  final String? createdByAdminId; // admin override ise
  final String? impersonatedProviderId; // admin, usta adına işlem yaptıysa
  final bool isProject;
  final int? requiredCrew;
  final DateTime createdAt;
  final DateTime? publishedAt;
  final DateTime? updatedAt;
  final DateTime? scheduledDate; // Planlanan tarih
  final DateTime? completedDate; // Tamamlanma tarihi
  final List<String>? imageUrls; // İş ile ilgili fotoğraflar
  final List<Map<String, dynamic>>? media;
  final int? mediaCount;
  final bool hasMedia;
  final String? customerNote; // Müşteri notu
  final String? providerNote; // Usta notu
  final double? rating; // İş tamamlandıktan sonra verilen puan
  final Map<String, dynamic>?
  discoveryData; // Keşif formundan gelen yapılandırılmış veri
  final String offerStatus;
  final bool addressHiddenUntilPayment;
  final String firestoreStatus;
  final String? locationText;
  final String? publicLocationText;
  final String? privateLocation;
  final bool addressLocked;
  final bool fullAddressHidden;
  final String? acceptedProviderId;
  final String? acceptedOfferId;
  final String? acceptedDiscoveryOfferId;
  final String? acceptedDiscoveryProviderId;
  final List<String>? discoveryReasonCodes;
  final Map<String, dynamic>? discoveryReport;
  final String? parentDiscoveryJobId;
  final bool createdFromDiscoveryReport;
  final List<String>? convertedJobIds;
  final String? discoveryOperatorId;
  final Map<String, dynamic>? discoveryPricing;
  final String? discoveryTier;
  final String? assignedDiscoveryOperatorId;
  final String? assignedDiscoveryOperatorName;
  final String? selectedDiscoveryOperatorId;
  final String? selectedDiscoveryOperatorName;

  /// Active team assignee for this work package / job (membership ≠ assignment).
  final String? assignedTeamMemberId;

  /// Explicit address unlock grants (assigned workers only).
  final List<String>? addressViewerUids;
  final List<String>? childJobIds;
  final String? workPlanStatus;
  final bool customerActionRequired;
  final String? customerActionType;
  final String? customerExecutionModel;
  final String? executionModelStatus;
  final String? executionOwnerType;
  final String? selectedTeamId;
  final String? selectedTeamOfferId;
  final String? selectedTeamProjectId;
  final String? teamProjectPackageId;
  final String? activeTeamPackageId;
  final String? teamDelegationStatus;
  final List<String>? dependencyJobIds;
  final bool canStartInParallel;
  final int? phaseIndex;
  final int? sequenceIndex;
  final String? requiredTrade;
  final String? requiredTradeId;
  final String? requiredTradeName;
  final bool isProjectChild;
  final bool catalogMappingRequired;
  final bool isDraftFromDiscovery;
  final bool customerApprovedForPublishing;
  final bool readyForCustomerApproval;
  final List<String>? excludedProviderIds;
  final JobWorkflowState? workflow;
  final int offerCount;
  final int? etaMinutes;
  final DateTime? lastStatusAt;
  final Map<String, dynamic>? providerLocation;

  /// Yapılandırılmış alt iş kapsamı (müşteri okunabilir).
  final Map<String, dynamic>? scope;
  final String? scopeSummary;
  final bool scopeApprovedByCustomer;
  final String? activeChildJobId;
  final List<String>? activeParallelGroupIds;
  final String? nextChildJobId;
  final int? completedChildCount;
  final int? totalRequiredChildCount;
  final int? progressPercent;

  JobCard({
    required this.id,
    required this.customerId,
    this.requesterType,
    this.requesterId,
    this.organizationId,
    this.serviceLocationId,
    this.customerName,
    this.customerPublicName,
    this.providerId,
    required this.title,
    required this.description,
    required this.category,
    this.categoryId,
    this.categoryName,
    this.serviceId,
    this.serviceName,
    this.subCategory,
    this.serviceType,
    this.preferredDateType,
    this.preferredTimeRange,
    this.propertyType,
    this.floor,
    this.elevatorAvailable,
    this.parkingAvailable,
    this.buildingAge,
    this.materialProvidedBy,
    this.invoiceNeeded,
    this.addressNote,
    this.siteAccessType,
    this.photosRequiredStatus,
    this.answers,
    this.siteConditions,
    this.status = JobStatus.pending,
    this.priority = JobPriority.normal,
    this.jobType = JobType.ariza,
    this.urgency = JobUrgency.planli,
    this.materialStatus = MaterialStatus.malzemesiz,
    this.equipmentNeed = EquipmentNeed.gereksiz,
    this.paymentStatus = PaymentStatus.odemeAlinmadi,
    this.paymentStage = PaymentStage.cleanzaEscrow,
    this.isMockPayment = false,
    this.isTestData,
    this.testRunId,
    this.customerActorKey,
    this.requesterActorKey,
    this.createdByActorKey,
    this.paymentProvider,
    this.paymentIntentId,
    this.paymentState,
    this.paymentReleaseStatus,
    this.payoutStatus,
    this.mockPaymentConfirmedAt,
    this.riskTags = const [],
    required this.location,
    this.fullAddress,
    this.customerPhone,
    this.city,
    this.district,
    this.neighborhood,
    this.coordinates,
    this.budgetMin,
    this.budgetMax,
    this.agreedPrice,
    this.dispatchedToInternalTeam = false,
    this.cleanzaManaged = false,
    this.jobKind,
    this.isFixedPriceOrder = false,
    this.cleanzaOperationalJob = false,
    this.invitedProviderId,
    this.physicalDiscoveryRequested = false,
    this.physicalDiscoveryPrice,
    this.requiresDiscovery = false,
    this.discoveryRequired = false,
    this.discoveryReportCompleted = false,
    this.discoveryStatus,
    this.visibleToDiscoveryProviders = false,
    this.visibleToNormalProviders = true,
    this.createdByAdminId,
    this.impersonatedProviderId,
    this.isProject = false,
    this.requiredCrew,
    required this.createdAt,
    this.publishedAt,
    this.updatedAt,
    this.scheduledDate,
    this.completedDate,
    this.imageUrls,
    this.media,
    this.mediaCount,
    this.hasMedia = false,
    this.customerNote,
    this.providerNote,
    this.rating,
    this.discoveryData,
    this.offerStatus = JobOfferStatus.waitingOffers,
    this.addressHiddenUntilPayment = true,
    this.firestoreStatus = 'pending',
    this.locationText,
    this.publicLocationText,
    this.privateLocation,
    this.addressLocked = true,
    this.fullAddressHidden = true,
    this.acceptedProviderId,
    this.acceptedOfferId,
    this.acceptedDiscoveryOfferId,
    this.acceptedDiscoveryProviderId,
    this.discoveryReasonCodes,
    this.discoveryReport,
    this.parentDiscoveryJobId,
    this.createdFromDiscoveryReport = false,
    this.convertedJobIds,
    this.discoveryOperatorId,
    this.discoveryPricing,
    this.discoveryTier,
    this.assignedDiscoveryOperatorId,
    this.assignedDiscoveryOperatorName,
    this.selectedDiscoveryOperatorId,
    this.selectedDiscoveryOperatorName,
    this.assignedTeamMemberId,
    this.addressViewerUids,
    this.childJobIds,
    this.workPlanStatus,
    this.customerActionRequired = false,
    this.customerActionType,
    this.customerExecutionModel,
    this.executionModelStatus,
    this.executionOwnerType,
    this.selectedTeamId,
    this.selectedTeamOfferId,
    this.selectedTeamProjectId,
    this.teamProjectPackageId,
    this.activeTeamPackageId,
    this.teamDelegationStatus,
    this.dependencyJobIds,
    this.canStartInParallel = false,
    this.phaseIndex,
    this.sequenceIndex,
    this.requiredTrade,
    this.requiredTradeId,
    this.requiredTradeName,
    this.isProjectChild = false,
    this.catalogMappingRequired = false,
    this.isDraftFromDiscovery = false,
    this.customerApprovedForPublishing = false,
    this.readyForCustomerApproval = false,
    this.excludedProviderIds,
    this.workflow,
    this.offerCount = 0,
    this.etaMinutes,
    this.lastStatusAt,
    this.providerLocation,
    this.scope,
    this.scopeSummary,
    this.scopeApprovedByCustomer = false,
    this.activeChildJobId,
    this.activeParallelGroupIds,
    this.nextChildJobId,
    this.completedChildCount,
    this.totalRequiredChildCount,
    this.progressPercent,
  });

  static const unspecifiedLocationText = 'Konum belirtilmedi';

  static String formatJobLocationParts({
    String? city,
    String? district,
    String? neighborhood,
  }) {
    final cityText = city?.trim() ?? '';
    final districtText = district?.trim() ?? '';
    final neighborhoodText = neighborhood?.trim() ?? '';

    if (cityText.isEmpty && districtText.isEmpty && neighborhoodText.isEmpty) {
      return unspecifiedLocationText;
    }
    if (districtText.isEmpty && neighborhoodText.isEmpty) {
      return cityText.isNotEmpty ? cityText : unspecifiedLocationText;
    }
    if (cityText.isNotEmpty && districtText.isNotEmpty) {
      return LocalityService.buildApproximateLocationText(
        city: cityText,
        district: districtText,
        neighborhood: neighborhoodText.isEmpty ? null : neighborhoodText,
      );
    }

    final parts = <String>[
      if (neighborhoodText.isNotEmpty) neighborhoodText,
      if (districtText.isNotEmpty) districtText,
      if (cityText.isNotEmpty) cityText,
    ];
    return parts.isEmpty ? unspecifiedLocationText : parts.join(', ');
  }

  static String formatJobLocation(JobCard job) {
    final existing = job.location.trim();
    if (existing.isNotEmpty && existing != unspecifiedLocationText) {
      return existing;
    }
    return formatJobLocationParts(
      city: job.city,
      district: job.district,
      neighborhood: job.neighborhood,
    );
  }

  static String _readLocationFromMap(Map<String, dynamic> map) {
    final rawLocation = map['location']?.toString().trim();
    if (rawLocation != null && rawLocation.isNotEmpty) {
      return rawLocation;
    }
    final publicLocation = map['publicLocationText']?.toString().trim();
    if (publicLocation != null && publicLocation.isNotEmpty) {
      return publicLocation;
    }
    return formatJobLocationParts(
      city: map['city'] as String?,
      district: map['district'] as String?,
      neighborhood: map['neighborhood'] as String?,
    );
  }

  static JobStatus parseJobStatus(String? raw) {
    final normalized = raw?.trim().toLowerCase();
    if (normalized == 'open' ||
        normalized == 'waiting_offers' ||
        normalized == 'offer_received' ||
        normalized == 'offer_submitted' ||
        normalized == 'pending_offers' ||
        normalized == 'published' ||
        normalized == 'waiting_provider') {
      return JobStatus.pending;
    }
    if (normalized == 'payment_pending' ||
        normalized == 'offer_accepted' ||
        normalized == 'payment_received' ||
        normalized == 'provider_on_the_way') {
      return JobStatus.active;
    }
    if (normalized == 'work_started' ||
        normalized == 'work_completed' ||
        normalized == 'otp_pending' ||
        normalized == 'work_completed_waiting_otp' ||
        normalized == 'otp_confirmed') {
      return JobStatus.inProgress;
    }
    if (normalized == 'completed') {
      return JobStatus.completed;
    }
    if (normalized == 'cancelled' || normalized == 'expired') {
      return JobStatus.cancelled;
    }
    return JobStatus.values.firstWhere(
      (e) => e.name == raw,
      orElse: () => JobStatus.pending,
    );
  }

  static List<String>? _parseStringList(dynamic raw) {
    if (raw is! List) return null;
    final values = raw
        .map((item) => item?.toString().trim())
        .whereType<String>()
        .where((value) => value.isNotEmpty)
        .toList();
    return values.isEmpty ? null : values;
  }

  static bool isOpenFirestoreStatus(String? raw) {
    final normalized = raw?.trim().toLowerCase() ?? '';
    if (normalized.isEmpty) return true;
    return normalized == 'open' ||
        normalized == 'pending' ||
        normalized == 'waiting_offers' ||
        normalized == 'offer_received' ||
        normalized == 'offer_submitted' ||
        normalized == 'waiting_provider' ||
        normalized == 'pending_offers' ||
        normalized == 'published';
  }

  static PaymentStatus _parsePaymentStatus(String? raw) {
    if (raw == 'not_paid' || raw == 'pending') return PaymentStatus.pending;
    if (raw == 'mock_paid') return PaymentStatus.mockPaid;
    if (raw == 'paid' ||
        raw == 'odemeAlindi' ||
        raw == 'authorized' ||
        raw == 'succeeded') {
      return PaymentStatus.odemeAlindi;
    }
    return PaymentStatus.values.firstWhere(
      (e) => e.name == raw,
      orElse: () => PaymentStatus.odemeAlinmadi,
    );
  }

  static List<Map<String, dynamic>>? _parseMediaFromMap(
    Map<String, dynamic> map,
  ) {
    if (map['media'] is List) {
      final parsed = (map['media'] as List)
          .whereType<Map>()
          .map((item) => _normalizeMediaMap(Map<String, dynamic>.from(item)))
          .where((item) {
            final url = JobMediaDisplayItem.extractUrl(item);
            final path = item['storagePath']?.toString().trim() ?? '';
            return url.isNotEmpty || path.isNotEmpty;
          })
          .toList();
      if (parsed.isNotEmpty) return parsed;
    }

    final legacyUrls = <String>[];
    for (final key in ['photos', 'mediaUrls', 'imageUrls']) {
      final raw = map[key];
      if (raw is List) {
        for (final item in raw) {
          if (item is String && item.trim().isNotEmpty)
            legacyUrls.add(item.trim());
          if (item is Map) {
            final normalized = _normalizeMediaMap(
              Map<String, dynamic>.from(item),
            );
            final url = JobMediaDisplayItem.extractUrl(normalized);
            if (url.isNotEmpty) legacyUrls.add(url);
          }
        }
      }
    }

    if (legacyUrls.isEmpty) return null;
    return legacyUrls.map(_legacyMediaMapFromUrl).toList();
  }

  static Map<String, dynamic> _normalizeMediaMap(Map<String, dynamic> map) {
    final url = JobMediaDisplayItem.extractUrl(map);
    final item = JobMediaDisplayItem.fromMap({...map, 'url': url});
    return {
      'url': item.url,
      'type': item.isVideo ? 'video' : (item.isImage ? 'image' : 'file'),
      if (item.contentType != null) 'contentType': item.contentType,
      if (item.fileName != null) 'fileName': item.fileName,
      if (item.storagePath != null) 'storagePath': item.storagePath,
    };
  }

  static Map<String, dynamic> _legacyMediaMapFromUrl(String url) {
    final item = JobMediaDisplayItem.fromMap({'url': url});
    return {
      'url': item.url,
      'type': item.isVideo ? 'video' : (item.isImage ? 'image' : 'file'),
      if (item.contentType != null) 'contentType': item.contentType,
    };
  }

  static DateTime? _readDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    try {
      final converted = (value as dynamic).toDate();
      if (converted is DateTime) return converted;
    } catch (_) {}
    return null;
  }

  // Firestore'dan veri okurken kullanılır
  factory JobCard.fromMap(
    Map<String, dynamic> map, {
    bool allowLocationAsFullAddress = true,
  }) {
    return JobCard(
      id: map['id'] ?? '',
      customerId: map['customerId'] ?? '',
      requesterType: map['requesterType']?.toString(),
      requesterId: map['requesterId']?.toString(),
      organizationId: map['organizationId']?.toString(),
      serviceLocationId: map['serviceLocationId']?.toString(),
      customerName: map['customerName'],
      customerPublicName:
          map['customerPublicName'] as String? ??
          map['customerName'] as String?,
      providerId: map['providerId'],
      title: map['title'] ?? '',
      description: map['description'] ?? '',
      category:
          map['categoryName']?.toString() ?? map['category']?.toString() ?? '',
      categoryId: map['categoryId'] as String?,
      categoryName: map['categoryName'] as String?,
      serviceId: map['serviceId'] as String?,
      serviceName: map['serviceName'] as String?,
      subCategory: map['subCategory'],
      serviceType:
          map['serviceType'] as String? ?? map['subCategory'] as String?,
      preferredDateType: map['preferredDateType'] as String?,
      preferredTimeRange: map['preferredTimeRange'] as String?,
      propertyType: map['propertyType'] as String?,
      floor: map['floor']?.toString(),
      elevatorAvailable: map['elevatorAvailable'] as String?,
      parkingAvailable: map['parkingAvailable'] as String?,
      buildingAge: map['buildingAge']?.toString(),
      materialProvidedBy: map['materialProvidedBy'] as String?,
      invoiceNeeded: map['invoiceNeeded'] as String?,
      addressNote: map['addressNote'] as String?,
      siteAccessType: map['siteAccessType'] as String?,
      photosRequiredStatus: map['photosRequiredStatus'] as String?,
      answers: map['answers'] is Map
          ? Map<String, dynamic>.from(map['answers'])
          : null,
      siteConditions: map['siteConditions'] is Map
          ? Map<String, dynamic>.from(map['siteConditions'])
          : null,
      status: parseJobStatus(map['status'] as String?),
      priority: JobPriority.values.firstWhere(
        (e) => e.toString() == 'JobPriority.${map['priority']}',
        orElse: () => JobPriority.normal,
      ),
      jobType: JobType.values.firstWhere(
        (e) => e.toString() == 'JobType.${map['jobType']}',
        orElse: () => JobType.ariza,
      ),
      urgency: map['urgency'] == 'emergency'
          ? JobUrgency.hemen
          : JobUrgency.values.firstWhere(
              (e) => e.toString() == 'JobUrgency.${map['urgency']}',
              orElse: () => JobUrgency.planli,
            ),
      materialStatus: MaterialStatus.values.firstWhere(
        (e) => e.toString() == 'MaterialStatus.${map['materialStatus']}',
        orElse: () => MaterialStatus.malzemesiz,
      ),
      equipmentNeed: EquipmentNeed.values.firstWhere(
        (e) => e.toString() == 'EquipmentNeed.${map['equipmentNeed']}',
        orElse: () => EquipmentNeed.gereksiz,
      ),
      paymentStage: PaymentStage.values.firstWhere(
        (e) => e.toString() == 'PaymentStage.${map['paymentStage']}',
        orElse: () => PaymentStage.cleanzaEscrow,
      ),
      paymentStatus: _parsePaymentStatus(map['paymentStatus'] as String?),
      isMockPayment: map['isMockPayment'] as bool? ?? false,
      isTestData: map['isTestData'] == true
          ? true
          : (map['isTestData'] as bool?),
      testRunId: () {
        final raw = map['testRunId'];
        if (raw == null) return null;
        final s = raw.toString().trim();
        return s.isEmpty ? null : s;
      }(),
      customerActorKey: map['customerActorKey'] as String?,
      requesterActorKey:
          map['requesterActorKey'] as String? ??
          map['customerActorKey'] as String?,
      createdByActorKey: map['createdByActorKey'] as String?,
      paymentProvider: map['paymentProvider'] as String?,
      paymentIntentId: map['paymentIntentId'] as String?,
      paymentState: map['paymentState'] as String?,
      paymentReleaseStatus: map['paymentReleaseStatus'] as String?,
      payoutStatus: map['payoutStatus'] as String?,
      mockPaymentConfirmedAt: _readDate(map['mockPaymentConfirmedAt']),
      riskTags: map['riskTags'] != null
          ? List<String>.from(map['riskTags'])
          : <String>[],
      location: _readLocationFromMap(map),
      fullAddress:
          map['fullAddress'] ??
          (allowLocationAsFullAddress ? map['location'] : null),
      customerPhone: map['customerPhone'],
      city: map['city'],
      district: map['district'],
      neighborhood: map['neighborhood'],
      coordinates: map['coordinates'] != null
          ? {
              'lat': (map['coordinates'] as Map)['lat']?.toDouble(),
              'lng': (map['coordinates'] as Map)['lng']?.toDouble(),
            }
          : null,
      budgetMin: map['budgetMin']?.toDouble(),
      budgetMax: map['budgetMax']?.toDouble(),
      agreedPrice: map['agreedPrice']?.toDouble(),
      dispatchedToInternalTeam: map['dispatchedToInternalTeam'] as bool? ?? false,
      cleanzaManaged: map['cleanzaManaged'] == true,
      jobKind: map['jobKind']?.toString(),
      isFixedPriceOrder: map['fixedPriceOrder'] is Map,
      cleanzaOperationalJob: map['cleanzaOperationalJob'] == true,
      invitedProviderId: map['invitedProviderId']?.toString(),
      physicalDiscoveryRequested:
          map['physicalDiscoveryRequested'] as bool? ?? false,
      physicalDiscoveryPrice: map['physicalDiscoveryPrice']?.toDouble(),
      requiresDiscovery: map['requiresDiscovery'] as bool? ?? false,
      discoveryRequired:
          map['discoveryRequired'] as bool? ??
          map['requiresDiscovery'] as bool? ??
          false,
      discoveryReportCompleted:
          map['discoveryReportCompleted'] as bool? ?? false,
      discoveryStatus: map['discoveryStatus'] as String?,
      visibleToDiscoveryProviders:
          map['visibleToDiscoveryProviders'] as bool? ??
          map['visibleToDiscoveryOperators'] as bool? ??
          false,
      visibleToNormalProviders:
          map['visibleToNormalProviders'] as bool? ?? true,
      createdByAdminId: map['createdByAdminId'],
      impersonatedProviderId: map['impersonatedProviderId'],
      isProject: map['isProject'] as bool? ?? false,
      requiredCrew: (map['requiredCrew'] as num?)?.toInt(),
      // A missing `createdAt` (legacy docs, or any write path that skipped
      // it) must not be treated as "just now" — that fabricates a fresh
      // timestamp for old jobs, making stale listings show "Az önce" forever
      // and sort to the top of the feed ahead of genuinely new jobs. Fall
      // back through the other real timestamps already on the doc before
      // giving up, same precedence as TurkishRelativeTime.resolveJobSortTime.
      createdAt: _readDate(map['createdAt']) ??
          _readDate(map['publishedAt']) ??
          _readDate(map['updatedAt']) ??
          DateTime.now(),
      publishedAt: _readDate(map['publishedAt']),
      updatedAt: _readDate(map['updatedAt']),
      scheduledDate: _readDate(map['scheduledDate']),
      completedDate: _readDate(map['completedDate']),
      imageUrls: _parseStringList(map['imageUrls']),
      media: _parseMediaFromMap(map),
      mediaCount: (map['mediaCount'] as num?)?.toInt(),
      hasMedia:
          map['hasMedia'] as bool? ??
          _parseMediaFromMap(map)?.isNotEmpty == true,
      customerNote: map['customerNote'],
      providerNote: map['providerNote'],
      rating: map['rating']?.toDouble(),
      discoveryData: map['discoveryData'],
      offerStatus:
          map['offerStatus'] as String? ?? JobOfferStatus.waitingOffers,
      addressHiddenUntilPayment:
          map['addressHiddenUntilPayment'] as bool? ?? true,
      firestoreStatus: map['status']?.toString() ?? 'pending',
      locationText: map['locationText'] as String?,
      publicLocationText: map['publicLocationText'] as String?,
      privateLocation: map['privateLocation'] as String?,
      addressLocked:
          map['addressLocked'] as bool? ??
          map['addressHiddenUntilPayment'] as bool? ??
          true,
      fullAddressHidden: map['fullAddressHidden'] as bool? ?? true,
      acceptedProviderId: map['acceptedProviderId'] as String?,
      acceptedOfferId: map['acceptedOfferId'] as String?,
      acceptedDiscoveryOfferId: map['acceptedDiscoveryOfferId'] as String?,
      acceptedDiscoveryProviderId:
          map['acceptedDiscoveryProviderId'] as String?,
      discoveryReasonCodes: map['discoveryReasonCodes'] is List
          ? (map['discoveryReasonCodes'] as List)
                .map((e) => e.toString())
                .toList()
          : null,
      discoveryReport: map['discoveryReport'] is Map
          ? Map<String, dynamic>.from(map['discoveryReport'] as Map)
          : null,
      parentDiscoveryJobId: map['parentDiscoveryJobId'] as String?,
      createdFromDiscoveryReport: map['createdFromDiscoveryReport'] == true,
      convertedJobIds: map['convertedJobIds'] is List
          ? (map['convertedJobIds'] as List).map((e) => e.toString()).toList()
          : null,
      discoveryOperatorId: map['discoveryOperatorId'] as String?,
      discoveryPricing: map['discoveryPricing'] is Map
          ? Map<String, dynamic>.from(map['discoveryPricing'] as Map)
          : null,
      discoveryTier: map['discoveryTier'] as String?,
      assignedDiscoveryOperatorId:
          map['assignedDiscoveryOperatorId'] as String?,
      assignedDiscoveryOperatorName:
          map['assignedDiscoveryOperatorName'] as String?,
      selectedDiscoveryOperatorId:
          map['selectedDiscoveryOperatorId'] as String?,
      selectedDiscoveryOperatorName:
          map['selectedDiscoveryOperatorName'] as String?,
      assignedTeamMemberId: map['assignedTeamMemberId'] as String?,
      addressViewerUids: map['addressViewerUids'] is List
          ? (map['addressViewerUids'] as List).map((e) => e.toString()).toList()
          : null,
      childJobIds: map['childJobIds'] is List
          ? (map['childJobIds'] as List).map((e) => e.toString()).toList()
          : null,
      workPlanStatus: map['workPlanStatus'] as String?,
      customerActionRequired: map['customerActionRequired'] == true,
      customerActionType: map['customerActionType'] as String?,
      customerExecutionModel: map['customerExecutionModel']?.toString(),
      executionModelStatus: map['executionModelStatus']?.toString(),
      executionOwnerType: map['executionOwnerType']?.toString(),
      selectedTeamId: map['selectedTeamId']?.toString(),
      selectedTeamOfferId: map['selectedTeamOfferId']?.toString(),
      selectedTeamProjectId:
          map['selectedTeamProjectId']?.toString() ??
          map['teamProjectId']?.toString(),
      teamProjectPackageId: map['teamProjectPackageId']?.toString(),
      activeTeamPackageId:
          map['activeTeamPackageId']?.toString() ??
          map['teamProjectPackageId']?.toString(),
      teamDelegationStatus: map['teamDelegationStatus']?.toString(),
      dependencyJobIds: map['dependencyJobIds'] is List
          ? (map['dependencyJobIds'] as List).map((e) => e.toString()).toList()
          : null,
      canStartInParallel: map['canStartInParallel'] == true,
      phaseIndex: (map['phaseIndex'] as num?)?.toInt(),
      sequenceIndex: (map['sequenceIndex'] as num?)?.toInt(),
      requiredTrade:
          map['requiredTrade']?.toString() ?? map['tradeKey']?.toString(),
      requiredTradeId:
          map['requiredTradeId']?.toString() ??
          map['requiredTrade']?.toString() ??
          map['tradeKey']?.toString(),
      requiredTradeName: map['requiredTradeName']?.toString(),
      isProjectChild: map['isProjectChild'] == true,
      catalogMappingRequired:
          map['catalogMappingRequired'] == true ||
          map['status']?.toString() == 'catalog_mapping_required',
      isDraftFromDiscovery: map['isDraftFromDiscovery'] == true,
      customerApprovedForPublishing:
          map['customerApprovedForPublishing'] == true,
      readyForCustomerApproval: map['readyForCustomerApproval'] == true,
      excludedProviderIds: map['excludedProviderIds'] is List
          ? (map['excludedProviderIds'] as List)
                .map((e) => e.toString())
                .toList()
          : null,
      workflow: JobWorkflowState.fromMap(
        map['workflow'] as Map<String, dynamic>?,
      ),
      offerCount: (map['offerCount'] as num?)?.toInt() ?? 0,
      etaMinutes: (map['etaMinutes'] as num?)?.toInt(),
      lastStatusAt: _readDate(map['lastStatusAt']),
      providerLocation: map['providerLocation'] is Map
          ? Map<String, dynamic>.from(map['providerLocation'] as Map)
          : null,
      scope: map['scope'] is Map
          ? Map<String, dynamic>.from(map['scope'] as Map)
          : null,
      scopeSummary: map['scopeSummary']?.toString(),
      scopeApprovedByCustomer: map['scopeApprovedByCustomer'] == true,
      activeChildJobId: map['activeChildJobId']?.toString(),
      activeParallelGroupIds: map['activeParallelGroupIds'] is List
          ? (map['activeParallelGroupIds'] as List)
                .map((e) => e.toString())
                .toList()
          : null,
      nextChildJobId: map['nextChildJobId']?.toString(),
      completedChildCount: (map['completedChildCount'] as num?)?.toInt(),
      totalRequiredChildCount: (map['totalRequiredChildCount'] as num?)
          ?.toInt(),
      progressPercent: (map['progressPercent'] as num?)?.toInt(),
    );
  }

  // Firestore'a veri yazarken kullanılır
  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'customerId': customerId,
      if (requesterType != null) 'requesterType': requesterType,
      if (requesterId != null) 'requesterId': requesterId,
      if (organizationId != null) 'organizationId': organizationId,
      if (serviceLocationId != null) 'serviceLocationId': serviceLocationId,
      if (customerName != null) 'customerName': customerName,
      if (customerPublicName != null) 'customerPublicName': customerPublicName,
      if (providerId != null) 'providerId': providerId,
      'title': title,
      'description': description,
      'category': category,
      if (categoryId != null) 'categoryId': categoryId,
      if (categoryName != null) 'categoryName': categoryName,
      if (serviceId != null) 'serviceId': serviceId,
      if (serviceName != null) 'serviceName': serviceName,
      'subCategory': subCategory,
      if (serviceType != null) 'serviceType': serviceType,
      if (preferredDateType != null) 'preferredDateType': preferredDateType,
      if (preferredTimeRange != null) 'preferredTimeRange': preferredTimeRange,
      if (propertyType != null) 'propertyType': propertyType,
      if (floor != null) 'floor': floor,
      if (elevatorAvailable != null) 'elevatorAvailable': elevatorAvailable,
      if (parkingAvailable != null) 'parkingAvailable': parkingAvailable,
      if (buildingAge != null) 'buildingAge': buildingAge,
      if (materialProvidedBy != null) 'materialProvidedBy': materialProvidedBy,
      if (invoiceNeeded != null) 'invoiceNeeded': invoiceNeeded,
      if (addressNote != null) 'addressNote': addressNote,
      if (siteAccessType != null) 'siteAccessType': siteAccessType,
      if (photosRequiredStatus != null)
        'photosRequiredStatus': photosRequiredStatus,
      if (answers != null) 'answers': answers,
      if (siteConditions != null) 'siteConditions': siteConditions,
      'status': status.toString().split('.').last, // "pending", "active", vb.
      'priority': priority.toString().split('.').last,
      'jobType': jobType.toString().split('.').last,
      'urgency': urgency.toString().split('.').last,
      'materialStatus': materialStatus.toString().split('.').last,
      'equipmentNeed': equipmentNeed.toString().split('.').last,
      'paymentStatus': _paymentStatusToFirestore(paymentStatus),
      'paymentStage': paymentStage.toString().split('.').last,
      'isMockPayment': isMockPayment,
      if (isTestData != null) 'isTestData': isTestData,
      if (testRunId != null) 'testRunId': testRunId,
      if (customerActorKey != null) 'customerActorKey': customerActorKey,
      if (requesterActorKey != null) 'requesterActorKey': requesterActorKey,
      if (createdByActorKey != null) 'createdByActorKey': createdByActorKey,
      if (paymentProvider != null) 'paymentProvider': paymentProvider,
      if (paymentIntentId != null) 'paymentIntentId': paymentIntentId,
      if (paymentState != null) 'paymentState': paymentState,
      if (paymentReleaseStatus != null)
        'paymentReleaseStatus': paymentReleaseStatus,
      if (payoutStatus != null) 'payoutStatus': payoutStatus,
      if (mockPaymentConfirmedAt != null)
        'mockPaymentConfirmedAt': mockPaymentConfirmedAt,
      'riskTags': riskTags,
      'location': location,
      'fullAddress': fullAddress ?? location,
      if (customerPhone != null) 'customerPhone': customerPhone,
      'city': city,
      'district': district,
      'neighborhood': neighborhood,
      'coordinates': coordinates,
      'budgetMin': budgetMin,
      'budgetMax': budgetMax,
      'agreedPrice': agreedPrice,
      'physicalDiscoveryRequested': physicalDiscoveryRequested,
      'physicalDiscoveryPrice': physicalDiscoveryPrice,
      'requiresDiscovery': requiresDiscovery,
      'discoveryRequired': discoveryRequired,
      'discoveryReportCompleted': discoveryReportCompleted,
      if (discoveryStatus != null) 'discoveryStatus': discoveryStatus,
      'visibleToDiscoveryProviders': visibleToDiscoveryProviders,
      'visibleToNormalProviders': visibleToNormalProviders,
      'createdByAdminId': createdByAdminId,
      'impersonatedProviderId': impersonatedProviderId,
      'isProject': isProject,
      'requiredCrew': requiredCrew,
      'createdAt': createdAt,
      if (publishedAt != null) 'publishedAt': publishedAt,
      'updatedAt': updatedAt ?? DateTime.now(),
      'scheduledDate': scheduledDate,
      'completedDate': completedDate,
      'imageUrls': imageUrls,
      if (media != null) 'media': media,
      if (mediaCount != null) 'mediaCount': mediaCount,
      'hasMedia': hasMedia,
      'customerNote': customerNote,
      'providerNote': providerNote,
      'rating': rating,
      'discoveryData': discoveryData,
      'offerStatus': offerStatus,
      'addressHiddenUntilPayment': addressHiddenUntilPayment,
      if (locationText != null) 'locationText': locationText,
      if (publicLocationText != null) 'publicLocationText': publicLocationText,
      if (privateLocation != null) 'privateLocation': privateLocation,
      'addressLocked': addressLocked,
      'fullAddressHidden': fullAddressHidden,
      if (acceptedProviderId != null) 'acceptedProviderId': acceptedProviderId,
      if (acceptedOfferId != null) 'acceptedOfferId': acceptedOfferId,
      if (acceptedDiscoveryOfferId != null)
        'acceptedDiscoveryOfferId': acceptedDiscoveryOfferId,
      if (acceptedDiscoveryProviderId != null)
        'acceptedDiscoveryProviderId': acceptedDiscoveryProviderId,
      if (discoveryReasonCodes != null)
        'discoveryReasonCodes': discoveryReasonCodes,
      if (discoveryReport != null) 'discoveryReport': discoveryReport,
      if (parentDiscoveryJobId != null)
        'parentDiscoveryJobId': parentDiscoveryJobId,
      if (createdFromDiscoveryReport) 'createdFromDiscoveryReport': true,
      if (convertedJobIds != null) 'convertedJobIds': convertedJobIds,
      if (discoveryOperatorId != null)
        'discoveryOperatorId': discoveryOperatorId,
      if (discoveryPricing != null) 'discoveryPricing': discoveryPricing,
      if (discoveryTier != null) 'discoveryTier': discoveryTier,
      if (assignedDiscoveryOperatorId != null)
        'assignedDiscoveryOperatorId': assignedDiscoveryOperatorId,
      if (assignedDiscoveryOperatorName != null)
        'assignedDiscoveryOperatorName': assignedDiscoveryOperatorName,
      if (selectedDiscoveryOperatorId != null)
        'selectedDiscoveryOperatorId': selectedDiscoveryOperatorId,
      if (selectedDiscoveryOperatorName != null)
        'selectedDiscoveryOperatorName': selectedDiscoveryOperatorName,
      if (assignedTeamMemberId != null)
        'assignedTeamMemberId': assignedTeamMemberId,
      if (addressViewerUids != null) 'addressViewerUids': addressViewerUids,
      if (childJobIds != null) 'childJobIds': childJobIds,
      if (workPlanStatus != null) 'workPlanStatus': workPlanStatus,
      'customerActionRequired': customerActionRequired,
      if (customerActionType != null) 'customerActionType': customerActionType,
      if (customerExecutionModel != null)
        'customerExecutionModel': customerExecutionModel,
      if (executionModelStatus != null)
        'executionModelStatus': executionModelStatus,
      if (executionOwnerType != null) 'executionOwnerType': executionOwnerType,
      if (selectedTeamId != null) 'selectedTeamId': selectedTeamId,
      if (selectedTeamOfferId != null)
        'selectedTeamOfferId': selectedTeamOfferId,
      if (selectedTeamProjectId != null)
        'selectedTeamProjectId': selectedTeamProjectId,
      if (teamProjectPackageId != null)
        'teamProjectPackageId': teamProjectPackageId,
      if (activeTeamPackageId != null)
        'activeTeamPackageId': activeTeamPackageId,
      if (teamDelegationStatus != null)
        'teamDelegationStatus': teamDelegationStatus,
      if (dependencyJobIds != null) 'dependencyJobIds': dependencyJobIds,
      'canStartInParallel': canStartInParallel,
      if (phaseIndex != null) 'phaseIndex': phaseIndex,
      if (sequenceIndex != null) 'sequenceIndex': sequenceIndex,
      if (requiredTrade != null) 'requiredTrade': requiredTrade,
      if (requiredTradeId != null) 'requiredTradeId': requiredTradeId,
      if (requiredTradeName != null) 'requiredTradeName': requiredTradeName,
      'isProjectChild': isProjectChild,
      'catalogMappingRequired': catalogMappingRequired,
      'isDraftFromDiscovery': isDraftFromDiscovery,
      'customerApprovedForPublishing': customerApprovedForPublishing,
      'readyForCustomerApproval': readyForCustomerApproval,
      if (excludedProviderIds != null)
        'excludedProviderIds': excludedProviderIds,
      'offerCount': offerCount,
      if (etaMinutes != null) 'etaMinutes': etaMinutes,
      if (lastStatusAt != null) 'lastStatusAt': lastStatusAt,
      if (providerLocation != null) 'providerLocation': providerLocation,
      if (scope != null) 'scope': scope,
      if (scopeSummary != null) 'scopeSummary': scopeSummary,
      'scopeApprovedByCustomer': scopeApprovedByCustomer,
      if (activeChildJobId != null) 'activeChildJobId': activeChildJobId,
      if (activeParallelGroupIds != null)
        'activeParallelGroupIds': activeParallelGroupIds,
      if (nextChildJobId != null) 'nextChildJobId': nextChildJobId,
      if (completedChildCount != null)
        'completedChildCount': completedChildCount,
      if (totalRequiredChildCount != null)
        'totalRequiredChildCount': totalRequiredChildCount,
      if (progressPercent != null) 'progressPercent': progressPercent,
    };
  }

  static String _paymentStatusToFirestore(PaymentStatus status) {
    switch (status) {
      case PaymentStatus.pending:
        return 'pending';
      case PaymentStatus.mockPaid:
        return 'mock_paid';
      case PaymentStatus.odemeAlindi:
        return 'odemeAlindi';
      case PaymentStatus.isTamamlandi:
        return 'isTamamlandi';
      case PaymentStatus.odemeAlinmadi:
        return 'not_paid';
    }
  }

  /// Sentinel so [copyWith] can clear nullable privacy fields (null != keep).
  static const Object _copyKeep = Object();

  // CopyWith metodu
  JobCard copyWith({
    String? id,
    String? customerId,
    String? requesterType,
    String? requesterId,
    String? organizationId,
    String? serviceLocationId,
    String? customerName,
    String? customerPublicName,
    String? providerId,
    String? title,
    String? description,
    String? category,
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    String? subCategory,
    String? serviceType,
    String? preferredDateType,
    String? preferredTimeRange,
    String? propertyType,
    Object? floor = _copyKeep,
    String? elevatorAvailable,
    String? parkingAvailable,
    String? buildingAge,
    String? materialProvidedBy,
    String? invoiceNeeded,
    Object? addressNote = _copyKeep,
    String? siteAccessType,
    String? photosRequiredStatus,
    Map<String, dynamic>? answers,
    Map<String, dynamic>? siteConditions,
    JobStatus? status,
    JobPriority? priority,
    JobType? jobType,
    JobUrgency? urgency,
    MaterialStatus? materialStatus,
    EquipmentNeed? equipmentNeed,
    PaymentStatus? paymentStatus,
    PaymentStage? paymentStage,
    bool? isMockPayment,
    bool? isTestData,
    String? testRunId,
    String? customerActorKey,
    String? requesterActorKey,
    String? createdByActorKey,
    String? paymentProvider,
    String? paymentIntentId,
    String? paymentState,
    String? paymentReleaseStatus,
    String? payoutStatus,
    DateTime? mockPaymentConfirmedAt,
    List<String>? riskTags,
    String? location,
    Object? fullAddress = _copyKeep,
    Object? customerPhone = _copyKeep,
    String? city,
    String? district,
    String? neighborhood,
    Object? coordinates = _copyKeep,
    double? budgetMin,
    double? budgetMax,
    double? agreedPrice,
    bool? dispatchedToInternalTeam,
    bool? cleanzaManaged,
    bool? cleanzaOperationalJob,
    String? invitedProviderId,
    bool? physicalDiscoveryRequested,
    double? physicalDiscoveryPrice,
    bool? requiresDiscovery,
    bool? discoveryRequired,
    bool? discoveryReportCompleted,
    String? discoveryStatus,
    bool? visibleToDiscoveryProviders,
    bool? visibleToNormalProviders,
    String? createdByAdminId,
    String? impersonatedProviderId,
    bool? isProject,
    int? requiredCrew,
    DateTime? createdAt,
    DateTime? publishedAt,
    DateTime? updatedAt,
    DateTime? scheduledDate,
    DateTime? completedDate,
    List<String>? imageUrls,
    List<Map<String, dynamic>>? media,
    int? mediaCount,
    bool? hasMedia,
    String? customerNote,
    String? providerNote,
    double? rating,
    Map<String, dynamic>? discoveryData,
    String? offerStatus,
    bool? addressHiddenUntilPayment,
    String? firestoreStatus,
    String? locationText,
    String? publicLocationText,
    Object? privateLocation = _copyKeep,
    bool? addressLocked,
    bool? fullAddressHidden,
    String? acceptedProviderId,
    String? acceptedOfferId,
    String? acceptedDiscoveryOfferId,
    String? acceptedDiscoveryProviderId,
    List<String>? discoveryReasonCodes,
    Map<String, dynamic>? discoveryReport,
    String? parentDiscoveryJobId,
    bool? createdFromDiscoveryReport,
    List<String>? convertedJobIds,
    String? discoveryOperatorId,
    Map<String, dynamic>? discoveryPricing,
    String? discoveryTier,
    String? assignedDiscoveryOperatorId,
    String? assignedDiscoveryOperatorName,
    String? selectedDiscoveryOperatorId,
    String? selectedDiscoveryOperatorName,
    String? assignedTeamMemberId,
    List<String>? addressViewerUids,
    List<String>? childJobIds,
    String? workPlanStatus,
    bool? customerActionRequired,
    String? customerActionType,
    String? customerExecutionModel,
    String? executionModelStatus,
    String? executionOwnerType,
    String? selectedTeamId,
    String? selectedTeamOfferId,
    String? selectedTeamProjectId,
    String? teamProjectPackageId,
    String? activeTeamPackageId,
    String? teamDelegationStatus,
    List<String>? dependencyJobIds,
    bool? canStartInParallel,
    int? phaseIndex,
    int? sequenceIndex,
    String? requiredTrade,
    String? requiredTradeId,
    String? requiredTradeName,
    bool? isProjectChild,
    bool? catalogMappingRequired,
    bool? isDraftFromDiscovery,
    bool? customerApprovedForPublishing,
    bool? readyForCustomerApproval,
    List<String>? excludedProviderIds,
    JobWorkflowState? workflow,
    int? offerCount,
    int? etaMinutes,
    DateTime? lastStatusAt,
    Map<String, dynamic>? providerLocation,
    Map<String, dynamic>? scope,
    String? scopeSummary,
    bool? scopeApprovedByCustomer,
    String? activeChildJobId,
    List<String>? activeParallelGroupIds,
    String? nextChildJobId,
    int? completedChildCount,
    int? totalRequiredChildCount,
    int? progressPercent,
  }) {
    return JobCard(
      id: id ?? this.id,
      customerId: customerId ?? this.customerId,
      requesterType: requesterType ?? this.requesterType,
      requesterId: requesterId ?? this.requesterId,
      organizationId: organizationId ?? this.organizationId,
      serviceLocationId: serviceLocationId ?? this.serviceLocationId,
      customerName: customerName ?? this.customerName,
      customerPublicName: customerPublicName ?? this.customerPublicName,
      providerId: providerId ?? this.providerId,
      title: title ?? this.title,
      description: description ?? this.description,
      category: category ?? this.category,
      categoryId: categoryId ?? this.categoryId,
      categoryName: categoryName ?? this.categoryName,
      serviceId: serviceId ?? this.serviceId,
      serviceName: serviceName ?? this.serviceName,
      subCategory: subCategory ?? this.subCategory,
      serviceType: serviceType ?? this.serviceType,
      preferredDateType: preferredDateType ?? this.preferredDateType,
      preferredTimeRange: preferredTimeRange ?? this.preferredTimeRange,
      propertyType: propertyType ?? this.propertyType,
      floor: identical(floor, _copyKeep) ? this.floor : floor as String?,
      elevatorAvailable: elevatorAvailable ?? this.elevatorAvailable,
      parkingAvailable: parkingAvailable ?? this.parkingAvailable,
      buildingAge: buildingAge ?? this.buildingAge,
      materialProvidedBy: materialProvidedBy ?? this.materialProvidedBy,
      invoiceNeeded: invoiceNeeded ?? this.invoiceNeeded,
      addressNote: identical(addressNote, _copyKeep)
          ? this.addressNote
          : addressNote as String?,
      siteAccessType: siteAccessType ?? this.siteAccessType,
      photosRequiredStatus: photosRequiredStatus ?? this.photosRequiredStatus,
      answers: answers ?? this.answers,
      siteConditions: siteConditions ?? this.siteConditions,
      status: status ?? this.status,
      priority: priority ?? this.priority,
      jobType: jobType ?? this.jobType,
      urgency: urgency ?? this.urgency,
      materialStatus: materialStatus ?? this.materialStatus,
      equipmentNeed: equipmentNeed ?? this.equipmentNeed,
      paymentStatus: paymentStatus ?? this.paymentStatus,
      paymentStage: paymentStage ?? this.paymentStage,
      isMockPayment: isMockPayment ?? this.isMockPayment,
      isTestData: isTestData ?? this.isTestData,
      testRunId: testRunId ?? this.testRunId,
      customerActorKey: customerActorKey ?? this.customerActorKey,
      requesterActorKey: requesterActorKey ?? this.requesterActorKey,
      createdByActorKey: createdByActorKey ?? this.createdByActorKey,
      paymentProvider: paymentProvider ?? this.paymentProvider,
      paymentIntentId: paymentIntentId ?? this.paymentIntentId,
      paymentState: paymentState ?? this.paymentState,
      paymentReleaseStatus: paymentReleaseStatus ?? this.paymentReleaseStatus,
      payoutStatus: payoutStatus ?? this.payoutStatus,
      mockPaymentConfirmedAt:
          mockPaymentConfirmedAt ?? this.mockPaymentConfirmedAt,
      riskTags: riskTags ?? this.riskTags,
      location: location ?? this.location,
      fullAddress: identical(fullAddress, _copyKeep)
          ? this.fullAddress
          : fullAddress as String?,
      customerPhone: identical(customerPhone, _copyKeep)
          ? this.customerPhone
          : customerPhone as String?,
      city: city ?? this.city,
      district: district ?? this.district,
      neighborhood: neighborhood ?? this.neighborhood,
      coordinates: identical(coordinates, _copyKeep)
          ? this.coordinates
          : coordinates as Map<String, double>?,
      budgetMin: budgetMin ?? this.budgetMin,
      budgetMax: budgetMax ?? this.budgetMax,
      agreedPrice: agreedPrice ?? this.agreedPrice,
      dispatchedToInternalTeam:
          dispatchedToInternalTeam ?? this.dispatchedToInternalTeam,
      cleanzaManaged: cleanzaManaged ?? this.cleanzaManaged,
      jobKind: jobKind,
      isFixedPriceOrder: isFixedPriceOrder,
      cleanzaOperationalJob:
          cleanzaOperationalJob ?? this.cleanzaOperationalJob,
      invitedProviderId: invitedProviderId ?? this.invitedProviderId,
      physicalDiscoveryRequested:
          physicalDiscoveryRequested ?? this.physicalDiscoveryRequested,
      physicalDiscoveryPrice:
          physicalDiscoveryPrice ?? this.physicalDiscoveryPrice,
      requiresDiscovery: requiresDiscovery ?? this.requiresDiscovery,
      discoveryRequired: discoveryRequired ?? this.discoveryRequired,
      discoveryReportCompleted:
          discoveryReportCompleted ?? this.discoveryReportCompleted,
      discoveryStatus: discoveryStatus ?? this.discoveryStatus,
      visibleToDiscoveryProviders:
          visibleToDiscoveryProviders ?? this.visibleToDiscoveryProviders,
      visibleToNormalProviders:
          visibleToNormalProviders ?? this.visibleToNormalProviders,
      createdByAdminId: createdByAdminId ?? this.createdByAdminId,
      impersonatedProviderId:
          impersonatedProviderId ?? this.impersonatedProviderId,
      isProject: isProject ?? this.isProject,
      requiredCrew: requiredCrew ?? this.requiredCrew,
      createdAt: createdAt ?? this.createdAt,
      publishedAt: publishedAt ?? this.publishedAt,
      updatedAt: updatedAt ?? this.updatedAt,
      scheduledDate: scheduledDate ?? this.scheduledDate,
      completedDate: completedDate ?? this.completedDate,
      imageUrls: imageUrls ?? this.imageUrls,
      media: media ?? this.media,
      mediaCount: mediaCount ?? this.mediaCount,
      hasMedia: hasMedia ?? this.hasMedia,
      customerNote: customerNote ?? this.customerNote,
      providerNote: providerNote ?? this.providerNote,
      rating: rating ?? this.rating,
      discoveryData: discoveryData ?? this.discoveryData,
      offerStatus: offerStatus ?? this.offerStatus,
      addressHiddenUntilPayment:
          addressHiddenUntilPayment ?? this.addressHiddenUntilPayment,
      firestoreStatus: firestoreStatus ?? this.firestoreStatus,
      locationText: locationText ?? this.locationText,
      publicLocationText: publicLocationText ?? this.publicLocationText,
      privateLocation: identical(privateLocation, _copyKeep)
          ? this.privateLocation
          : privateLocation as String?,
      addressLocked: addressLocked ?? this.addressLocked,
      fullAddressHidden: fullAddressHidden ?? this.fullAddressHidden,
      acceptedProviderId: acceptedProviderId ?? this.acceptedProviderId,
      acceptedOfferId: acceptedOfferId ?? this.acceptedOfferId,
      acceptedDiscoveryOfferId:
          acceptedDiscoveryOfferId ?? this.acceptedDiscoveryOfferId,
      acceptedDiscoveryProviderId:
          acceptedDiscoveryProviderId ?? this.acceptedDiscoveryProviderId,
      discoveryReasonCodes: discoveryReasonCodes ?? this.discoveryReasonCodes,
      discoveryReport: discoveryReport ?? this.discoveryReport,
      parentDiscoveryJobId: parentDiscoveryJobId ?? this.parentDiscoveryJobId,
      createdFromDiscoveryReport:
          createdFromDiscoveryReport ?? this.createdFromDiscoveryReport,
      convertedJobIds: convertedJobIds ?? this.convertedJobIds,
      discoveryOperatorId: discoveryOperatorId ?? this.discoveryOperatorId,
      discoveryPricing: discoveryPricing ?? this.discoveryPricing,
      discoveryTier: discoveryTier ?? this.discoveryTier,
      assignedDiscoveryOperatorId:
          assignedDiscoveryOperatorId ?? this.assignedDiscoveryOperatorId,
      assignedDiscoveryOperatorName:
          assignedDiscoveryOperatorName ?? this.assignedDiscoveryOperatorName,
      selectedDiscoveryOperatorId:
          selectedDiscoveryOperatorId ?? this.selectedDiscoveryOperatorId,
      selectedDiscoveryOperatorName:
          selectedDiscoveryOperatorName ?? this.selectedDiscoveryOperatorName,
      assignedTeamMemberId: assignedTeamMemberId ?? this.assignedTeamMemberId,
      addressViewerUids: addressViewerUids ?? this.addressViewerUids,
      childJobIds: childJobIds ?? this.childJobIds,
      workPlanStatus: workPlanStatus ?? this.workPlanStatus,
      customerActionRequired:
          customerActionRequired ?? this.customerActionRequired,
      customerActionType: customerActionType ?? this.customerActionType,
      customerExecutionModel:
          customerExecutionModel ?? this.customerExecutionModel,
      executionModelStatus: executionModelStatus ?? this.executionModelStatus,
      executionOwnerType: executionOwnerType ?? this.executionOwnerType,
      selectedTeamId: selectedTeamId ?? this.selectedTeamId,
      selectedTeamOfferId: selectedTeamOfferId ?? this.selectedTeamOfferId,
      selectedTeamProjectId:
          selectedTeamProjectId ?? this.selectedTeamProjectId,
      teamProjectPackageId: teamProjectPackageId ?? this.teamProjectPackageId,
      activeTeamPackageId: activeTeamPackageId ?? this.activeTeamPackageId,
      teamDelegationStatus: teamDelegationStatus ?? this.teamDelegationStatus,
      dependencyJobIds: dependencyJobIds ?? this.dependencyJobIds,
      canStartInParallel: canStartInParallel ?? this.canStartInParallel,
      phaseIndex: phaseIndex ?? this.phaseIndex,
      sequenceIndex: sequenceIndex ?? this.sequenceIndex,
      requiredTrade: requiredTrade ?? this.requiredTrade,
      requiredTradeId: requiredTradeId ?? this.requiredTradeId,
      requiredTradeName: requiredTradeName ?? this.requiredTradeName,
      isProjectChild: isProjectChild ?? this.isProjectChild,
      catalogMappingRequired:
          catalogMappingRequired ?? this.catalogMappingRequired,
      isDraftFromDiscovery: isDraftFromDiscovery ?? this.isDraftFromDiscovery,
      customerApprovedForPublishing:
          customerApprovedForPublishing ?? this.customerApprovedForPublishing,
      readyForCustomerApproval:
          readyForCustomerApproval ?? this.readyForCustomerApproval,
      excludedProviderIds: excludedProviderIds ?? this.excludedProviderIds,
      workflow: workflow ?? this.workflow,
      offerCount: offerCount ?? this.offerCount,
      etaMinutes: etaMinutes ?? this.etaMinutes,
      lastStatusAt: lastStatusAt ?? this.lastStatusAt,
      providerLocation: providerLocation ?? this.providerLocation,
      scope: scope ?? this.scope,
      scopeSummary: scopeSummary ?? this.scopeSummary,
      scopeApprovedByCustomer:
          scopeApprovedByCustomer ?? this.scopeApprovedByCustomer,
      activeChildJobId: activeChildJobId ?? this.activeChildJobId,
      activeParallelGroupIds:
          activeParallelGroupIds ?? this.activeParallelGroupIds,
      nextChildJobId: nextChildJobId ?? this.nextChildJobId,
      completedChildCount: completedChildCount ?? this.completedChildCount,
      totalRequiredChildCount:
          totalRequiredChildCount ?? this.totalRequiredChildCount,
      progressPercent: progressPercent ?? this.progressPercent,
    );
  }

  // Helper metodlar
  String get budgetText {
    if (agreedPrice != null) {
      return '₺${agreedPrice!.toStringAsFixed(0)}';
    }
    if (budgetMin != null && budgetMax != null) {
      return '₺${budgetMin!.toStringAsFixed(0)} - ₺${budgetMax!.toStringAsFixed(0)}';
    }
    if (budgetMin != null) {
      return '₺${budgetMin!.toStringAsFixed(0)}+';
    }
    return 'Teklif Bekliyor';
  }

  bool get isUrgent => priority == JobPriority.urgent;
  bool get isPending => status == JobStatus.pending;
  bool get isActive =>
      status == JobStatus.active || status == JobStatus.inProgress;
  bool get isCompleted => status == JobStatus.completed;

  /// Firestore open statuses accept offers until assigned/closed.
  bool get isOpenForOffers => JobStatusMapper.isOpenForOffersJob(this);

  String providerVisibleLocation({
    required bool revealFullAddress,
    String? viewerUid,
  }) {
    if (viewerUid != null) {
      return JobAddressPrivacy.providerLocationLabel(
        this,
        viewerUid: viewerUid,
      );
    }
    return JobAddressPrivacy.providerLockedLocationLabel(this);
  }

  String get displayServiceType => serviceType ?? subCategory ?? category;

  List<Map<String, dynamic>> get mediaItems {
    return displayMedia
        .map(
          (item) => {
            'url': item.url,
            'type': item.isVideo ? 'video' : (item.isImage ? 'image' : 'file'),
            if (item.contentType != null) 'contentType': item.contentType,
            if (item.fileName != null) 'fileName': item.fileName,
          },
        )
        .toList();
  }

  List<JobMediaDisplayItem> get displayMedia =>
      JobMediaDisplayItem.fromSources(media: media, imageUrls: imageUrls);

  Future<List<JobMediaDisplayItem>> resolveMedia() =>
      JobMediaResolver.resolve(this);

  int get resolvedMediaCount {
    if (mediaCount != null && mediaCount! > 0) return mediaCount!;
    final displayCount = displayMedia.length;
    if (displayCount > 0) return displayCount;
    final mediaLen = media?.length ?? 0;
    if (mediaLen > 0) return mediaLen;
    return imageUrls?.length ?? 0;
  }

  bool get hasResolvedMedia => hasMedia || resolvedMediaCount > 0;

  List<String> providerIntakeSummaryLines({String? viewerUid}) {
    final lines = <String>[
      'Hizmet: ${JobDisplayFormatter.formatServiceLine(this)}',
    ];
    if (preferredDateType != null) {
      lines.add(
        'Tarih: ${JobDisplayFormatter.formatDatePreference(preferredDateType)}',
      );
    }
    if (preferredTimeRange != null) {
      lines.add(
        'Saat: ${JobDisplayFormatter.formatTimePreference(preferredTimeRange)}',
      );
    }
    final area = JobDisplayFormatter.formatLocationSummary(
      this,
      viewerUid: viewerUid,
    );
    if (area.isNotEmpty) lines.add('Konum: $area');
    if (hasResolvedMedia) lines.add('${resolvedMediaCount} foto/video');
    lines.add('Durum: ${JobDisplayFormatter.formatOfferStatus(offerStatus)}');
    if (addressHiddenUntilPayment) {
      lines.add('Tam adres teklif/kabul sonrası');
    }
    return lines;
  }
}
