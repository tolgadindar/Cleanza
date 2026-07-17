import '../catalog_models.dart';
import '../discovery_level.dart';
import '../schema_key_registry.dart';
import 'domain_helpers.dart';

CanonicalCategory plumbingDomain() {
  const cat = 'su_tesisati';
  final schemas = CatalogSchemaRefs(
    customerIntakeSchemaId: CatalogSchemaKeyRegistry.intakeSuTesisati,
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
    displayNameTr: 'Su Tesisatı',
    aliases: const ['tesisat', 'plumbing', 'su tesisati', 'su tesisatı'],
    linkedServiceIds: const ['su_tesisati'],
    linkedMasterCategoryIds: const ['su_tesisati'],
    subcategories: [
      sub(
        'faucet_mixer',
        cat,
        'Musluk / batarya',
        DiscoveryLevel.k0,
        schemas: schemas,
        emergency: true,
      ),
      sub('cistern', cat, 'Rezervuar', DiscoveryLevel.k0, schemas: schemas),
      sub('toilet', cat, 'Klozet', DiscoveryLevel.k0, schemas: schemas),
      sub('siphon', cat, 'Sifon', DiscoveryLevel.k0, schemas: schemas),
      sub(
        'blockage',
        cat,
        'Tıkanıklık',
        DiscoveryLevel.k0,
        schemas: schemas,
        emergency: true,
      ),
      sub(
        'leak_detection',
        cat,
        'Kaçak tespiti',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['hidden_line', 'breaking_required'],
      ),
      sub(
        'water_line',
        cat,
        'Su hattı',
        DiscoveryLevel.k1,
        schemas: schemas,
        escalate: const ['line_renewal'],
      ),
      sub(
        'drain',
        cat,
        'Gider',
        DiscoveryLevel.k1,
        schemas: schemas,
        aliases: const ['gider'],
      ),
      sub(
        'boiler_radiator_connection',
        cat,
        'Kombi / radyatör bağlantısı',
        DiscoveryLevel.k1,
        schemas: schemas,
      ),
      sub(
        'plumbing_renewal',
        cat,
        'Tesisat yenileme',
        DiscoveryLevel.k2,
        schemas: schemas,
        escalate: const ['breaking_required'],
      ),
    ],
  );
}
