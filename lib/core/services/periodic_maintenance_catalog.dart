import 'service_catalog.dart';

enum PeriodicMaintenanceKind {
  preventiveMaintenance,
  authorizedPeriodicInspection,
}

extension PeriodicMaintenanceKindX on PeriodicMaintenanceKind {
  String get storageKey {
    switch (this) {
      case PeriodicMaintenanceKind.preventiveMaintenance:
        return 'preventive_maintenance';
      case PeriodicMaintenanceKind.authorizedPeriodicInspection:
        return 'authorized_periodic_inspection';
    }
  }

  String get labelTr {
    switch (this) {
      case PeriodicMaintenanceKind.preventiveMaintenance:
        return 'Önleyici bakım';
      case PeriodicMaintenanceKind.authorizedPeriodicInspection:
        return 'Yetkili periyodik kontrol';
    }
  }

  bool get requiresSpecialistAuthorization =>
      this == PeriodicMaintenanceKind.authorizedPeriodicInspection;
}

class PeriodicMaintenancePlanType {
  const PeriodicMaintenancePlanType({
    required this.planTypeId,
    required this.displayNameTr,
    required this.defaultPackageCategoryIds,
  });

  final String planTypeId;
  final String displayNameTr;

  /// Existing Cleanza service category IDs used to generate work packages.
  final List<String> defaultPackageCategoryIds;
}

class PeriodicMaintenanceWorkPackageSpec {
  const PeriodicMaintenanceWorkPackageSpec({
    required this.packageId,
    required this.categoryId,
    required this.displayNameTr,
    required this.kind,
    this.requiredSpecialistCapability,
  });

  final String packageId;
  final String categoryId;
  final String displayNameTr;
  final PeriodicMaintenanceKind kind;
  final String? requiredSpecialistCapability;
}

class PeriodicMaintenanceCatalog {
  PeriodicMaintenanceCatalog._();

  static const categoryId = 'periodic_maintenance';
  static const categoryNameTr = 'Periyodik Bakım';

  static const specialistCapabilityId =
      'authorized_periodic_control_specialist';

  static const List<PeriodicMaintenancePlanType> planTypes = [
    PeriodicMaintenancePlanType(
      planTypeId: 'home_maintenance',
      displayNameTr: 'Ev bakımı',
      defaultPackageCategoryIds: ['elektrik', 'tesisat', 'klima', 'temizlik'],
    ),
    PeriodicMaintenancePlanType(
      planTypeId: 'seasonal_maintenance',
      displayNameTr: 'Mevsimsel bakım',
      defaultPackageCategoryIds: ['klima', 'peyzaj', 'temizlik'],
    ),
    PeriodicMaintenancePlanType(
      planTypeId: 'apartment_site_maintenance',
      displayNameTr: 'Apartman / site bakımı',
      defaultPackageCategoryIds: [
        'elektrik',
        'tesisat',
        'temizlik',
        'pest_control',
      ],
    ),
    PeriodicMaintenancePlanType(
      planTypeId: 'office_branch_maintenance',
      displayNameTr: 'Ofis / şube bakımı',
      defaultPackageCategoryIds: ['elektrik', 'klima', 'temizlik'],
    ),
    PeriodicMaintenancePlanType(
      planTypeId: 'hospitality_business_maintenance',
      displayNameTr: 'Otel / işletme bakımı',
      defaultPackageCategoryIds: [
        'temizlik',
        'klima',
        'tesisat',
        'pest_control',
      ],
    ),
    PeriodicMaintenancePlanType(
      planTypeId: 'warehouse_facility_maintenance',
      displayNameTr: 'Depo / tesis bakımı',
      defaultPackageCategoryIds: ['elektrik', 'tesisat', 'pest_control'],
    ),
    PeriodicMaintenancePlanType(
      planTypeId: 'technical_system_maintenance',
      displayNameTr: 'Teknik sistem bakımı',
      defaultPackageCategoryIds: ['elektrik', 'klima', 'tesisat'],
    ),
  ];

  static PeriodicMaintenancePlanType? planById(String? id) {
    final key = (id ?? '').trim();
    for (final p in planTypes) {
      if (p.planTypeId == key) return p;
    }
    return null;
  }

  /// Builds work-package specs from existing Cleanza categories.
  /// Official inspection packages require specialist authorization.
  static List<PeriodicMaintenanceWorkPackageSpec> generateWorkPackages({
    required String planTypeId,
    PeriodicMaintenanceKind kind =
        PeriodicMaintenanceKind.preventiveMaintenance,
    List<String>? overrideCategoryIds,
  }) {
    final plan = planById(planTypeId);
    final cats =
        overrideCategoryIds ?? plan?.defaultPackageCategoryIds ?? const [];
    final out = <PeriodicMaintenanceWorkPackageSpec>[];
    for (final cat in cats) {
      final official = kind.requiresSpecialistAuthorization;
      out.add(
        PeriodicMaintenanceWorkPackageSpec(
          packageId: '${planTypeId}__$cat',
          categoryId: cat,
          displayNameTr: _labelForCategory(cat),
          kind: kind,
          requiredSpecialistCapability: official
              ? specialistCapabilityId
              : null,
        ),
      );
    }
    return out;
  }

