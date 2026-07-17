import 'service_catalog.dart';

/// Canonical pest-control subservices under category [pest_control].
class PestControlSubservice {
  const PestControlSubservice({
    required this.serviceId,
    required this.displayNameTr,
    this.supportsRecurring = true,
  });

  final String serviceId;
  final String displayNameTr;
  final bool supportsRecurring;
}

class PestControlCatalog {
  PestControlCatalog._();

  static const categoryId = 'pest_control';
  static const categoryNameTr = 'İlaçlama / Haşere';
  static const legacyServiceId = 'ilaclama';

  /// Regulated document / verification keys (server + client eligibility).
  static const requiredDocuments = <String>[
    'pest_application_permit',
    'ilaclama_yetki_belgesi',
    'biyosidal_uygulama_belgesi',
  ];

  static const verificationFields = <String>[
    'applicationPermit',
    'permitExpiryDate',
    'responsibleManager',
    'applicatorIdentity',
    'productAuthorizationRecords',
    'permittedServiceScope',
  ];

  static const List<PestControlSubservice> subservices = [
    PestControlSubservice(
      serviceId: 'cockroach_and_ant',
      displayNameTr: 'Hamamböceği ve karınca',
    ),
    PestControlSubservice(serviceId: 'bedbug', displayNameTr: 'Tahta kurusu'),
    PestControlSubservice(
      serviceId: 'flea_and_tick',
      displayNameTr: 'Pire ve kene',
    ),
    PestControlSubservice(
      serviceId: 'mosquito_and_fly',
      displayNameTr: 'Sivrisinek ve sinek',
    ),
    PestControlSubservice(
      serviceId: 'rodent_control',
      displayNameTr: 'Kemirgen mücadelesi',
    ),
    PestControlSubservice(
      serviceId: 'moth_and_storage_pests',
      displayNameTr: 'Güve ve depo zararlıları',
    ),
    PestControlSubservice(
      serviceId: 'general_pest_inspection',
      displayNameTr: 'Genel haşere keşfi',
      supportsRecurring: false,
    ),
    PestControlSubservice(
      serviceId: 'building_common_area_pest_control',
      displayNameTr: 'Bina ortak alan ilaçlama',
    ),
    PestControlSubservice(
      serviceId: 'recurring_pest_control_plan',
      displayNameTr: 'Periyodik ilaçlama planı',
    ),
  ];

  static List<String> get subserviceIds =>
      subservices.map((s) => s.serviceId).toList(growable: false);

  static PestControlSubservice? byId(String? id) {
    final key = (id ?? '').trim();
    if (key.isEmpty) return null;
    for (final s in subservices) {
      if (s.serviceId == key) return s;
    }
    return null;
  }

  static bool isPestControlService(String? serviceId, {String? categoryId}) {
    final sid = (serviceId ?? '').trim();
    final cid = (categoryId ?? '').trim();
    if (cid == PestControlCatalog.categoryId || cid == legacyServiceId) {
      return true;
    }
    if (sid == PestControlCatalog.categoryId || sid == legacyServiceId) {
      return true;
    }
    return byId(sid) != null;
  }

  static ServiceTypeConfig get catalogConfig => const ServiceTypeConfig(
    serviceId: categoryId,
    serviceName: categoryNameTr,
    family: ServiceFamily.pestControl,
    fulfillmentModel: FulfillmentModel.fixedPriceDirect,
    pricingModel: PricingModel.fixedPrice,
    requiresDiagnosticDefault: false,
    supportsFixedPrice: true,
    supportsRecurring: true,
    supportsCorporateJob: true,
    allowedProviderRoles: ['provider_normal', 'licensed_pest_control'],
    requiredProviderDocuments: requiredDocuments,
    intakeFormSchemaId: 'intake_pest_control',
    discoveryFormSchemaId: 'discovery_pest',
    workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'high',
    safetyNotes:
        'Yalnızca yetkili ilaçlama işletmeleri / uygulayıcılar teklif verebilir.',
    aliases: [
      'ilaclama',
      'haşere',
      'hasere',
      'pest_control',
      'hamam bocegi',
      'karinca',
      'fare',
      'kemirgen',
      'tahta kurusu',
      'pire',
    ],
  );
}

/// Verified pest-control business / applicator credentials.
class PestControlVerification {
  const PestControlVerification({
    required this.providerId,
    this.hasApplicationPermit = false,
    this.permitExpiryDate,
    this.responsibleManager,
    this.applicatorIdentity,
    this.productAuthorizationRecords = const [],
    this.permittedServiceScope = const [],
    this.approvedDocumentIds = const [],
  });

  final String providerId;
  final bool hasApplicationPermit;
  final DateTime? permitExpiryDate;
  final String? responsibleManager;
  final String? applicatorIdentity;
  final List<String> productAuthorizationRecords;
  final List<String> permittedServiceScope;
  final List<String> approvedDocumentIds;

  bool isPermitValid({DateTime? now}) {
    if (!hasApplicationPermit) return false;
    final expiry = permitExpiryDate;
    if (expiry == null) return false;
    return expiry.isAfter(now ?? DateTime.now());
  }

  bool coversSubservice(String? subserviceId) {
    final id = (subserviceId ?? '').trim();
    if (id.isEmpty) return permittedServiceScope.isEmpty;
    if (permittedServiceScope.isEmpty) return true;
    return permittedServiceScope.contains(id) ||
        permittedServiceScope.contains(PestControlCatalog.categoryId);
  }

  bool get hasResponsibleParties =>
      (responsibleManager ?? '').trim().isNotEmpty &&
      (applicatorIdentity ?? '').trim().isNotEmpty;

  bool get hasProductRecords => productAuthorizationRecords.isNotEmpty;

  bool hasRequiredDocuments() {
    for (final doc in PestControlCatalog.requiredDocuments) {
      if (!approvedDocumentIds.contains(doc)) return false;
    }
    return true;
  }
}

class PestControlEligibility {
  PestControlEligibility._();

  static PestControlEligibilityDecision evaluate({
    required PestControlVerification verification,
    String? subserviceId,
    DateTime? now,
    bool isNormalProviderWithoutPestLicense = false,
  }) {
    final reasons = <String>[];
    if (isNormalProviderWithoutPestLicense) {
      reasons.add('pest_license_required');
    }
    if (!verification.isPermitValid(now: now)) {
      reasons.add('permit_missing_or_expired');
    }
    if (!verification.hasResponsibleParties) {
      reasons.add('responsible_parties_incomplete');
    }
    if (!verification.hasProductRecords) {
      reasons.add('product_authorization_missing');
    }
    if (!verification.hasRequiredDocuments()) {
      reasons.add('required_documents_missing');
    }
    if (!verification.coversSubservice(subserviceId)) {
      reasons.add('service_scope_denied');
    }
    return PestControlEligibilityDecision(
      isEligible: reasons.isEmpty,
      reasons: reasons,
    );
  }
}

class PestControlEligibilityDecision {
  const PestControlEligibilityDecision({
    required this.isEligible,
    required this.reasons,
  });

  final bool isEligible;
  final List<String> reasons;
}
