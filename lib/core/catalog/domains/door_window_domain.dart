import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory doorWindowDomain() {
  const cat = 'kapi_pencere';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeMontaj,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryTadilat,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryTadilat,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalDirect,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'Kapı / Pencere',
    aliases: const ['door_window', 'kapi pencere'],
    linkedServiceIds: const [],
    linkedMasterCategoryIds: const ['kapi_pencere'],
    subcategories: [
      sub(
        'lock',
        cat,
        'Kilit',
        DiscoveryLevel.k0,
        schemas: schemas,
        emergency: true,
      ),
      sub('hinge', cat, 'Menteşe', DiscoveryLevel.k0, schemas: schemas),
      sub(
        'door_adjustment',
        cat,
        'Kapı ayarı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'window_repair',
        cat,
        'Pencere tamiri',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'pvc_window',
        cat,
        'PVC pencere',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
      sub(
        'insect_screen',
        cat,
        'Sineklik',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'glass_replacement',
        cat,
        'Cam değişimi',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
      sub(
        'measured_production',
        cat,
        'Ölçülü üretim',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
    ],
  );
}
