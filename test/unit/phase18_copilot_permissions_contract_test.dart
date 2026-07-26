import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/models/staff_model.dart';

StaffModel _staff(Map<String, bool> permissions) {
  return StaffModel(
    uid: 'staff1',
    email: 'agent@test.cleanza.local',
    role: 'customer_support_agent',
    roleTemplate: 'customer_support_agent',
    isActive: true,
    explicitCanAccessCrm: true,
    permissions: StaffPermissions.fromMap(permissions),
    testRunId: 'run1',
    environment: 'sandbox',
  );
}

void main() {
  test('agent copilot requires ai.copilot.use', () {
    final denied = _staff({'crm.access': true, 'cases.read': true});
    final allowed = _staff({'crm.access': true, 'ai.copilot.use': true});
    expect(CrmPermissionGuard.canUseAiCopilot(denied), isFalse);
    expect(CrmPermissionGuard.canUseAiCopilot(allowed), isTrue);
  });

  test('pilot launch approval is restricted', () {
    final readOnly = _staff({'pilot_readiness.read': true});
    final approver = _staff({'pilot_launch.approve': true});
    expect(CrmPermissionGuard.canApprovePilotLaunch(readOnly), isFalse);
    expect(CrmPermissionGuard.canApprovePilotLaunch(approver), isTrue);
  });

  test('pilot readiness section gating', () {
    final staff = _staff({'pilot_readiness.read': true, 'crm.access': true});
    expect(CrmPermissionGuard.sectionAllowed(staff, 'pilotReadiness'), isTrue);
    expect(CrmPermissionGuard.sectionAllowed(staff, 'aiCopilot'), isFalse);
  });
}
