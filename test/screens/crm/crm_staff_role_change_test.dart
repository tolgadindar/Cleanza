import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_staff_management_screen.dart';
import 'package:cleanza/services/staff_management_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// 2026-12-13: moving an account to another role from Çalışanlar re-sent the
/// old role's switches and the role change changed nothing. The server now
/// gives a changed role its own permissions; the screen says so and does not
/// let stale switches ride along.
final _admin = StaffModel.fromMap('admin-1', {
  'email': 'admin@test.cleanza.com.tr',
  'roleTemplate': 'operations_manager',
  'employmentStatus': 'active',
  'isActive': true,
  'canAccessCrm': true,
  'permissions': {
    for (final scope in StaffPermissionCatalog.scopes) scope: false,
    'crm.access': true,
    'staff.read': true,
    'staff.permissions_manage': true,
  },
});

const _summary = AdminStaffSummary(
  staffId: 'staff-9',
  firstName: 'Deneme',
  lastName: 'Çalışan',
  corporateEmail: 'deneme@test.cleanza.com.tr',
  roleTemplate: 'operations_manager',
  employmentStatus: 'active',
  isActive: true,
  permissionSummary: 3,
  assignedWorkloadSummary: 0,
  lastLoginAt: null,
  teamId: null,
  supervisorId: null,
);

final _stored = <String, bool>{
  for (final scope in StaffPermissionCatalog.scopes) scope: false,
  'crm.access': true,
  'providers.approve': true,
  'tasks.read': true,
};

class _FakeService implements StaffManagementService {
  final saved = <Map<String, dynamic>>[];

  @override
  Future<List<AdminStaffSummary>> listStaff({int limit = 50}) async => const [
    _summary,
  ];

  @override
  Future<AdminStaffDetail> getStaffDetail(String staffId) async =>
      AdminStaffDetail(
        summary: _summary,
        permissions: Map<String, bool>.from(_stored),
        history: const [],
        permissionsVersion: 1,
        sessionVersion: 1,
        isProtectedSuperAdmin: false,
      );

  @override
  Future<AdminStaffSummary> updatePermissions({
    required String staffId,
    required String roleTemplate,
    required Map<String, bool> permissions,
    required String reason,
  }) async {
    saved.add({
      'staffId': staffId,
      'roleTemplate': roleTemplate,
      'permissions': Map<String, bool>.from(permissions),
      'reason': reason,
    });
    return _summary;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Finder _switchFor(String scope) => find.widgetWithText(
  SwitchListTile,
  StaffPermissionCatalog.permissionLabels[scope] ?? scope,
);

Future<_FakeService> _openDetail(WidgetTester tester) async {
  // Tall enough for every permission switch plus the buttons under them.
  tester.view.physicalSize = const Size(1400, 12000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final service = _FakeService();
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: CrmStaffManagementScreen(staff: _admin, service: service),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('staff-row-staff-9')));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('staff-advanced-permissions')));
  await tester.pumpAndSettle();
  return service;
}

Future<void> _pickRole(WidgetTester tester, String label) async {
  await tester.tap(find.text('Operasyon yöneticisi').last);
  await tester.pumpAndSettle();
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('with the role unchanged the switches work and nothing warns', (
    tester,
  ) async {
    final service = await _openDetail(tester);
    expect(find.byKey(const Key('staff-role-change-notice')), findsNothing);
    final tile = tester.widget<SwitchListTile>(_switchFor('tasks.read'));
    expect(tile.value, isTrue);
    expect(tile.onChanged, isNotNull);

    await tester.tap(_switchFor('tasks.read'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('staff-audit-reason')),
      'yetki daraltma',
    );
    await tester.tap(find.text('Yetkileri kaydet'));
    await tester.pumpAndSettle();
    expect(service.saved.single['roleTemplate'], 'operations_manager');
    expect((service.saved.single['permissions'] as Map)['tasks.read'], isFalse);
  });

  testWidgets('a new role warns, locks the switches and drops a half-made flip', (
    tester,
  ) async {
    final service = await _openDetail(tester);
    await tester.tap(_switchFor('tasks.read'));
    await tester.pumpAndSettle();
    expect(tester.widget<SwitchListTile>(_switchFor('tasks.read')).value, isFalse);

    await _pickRole(tester, 'Satıcı arama temsilcisi');
    expect(find.byKey(const Key('staff-role-change-notice')), findsOneWidget);
    final tile = tester.widget<SwitchListTile>(_switchFor('tasks.read'));
    expect(tile.onChanged, isNull, reason: 'stale switches wait for the save');
    expect(tile.value, isTrue, reason: 'the earlier flip was put back');

    await tester.enterText(
      find.byKey(const Key('staff-audit-reason')),
      'rol değişikliği',
    );
    await tester.tap(find.text('Yetkileri kaydet'));
    await tester.pumpAndSettle();
    expect(service.saved.single['roleTemplate'], 'seller_outreach_agent');
    expect(
      service.saved.single['permissions'],
      _stored,
      reason: 'the stored map goes back untouched, so the server sees no flip',
    );
  });

  testWidgets('a password set for someone else is a plain field the browser leaves alone', (
    tester,
  ) async {
    await _openDetail(tester);
    final create = tester.widget<TextField>(
      find.byKey(const Key('staff-create-password-field')),
    );
    // Not a password-type input and not offered to autofill: Chrome fills its
    // saved password into password inputs here, `new-password` included.
    expect(create.obscureText, isFalse);
    expect(create.autofillHints, isNull);

    await tester.enterText(
      find.byKey(const Key('staff-audit-reason')),
      'şifre yenileme',
    );
    await tester.tap(find.byKey(const Key('staff-set-password')));
    await tester.pumpAndSettle();
    final reset = tester.widget<TextField>(
      find.byKey(const Key('staff-set-password-field')),
    );
    expect(reset.obscureText, isFalse);
    expect(reset.autofillHints, isNull);
  });

  testWidgets('picking the saved role again unlocks the switches', (
    tester,
  ) async {
    await _openDetail(tester);
    await _pickRole(tester, 'Satıcı arama temsilcisi');
    expect(find.byKey(const Key('staff-role-change-notice')), findsOneWidget);
    await tester.tap(find.text('Satıcı arama temsilcisi').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Operasyon yöneticisi').last);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('staff-role-change-notice')), findsNothing);
    expect(
      tester.widget<SwitchListTile>(_switchFor('tasks.read')).onChanged,
      isNotNull,
    );
  });
}
