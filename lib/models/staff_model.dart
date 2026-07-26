import '../core/crm/staff_permission_catalog.dart';

class StaffPermissions {
  const StaffPermissions({
    this.canReviewProviders = false,
    this.providerReview = false,
    this.canViewJobs = false,
    this.canManageJobs = false,
    this.canViewProviders = false,
    this.canAssignTasks = false,
    this.scopes = const {},
  });

  final bool canReviewProviders;
  final bool providerReview;
  final bool canViewJobs;
  final bool canManageJobs;
  final bool canViewProviders;
  final bool canAssignTasks;
  final Map<String, bool> scopes;

  bool has(String scope) => scopes[scope] == true;

  factory StaffPermissions.fromMap(Map<String, dynamic>? map) {
    if (map == null) return const StaffPermissions();
    final scopes = <String, bool>{};
    for (final scope in StaffPermissionCatalog.scopes) {
      if (map[scope] == true) scopes[scope] = true;
    }
    return StaffPermissions(
      canReviewProviders:
          _parseBool(map['canReviewProviders']) == true ||
          _parseBool(map['providerReview']) == true ||
          scopes['providers.review'] == true,
      providerReview:
          _parseBool(map['providerReview']) == true ||
          scopes['providers.review'] == true,
      canViewJobs:
          _parseBool(map['canViewJobs']) == true || scopes['jobs.read'] == true,
      canManageJobs:
          _parseBool(map['canManageJobs']) == true ||
          scopes['jobs.assign'] == true ||
          scopes['jobs.correct'] == true,
      canViewProviders:
          _parseBool(map['canViewProviders']) == true ||
          scopes['providers.read'] == true,
      canAssignTasks:
          _parseBool(map['canAssignTasks']) == true ||
          scopes['jobs.assign'] == true,
      scopes: scopes,
    );
  }

  static bool? _parseBool(dynamic value) {
    if (value == null) return null;
    if (value is bool) return value;
    if (value is String) {
      final normalized = value.trim().toLowerCase();
      if (normalized == 'true') return true;
      if (normalized == 'false') return false;
    }
    return null;
  }
}

class StaffModel {
  /// Authorized owner UID — protected super_admin (Phase 13).
  static const protectedSuperAdminUid = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';

  const StaffModel({
    required this.uid,
    required this.email,
    this.displayName,
    required this.role,
    this.roleTemplate,
    required this.isActive,
    this.status,
    this.employmentStatus,
    this.explicitCanAccessCrm,
    this.explicitCanApproveProviders,
    required this.permissions,
    this.permissionsVersion = 0,
    this.sessionVersion = 0,
    this.isProtectedSuperAdmin = false,
    this.testRunId,
    this.environment = 'live',
  });

  final String uid;
  final String email;
  final String? displayName;
  final String role;
  final String? roleTemplate;
  final bool isActive;
  final String? status;
  final String? employmentStatus;
  final bool? explicitCanAccessCrm;
  final bool? explicitCanApproveProviders;
  final StaffPermissions permissions;
  final int permissionsVersion;
  final int sessionVersion;
  final bool isProtectedSuperAdmin;
  final String? testRunId;
  final String environment;

  bool hasPermission(String scope) =>
      isProtectedSuperAdmin || permissions.has(scope);

  bool get isAdminRole {
    final normalized = effectiveRole.trim().toLowerCase();
    return normalized == 'admin' ||
        normalized == 'owner' ||
        normalized == 'super_admin';
  }

  bool get isAgentRole {
    final normalized = effectiveRole.trim().toLowerCase();
    return normalized == 'agent' || normalized.endsWith('_agent');
  }

  String get effectiveRole => roleTemplate ?? role;

  bool get canAccessCrm {
    if (!isEmploymentActive) return false;
    if (isProtectedSuperAdmin) return true;
    if (explicitCanAccessCrm == true) return true;
    if (explicitCanAccessCrm == false) return false;
    if (hasPermission('crm.access') || hasPermission('dashboard.read')) {
      return true;
    }
    return isAllowedCrmRole(effectiveRole);
  }

  bool get isEmploymentActive {
    final employment = (employmentStatus ?? status ?? 'active').toLowerCase();
    if (employment == 'suspended' || employment == 'terminated') return false;
    return isActive;
  }

  bool get canApproveProviders {
    if (!canAccessCrm) return false;
    if (hasPermission('providers.approve') ||
        hasPermission('providers.review')) {
      return true;
    }
    if (explicitCanApproveProviders == true) return true;
    if (permissions.canReviewProviders || permissions.providerReview)
      return true;
    return isAdminRole;
  }

  static bool isAllowedCrmRole(String role) {
    final normalized = role.trim().toLowerCase();
    return normalized == 'admin' ||
        normalized == 'agent' ||
        normalized == 'owner' ||
        normalized == 'super_admin' ||
        normalized == 'staff' ||
        normalized.endsWith('_agent') ||
        normalized == 'operations_manager' ||
        normalized == 'read_only_auditor';
  }

  factory StaffModel.fromMap(String uid, Map<String, dynamic> map) {
    final permissionsMap = map['permissions'] is Map<String, dynamic>
        ? map['permissions'] as Map<String, dynamic>
        : map['permissions'] is Map
        ? Map<String, dynamic>.from(map['permissions'] as Map)
        : null;

    final status = map['status']?.toString().trim();
    final employmentStatus = map['employmentStatus']?.toString().trim();
    final activeFromFields =
        StaffPermissions._parseBool(map['isActive']) ??
        StaffPermissions._parseBool(map['active']);
    final activeFromStatus =
        (employmentStatus ?? status)?.toLowerCase() == 'active';
    final isActive = activeFromFields ?? activeFromStatus;

    return StaffModel(
      uid: uid,
      email:
          map['corporateEmail']?.toString() ?? map['email']?.toString() ?? '',
      displayName: map['displayName']?.toString(),
      role:
          map['role']?.toString() ?? map['roleTemplate']?.toString() ?? 'agent',
      roleTemplate: map['roleTemplate']?.toString(),
      isActive: isActive,
      status: status,
      employmentStatus: employmentStatus,
      explicitCanAccessCrm: StaffPermissions._parseBool(map['canAccessCrm']),
      explicitCanApproveProviders: StaffPermissions._parseBool(
        map['canApproveProviders'],
      ),
      permissions: StaffPermissions.fromMap(permissionsMap),
      permissionsVersion: (map['permissionsVersion'] as num?)?.toInt() ?? 0,
      sessionVersion: (map['sessionVersion'] as num?)?.toInt() ?? 0,
      isProtectedSuperAdmin:
          map['isProtectedSuperAdmin'] == true || uid == protectedSuperAdminUid,
      testRunId: map['testRunId']?.toString(),
      environment: map['isTestData'] == true ? 'sandbox' : 'live',
    );
  }
}
