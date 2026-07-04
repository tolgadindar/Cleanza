class StaffPermissions {
  const StaffPermissions({
    this.canReviewProviders = false,
    this.providerReview = false,
    this.canViewJobs = false,
    this.canManageJobs = false,
    this.canViewProviders = false,
    this.canAssignTasks = false,
  });

  final bool canReviewProviders;
  final bool providerReview;
  final bool canViewJobs;
  final bool canManageJobs;
  final bool canViewProviders;
  final bool canAssignTasks;

  factory StaffPermissions.fromMap(Map<String, dynamic>? map) {
    if (map == null) return const StaffPermissions();
    return StaffPermissions(
      canReviewProviders: _parseBool(map['canReviewProviders']) == true ||
          _parseBool(map['providerReview']) == true,
      providerReview: _parseBool(map['providerReview']) == true,
      canViewJobs: _parseBool(map['canViewJobs']) == true,
      canManageJobs: _parseBool(map['canManageJobs']) == true,
      canViewProviders: _parseBool(map['canViewProviders']) == true,
      canAssignTasks: _parseBool(map['canAssignTasks']) == true,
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
  const StaffModel({
    required this.uid,
    required this.email,
    this.displayName,
    required this.role,
    required this.isActive,
    this.status,
    this.explicitCanAccessCrm,
    this.explicitCanApproveProviders,
    required this.permissions,
  });

  final String uid;
  final String email;
  final String? displayName;
  final String role;
  final bool isActive;
  final String? status;
  final bool? explicitCanAccessCrm;
  final bool? explicitCanApproveProviders;
  final StaffPermissions permissions;

  bool get isAdminRole {
    final normalized = role.trim().toLowerCase();
    return normalized == 'admin' ||
        normalized == 'owner' ||
        normalized == 'super_admin';
  }

  bool get isAgentRole => role.trim().toLowerCase() == 'agent';

  bool get canAccessCrm {
    if (!isActive) return false;
    if (explicitCanAccessCrm == true) return true;
    if (explicitCanAccessCrm == false) return false;
    return isAllowedCrmRole(role);
  }

  bool get canApproveProviders {
    if (!canAccessCrm) return false;
    if (explicitCanApproveProviders == true) return true;
    if (permissions.canReviewProviders || permissions.providerReview) return true;
    final normalized = role.trim().toLowerCase();
    return normalized == 'owner' ||
        normalized == 'admin' ||
        normalized == 'super_admin';
  }

  static bool isAllowedCrmRole(String role) {
    final normalized = role.trim().toLowerCase();
    return normalized == 'admin' ||
        normalized == 'agent' ||
        normalized == 'owner' ||
        normalized == 'super_admin' ||
        normalized == 'staff';
  }

  factory StaffModel.fromMap(String uid, Map<String, dynamic> map) {
    final permissionsMap = map['permissions'] is Map<String, dynamic>
        ? map['permissions'] as Map<String, dynamic>
        : null;

    final status = map['status']?.toString().trim();
    final activeFromFields = StaffPermissions._parseBool(map['isActive']) ??
        StaffPermissions._parseBool(map['active']);
    final activeFromStatus = status?.toLowerCase() == 'active';
    final isActive = activeFromFields ?? activeFromStatus;

    return StaffModel(
      uid: uid,
      email: map['email']?.toString() ?? '',
      displayName: map['displayName']?.toString(),
      role: map['role']?.toString() ?? 'agent',
      isActive: isActive,
      status: status,
      explicitCanAccessCrm: StaffPermissions._parseBool(map['canAccessCrm']),
      explicitCanApproveProviders:
          StaffPermissions._parseBool(map['canApproveProviders']),
      permissions: StaffPermissions.fromMap(permissionsMap),
    );
  }
}
