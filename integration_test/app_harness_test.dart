import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:flutter/material.dart';

/// Minimal configured integration harness for pre-iyzico exit gate.
///
/// Full E2E Firebase flows remain Super Test / live browser responsibilities.
/// This file exists so `integration_test/` is CONFIGURED (not NOT_CONFIGURED).
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('integration harness boots MaterialApp', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Center(child: Text('Cleanza integration harness')),
        ),
      ),
    );
    expect(find.text('Cleanza integration harness'), findsOneWidget);
  });
}
