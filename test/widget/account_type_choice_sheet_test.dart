import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/widgets/auth/account_type_choice_sheet.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Widget app() => MaterialApp(
    home: Scaffold(
      body: Builder(
        builder: (context) => TextButton(
          onPressed: () async {
            final result = await AccountTypeChoiceSheet.show(context);
            // ignore: use_build_context_synchronously
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('result:${result ?? 'null'}')),
            );
          },
          child: const Text('open'),
        ),
      ),
    ),
  );

  testWidgets('shows both Bireysel and Kurumsal cards', (tester) async {
    await tester.pumpWidget(app());
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    expect(find.text('Bireysel'), findsOneWidget);
    expect(find.text('Kurumsal'), findsOneWidget);
  });

  testWidgets('tapping Bireysel returns individual', (tester) async {
    await tester.pumpWidget(app());
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Bireysel'));
    await tester.pumpAndSettle();

    expect(find.text('result:individual'), findsOneWidget);
  });

  testWidgets('tapping Kurumsal returns corporate', (tester) async {
    await tester.pumpWidget(app());
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Kurumsal'));
    await tester.pumpAndSettle();

    expect(find.text('result:corporate'), findsOneWidget);
  });

  testWidgets('sheet is not dismissible by tapping the barrier', (tester) async {
    await tester.pumpWidget(app());
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    // Tap far outside the sheet (top of the screen, over the barrier).
    await tester.tapAt(const Offset(200, 50));
    await tester.pumpAndSettle();

    expect(find.text('Bireysel'), findsOneWidget);
  });
}
