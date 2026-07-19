import 'organization_roles.dart';

/// Role-derived permissions for corporate workspace actions.
class OrganizationPermissions {
  const OrganizationPermissions({
    required this.role,
    required this.canManageOrganization,
    required this.canManageMembers,
    required this.canManageLocations,
    required this.canCreateRequests,
    required this.canApproveRequests,
    required this.canManageBudget,
    required this.canViewReports,
    required this.allowedLocationIds,
  });

  final String role;
  final bool canManageOrganization;
  final bool canManageMembers;
  final bool canManageLocations;
  final bool canCreateRequests;
  final bool canApproveRequests;
  final bool canManageBudget;
  final bool canViewReports;

  /// Empty = all locations in the organization.
  final List<String> allowedLocationIds;

  factory OrganizationPermissions.forRole(
    String role, {
    List<String> allowedLocationIds = const [],
  }) {
    final r = role.trim();
    switch (r) {
      case OrganizationRoles.organizationOwner:
        return OrganizationPermissions(
          role: r,
          canManageOrganization: true,
          canManageMembers: true,
          canManageLocations: true,
          canCreateRequests: true,
          canApproveRequests: true,
          canManageBudget: true,
          canViewReports: true,
          allowedLocationIds: allowedLocationIds,
        );
      case OrganizationRoles.organizationAdmin:
        return OrganizationPermissions(
          role: r,
          canManageOrganization: true,
          canManageMembers: true,
          canManageLocations: true,
          canCreateRequests: true,
          canApproveRequests: true,
          canManageBudget: false,
          canViewReports: true,
          allowedLocationIds: allowedLocationIds,
        );
      case OrganizationRoles.requester:
        return OrganizationPermissions(
          role: r,
          canManageOrganization: false,
          canManageMembers: false,
          canManageLocations: false,
          canCreateRequests: true,
          canApproveRequests: false,
          canManageBudget: false,
          canViewReports: false,
          allowedLocationIds: allowedLocationIds,
        );
      case OrganizationRoles.approver:
        return OrganizationPermissions(
          role: r,
          canManageOrganization: false,
          canManageMembers: false,
          canManageLocations: false,
          canCreateRequests: true,
          canApproveRequests: true,
          canManageBudget: false,
          canViewReports: true,
          allowedLocationIds: allowedLocationIds,
        );
      case OrganizationRoles.finance:
        return OrganizationPermissions(
          role: r,
          canManageOrganization: false,
          canManageMembers: false,
          canManageLocations: false,
          canCreateRequests: false,
          canApproveRequests: false,
          canManageBudget: true,
          canViewReports: true,
          allowedLocationIds: allowedLocationIds,
        );
      case OrganizationRoles.viewer:
      default:
        return OrganizationPermissions(
          role: OrganizationRoles.viewer,
          canManageOrganization: false,
          canManageMembers: false,
          canManageLocations: false,
          canCreateRequests: false,
          canApproveRequests: false,
          canManageBudget: false,
          canViewReports: true,
          allowedLocationIds: allowedLocationIds,
        );
    }
  }

  bool canAccessLocation(String? serviceLocationId) {
    final id = (serviceLocationId ?? '').trim();
    if (id.isEmpty) return canCreateRequests || canViewReports;
    if (allowedLocationIds.isEmpty) return true;
    return allowedLocationIds.contains(id);
  }

  bool canCreateRequestAt(String? serviceLocationId) =>
      canCreateRequests && canAccessLocation(serviceLocationId);

  bool get canApproveOrBudget => canApproveRequests || canManageBudget;

  Map<String, dynamic> toMap() => {
    'role': role,
    'canManageOrganization': canManageOrganization,
    'canManageMembers': canManageMembers,
    'canManageLocations': canManageLocations,
    'canCreateRequests': canCreateRequests,
    'canApproveRequests': canApproveRequests,
    'canManageBudget': canManageBudget,
    'canViewReports': canViewReports,
    'allowedLocationIds': allowedLocationIds,
  };

