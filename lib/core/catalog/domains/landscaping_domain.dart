import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory landscapingDomain() {
  const cat = 'peyzaj';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeTemizlik,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryCleaningLarge,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryCleaningLarge,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalDirect,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'Peyzaj',
    aliases: const ['bahce_dis', 'landscaping'],
    linkedServiceIds: const [],
    linkedMasterCategoryIds: const ['bahce_dis'],
    subcategories: [
      sub(
        'garden_maintenance',
        cat,
        'Bahçe bakımı',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub('lawn_mowing', cat, 'Çim biçme', DiscoveryLevel.k1, schemas: schemas),
      sub('pruning', cat, 'Budama', DiscoveryLevel.k1, schemas: schemas),
      sub(
        'irrigation',
        cat,
        'Sulama sistemi',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
      sub(
        'plant_soil',
        cat,
        'Bitki / toprak',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
      sub(
        'landscape_design',
        cat,
        'Peyzaj tasarımı',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
      sub(
        'seasonal_maintenance',
        cat,
        'Mevsimsel bakım',
        DiscoveryLevel.k1,
        schemas: schemas,
        recurring: true,
      ),
    ],
  );
}
