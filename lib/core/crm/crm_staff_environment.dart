import '../../models/staff_model.dart';

/// Staff-scoped CRM environment helpers — live staff never uses sandbox filters.
class CrmStaffEnvironment {
  CrmStaffEnvironment._();

  static String environmentFor(StaffModel staff) {
    return staff.environment.trim() == 'sandbox' ? 'sandbox' : 'live';
  }

  static String? testRunIdFor(StaffModel staff) {
    final trimmed = staff.testRunId?.trim();
    if (trimmed == null || trimmed.isEmpty) return null;
    return trimmed;
  }

  static bool isSandbox(StaffModel staff) => environmentFor(staff) == 'sandbox';
}
