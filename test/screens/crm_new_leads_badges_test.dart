import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/screens/crm/crm_agent_dashboard_screen.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// New-request visibility: Halletsin + usta quick leads that nobody called
/// yet show as a menu badge (Müşteriler / Ustalar) and as tappable cards on
/// the CRM Kontrol Paneli.
void main() {
  final halletsin = [
    {'id': 'a', 'status': 'new'},
    {'id': 'b'}, // missing status counts as new
    {'id': 'c', 'status': 'contacted'},
  ];
  final usta = [
    {'id': 'u1', 'status': 'new'},
    {'id': 'u2', 'status': 'contacted'},
  ];

  test('counts only uncalled leads', () {
    expect(CrmSectionX.newQuickLeadCount(halletsin), 2);
    expect(CrmSectionX.newQuickLeadCount(usta), 1);
    expect(CrmSectionX.newQuickLeadCount(null), 0);
  });

  test('menu badge maps customers/providers to the live lead counts', () {
    final data = {
      CrmSectionX.halletsinNewLeadsKey: 2,
      CrmSectionX.providerQuickLeadsNewKey: 1,
      'openCases': 4,
    };
    expect(CrmSectionX.badgeCount(CrmSection.customers, data), 2);
    expect(CrmSectionX.badgeCount(CrmSection.providers, data), 1);
    expect(CrmSectionX.badgeCount(CrmSection.supportCases, data), 4);
    expect(CrmSectionX.badgeCount(CrmSection.customers, const {}), 0);
  });

  testWidgets('dashboard cards show the counts and open the right section',
      (tester) async {
    final opened = <CrmSection>[];
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          customerQuickLeadsProvider.overrideWith((ref) => Stream.value(halletsin)),
          providerQuickLeadsProvider.overrideWith((ref) => Stream.value(usta)),
        ],
        child: MaterialApp(
          home: Scaffold(body: CrmNewLeadsRow(onOpenSection: opened.add)),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final halletsinCard = find.byKey(const Key('crm_new_halletsin_leads'));
    final ustaCard = find.byKey(const Key('crm_new_provider_quick_leads'));
    expect(
      find.descendant(of: halletsinCard, matching: find.text('2')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: ustaCard, matching: find.text('1')),
      findsOneWidget,
    );

    await tester.tap(halletsinCard);
    await tester.tap(ustaCard);
    expect(opened, [CrmSection.customers, CrmSection.providers]);
  });
}
