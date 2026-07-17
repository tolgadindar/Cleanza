import '../catalog_models.dart';
import '../discovery_level.dart';
import '../roles_bridge.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory pestControlDomain() {
  const cat = 'pest_control';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakePestControl,
    remoteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryPest,
    onsiteDiscoverySchemaId: CatalogSchemaKeyRegistry.discoveryPest,
    offerSchemaId: CatalogSchemaKeyRegistry.offerGeneric,
    evidenceSchemaId: CatalogSchemaKeyRegistry.evidencePest,
    qualityChecklistId: CatalogSchemaKeyRegistry.qualityPest,
    workPackageTemplateId: CatalogSchemaKeyRegistry.workPackageGeneric,
    legalMatrixKey: CatalogSchemaKeyRegistry.legalPest,
  );
  return CanonicalCategory(
    id: cat,
    displayNameTr: 'İlaçlama / Haşere',
    aliases: const ['ilaclama', 'ilaçlama', 'hasere'],
    linkedServiceIds: const ['pest_control'],
    linkedMasterCategoryIds: const ['pest_control'],
    subcategories: [
      sub(
        'cockroach_ant',
        cat,
        'Hamam böceği / karınca',
        DiscoveryLevel.k1,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
        aliases: const ['cockroach_and_ant'],
      ),
      sub(
        'rodent',
        cat,
        'Kemirgen',
        DiscoveryLevel.k1,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
      ),
      sub(
        'flea',
        cat,
        'Pire',
        DiscoveryLevel.k1,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
      ),
      sub(
        'bedbug',
        cat,
        'Tahtakurusu',
        DiscoveryLevel.k2,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
        escalate: const ['heavy_infestation'],
      ),
      sub(
        'mosquito',
        cat,
        'Sivrisinek',
        DiscoveryLevel.k1,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
      ),
      sub(
        'general_pests',
        cat,
        'Genel haşere',
        DiscoveryLevel.k1,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
      ),
      sub(
        'warehouse_site_institution',
        cat,
        'Depo / site / kurum',
        DiscoveryLevel.k3,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license', 'site_authorization'],
        corporate: true,
      ),
      sub(
        'recurring_pest_program',
        cat,
        'Periyodik ilaçlama programı',
        DiscoveryLevel.k3,
        schemas: schemas,
        providers: RolesBridge.regulatedPest,
        credentials: const ['pest_control_license'],
        recurring: true,
        corporate: true,
      ),
    ],
  );
}
