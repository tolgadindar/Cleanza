/// Canonical Cleanza role identifiers and metadata — single source of truth.
///
/// Sistem anayasası: [CLEANZA_CORE_SPEC.md](../../CLEANZA_CORE_SPEC.md) — Bölüm 1.
/// Master: [docs/architecture/CLEANZA_CURSOR_MASTER_SPEC.md](../../../docs/architecture/CLEANZA_CURSOR_MASTER_SPEC.md) §3.
library;

/// Immutable descriptive metadata for a Cleanza role.
///
/// Authoritative permission checks remain in Functions / Firestore rules.
class CleanzaRoleDefinition {
  const CleanzaRoleDefinition({
    required this.id,
    required this.labelTr,
    required this.workspace,
    required this.capabilities,
    required this.superTestActorKey,
    required this.superTestAvailable,
    required this.requiresCredential,
    required this.requiresApproval,
    required this.addressAccessEligible,
    this.aliases = const [],
  });

  /// Canonical wire ID (preferred write value).
  final String id;

  final String labelTr;

  /// High-level workspace: customer | provider | corporate | discovery_operator |
  /// team_leader | team_member | staff | admin.
  final String workspace;

  final List<String> capabilities;

  /// Super Test actor key (`supertest:…`) when applicable; empty if none.
  final String superTestActorKey;

  final bool superTestAvailable;
  final bool requiresCredential;
  final bool requiresApproval;

  /// Whether this role may eventually receive full address after payment+assignment.
  final bool addressAccessEligible;

  /// Accepted read aliases (never preferred for new writes).
  final List<String> aliases;

  Map<String, Object?> toJson() => {
    'id': id,
    'labelTr': labelTr,
    'workspace': workspace,
    'capabilities': capabilities,
    'superTestActorKey': superTestActorKey,
    'superTestAvailable': superTestAvailable,
    'requiresCredential': requiresCredential,
    'requiresApproval': requiresApproval,
    'addressAccessEligible': addressAccessEligible,
    'aliases': aliases,
  };
}

/// Canonical Cleanza role identifiers — single source of truth.
class CleanzaRoles {
  CleanzaRoles._();

  static const customer = 'customer';
  static const providerNormal = 'provider_normal';

  /// Legacy discovery wire ID — still accepted on read.
  static const providerDiscovery = 'provider_discovery';

  /// Saha Keşif Operatörü — preferred canonical discovery role ID.
  static const discoveryOperator = 'discovery_operator';

  /// Combined legacy badged+emergency wire ID (still accepted).
  static const providerBadgedEmergency = 'provider_badged_emergency';

  /// Preferred split: badged provider (not emergency).
  static const providerBadged = 'provider_badged';

  /// Preferred split: emergency provider.
  static const providerEmergency = 'provider_emergency';

  static const providerPestControl = 'provider_pest_control';
  static const providerPeriodicSpecialist = 'provider_periodic_specialist';

  static const teamLeader = 'team_leader';
  static const teamMember = 'team_member';

  /// Legacy team authority storage values.
  static const teamOwner = 'team_owner';
  static const teamManager = 'team_manager';

  static const corporateRequester = 'corporate_requester';

  static const admin = 'admin';
  static const callCenterAgent = 'call_center_agent';

  static const providerRoles = {
    providerNormal,
    providerDiscovery,
    discoveryOperator,
    providerBadgedEmergency,
    providerBadged,
    providerEmergency,
    providerPestControl,
    providerPeriodicSpecialist,
  };

  static const teamRoles = {teamLeader, teamMember, teamOwner, teamManager};

  static const staffRoles = {admin, callCenterAgent};

