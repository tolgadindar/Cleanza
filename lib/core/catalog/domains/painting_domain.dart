import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory paintingDomain() {
  const cat = 'boya_badana';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeBoya,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryPaintLarge,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryPaintLarge,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalDirect,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'Boya / Badana',
    aliases: const ['boya', 'painting', 'boya badana'],
    linkedServiceIds: const ['boya_badana'],
    linkedMasterCategoryIds: const ['boya_badana'],
    subcategories: [
      sub('single_room', cat, 'Tek oda', DiscoveryLevel.k0, schemas: schemas),
      sub('full_home', cat, 'Tüm ev', DiscoveryLevel.k2, schemas: schemas),
      sub('ceiling', cat, 'Tavan', DiscoveryLevel.k1, schemas: schemas),
      sub(
        'exterior',
        cat,
        'Dış cephe',
        DiscoveryLevel.k2,
        schemas: schemas,
        escalate: const ['height_risk', 'scaffold'],
      ),
      sub('damp_mould', cat, 'Nem / küf', DiscoveryLevel.k2, schemas: schemas),
      sub(
        'plaster_render',
        cat,
        'Sıva / alçı',
        DiscoveryLevel.k2,
        schemas: schemas,
        linked: const ['alci_siva'],
      ),
      sub(
        'wallpaper',
        cat,
        'Duvar kağıdı',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub('touch_up', cat, 'Rötuş', DiscoveryLevel.k0, schemas: schemas),
      sub(
        'decorative_paint',
        cat,
        'Dekoratif boya',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
    ],
  );
}
