import 'package:cleanza/widgets/customer/customer_team_project_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('milestone ListTile has a local Material ink surface', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: DecoratedBox(
          decoration: const BoxDecoration(color: Colors.green),
          child: CustomerTeamMilestoneListTileSurface(
            child: ListTile(
              tileColor: Colors.green,
              title: const Text('Milestone'),
              onTap: () {},
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Milestone'));
    await tester.pump();

    expect(tester.takeException(), isNull);
    expect(
      find.descendant(
        of: find.byType(CustomerTeamMilestoneListTileSurface),
        matching: find.byType(Material),
      ),
      findsOneWidget,
    );
  });
}
