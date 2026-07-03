class StaffPermissions {
  const StaffPermissions({
    this.canReviewProviders = false,
    this.canViewJobs = false,
    this.canManageJobs = false,
    this.canViewProviders = false,
    this.canAssignTasks = false,
  });

  final bool canReviewProviders;
  final bool canViewJobs;
  final bool canManageJobs;
  final bool canViewProviders;
  final bool canAssignTasks;

  factory StaffPermissions.fromMap(Map<String, dynamic>? map) {
    if (map == null) return const StaffPermissions();
    return StaffPermissions(
      canReviewProviders: _parseBool(map['canReviewProviders']) == true,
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
    required this.permissions,
  });

  final String uid;
  final String email;
  final String? displayName;
  final String role;
  final bool isActive;
  final StaffPermissions permissions;

  bool get isAdminRole {
    final normalized = role.trim().toLowerCase();
    return normalized == 'admin' || normalized == 'owner';
  }

  bool get isAgentRole => role.trim().toLowerCase() == 'agent';

  bool get canAccessCrm => isActive && isAllowedCrmRole(role);

  static bool isAllowedCrmRole(String role) {
    final normalized = role.trim().toLowerCase();
    return normalized == 'admin' ||
        normalized == 'agent' ||
        normalized == 'owner';
  }

  factory StaffModel.fromMap(String uid, Map<String, dynamic> map) {
    return StaffModel(
      uid: uid,
      email: map['email']?.toString() ?? '',
      displayName: map['displayName']?.toString(),
      role: map['role']?.toString() ?? 'agent',
      isActive: StaffPermissions._parseBool(map['isActive']) == true,
      permissions: StaffPermissions.fromMap(
        map['permissions'] is Map<String, dynamic>
            ? map['permissions'] as Map<String, dynamic>
            : null,
      ),
    );
  }
}
