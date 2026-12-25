import 'dart:io';

import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_agent_dashboard_screen.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

StaffModel _staff(Map<String, bool> scopes) {
  return StaffModel(
    uid: 'staff-1',
    email: 'staff@cleanza.test',
    displayName: 'Staff',
    role: 'customer_support_agent',
    environment: 'live',
    isActive: true,
    explicitCanAccessCrm: true,
    permissions: StaffPermissions(scopes: scopes),
  );
}

const _everything = {
  'cases.read': true,
  'tasks.read': true,
  'customers.read': true,
  'providers.read': true,
};

Future<List<CrmSection>> _pump(
  WidgetTester tester, {
  required Map<String, bool> scopes,
  Map<String, dynamic> data = const {},
  bool withCallback = true,
}) async {
  final opened = <CrmSection>[];
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: CrmDashboardKpiGrid(
            data: data,
            staff: _staff(scopes),
            onOpenSection: withCallback ? opened.add : null,
          ),
        ),
      ),
    ),
  );
  return opened;
}

void main() {
  group('Operasyon özeti cards', () {
    test('every number getAgentDashboard returns has a card, and the card a place to go', () {
      // The same field names the server computes (functions/src/admin/crm_workspace.ts).
      final server = File('functions/src/admin/crm_workspace.ts').readAsStringSync();
      for (final kpi in crmDashboardKpis) {
        expect(server.contains('${kpi.dataKey}:'), isTrue, reason: kpi.dataKey);
        expect(kpi.section, isNot(CrmSection.dashboard), reason: kpi.label);
      }
      expect(crmDashboardKpis.map((k) => k.dataKey).toSet(), {
        'assignedCases',
        'urgentCases',
        'overdueTasks',
        'waitingForCustomer',
        'waitingForProvider',
        'waitingForInternalTeam',
        'unresolvedComplaints',
        'emergencyCases',
        'resolvedToday',
        'newCustomersToday',
        'newProvidersToday',
      });
      expect(crmDashboardKpis.map((k) => k.label).toSet().length, crmDashboardKpis.length);
    });

    test('each number opens the list that holds the records behind it', () {
      final byKey = {for (final kpi in crmDashboardKpis) kpi.dataKey: kpi.section};
      expect(byKey['assignedCases'], CrmSection.myQueue);
      expect(byKey['overdueTasks'], CrmSection.tasks);
      expect(byKey['newCustomersToday'], CrmSection.customers);
      expect(byKey['newProvidersToday'], CrmSection.providers);
      // Counted from CRM cases (status / caseType), emergencies included:
      // emergencyDispatch is the usta map, not the case list.
      for (final key in [
        'urgentCases',
        'waitingForCustomer',
        'waitingForProvider',
        'waitingForInternalTeam',
        'unresolvedComplaints',
        'emergencyCases',
        'resolvedToday',
      ]) {
        expect(byKey[key], CrmSection.supportCases, reason: key);
      }
    });

    testWidgets('tapping a card opens its section', (tester) async {
      final opened = await _pump(tester, scopes: _everything, data: {'overdueTasks': 23});
      expect(find.text('23'), findsOneWidget);
      for (final kpi in crmDashboardKpis) {
        await tester.ensureVisible(find.byKey(Key('crm_kpi_${kpi.label}')));
        await tester.tap(find.byKey(Key('crm_kpi_${kpi.label}')));
      }
      expect(opened, [for (final kpi in crmDashboardKpis) kpi.section]);
      expect(find.byIcon(Icons.chevron_right), findsNWidgets(crmDashboardKpis.length));
    });

    testWidgets('a card whose section this staff member may not open is a plain number', (tester) async {
      // Cases only: the task, customer and usta lists are closed to this agent.
      final opened = await _pump(tester, scopes: const {'cases.read': true});
      for (final kpi in crmDashboardKpis) {
        await tester.ensureVisible(find.byKey(Key('crm_kpi_${kpi.label}')));
        await tester.tap(find.byKey(Key('crm_kpi_${kpi.label}')));
      }
      const closed = {CrmSection.tasks, CrmSection.customers, CrmSection.providers};
      expect(opened.toSet().intersection(closed), isEmpty);
      expect(opened, [
        for (final kpi in crmDashboardKpis)
          if (!closed.contains(kpi.section)) kpi.section,
      ]);
      expect(find.byIcon(Icons.chevron_right), findsNWidgets(opened.length));
    });

    testWidgets('without the shell navigation no card pretends to be tappable', (tester) async {
      final opened = await _pump(tester, scopes: _everything, withCallback: false);
      await tester.tap(find.byKey(const Key('crm_kpi_Geciken görevler')));
      expect(opened, isEmpty);
      expect(find.byIcon(Icons.chevron_right), findsNothing);
    });
  });
}
