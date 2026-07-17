import 'discovery_level.dart';

/// Schema / template reference keys — forms live in existing schema owners.
class CatalogSchemaRefs {
  const CatalogSchemaRefs({
    this.customerIntakeSchemaId,
    this.remoteDiscoverySchemaId,
    this.onsiteDiscoverySchemaId,
    this.offerSchemaId,
    this.evidenceSchemaId,
    this.qualityChecklistId,
    this.workPackageTemplateId,
    this.legalMatrixKey,
  });

  final String? customerIntakeSchemaId;
  final String? remoteDiscoverySchemaId;
  final String? onsiteDiscoverySchemaId;
  final String? offerSchemaId;
  final String? evidenceSchemaId;
  final String? qualityChecklistId;
  final String? workPackageTemplateId;
  final String? legalMatrixKey;

  List<String> get allNonEmpty => [
    if (customerIntakeSchemaId != null && customerIntakeSchemaId!.isNotEmpty)
      customerIntakeSchemaId!,
    if (remoteDiscoverySchemaId != null && remoteDiscoverySchemaId!.isNotEmpty)
      remoteDiscoverySchemaId!,
    if (onsiteDiscoverySchemaId != null && onsiteDiscoverySchemaId!.isNotEmpty)
      onsiteDiscoverySchemaId!,
    if (offerSchemaId != null && offerSchemaId!.isNotEmpty) offerSchemaId!,
    if (evidenceSchemaId != null && evidenceSchemaId!.isNotEmpty)
      evidenceSchemaId!,
    if (qualityChecklistId != null && qualityChecklistId!.isNotEmpty)
      qualityChecklistId!,
    if (workPackageTemplateId != null && workPackageTemplateId!.isNotEmpty)
      workPackageTemplateId!,
    if (legalMatrixKey != null && legalMatrixKey!.isNotEmpty) legalMatrixKey!,
  ];

  Map<String, Object?> toJson() => {
    'customerIntakeSchemaId': customerIntakeSchemaId,
    'remoteDiscoverySchemaId': remoteDiscoverySchemaId,
    'onsiteDiscoverySchemaId': onsiteDiscoverySchemaId,
    'offerSchemaId': offerSchemaId,
    'evidenceSchemaId': evidenceSchemaId,
    'qualityChecklistId': qualityChecklistId,
    'workPackageTemplateId': workPackageTemplateId,
    'legalMatrixKey': legalMatrixKey,
  };
}

class CanonicalSubcategory {
  const CanonicalSubcategory({
    required this.id,
    required this.categoryId,
    required this.displayNameTr,
    required this.defaultDiscoveryLevel,
    required this.eligibleProviderTypes,
    required this.schemas,
    this.credentialRequirements = const [],
    this.escalationConditionKeys = const [],
    this.supportsRecurring = false,
    this.supportsCorporate = false,
    this.supportsEmergency = false,
    this.officialPeriodicControl = false,
    this.preventiveMaintenance = false,
    this.aliases = const [],
    this.linkedServiceIds = const [],
  });

  final String id;
  final String categoryId;
  final String displayNameTr;
  final DiscoveryLevel defaultDiscoveryLevel;
  final List<String> eligibleProviderTypes;
  final CatalogSchemaRefs schemas;
  final List<String> credentialRequirements;
  final List<String> escalationConditionKeys;
  final bool supportsRecurring;
  final bool supportsCorporate;
  final bool supportsEmergency;
  final bool officialPeriodicControl;
  final bool preventiveMaintenance;
  final List<String> aliases;
  final List<String> linkedServiceIds;

  Map<String, Object?> toJson() => {
    'id': id,
    'categoryId': categoryId,
    'displayNameTr': displayNameTr,
    'defaultDiscoveryLevel': defaultDiscoveryLevel.key,
    'eligibleProviderTypes': eligibleProviderTypes,
    'schemas': schemas.toJson(),
    'credentialRequirements': credentialRequirements,
    'escalationConditionKeys': escalationConditionKeys,
    'supportsRecurring': supportsRecurring,
    'supportsCorporate': supportsCorporate,
    'supportsEmergency': supportsEmergency,
    'officialPeriodicControl': officialPeriodicControl,
    'preventiveMaintenance': preventiveMaintenance,
    'aliases': aliases,
    'linkedServiceIds': linkedServiceIds,
  };
}

class CanonicalCategory {
  const CanonicalCategory({
    required this.id,
    required this.displayNameTr,
    required this.subcategories,
    this.aliases = const [],
    this.linkedServiceIds = const [],
    this.linkedMasterCategoryIds = const [],
  });

  final String id;
  final String displayNameTr;
  final List<CanonicalSubcategory> subcategories;
  final List<String> aliases;
  final List<String> linkedServiceIds;
  final List<String> linkedMasterCategoryIds;

  Map<String, Object?> toJson() => {
    'id': id,
    'displayNameTr': displayNameTr,
    'subcategoryCount': subcategories.length,
    'aliases': aliases,
    'linkedServiceIds': linkedServiceIds,
    'linkedMasterCategoryIds': linkedMasterCategoryIds,
    'subcategories': subcategories.map((s) => s.toJson()).toList(),
  };
}
