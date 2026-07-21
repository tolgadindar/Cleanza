import 'package:cleanza/screens/provider_interview_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'decorated onboarding ListTiles have their own Material surface',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Column(
              children: [
                DecoratedBox(
                  decoration: const BoxDecoration(color: Colors.black),
                  child: ProviderInterviewListTileSurface(
                    child: SwitchListTile(
                      value: true,
                      onChanged: (_) {},
                      title: const Text('Job type'),
                    ),
                  ),
                ),
                DecoratedBox(
                  decoration: const BoxDecoration(color: Colors.black),
                  child: ProviderInterviewListTileSurface(
                    child: CheckboxListTile(
                      value: true,
                      onChanged: (_) {},
                      title: const Text('Document'),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );

      expect(tester.takeException(), isNull);
      for (final tile in find.byType(ListTile).evaluate()) {
        expect(tile.findAncestorWidgetOfExactType<Material>(), isNotNull);
      }
    },
  );
}
