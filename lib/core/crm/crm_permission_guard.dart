import '../../models/staff_model.dart';
import 'staff_permission_catalog.dart';

/// CRM section/action gating — server permissions are authoritative.
class CrmPermissionGuard {
  CrmPermissionGuard._();

  static bool _has(StaffModel staff, String scope) =>
      staff.hasPermission(scope);

  static bool canViewJobs(StaffModel staff) =>
      staff.canAccessCrm && (_has(staff, 'jobs.read') || staff.isAdminRole);

  static bool canManageJobs(StaffModel staff) =>
      _has(staff, 'jobs.assign') ||
      _has(staff, 'jobs.correct') ||
      staff.isAdminRole;

  static bool canEditJobDetails(StaffModel staff) =>
      _has(staff, 'jobs.correct') || staff.isAdminRole;

  static bool canViewCustomers(StaffModel staff) =>
      _has(staff, 'customers.read') || staff.isAdminRole;

  static bool canViewPayments(StaffModel staff) =>
      _has(staff, 'payments.read_masked') || staff.isAdminRole;

  static bool canCloseJobs(StaffModel staff) =>
      _has(staff, 'jobs.correct') || staff.isAdminRole;

  static bool canAssignTasks(StaffModel staff) =>
      _has(staff, 'jobs.assign') || staff.isAdminRole;

  static bool canManageStaff(StaffModel staff) =>
      _has(staff, 'staff.read') || staff.isProtectedSuperAdmin;

  static bool canManageLocations(StaffModel staff) =>
      _has(staff, 'market_locations.manage') || staff.isAdminRole;

  static bool canViewAuditLogs(StaffModel staff) =>
      _has(staff, 'audit.read') || staff.isAdminRole;

  static bool canViewAccounting(StaffModel staff) =>
      _has(staff, 'accounting.review') || staff.isAdminRole;

  static bool canManagePayouts(StaffModel staff) =>
      _has(staff, 'vouchers.manage') || staff.isAdminRole;

  static bool canViewProviderMap(StaffModel staff) =>
      _has(staff, 'provider_map.read') || staff.isAdminRole;

  static bool canEmergencyInvite(StaffModel staff) =>
      _has(staff, 'emergency.invite') || staff.isAdminRole;

  static bool sectionAllowed(StaffModel staff, String sectionKey) {
    if (!staff.canAccessCrm) return false;
    if (staff.isProtectedSuperAdmin) return true;
    return switch (sectionKey) {
      'dashboard' => _has(staff, 'dashboard.read'),
      'customers' => canViewCustomers(staff),
      'providers' => _has(staff, 'providers.read') || staff.canApproveProviders,
      'providerMap' => canViewProviderMap(staff),
      'jobs' || 'offers' => canViewJobs(staff),
      'taskQueue' => canAssignTasks(staff) || canViewJobs(staff),
      'accounting' => canViewAccounting(staff),
      'payments' => canViewPayments(staff),
      'staffManagement' => canManageStaff(staff),
      'settings' => false,
      'locations' => _has(staff, 'market_locations.read'),
      'securityAudit' => canViewAuditLogs(staff),
      _ => canViewJobs(staff),
    };
  }

  static List<String> enabledPermissionSummary(StaffModel staff) {
    return StaffPermissionCatalog.scopes
        .where((scope) => staff.hasPermission(scope))
        .toList();
  }
}
