import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:cleanza/screens/crm/widgets/crm_grouped_menu.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _host({
  required List<CrmSection> sections,
  required CrmSection selected,
  ValueChanged<CrmSection>? onSelected,
}) => MaterialApp(
  home: Scaffold(
    body: SingleChildScrollView(
      child: CrmGroupedMenu(
        sections: sections,
        selected: selected,
        onSelected: onSelected ?? (_) {},
        badgeBuilder: (section) => section == CrmSection.supportCases
            ? const Text('69', key: ValueKey('badge-support'))
            : const SizedBox.shrink(),
      ),
    ),
  ),
);

void main() {
  testWidgets('shows the six headings; Yönetim starts folded', (tester) async {
    await tester.pumpWidget(
      _host(sections: CrmSection.values, selected: CrmSection.dashboard),
    );
    for (final group in CrmNavGroup.values) {
      expect(find.text(group.title), findsOneWidget);
    }
    expect(find.text('Müşteriler'), findsOneWidget);
    expect(find.text('Ustalar'), findsOneWidget);
    expect(find.byKey(const ValueKey('badge-support')), findsOneWidget);
    expect(find.text('Test Araçları'), findsNothing);

    // 29 rows sit above it: scroll the heading into the test viewport first.
    await tester.ensureVisible(find.text('Yönetim'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Yönetim'));
    await tester.pumpAndSettle();
    expect(find.text('Test Araçları'), findsOneWidget);
  });

  testWidgets('Yönetim opens by itself when the current screen is in it', (
    tester,
  ) async {
    await tester.pumpWidget(
      _host(sections: CrmSection.values, selected: CrmSection.testTools),
    );
    expect(find.text('Test Araçları'), findsOneWidget);
  });

  testWidgets('a one-group menu is never folded and reports taps', (
    tester,
  ) async {
    CrmSection? tapped;
    await tester.pumpWidget(
      _host(
        sections: const [CrmSection.testTools, CrmSection.systemHealth],
        selected: CrmSection.testTools,
        onSelected: (section) => tapped = section,
      ),
    );
    expect(find.text('Bugün'), findsNothing);
    expect(find.text('Sistem Sağlığı'), findsOneWidget);
    await tester.tap(find.text('Sistem Sağlığı'));
    expect(tapped, CrmSection.systemHealth);
  });
}
