import 'dart:io';

import 'package:cleanza/features/job_create/job_intake_wizard_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Regression for the 2026-11-26 funnel finding: on an ad deep link
/// (#/guest-job-start) the wizard is the navigator's only route, and step-1
/// "Geri" used to pop it — leaving an empty navigator (blank white page).
void main() {
  Widget buildApp({required bool wizardIsOnlyRoute}) {
    Widget wizardStub() => Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => leaveJobIntakeWizard(Navigator.of(context)),
              child: const Text('wizard-geri'),
            ),
          ),
        );

    return MaterialApp(
      onGenerateInitialRoutes: (_) => [
        if (!wizardIsOnlyRoute)
          MaterialPageRoute<void>(
            builder: (_) => const Scaffold(body: Text('home')),
          ),
        MaterialPageRoute<void>(builder: (_) => wizardStub()),
      ],
      onGenerateRoute: (settings) {
        if (settings.name == '/guest-job-start') {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('guest-start')),
          );
        }
        return null;
      },
    );
  }

  testWidgets('only route: replaced by the guest start route, never blank',
      (tester) async {
    await tester.pumpWidget(buildApp(wizardIsOnlyRoute: true));
    await tester.tap(find.text('wizard-geri'));
    await tester.pumpAndSettle();

    expect(find.text('guest-start'), findsOneWidget);
    expect(find.text('wizard-geri'), findsNothing);
  });

  testWidgets('with a previous route: pops back as before', (tester) async {
    await tester.pumpWidget(buildApp(wizardIsOnlyRoute: false));
    await tester.tap(find.text('wizard-geri'));
    await tester.pumpAndSettle();

    expect(find.text('home'), findsOneWidget);
    expect(find.text('guest-start'), findsNothing);
  });

  test('wizard exits go through leaveJobIntakeWizard, not a raw pop', () {
    final source = File(
      'lib/features/job_create/job_intake_wizard_screen.dart',
    ).readAsStringSync();
    expect(source, contains('_leaveWizard();'));
    expect(source, contains('onPressed: _leaveWizard,'));
    expect(source, isNot(contains('onPressed: () => Navigator.pop(context),')));
  });
}
