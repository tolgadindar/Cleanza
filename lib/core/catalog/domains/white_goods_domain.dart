import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory whiteGoodsDomain() {
  const cat = 'beyaz_esya';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeBeyazEsya,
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
    displayNameTr: 'Beyaz Eşya',
    aliases: const ['beyaz esya'],
    linkedServiceIds: const ['beyaz_esya'],
    linkedMasterCategoryIds: const ['montaj_kurulum'],
    subcategories: [
      sub(
        'washing_machine',
        cat,
        'Çamaşır makinesi',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'dishwasher',
        cat,
        'Bulaşık makinesi',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'refrigerator',
        cat,
        'Buzdolabı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub('oven', cat, 'Fırın', DiscoveryLevel.k0, schemas: schemas),
      sub('hob', cat, 'Ocak', DiscoveryLevel.k0, schemas: schemas),
      sub(
        'dryer',
        cat,
        'Kurutma makinesi',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'white_goods_installation',
        cat,
        'Kurulum',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'white_goods_fault',
        cat,
        'Arıza',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'white_goods_connection',
        cat,
        'Bağlantı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'part_replacement',
        cat,
        'Parça değişimi',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['built_in', 'multi_device'],
      ),
    ],
  );
}