  static String _labelForCategory(String categoryId) {
    switch (categoryId) {
      case 'elektrik':
        return 'Elektrik bakımı';
      case 'tesisat':
        return 'Tesisat bakımı';
      case 'klima':
        return 'HVAC bakımı';
      case 'temizlik':
        return 'Temizlik paketi';
      case 'peyzaj':
        return 'Peyzaj bakımı';
      case 'pest_control':
        return 'Haşere kontrolü';
      default:
        return categoryId;
    }
  }

  /// Provider may only claim packages they are authorized for.
  static bool providerCanClaimPackage({
    required PeriodicMaintenanceWorkPackageSpec package,
    required Set<String> providerCategoryIds,
    required Set<String> providerCapabilityIds,
  }) {
    if (!providerCategoryIds.contains(package.categoryId)) {
      return false;
    }
    final req = package.requiredSpecialistCapability;
    if (req != null && req.isNotEmpty) {
      return providerCapabilityIds.contains(req);
    }
    return true;
  }

  static ServiceTypeConfig get catalogConfig => const ServiceTypeConfig(
    serviceId: categoryId,
    serviceName: categoryNameTr,
    family: ServiceFamily.repairTechnical,
    fulfillmentModel: FulfillmentModel.recurringService,
    pricingModel: PricingModel.recurringContract,
    supportsRecurring: true,
    supportsCorporateJob: true,
    supportsTeamJob: true,
    teamEligible: true,
    canRequireDiscovery: true,
    allowedProviderRoles: [
      'provider_normal',
      'authorized_periodic_control_specialist',
    ],
    // Usta belge sistemi (operatör onayı 2026-08-03) — bkz.
    // service_catalog.dart'taki aynı kategori girdisi; iki tanım
    // birbirinden bağımsız oluşturulduğu için elle senkron tutulmalı.
    requiredProviderDocuments: ['periyodik_kontrol_yetki_belgesi'],
    regulatedWorkIndicators: [
      'resmi_kontrol',
      'topraklama_raporu',
      'kaldirma_ekipmani_raporu',
      'authorized_periodic_inspection',
    ],
    intakeFormSchemaId: 'intake_periodic_maintenance',
    workflowTemplateId: 'recurring_service',
    riskLevel: 'medium',
    safetyNotes:
        'Her iş paketi kendi kategorisine yetkili ustaya açılır; resmi kontrol paketleri uzman yetkisi ister.',
    aliases: [
      'periyodik bakim',
      'periodic_maintenance',
      'bakim plani',
      'önleyici bakim',
      'onleyici bakim',
    ],
  );
}

/// Initial plan configuration (no recurrence scheduler in this stage).
class PeriodicMaintenancePlanConfig {
  const PeriodicMaintenancePlanConfig({
    required this.planTypeId,
    required this.kind,
    required this.workPackages,
    this.organizationId,
    this.serviceLocationId,
    this.oneTimePreferred = false,
  });

  final String planTypeId;
  final PeriodicMaintenanceKind kind;
  final List<PeriodicMaintenanceWorkPackageSpec> workPackages;
  final String? organizationId;
  final String? serviceLocationId;
  final bool oneTimePreferred;

  factory PeriodicMaintenancePlanConfig.fromPlanType({
    required String planTypeId,
    PeriodicMaintenanceKind kind =
        PeriodicMaintenanceKind.preventiveMaintenance,
    String? organizationId,
    String? serviceLocationId,
    bool oneTimePreferred = false,
    List<String>? overrideCategoryIds,
  }) {
    return PeriodicMaintenancePlanConfig(
      planTypeId: planTypeId,
      kind: kind,
      organizationId: organizationId,
      serviceLocationId: serviceLocationId,
      oneTimePreferred: oneTimePreferred,
      workPackages: PeriodicMaintenanceCatalog.generateWorkPackages(
        planTypeId: planTypeId,
        kind: kind,
        overrideCategoryIds: overrideCategoryIds,
      ),
    );
  }

  Map<String, dynamic> toMap() => {
    'planTypeId': planTypeId,
    'kind': kind.storageKey,
    'organizationId': organizationId,
    'serviceLocationId': serviceLocationId,
    'oneTimePreferred': oneTimePreferred,
    'schedulerEnabled': true,
    'workPackages': workPackages
        .map(
          (p) => {
            'packageId': p.packageId,
            'categoryId': p.categoryId,
            'displayNameTr': p.displayNameTr,
            'kind': p.kind.storageKey,
            if (p.requiredSpecialistCapability != null)
              'requiredSpecialistCapability': p.requiredSpecialistCapability,
          },
        )
        .toList(),
  };
}
