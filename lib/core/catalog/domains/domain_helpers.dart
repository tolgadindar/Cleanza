import '../catalog_models.dart';
import '../discovery_level.dart';
import '../roles_bridge.dart';

/// Shared subcategory factory for domain definition files.
CanonicalSubcategory sub(
  String id,
  String categoryId,
  String nameTr,
  DiscoveryLevel level, {
  required CatalogSchemaRefs schemas,
  List<String> providers = const [],
  List<String> credentials = const [],
  List<String> escalate = const [],
  List<String> aliases = const [],
  List<String> linked = const [],
  bool recurring = false,
  bool corporate = false,
  bool emergency = false,
  bool officialPeriodic = false,
  bool preventive = false,
}) {
  return CanonicalSubcategory(
    id: id,
    categoryId: categoryId,
    displayNameTr: nameTr,
    defaultDiscoveryLevel: level,
    eligibleProviderTypes: providers.isEmpty
        ? RolesBridge.defaultProviders
        : providers,
    schemas: schemas,
    credentialRequirements: credentials,
    escalationConditionKeys: escalate,
    supportsRecurring: recurring,
    supportsCorporate: corporate,
    supportsEmergency: emergency,
    officialPeriodicControl: officialPeriodic,
    preventiveMaintenance: preventive,
    aliases: aliases,
    linkedServiceIds: linked,
  );
}