  static const List<CleanzaRoleDefinition> definitions = [
    CleanzaRoleDefinition(
      id: customer,
      labelTr: 'Müşteri',
      workspace: 'customer',
      capabilities: [
        'create_request',
        'accept_offer',
        'pay',
        'approve_delivery',
        'provide_otp',
      ],
      superTestActorKey: 'supertest:customer',
      superTestAvailable: true,
      requiresCredential: false,
      requiresApproval: false,
      addressAccessEligible: true,
    ),
    CleanzaRoleDefinition(
      id: corporateRequester,
      labelTr: 'Kurumsal Talep Sahibi',
      workspace: 'corporate',
      capabilities: ['corporate_request', 'organization_scoped_work'],
      superTestActorKey: 'supertest:corporate_requester',
      superTestAvailable: true,
      requiresCredential: false,
      requiresApproval: false,
      addressAccessEligible: true,
      aliases: ['corporate'],
    ),
    CleanzaRoleDefinition(
      id: providerNormal,
      labelTr: 'Normal Usta',
      workspace: 'provider',
      capabilities: [
        'view_eligible_jobs',
        'submit_offer',
        'execute_work',
        'upload_evidence',
      ],
      superTestActorKey: 'supertest:provider_normal',
      superTestAvailable: true,
      requiresCredential: false,
      requiresApproval: true,
      addressAccessEligible: true,
      aliases: ['normal'],
    ),
    CleanzaRoleDefinition(
      id: providerBadged,
      labelTr: 'Rozetli Usta',
      workspace: 'provider',
      capabilities: [
        'view_eligible_jobs',
        'submit_offer',
        'execute_work',
        'higher_trust_jobs',
      ],
      superTestActorKey: 'supertest:provider_badged',
      superTestAvailable: true,
      requiresCredential: true,
      requiresApproval: true,
      addressAccessEligible: true,
      aliases: ['badged', 'verified', 'rozetli'],
    ),
    CleanzaRoleDefinition(
      id: providerEmergency,
      labelTr: 'Acil Destek Ustası',
      workspace: 'provider',
      capabilities: ['emergency_jobs', 'submit_offer', 'execute_work'],
      superTestActorKey: 'supertest:provider_emergency',
      superTestAvailable: true,
      requiresCredential: true,
      requiresApproval: true,
      addressAccessEligible: true,
      aliases: ['emergency'],
    ),
    CleanzaRoleDefinition(
      id: providerBadgedEmergency,
      labelTr: 'Rozetli / Acil Usta (legacy)',
      workspace: 'provider',
      capabilities: [
        'higher_trust_jobs',
        'emergency_jobs',
        'submit_offer',
        'execute_work',
      ],
      superTestActorKey: '',
      superTestAvailable: false,
      requiresCredential: true,
      requiresApproval: true,
      addressAccessEligible: true,
      aliases: ['badged_emergency'],
    ),
    CleanzaRoleDefinition(
      id: discoveryOperator,
      labelTr: 'Saha Keşif Operatörü',
      workspace: 'discovery_operator',
      capabilities: ['discovery_jobs', 'discovery_report', 'onsite_inspection'],
      superTestActorKey: 'supertest:discovery_operator',
      superTestAvailable: true,
      requiresCredential: true,
      requiresApproval: true,
      addressAccessEligible: true,
      aliases: [
        providerDiscovery,
        'discovery',
        'saha_kesif_operatoru',
        'kesif',
      ],
    ),
    CleanzaRoleDefinition(
      id: providerPestControl,
      labelTr: 'İlaçlama Ustası',
      workspace: 'provider',
      capabilities: [
        'pest_control_jobs',
        'regulated_application',
        'application_report',
      ],
      superTestActorKey: 'supertest:provider_pest_control',
      superTestAvailable: true,
      requiresCredential: true,
      requiresApproval: true,
      addressAccessEligible: true,
    ),
    CleanzaRoleDefinition(
      id: providerPeriodicSpecialist,
      labelTr: 'Periyodik Kontrol Uzmanı',
      workspace: 'provider',
      capabilities: ['periodic_maintenance', 'official_control_report'],
      superTestActorKey: 'supertest:provider_periodic_specialist',
      superTestAvailable: true,
      requiresCredential: true,
      requiresApproval: true,
      addressAccessEligible: true,
    ),
    CleanzaRoleDefinition(
      id: teamLeader,
      labelTr: 'Ekip Lideri',
      workspace: 'team_leader',
      capabilities: [
        'team_offer',
        'assign_packages',
        'leader_review',
        'team_execution',
      ],
      superTestActorKey: 'supertest:team_leader',
      superTestAvailable: true,
      requiresCredential: false,
      requiresApproval: true,
      addressAccessEligible: true,
      aliases: [teamOwner, teamManager],
    ),
    CleanzaRoleDefinition(
      id: teamMember,
      labelTr: 'Ekip Üyesi',
      workspace: 'team_member',
      capabilities: ['accept_assignment', 'execute_package', 'upload_evidence'],
      superTestActorKey: 'supertest:team_member',
      superTestAvailable: true,
      requiresCredential: false,
      requiresApproval: false,
      addressAccessEligible: true,
    ),
    CleanzaRoleDefinition(
      id: admin,
      labelTr: 'Yönetici',
      workspace: 'admin',
      capabilities: ['crm', 'admin_ops'],
      superTestActorKey: '',
      superTestAvailable: false,
      requiresCredential: false,
      requiresApproval: true,
      addressAccessEligible: false,
    ),
    CleanzaRoleDefinition(
      id: callCenterAgent,
      labelTr: 'Çağrı Merkezi',
      workspace: 'staff',
      capabilities: ['crm_read', 'assist_customer'],
      superTestActorKey: '',
      superTestAvailable: false,
      requiresCredential: false,
      requiresApproval: true,
      addressAccessEligible: false,
    ),
  ];

