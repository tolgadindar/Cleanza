import '../../models/staff_model.dart';

/// CRM section/action gating — admin rolü varsayılan tam erişim.
class CrmPermissionGuard {
  CrmPermissionGuard._();

  static bool canViewJobs(StaffModel staff) =>
      staff.canAccessCrm && (staff.isAdminRole || staff.permissions.canViewJobs);

  static bool canManageJobs(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canManageJobs;

  static bool canEditJobDetails(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canManageJobs;

  static bool canViewCustomers(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canViewJobs;

  static bool canViewPayments(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canViewJobs;

  static bool canCloseJobs(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canManageJobs;

  static bool canAssignTasks(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canAssignTasks;

  static bool canManageStaff(StaffModel staff) => staff.isAdminRole;

  static bool canManageLocations(StaffModel staff) => staff.isAdminRole;

  static bool canViewAuditLogs(StaffModel staff) => staff.isAdminRole;

  static bool canViewAccounting(StaffModel staff) =>
      staff.isAdminRole || staff.permissions.canViewJobs;

  static bool canManagePayouts(StaffModel staff) => staff.isAdminRole;

  static bool sectionAllowed(StaffModel staff, String sectionKey) {
    if (!staff.canAccessCrm) return false;
    if (staff.isAdminRole) return true;
    return switch (sectionKey) {
      'jobs' || 'offers' => canViewJobs(staff),
      'taskQueue' => canAssignTasks(staff) || canViewJobs(staff),
      'accounting' => canViewAccounting(staff),
      'providers' => staff.canApproveProviders || staff.permissions.canViewProviders,
      'settings' => false,
      'locations' => false,
      _ => canViewJobs(staff),
    };
  }
}
