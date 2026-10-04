import 'package:cloud_functions/cloud_functions.dart';

class AdminStaffSummary {
  const AdminStaffSummary({
    required this.staffId,
    required this.firstName,
    required this.lastName,
    required this.corporateEmail,
    required this.roleTemplate,
    required this.employmentStatus,
    required this.isActive,
    required this.permissionSummary,
    required this.assignedWorkloadSummary,
    required this.lastLoginAt,
    required this.teamId,
    required this.supervisorId,
  });

  final String staffId;
  final String firstName;
  final String lastName;
  final String corporateEmail;
  final String roleTemplate;
  final String employmentStatus;
  final bool isActive;
  final int permissionSummary;
  final int assignedWorkloadSummary;
  final dynamic lastLoginAt;
  final String? teamId;
  final String? supervisorId;

  String get displayName => '$firstName $lastName'.trim();

  factory AdminStaffSummary.fromMap(Map<String, dynamic> map) =>
      AdminStaffSummary(
        staffId: map['staffId'] as String? ?? '',
        firstName: map['firstName'] as String? ?? '',
        lastName: map['lastName'] as String? ?? '',
        corporateEmail: map['corporateEmail'] as String? ?? '',
        roleTemplate: map['roleTemplate'] as String? ?? '',
        employmentStatus: map['employmentStatus'] as String? ?? '',
        isActive: map['isActive'] == true,
        permissionSummary: (map['permissionSummary'] as num?)?.toInt() ?? 0,
        assignedWorkloadSummary:
            (map['assignedWorkloadSummary'] as num?)?.toInt() ?? 0,
        lastLoginAt: map['lastLoginAt'],
        teamId: map['teamId'] as String?,
        supervisorId: map['supervisorId'] as String?,
      );
}

class AdminStaffDetail {
  const AdminStaffDetail({
    required this.summary,
    required this.permissions,
    required this.history,
    required this.permissionsVersion,
    required this.sessionVersion,
    required this.isProtectedSuperAdmin,
  });

  final AdminStaffSummary summary;
  final Map<String, bool> permissions;
  final List<Map<String, dynamic>> history;
  final int permissionsVersion;
  final int sessionVersion;
  final bool isProtectedSuperAdmin;

