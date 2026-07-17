/// Known schema / template keys referenced by the category registry.
///
/// Actual form definitions remain in:
/// - `lib/core/services/intake_form_schemas.dart`
/// - `lib/core/discovery/discovery_form_schemas.dart`
class CatalogSchemaKeyRegistry {
  CatalogSchemaKeyRegistry._();

  static const intakeElektrik = 'intake_elektrik';
  static const intakeSuTesisati = 'intake_su_tesisati';
  static const intakeBoya = 'intake_boya';
  static const intakeTadilat = 'intake_tadilat';
  static const intakeTemizlik = 'intake_temizlik';
  static const intakeYikama = 'intake_yikama';
  static const intakeIlaclama = 'intake_ilaclama';
  static const intakePestControl = 'intake_pest_control';
  static const intakePeriodicMaintenance = 'intake_periodic_maintenance';
  static const intakeKlima = 'intake_klima';
  static const intakeBeyazEsya = 'intake_beyaz_esya';
  static const intakeMontaj = 'intake_montaj';
  static const intakeFayans = 'intake_fayans';
  static const intakeMoloz = 'intake_moloz';

  static const discoveryTadilat = 'discovery_tadilat';
  static const discoveryBathroom = 'discovery_bathroom';
  static const discoveryKitchen = 'discovery_kitchen';
  static const discoveryFacade = 'discovery_facade';
  static const discoveryPaintLarge = 'discovery_paint_large';
  static const discoveryTile = 'discovery_tile';
  static const discoveryFloor = 'discovery_floor';
  static const discoveryRoof = 'discovery_roof_waterproof';
  static const discoveryCleaningLarge = 'discovery_cleaning_large';
  static const discoveryPest = 'discovery_pest';
  static const discoveryAppliance = 'discovery_appliance';

  static const evidenceGeneric = 'evidence_generic';
  static const evidencePest = 'evidence_pest_application';
  static const evidencePeriodic = 'evidence_periodic_visit';
  static const qualityGeneric = 'quality_generic';
  static const qualityPest = 'quality_pest';
  static const qualityPeriodic = 'quality_periodic';
  static const workPackageGeneric = 'wp_generic';
  static const workPackageRenovation = 'wp_renovation_sequence';
  static const offerGeneric = 'offer_generic';
  static const legalDirect = 'legal_direct_service';
  static const legalDiscovery = 'legal_discovery';
  static const legalPest = 'legal_pest';
  static const legalPeriodic = 'legal_periodic';

  /// Keys that must exist in intake / discovery schema maps (validated in tests
  /// against live schema registries where available).
  static const knownIntakeSchemaIds = {
    intakeElektrik,
    intakeSuTesisati,
    intakeBoya,
    intakeTadilat,
    intakeTemizlik,
    intakeYikama,
    intakeIlaclama,
    intakePestControl,
    intakePeriodicMaintenance,
    intakeKlima,
    intakeBeyazEsya,
    intakeMontaj,
    intakeFayans,
    intakeMoloz,
  };

  static const knownDiscoverySchemaIds = {
    discoveryTadilat,
    discoveryBathroom,
    discoveryKitchen,
    discoveryFacade,
    discoveryPaintLarge,
    discoveryTile,
    discoveryFloor,
    discoveryRoof,
    discoveryCleaningLarge,
    discoveryPest,
    discoveryAppliance,
  };

  static const allReferenceKeys = {
    ...knownIntakeSchemaIds,
    ...knownDiscoverySchemaIds,
    evidenceGeneric,
    evidencePest,
    evidencePeriodic,
    qualityGeneric,
    qualityPest,
    qualityPeriodic,
    workPackageGeneric,
    workPackageRenovation,
    offerGeneric,
    legalDirect,
    legalDiscovery,
    legalPest,
    legalPeriodic,
  };
}
