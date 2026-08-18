import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:flutter_test/flutter_test.dart';

StaffModel _staff({required Map<String, bool> scopes, bool admin = false}) {
  return StaffModel(
    uid: 'staff-1',
    email: 'staff@cleanza.test',
    displayName: 'Staff',
    role: admin ? 'super_admin' : 'customer_support_agent',
    environment: 'live',
    isActive: true,
    explicitCanAccessCrm: true,
    permissions: StaffPermissions(scopes: scopes),
  );
}

void main() {
  group('CrmPermissionGuard broadcast messaging', () {
    test('staff with no messaging scopes cannot read or send', () {
      final staff = _staff(scopes: const {});
      expect(CrmPermissionGuard.canMessagingRead(staff), isFalse);
      expect(CrmPermissionGuard.canMessagingSend(staff), isFalse);
      expect(
        CrmPermissionGuard.sectionAllowed(staff, 'broadcastMessaging'),
        isFalse,
      );
    });

    test('messaging.read alone grants read but not send', () {
      final staff = _staff(scopes: const {'messaging.read': true});
      expect(CrmPermissionGuard.canMessagingRead(staff), isTrue);
      expect(CrmPermissionGuard.canMessagingSend(staff), isFalse);
    });

    test('messaging.send implies read access (draft+send staff can see history)', () {
      final staff = _staff(scopes: const {'messaging.send': true});
      expect(CrmPermissionGuard.canMessagingRead(staff), isTrue);
      expect(CrmPermissionGuard.canMessagingSend(staff), isTrue);
      expect(
        CrmPermissionGuard.sectionAllowed(staff, 'broadcastMessaging'),
        isTrue,
      );
    });

    test('admin role always has full messaging access', () {
      final staff = _staff(scopes: const {}, admin: true);
      expect(CrmPermissionGuard.canMessagingRead(staff), isTrue);
      expect(CrmPermissionGuard.canMessagingSend(staff), isTrue);
    });
  });
}