  static final Map<String, CleanzaRoleDefinition> _byId = {
    for (final d in definitions) d.id: d,
  };

  static final Map<String, String> _aliasToCanonical = () {
    final map = <String, String>{};
    for (final d in definitions) {
      map[d.id] = d.id;
      for (final a in d.aliases) {
        map[a] = d.id;
      }
    }
    // Legacy Super Test actor keys map to role ids without the prefix.
    for (final d in definitions) {
      if (d.superTestActorKey.isEmpty) continue;
      final storage = d.superTestActorKey.replaceFirst('supertest:', '');
      map[storage] = d.id;
    }
    // Explicit legacy team storage → leader.
    map[teamOwner] = teamLeader;
    map[teamManager] = teamLeader;
    return map;
  }();

  static CleanzaRoleDefinition? definitionOf(String? raw) {
    final id = canonicalize(raw);
    if (id == null) return null;
    return _byId[id];
  }

  /// Preferred canonical ID for reads/writes (aliases collapse here).
  static String? canonicalize(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final value = raw.trim().toLowerCase();
    return _aliasToCanonical[value] ?? value;
  }

  static String providerRoleLabel(String? role) {
    final def = definitionOf(role);
    if (def != null) return def.labelTr;
    switch (canonicalize(role)) {
      case providerBadgedEmergency:
        return 'Rozetli Usta';
      case discoveryOperator:
      case providerDiscovery:
        return 'Saha Keşif Operatörü';
      case providerNormal:
        return 'Normal Usta';
      default:
        return 'Usta';
    }
  }

  /// True for discovery operator including legacy `provider_discovery`.
  static bool isDiscoveryOperatorRole(String? raw) {
    final id = canonicalize(raw);
    return id == discoveryOperator || id == providerDiscovery;
  }

  /// Normalize provider-facing roles. Discovery aliases prefer [discoveryOperator].
  static String? normalizeProviderRole(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final value = raw.trim().toLowerCase();
    switch (value) {
      case 'normal':
      case 'provider_normal':
        return providerNormal;
      case 'discovery':
      case 'provider_discovery':
      case 'discovery_operator':
      case 'saha_kesif_operatoru':
      case 'kesif':
        return discoveryOperator;
      case 'provider_badged':
      case 'badged':
      case 'verified':
      case 'rozetli':
        return providerBadged;
      case 'provider_emergency':
      case 'emergency':
        return providerEmergency;
      case 'badged_emergency':
      case 'provider_badged_emergency':
        return providerBadgedEmergency;
      case 'provider_pest_control':
        return providerPestControl;
      case 'provider_periodic_specialist':
        return providerPeriodicSpecialist;
      default:
        return canonicalize(value) ?? value;
    }
  }

  /// All Super Test actor keys that must remain stable.
  static Set<String> get preservedSuperTestActorKeys => {
    for (final d in definitions)
      if (d.superTestActorKey.isNotEmpty) d.superTestActorKey,
    // Legacy team actor keys preserved for storage allowlist.
    'supertest:team_owner',
    'supertest:team_manager',
  };
}
