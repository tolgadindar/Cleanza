import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_cases_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Red team 2026-12-13: the Destek Kayıtları badge counted open cases the
/// default tab did not show (Elif's phone records sat under "Diğer", mixed
/// with closed ones).
final _staff = StaffModel.fromMap('staff-1', {
  'email': 'agent@test.cleanza.com.tr',
  'roleTemplate': 'customer_support_agent',
  'employmentStatus': 'active',
  'isActive': true,
  'canAccessCrm': true,
  'permissions': {
    for (final scope in StaffPermissionCatalog.scopes) scope: false,
    'crm.access': true,
    'cases.read': true,
  },
});

Map<String, dynamic> _case(
  String id, {
  String status = 'new',
  String caseType = 'customer_request',
  String source = '',
  List<String> tags = const [],
  int createdSeconds = 0,
}) => {
  'caseId': id,
  'caseNumber': id,
  'subject': 'Konu $id',
  'status': status,
  'caseType': caseType,
  'priority': 'normal',
  'source': source,
  'tags': tags,
  'createdAt': {'_seconds': createdSeconds, '_nanoseconds': 0},
};

final _cases = [
  _case('other-closed', status: 'resolved'),
  _case('phone-old', source: 'voice_ai', createdSeconds: 100),
  _case(
    'phone-closed',
    source: 'voice_ai',
    status: 'closed',
    createdSeconds: 900,
  ),
  _case(
    'phone-new',
    source: 'voice_ai',
    status: 'waiting_for_customer',
    createdSeconds: 500,
  ),
  _case('usta', caseType: 'provider_request', source: 'voice_ai'),
  _case('support-closed', status: 'resolved', tags: ['customer_support']),
];

void main() {
  test('phone records get their own tab; a typed case stays in its tab', () {
    final tabs = {
      for (final tab in crmCaseTabs(_cases))
        tab.$1: tab.$2.map((r) => r['caseId']).toList(),
    };
    expect(tabs.keys.take(3), ['Diğer', 'Telefon (YZ)', 'Usta Başvuruları']);
    expect(tabs['Diğer'], ['other-closed']);
    expect(tabs['Telefon (YZ)'], [
      'phone-new',
      'phone-old',
      'phone-closed',
    ], reason: 'open first, then the newest');
    expect(tabs['Usta Başvuruları'], ['usta']);
    expect(tabs['Müşteri Destek'], ['support-closed']);
    final shown = tabs.values.expand((ids) => ids).toSet();
    expect(
      shown.length,
      _cases.length,
      reason: 'no case is lost between the tabs',
    );
  });

  test(
    'a tab title carries its open count; the first tab with open work opens',
    () {
      final tabs = crmCaseTabs(_cases);
      expect(
        [for (final tab in tabs.take(4)) crmCaseTabTitle(tab.$1, tab.$2)],
        [
          'Diğer',
          'Telefon (YZ) (2)',
          'Usta Başvuruları (1)',
          'Keşif Operatörü',
        ],
      );
      expect(crmFirstOpenCaseTab(tabs), 1);
      expect(
        crmFirstOpenCaseTab(crmCaseTabs([_case('x', status: 'closed')])),
        0,
      );
      expect(crmFirstOpenCaseTab(crmCaseTabs(const [])), 0);
    },
  );

  test('critical and urgent open rows rank before normal work', () {
    final rows = [
      {..._case('closed', status: 'closed'), 'priority': 'critical'},
      _case('normal'),
      {..._case('urgent-new', createdSeconds: 500), 'priority': 'urgent'},
      {..._case('urgent-old', createdSeconds: 200), 'priority': 'urgent'},
    ];
    expect(
      crmCaseQueue(rows, CrmCaseQueueFilter.allOpen).map((r) => r['caseId']),
      ['urgent-old', 'urgent-new', 'normal'],
    );
    expect(
      crmCaseQueue(rows, CrmCaseQueueFilter.urgent).map((r) => r['caseId']),
      ['urgent-old', 'urgent-new'],
    );
  });

  testWidgets('opens the common queue and filters without a new request', (
    tester,
  ) async {
    var loads = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CrmCasesScreen(
            staff: _staff,
            loadCases: () async {
              loads++;
              return _cases;
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(loads, 1);
    expect(find.text('Telefon (YZ) (2)'), findsOneWidget);
    expect(find.text('Usta Başvuruları (1)'), findsOneWidget);
    expect(find.text('İşlem kuyruğu (3)'), findsOneWidget);
    expect(find.text('Konu phone-new'), findsOneWidget);
    expect(find.text('Konu other-closed'), findsNothing);
    expect(find.text('Konu phone-closed'), findsNothing);
    await tester.tap(find.text('Yanıt / ekip bekleyen (1)'));
    await tester.pumpAndSettle();
    expect(find.text('Konu phone-old'), findsNothing);
    expect(find.text('Konu phone-new'), findsOneWidget);
    expect(loads, 1);
  });

  testWidgets('closed cases remain in the type tabs when the queue is empty', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CrmCasesScreen(
            staff: _staff,
            loadCases: () async => [_case('other-closed', status: 'resolved')],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Konu other-closed'), findsNothing);
    await tester.tap(find.text('Diğer'));
    await tester.pumpAndSettle();
    expect(find.text('Konu other-closed'), findsOneWidget);
  });
}
