import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory installationDomain() {
  const cat = 'montaj';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeMontaj,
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
    displayNameTr: 'Montaj',
    aliases: const ['installation', 'montaj_kurulum'],
    linkedServiceIds: const ['montaj'],
    linkedMasterCategoryIds: const ['montaj_kurulum'],
    subcategories: [
      sub(
        'furniture',
        cat,
        'Mobilya montajı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub('tv_mount', cat, 'TV montajı', DiscoveryLevel.k0, schemas: schemas),
      sub('shelf', cat, 'Raf montajı', DiscoveryLevel.k0, schemas: schemas),
      sub(
        'curtain_cornice',
        cat,
        'Perde / korniş',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'built_in_appliance',
        cat,
        'Ankastre cihaz',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['unknown_wall_floor'],
      ),
      sub(
        'shower_cabin',
        cat,
        'Duşakabin',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'door_accessory',
        cat,
        'Kapı aksesuarı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'small_accessory',
        cat,
        'Küçük aksesuar',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'office_equipment',
        cat,
        'Ofis ekipmanı',
        DiscoveryLevel.k1,
        schemas: schemas,
        corporate: true,
      ),
    ],
  );
}
