import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';

/// Smoke widget test — does not bootstrap Firebase / CleanzaApp.
void main() {
  testWidgets('MaterialApp smoke renders', (WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: Text('Cleanza')),
      ),
    );
    expect(find.text('Cleanza'), findsOneWidget);
  });
}
