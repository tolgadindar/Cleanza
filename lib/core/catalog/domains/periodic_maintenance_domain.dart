import '../catalog_models.dart';
import '../discovery_level.dart';
import '../roles_bridge.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory periodicMaintenanceDomain() {
  const cat = 'periodic_maintenance';
  final preventive = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakePeriodicMaintenance,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryAppliance,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryAppliance,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidencePeriodic,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityPeriodic,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalPeriodic,
  );
  final official = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakePeriodicMaintenance,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryAppliance,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryAppliance,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidencePeriodic,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityPeriodic,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalPeriodic,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'Periyodik Bakım',
    aliases: const [
      'periyodik bakim',
      'periyodik_bakim',
      'periodic maintenance',
    ],
    linkedServiceIds: const ['periodic_maintenance'],
    linkedMasterCategoryIds: const ['periodic_maintenance'],
    subcategories: [
      sub(
        'home_maintenance_checkup',
        cat,
        'Ev bakım kontrolü',
        DiscoveryLevel.k1,
        schemas: preventive,
        providers: RolesBridge.regulatedPeriodic,
        preventive: true,
        recurring: true,
      ),
      sub(
        'apartment_site_maintenance',
        cat,
        'Apartman / site bakımı',
        DiscoveryLevel.k2,
        schemas: preventive,
        providers: RolesBridge.regulatedPeriodic,
        preventive: true,
        corporate: true,
        recurring: true,
      ),
      sub(
        'business_maintenance',
        cat,
        'İşyeri bakımı',
        DiscoveryLevel.k2,
        schemas: preventive,
        providers: RolesBridge.regulatedPeriodic,
        preventive: true,
        corporate: true,
        recurring: true,
      ),
      sub(
        'ac_boiler_plan',
        cat,
        'Klima / kombi planı',
        DiscoveryLevel.k1,
        schemas: preventive,
        providers: RolesBridge.regulatedPeriodic,
        preventive: true,
        recurring: true,
      ),
      sub(
        'plumbing_electrical_inspection',
        cat,
        'Tesisat / elektrik muayenesi',
        DiscoveryLevel.k2,
        schemas: preventive,
        providers: RolesBridge.regulatedPeriodic,
        preventive: true,
      ),
      sub(
        'official_periodic_control',
        cat,
        'Resmi periyodik kontrol',
        DiscoveryLevel.k3,
        schemas: official,
        providers: RolesBridge.regulatedPeriodic,
        credentials: const ['official_periodic_authorization'],
        officialPeriodic: true,
        aliases: const ['authorized_periodic_inspection'],
      ),
    ],
  );
}
