import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory cleaningDomain() {
  const cat = 'temizlik';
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
  final wash = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeYikama,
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
    displayNameTr: 'Temizlik',
    aliases: const ['cleaning'],
    linkedServiceIds: const [
      'temizlik',
      'hali_yikama',
      'koltuk_yikama',
      'yatak_yikama',
      'perde_yikama',
    ],
    linkedMasterCategoryIds: const ['temizlik'],
    subcategories: [
      sub(
        'home_cleaning',
        cat,
        'Ev temizliği',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'office_cleaning',
        cat,
        'Ofis temizliği',
        DiscoveryLevel.k0,
        schemas: schemas,
        corporate: true,
      ),
      sub(
        'empty_home_cleaning',
        cat,
        'Boş ev temizliği',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['large_property', 'corporate_site'],
      ),
      sub(
        'post_construction_cleaning',
        cat,
        'İnşaat sonrası temizlik',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['heavy_debris', 'large_site'],
      ),
      sub(
        'sofa_cleaning',
        cat,
        'Koltuk yıkama',
        DiscoveryLevel.k0,
        schemas: wash,
        linked: const ['koltuk_yikama'],
      ),
      sub(
        'mattress_cleaning',
        cat,
        'Yatak yıkama',
        DiscoveryLevel.k0,
        schemas: wash,
        linked: const ['yatak_yikama'],
      ),
      sub(
        'carpet_cleaning',
        cat,
        'Halı yıkama',
        DiscoveryLevel.k0,
        schemas: wash,
        linked: const ['hali_yikama'],
      ),
      sub(
        'curtain_cleaning',
        cat,
        'Perde yıkama',
        DiscoveryLevel.k0,
        schemas: wash,
        linked: const ['perde_yikama'],
      ),
      sub(
        'window_cleaning',
        cat,
        'Cam temizliği',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'kitchen_deep_cleaning',
        cat,
        'Mutfak derin temizlik',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'bathroom_deep_cleaning',
        cat,
        'Banyo derin temizlik',
        DiscoveryLevel.k0,
        schemas: schemas,
      ),
      sub(
        'apartment_stair_cleaning',
        cat,
        'Apartman / merdiven temizliği',
        DiscoveryLevel.k1,
        schemas: schemas,
        corporate: true,
      ),
      sub(
        'recurring_cleaning',
        cat,
        'Periyodik temizlik',
        DiscoveryLevel.k1,
        schemas: schemas,
        recurring: true,
        corporate: true,
      ),
    ],
  );
}