  factory AdminStaffDetail.fromMap(Map<String, dynamic> map) {
    final staff = Map<String, dynamic>.from(map['staff'] as Map? ?? const {});
    final permsRaw = staff['permissions'] as Map? ?? const {};
    final permissions = <String, bool>{};
    for (final entry in permsRaw.entries) {
      permissions['${entry.key}'] = entry.value == true;
    }
    final history = (map['history'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    return AdminStaffDetail(
      summary: AdminStaffSummary.fromMap(staff),
      permissions: permissions,
      history: history,
      permissionsVersion: (staff['permissionsVersion'] as num?)?.toInt() ?? 0,
      sessionVersion: (staff['sessionVersion'] as num?)?.toInt() ?? 0,
      isProtectedSuperAdmin: staff['isProtectedSuperAdmin'] == true,
    );
  }
}

class StaffCreationResult {
  const StaffCreationResult({required this.staff, this.temporaryPassword});

  final AdminStaffSummary staff;

  /// Only present when the account was freshly created (not when reusing an
  /// existing Firebase Auth user) — the server generates and returns it once,
  /// it is never persisted, so this is the only chance to hand it over.
  final String? temporaryPassword;
}

class StaffManagementService {
  StaffManagementService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<List<AdminStaffSummary>> listStaff({int limit = 50}) async {
    final result = await _functions.httpsCallable('getAdminStaffList').call({
      'limit': limit,
    });
    final items = (result.data['items'] as List? ?? const [])
        .map(
          (e) => AdminStaffSummary.fromMap(Map<String, dynamic>.from(e as Map)),
        )
        .toList();
    return items;
  }

  Future<AdminStaffDetail> getStaffDetail(String staffId) async {
    final result = await _functions.httpsCallable('getAdminStaffDetail').call({
      'staffId': staffId,
    });
    return AdminStaffDetail.fromMap(
      Map<String, dynamic>.from(result.data as Map),
    );
  }

  Future<StaffCreationResult> createStaff({
    required String firstName,
    required String lastName,
    required String corporateEmail,
    required String roleTemplate,
    required String reason,
    bool isTestData = true,
    String? testRunId,
    String? password,
  }) async {
    final result = await _functions.httpsCallable('createStaffAccount').call({
      'firstName': firstName,
      'lastName': lastName,
      'corporateEmail': corporateEmail,
      'roleTemplate': roleTemplate,
      'reason': reason,
      'isTestData': isTestData,
      if (testRunId != null) 'testRunId': testRunId,
      if (password != null && password.isNotEmpty) 'password': password,
    });
    return StaffCreationResult(
      staff: AdminStaffSummary.fromMap(
        Map<String, dynamic>.from(result.data['staff'] as Map),
      ),
      temporaryPassword: result.data['temporaryPassword'] as String?,
    );
  }

  Future<AdminStaffSummary> updatePermissions({
    required String staffId,
    required String roleTemplate,
    required Map<String, bool> permissions,
    required String reason,
  }) async {
    final result = await _functions
        .httpsCallable('updateStaffPermissions')
        .call({
          'staffId': staffId,
          'roleTemplate': roleTemplate,
          'permissions': permissions,
          'reason': reason,
        });
    return AdminStaffSummary.fromMap(
      Map<String, dynamic>.from(result.data['staff'] as Map),
    );
  }

  Future<AdminStaffSummary> updateProfile({
    required String staffId,
    required String reason,
    String? firstName,
    String? lastName,
    String? teamId,
    String? supervisorId,
  }) async {
    final result = await _functions.httpsCallable('updateStaffProfile').call({
      'staffId': staffId,
      'reason': reason,
      if (firstName != null) 'firstName': firstName,
      if (lastName != null) 'lastName': lastName,
      if (teamId != null) 'teamId': teamId,
      if (supervisorId != null) 'supervisorId': supervisorId,
    });
    return AdminStaffSummary.fromMap(
      Map<String, dynamic>.from(result.data['staff'] as Map),
    );
  }

  Future<AdminStaffSummary> terminateStaff({
    required String staffId,
    required String reason,
  }) async {
    final result = await _functions
        .httpsCallable('terminateStaffAccount')
        .call({'staffId': staffId, 'reason': reason});
    return AdminStaffSummary.fromMap(
      Map<String, dynamic>.from(result.data['staff'] as Map),
    );
  }

  Future<AdminStaffSummary> suspendStaff({
    required String staffId,
    required String reason,
  }) async {
    final result = await _functions.httpsCallable('suspendStaffAccount').call({
      'staffId': staffId,
      'reason': reason,
    });
    return AdminStaffSummary.fromMap(
      Map<String, dynamic>.from(result.data['staff'] as Map),
    );
  }

  Future<AdminStaffSummary> reactivateStaff({
    required String staffId,
    required String reason,
  }) async {
    final result = await _functions
        .httpsCallable('reactivateStaffAccount')
        .call({'staffId': staffId, 'reason': reason});
    return AdminStaffSummary.fromMap(
      Map<String, dynamic>.from(result.data['staff'] as Map),
    );
  }

  Future<void> ensureProtectedSuperAdmin() async {
    await _functions.httpsCallable('ensureProtectedSuperAdmin').call();
  }

  Future<String> setStaffPassword({
    required String staffId,
    required String reason,
    String? password,
  }) async {
    final result = await _functions.httpsCallable('setStaffPassword').call({
      'staffId': staffId,
      'reason': reason,
      if (password != null && password.isNotEmpty) 'password': password,
    });
    return result.data['password'] as String;
  }

  Future<void> revokeStaffSessions({
    required String staffId,
    required String reason,
  }) async {
    await _functions.httpsCallable('revokeStaffSessions').call({
      'staffId': staffId,
      'reason': reason,
    });
  }

  Future<String> generatePasswordResetLink({
    required String staffId,
    required String reason,
  }) async {
    final result = await _functions
        .httpsCallable('generateStaffPasswordResetLink')
        .call({'staffId': staffId, 'reason': reason});
    return result.data['link'] as String;
  }
}
