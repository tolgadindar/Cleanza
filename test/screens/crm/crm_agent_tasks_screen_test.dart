import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_agent_tasks_screen.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:cleanza/screens/crm/widgets/crm_dashboard_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Red team 2026-12-13: the Görevler badge said 22 while every tab behind it
/// was empty (the tasks were overdue but assigned to nobody).
StaffModel _staff({bool sandbox = false, Map<String, bool> scopes = const {}}) =>
    StaffModel.fromMap('staff-1', {
      'email': 'agent@test.cleanza.com.tr',
      'roleTemplate': 'customer_support_agent',
      'employmentStatus': 'active',
      'isActive': true,
      'canAccessCrm': true,
      if (sandbox) 'isTestData': true,
      if (sandbox) 'testRunId': 'run-7',
      'permissions': {
        for (final scope in StaffPermissionCatalog.scopes) scope: false,
        'crm.access': true,
        'tasks.read': true,
        ...scopes,
      },
    });

final _now = DateTime(2026, 12, 13, 12);

Map<String, dynamic> _seconds(DateTime at) => {
  '_seconds': at.millisecondsSinceEpoch ~/ 1000,
  '_nanoseconds': 0,
};

final _late = <String, dynamic>{
  'taskId': 't-late',
  'title': 'Ürün ekleme yardımı: Erdem Avize',
  'description': '\nUsta ürün eklemedi, arayıp birlikte ekleyin.\nİkinci satır',
  'status': 'open',
  'assignedAgentId': '',
  'dueAt': _seconds(DateTime(2026, 12, 12, 9, 30)),
};

final _future = <String, dynamic>{
  'taskId': 't-next',
  'title': 'Belge takibi',
  'status': 'open',
  'assignedAgentId': 'staff-1',
  'dueAt': _seconds(DateTime(2026, 12, 20, 15)),
};

Future<void> _pump(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(MaterialApp(home: Scaffold(body: child)));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('opens on "Tümü" and offers an "Atanmamış" tab', (tester) async {
    final asked = <String>[];
    await _pump(
      tester,
      CrmAgentTasksScreen(
        staff: _staff(),
        now: () => _now,
        loadTasks: (view) async {
          asked.add(view);
          return [_late, _future];
        },
      ),
    );
    expect(asked, ['all']);
    expect(crmTaskViews.map((v) => v.$1), ['all', 'mine', 'unassigned', 'today', 'overdue', 'completed']);
    expect(tester.widget<ChoiceChip>(find.byKey(const Key('crm_task_view_all'))).selected, isTrue);

    await tester.tap(find.byKey(const Key('crm_task_view_unassigned')));
    await tester.pumpAndSettle();
    expect(asked, ['all', 'unassigned']);
  });

  testWidgets('a row shows what the task is, when it was due and who has it', (tester) async {
    await _pump(
      tester,
      CrmAgentTasksScreen(staff: _staff(), now: () => _now, loadTasks: (_) async => [_late, _future]),
    );
    expect(find.text('Ürün ekleme yardımı: Erdem Avize'), findsOneWidget);
    expect(find.text('Usta ürün eklemedi, arayıp birlikte ekleyin.'), findsOneWidget);
    expect(find.text('Atanmamış'), findsNWidgets(2), reason: 'the chip and the row');
    expect(find.text('Size atandı'), findsOneWidget);
    expect(find.text('Açık'), findsNWidgets(2));
    expect(find.text('open'), findsNothing, reason: 'no raw status');

    final late = tester.widget<Text>(find.byKey(const Key('crm_task_due_t-late')));
    expect(late.data, 'Gecikti · 12.12.2026 09:30');
    expect(late.style?.color, Colors.red.shade400);
    final next = tester.widget<Text>(find.byKey(const Key('crm_task_due_t-next')));
    expect(next.data, 'Son tarih: 20.12.2026 15:00');
    expect(next.style?.color, isNot(Colors.red.shade400));
  });

  testWidgets('Takipler still opens on "Bugün"', (tester) async {
    final asked = <String>[];
    await _pump(
      tester,
      CrmAgentTasksScreen(
        staff: _staff(),
        view: 'today',
        loadTasks: (view) async {
          asked.add(view);
          return [];
        },
      ),
    );
    expect(asked, ['today']);
    expect(find.text('Görev bulunamadı.'), findsOneWidget);
  });

  testWidgets('a failed load is an error, not an empty list', (tester) async {
    await _pump(
      tester,
      CrmAgentTasksScreen(staff: _staff(), loadTasks: (_) async => throw StateError('boom')),
    );
    expect(find.byType(CrmQueryErrorCard), findsOneWidget);
    expect(find.text('Görev bulunamadı.'), findsNothing);
  });

  testWidgets('a task opened in the live CRM is created live', (tester) async {
    final sent = <Map<String, dynamic>>[];
    await _pump(
      tester,
      CrmAgentTasksScreen(
        staff: _staff(scopes: {'tasks.assign': true}),
        loadTasks: (_) async => [],
        createTask: (payload) async => sent.add(payload),
      ),
    );
    // The button sits at the end of the horizontally scrolling tab row.
    await tester.ensureVisible(find.byKey(const Key('crm_task_add')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('crm_task_add')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('crm_task_title')), '  Firmayı ara  ');
    await tester.tap(find.byKey(const Key('crm_task_create')));
    await tester.pumpAndSettle();
    expect(sent, [
      {'title': 'Firmayı ara', 'environment': 'live', 'assignedAgentId': 'staff-1'},
    ]);
  });

  test('only a sandbox staff member sends sandbox and a testRunId', () {
    expect(crmNewTaskPayload(staff: _staff(sandbox: true), title: 'x'), {
      'title': 'x',
      'environment': 'sandbox',
      'testRunId': 'run-7',
      'assignedAgentId': 'staff-1',
    });
    expect(crmNewTaskPayload(staff: _staff(), title: 'x').containsKey('testRunId'), isFalse);
  });

  test('task helpers', () {
    expect(crmTaskIsOverdue(_late, _now), isTrue);
    expect(crmTaskIsOverdue({..._late, 'status': 'completed'}, _now), isFalse);
    expect(crmTaskIsOverdue({'status': 'open'}, _now), isFalse);
    expect(crmTaskSummary({'description': ''}), '');
    expect(crmTaskAssigneeLabel({'assignedAgentId': 'someone'}, 'staff-1'), 'Başka çalışana atandı');
    expect(crmTaskStatusLabel('completed'), 'Tamamlandı');
    expect(crmTaskStatusLabel('paused'), 'paused');
  });

  test('Görevler keeps its badge; Takipler no longer repeats it', () {
    const dashboard = {'overdueTasks': 22};
    expect(CrmSectionX.badgeCount(CrmSection.tasks, dashboard), 22);
    expect(CrmSectionX.badgeCount(CrmSection.followUps, dashboard), 0);
  });
}
