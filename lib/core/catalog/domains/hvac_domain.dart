import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory hvacDomain() {
  const cat = 'klima';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeKlima,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryAppliance,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryAppliance,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalDirect,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'Kombi ve Klima',
    aliases: const [
      'kombi ve klima',
      'combi_heating',
      'klima_havalandirma',
      'dogalgaz_isitma',
    ],
    linkedServiceIds: const ['klima'],
    linkedMasterCategoryIds: const ['klima_havalandirma', 'dogalgaz_isitma'],
    subcategories: [
      sub(
        'ac_installation',
        cat,
        'Klima montajı',
        DiscoveryLevel.k2,
        schemas: schemas,
        escalate: const ['gas_safety', 'multi_unit'],
      ),
      sub(
        'ac_maintenance',
        cat,
        'Klima bakımı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'gas_performance',
        cat,
        'Gaz / performans',
        DiscoveryLevel.k2,
        schemas: schemas,
        credentials: const ['gas_safety'],
        escalate: const ['regulated_gas'],
      ),
      sub(
        'ac_fault',
        cat,
        'Klima arızası',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'boiler_maintenance',
        cat,
        'Kombi bakımı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'boiler_fault',
        cat,
        'Kombi arızası',
        DiscoveryLevel.k1,
        schemas: schemas,
        emergency: true,
      ),
      sub(
        'radiator_cleaning',
        cat,
        'Radyatör temizliği',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub('thermostat', cat, 'Termostat', DiscoveryLevel.k0, schemas: schemas),
    ],
  );
}