  factory OrganizationPermissions.fromMap(Map<String, dynamic>? map) {
    if (map == null) {
      return OrganizationPermissions.forRole(OrganizationRoles.viewer);
    }
    final role = map['role']?.toString() ?? OrganizationRoles.viewer;
    final allowed = (map['allowedLocationIds'] is List)
        ? (map['allowedLocationIds'] as List)
              .map((e) => e.toString())
              .where((e) => e.isNotEmpty)
              .toList()
        : const <String>[];
    final base = OrganizationPermissions.forRole(
      role,
      allowedLocationIds: allowed,
    );
    // Prefer explicit server flags when present.
    bool flag(String key, bool fallback) {
      final v = map[key];
      if (v is bool) return v;
      return fallback;
    }

    return OrganizationPermissions(
      role: base.role,
      canManageOrganization: flag(
        'canManageOrganization',
        base.canManageOrganization,
      ),
      canManageMembers: flag('canManageMembers', base.canManageMembers),
      canManageLocations: flag('canManageLocations', base.canManageLocations),
      canCreateRequests: flag('canCreateRequests', base.canCreateRequests),
      canApproveRequests: flag('canApproveRequests', base.canApproveRequests),
      canManageBudget: flag('canManageBudget', base.canManageBudget),
      canViewReports: flag('canViewReports', base.canViewReports),
      allowedLocationIds: allowed,
    );
  }
}

/// Budget limit + approval rule snapshots stored on the organization.
class OrganizationBudgetLimit {
  const OrganizationBudgetLimit({
    required this.currency,
    this.monthlyLimit,
    this.perRequestLimit,
    this.requireApprovalAbove,
  });

  final String currency;
  final double? monthlyLimit;
  final double? perRequestLimit;
  final double? requireApprovalAbove;

  factory OrganizationBudgetLimit.fromMap(Map<String, dynamic>? map) {
    if (map == null) {
      return const OrganizationBudgetLimit(currency: 'TRY');
    }
    double? numOrNull(dynamic v) =>
        v is num ? v.toDouble() : double.tryParse(v?.toString() ?? '');
    return OrganizationBudgetLimit(
      currency: map['currency']?.toString() ?? 'TRY',
      monthlyLimit: numOrNull(map['monthlyLimit']),
      perRequestLimit: numOrNull(map['perRequestLimit']),
      requireApprovalAbove: numOrNull(map['requireApprovalAbove']),
    );
  }

  Map<String, dynamic> toMap() => {
    'currency': currency,
    if (monthlyLimit != null) 'monthlyLimit': monthlyLimit,
    if (perRequestLimit != null) 'perRequestLimit': perRequestLimit,
    if (requireApprovalAbove != null)
      'requireApprovalAbove': requireApprovalAbove,
  };

  bool requiresApproval(double amount) {
    final threshold = requireApprovalAbove;
    if (threshold == null) return false;
    return amount > threshold;
  }

  bool exceedsPerRequest(double amount) {
    final limit = perRequestLimit;
    if (limit == null) return false;
    return amount > limit;
  }
}

class OrganizationApprovalRule {
  const OrganizationApprovalRule({
    required this.ruleId,
    required this.requiresApprover,
    this.minAmount,
    this.allowedApproverRoles = const [
      OrganizationRoles.approver,
      OrganizationRoles.organizationAdmin,
      OrganizationRoles.organizationOwner,
      OrganizationRoles.finance,
    ],
  });

  final String ruleId;
  final bool requiresApprover;
  final double? minAmount;
  final List<String> allowedApproverRoles;

  factory OrganizationApprovalRule.fromMap(Map<String, dynamic> map) {
    final roles = (map['allowedApproverRoles'] is List)
        ? (map['allowedApproverRoles'] as List)
              .map((e) => e.toString())
              .where((e) => e.isNotEmpty)
              .toList()
        : const [
            OrganizationRoles.approver,
            OrganizationRoles.organizationAdmin,
            OrganizationRoles.organizationOwner,
            OrganizationRoles.finance,
          ];
    return OrganizationApprovalRule(
      ruleId: map['ruleId']?.toString() ?? 'default',
      requiresApprover: map['requiresApprover'] == true,
      minAmount: map['minAmount'] is num
          ? (map['minAmount'] as num).toDouble()
          : double.tryParse(map['minAmount']?.toString() ?? ''),
      allowedApproverRoles: roles,
    );
  }

  Map<String, dynamic> toMap() => {
    'ruleId': ruleId,
    'requiresApprover': requiresApprover,
    if (minAmount != null) 'minAmount': minAmount,
    'allowedApproverRoles': allowedApproverRoles,
  };

  bool appliesToAmount(double amount) {
    if (!requiresApprover) return false;
    if (minAmount == null) return true;
    return amount >= minAmount!;
  }

  bool roleCanApprove(String role) => allowedApproverRoles.contains(role);
}
