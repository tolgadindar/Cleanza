import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory electricalDomain() {
  const cat = 'elektrik';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeElektrik,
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
    displayNameTr: 'Elektrik',
    aliases: const ['electric'],
    linkedServiceIds: const ['elektrik'],
    linkedMasterCategoryIds: const ['elektrik'],
    subcategories: [
      sub(
        'socket_switch',
        cat,
        'Priz / anahtar',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'light_fixture',
        cat,
        'Aydınlatma armatürü',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub('lighting', cat, 'Aydınlatma', DiscoveryLevel.k0, schemas: schemas),
      sub(
        'fuse_panel',
        cat,
        'Sigorta / pano',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['whole_installation'],
      ),
      sub(
        'residual_current_protection',
        cat,
        'Kaçak akım koruması',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'cable_line_installation',
        cat,
        'Kablo / hat çekimi',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'electrical_fault',
        cat,
        'Arıza',
        DiscoveryLevel.k1,
        schemas: schemas,
        emergency: true,
      ),
      sub(
        'bell_camera',
        cat,
        'Zil / kamera',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'appliance_connection',
        cat,
        'Cihaz bağlantısı',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
    ],
  );
}
