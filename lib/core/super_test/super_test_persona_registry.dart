import 'super_test_persona.dart';
import '../roles/cleanza_roles.dart';
import '../shell/workspace_destinations.dart';

/// Canonical Super Test persona registry — single source for keys, labels, routes.
///
/// Role metadata (capabilities, credentials) lives in [CleanzaRoles.definitions];
/// this registry remains the Super Test storage / routing view.
class SuperTestPersonaRegistry {
  SuperTestPersonaRegistry._();

  /// Storage allowlist (legacy owner/manager kept for read/migrate compatibility).
  static const allStorageValues = [
    'customer',
    'corporate_requester',
    'provider_normal',
    'provider_badged',
    'provider_emergency',
    'provider_pest_control',
    'provider_periodic_specialist',
    'discovery_operator',
    'team_owner',
    'team_manager',
    'team_leader',
    'team_member',
  ];

  /// Visible Super Test role selector — internal only (not public login).
  static const List<SuperTestPersona> profileSwitchOrder = [
    SuperTestPersona.customer,
    SuperTestPersona.corporateRequester,
    SuperTestPersona.providerNormal,
    SuperTestPersona.providerBadged,
    SuperTestPersona.providerEmergency,
    SuperTestPersona.providerPestControl,
    SuperTestPersona.providerPeriodicSpecialist,
    SuperTestPersona.discoveryOperator,
    SuperTestPersona.teamLeader,
    SuperTestPersona.teamMember,
  ];

  static bool isAllowedStorageValue(String? raw) {
    final v = raw?.trim().toLowerCase() ?? '';
    return allStorageValues.contains(v);
  }

  static SuperTestPersona resolveOrCustomer(String? raw) {
    final parsed = SuperTestPersonaX.tryParse(raw);
    if (parsed == null) return SuperTestPersona.customer;
    return SuperTestPersonaX.canonicalize(parsed);
  }

  /// Canonical role definition for a Super Test persona (when mapped).
  static CleanzaRoleDefinition? roleDefinition(SuperTestPersona persona) {
    final storage = SuperTestPersonaX.canonicalize(persona).storageValue;
    return CleanzaRoles.definitionOf(storage);
  }

  static String workspaceFor(SuperTestPersona persona) {
    final def = roleDefinition(persona);
    if (def != null && def.workspace.isNotEmpty) {
      // Public login workspaces stay customer/provider/corporate; discovery/team
      // are operational shells inside Super Test routing.
      return def.workspace;
    }
    switch (persona) {
      case SuperTestPersona.customer:
        return 'customer';
      case SuperTestPersona.corporateRequester:
        return 'corporate';
      case SuperTestPersona.providerNormal:
      case SuperTestPersona.providerBadged:
      case SuperTestPersona.providerEmergency:
      case SuperTestPersona.providerPestControl:
      case SuperTestPersona.providerPeriodicSpecialist:
        return 'provider';
      case SuperTestPersona.discoveryOperator:
        return 'discovery_operator';
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
      case SuperTestPersona.teamLeader:
        return 'team_leader';
      case SuperTestPersona.teamMember:
        return 'team_member';
    }
  }

  static bool isValidWorkspaceForPersona(
    SuperTestPersona persona,
    String? workspace,
  ) {
    final w = (workspace ?? '').trim();
    final canonical = SuperTestPersonaX.canonicalize(persona);
    if (workspaceFor(canonical) == w) return true;
    // Legacy team authority workspaces still valid while documents migrate.
    if (canonical == SuperTestPersona.teamLeader &&
        (w == 'team_owner' || w == 'team_manager' || w == 'team_leader')) {
      return true;
    }
    return false;
  }

  static String workspaceLabelTr(String workspace) {
    switch (workspace) {
      case 'customer':
        return 'Müşteri';
      case 'provider':
        return 'Usta';
      case 'corporate':
        return 'Kurumsal';
      case 'discovery_operator':
        return 'Keşif Operatörü';
      case 'team_owner':
      case 'team_manager':
      case 'team_leader':
        return 'Ekip Lideri';
      case 'team_member':
        return 'Ekip Üyesi';
      default:
        return workspace;
    }
  }

  static String routePathFor(SuperTestPersona persona) {
    switch (persona) {
      case SuperTestPersona.customer:
        return '/customer-home';
      case SuperTestPersona.corporateRequester:
        return '/corporate-home';
      case SuperTestPersona.providerNormal:
      case SuperTestPersona.providerBadged:
      case SuperTestPersona.providerEmergency:
      case SuperTestPersona.providerPestControl:
      case SuperTestPersona.providerPeriodicSpecialist:
      case SuperTestPersona.discoveryOperator:
        return '/discovery-home';
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
      case SuperTestPersona.teamLeader:
      case SuperTestPersona.teamMember:
        return '/team-workspace';
    }
  }

  static String switchButtonLabel(SuperTestPersona persona) {
    switch (SuperTestPersonaX.canonicalize(persona)) {
      case SuperTestPersona.customer:
        return 'Müşteri Moduna Geç';
      case SuperTestPersona.corporateRequester:
        return 'Kurumsal Talep Moduna Geç';
      case SuperTestPersona.providerNormal:
        return 'Normal Usta Moduna Geç';
      case SuperTestPersona.providerBadged:
        return 'Rozetli Usta Moduna Geç';
      case SuperTestPersona.providerEmergency:
        return 'Acil Usta Moduna Geç';
      case SuperTestPersona.providerPestControl:
        return 'İlaçlama Ustası Moduna Geç';
      case SuperTestPersona.providerPeriodicSpecialist:
        return 'Periyodik Uzman Moduna Geç';
      case SuperTestPersona.discoveryOperator:
        return 'Keşif Operatörü Moduna Geç';
      case SuperTestPersona.teamLeader:
        return 'Ekip Lideri Moduna Geç';
      case SuperTestPersona.teamMember:
        return 'Ekip Üyesi Moduna Geç';
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
        return 'Ekip Lideri Moduna Geç';
    }
  }

  /// Team Leader is the sole operational authority in Super Test.
  static bool exposesOwnerControls(SuperTestPersona persona) =>
      SuperTestPersonaX.canonicalize(persona) == SuperTestPersona.teamLeader;

  static bool exposesManagerPlanning(SuperTestPersona persona) =>
      SuperTestPersonaX.canonicalize(persona) == SuperTestPersona.teamLeader;

  /// Nav tab labels for team shells (persona-scoped). Prefer destination catalog.
  static List<String> teamNavLabels(SuperTestPersona persona) {
    return WorkspaceDestinationCatalog.forKind(
      WorkspaceKindX.fromPersona(persona),
    ).map((d) => d.label).toList();
  }
}
