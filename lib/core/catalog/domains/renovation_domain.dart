import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory renovationDomain() {
  const cat = 'tadilat';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeTadilat,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryTadilat,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryTadilat,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageRenovation,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalDiscovery,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'Tadilat',
    aliases: const ['renovation'],
    linkedServiceIds: const [
      'tadilat',
      'banyo_tadilati',
      'mutfak_tadilati',
      'fayans_seramik',
      'kucuk_tamir',
    ],
    linkedMasterCategoryIds: const [
      'kucuk_tadilat',
      'banyo_wc',
      'mutfak_sistemleri',
      'fayans_seramik',
      'zemin_kaplama',
    ],
    subcategories: [
      sub(
        'small_repair',
        cat,
        'Küçük tamir',
        DiscoveryLevel.k1,
        schemas: schemas,
        linked: const ['kucuk_tamir'],
      ),
      sub(
        'bathroom_renovation',
        cat,
        'Banyo tadilatı',
        DiscoveryLevel.k2,
        schemas: CatalogSchemaRefs(
          customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeTadilat,
          remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryBathroom,
          onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryBathroom,
          offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
          evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
          qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
          workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageRenovation,
          legalMatrixKey: CatalogSchemaKeyRegistry.legalDiscovery,
        ),
        linked: const ['banyo_tadilati'],
      ),
      sub(
        'kitchen_renovation',
        cat,
        'Mutfak tadilatı',
        DiscoveryLevel.k2,
        schemas: CatalogSchemaRefs(
          customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeTadilat,
          remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryKitchen,
          onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryKitchen,
          offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
          evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
          qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
          workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageRenovation,
          legalMatrixKey: CatalogSchemaKeyRegistry.legalDiscovery,
        ),
        linked: const ['mutfak_tadilati'],
      ),
      sub(
        'tile_ceramic',
        cat,
        'Fayans / seramik',
        DiscoveryLevel.k2,
        schemas: CatalogSchemaRefs(
          customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeFayans,
          remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryTile,
          onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryTile,
          offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
          evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
          qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
          workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageRenovation,
          legalMatrixKey: CatalogSchemaKeyRegistry.legalDiscovery,
        ),
        linked: const ['fayans_seramik'],
      ),
      sub(
        'flooring',
        cat,
        'Zemin kaplama',
        DiscoveryLevel.k2,
        schemas: CatalogSchemaRefs(
          customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeTadilat,
          remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryFloor,
          onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryFloor,
          offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
          evidenceSchemaId: CatalogSchemaKeyRegistry.evidenceGeneric,
          qualityChecklistId: CatalogSchemaKeyRegistry.qualityGeneric,
          workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageRenovation,
          legalMatrixKey: CatalogSchemaKeyRegistry.legalDiscovery,
        ),
      ),
      sub('drywall', cat, 'Alçıpan', DiscoveryLevel.k2, schemas: schemas),
      sub(
        'wall_demolition',
        cat,
        'Duvar yıkımı',
        DiscoveryLevel.k2,
        schemas: schemas,
        linked: const ['kirim_sokum'],
      ),
      sub(
        'door_window_renovation',
        cat,
        'Kapı / pencere tadilatı',
        DiscoveryLevel.k2,
        schemas: schemas,
      ),
      sub(
        'complete_renovation',
        cat,
        'Komple tadilat',
        DiscoveryLevel.k2,
        schemas: schemas,
        escalate: const ['mandatory_onsite'],
      ),
    ],
  );
}
