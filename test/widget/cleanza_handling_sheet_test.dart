import 'package:cleanza/features/job_create/widgets/cleanza_handling_choice.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('confirm returns the preselected value (offers)', (tester) async {
    bool? result;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: ElevatedButton(
              onPressed: () async {
                result = await CleanzaHandlingSheet.show(
                  context,
                  preselectManaged: false,
                );
              },
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('Cleanza Halletsin'), findsOneWidget);
    await tester.tap(find.byKey(const Key('cleanza_handling_confirm')));
    await tester.pumpAndSettle();
    expect(result, isFalse);
  });

  testWidgets('choosing Cleanza Halletsin then confirm returns true',
      (tester) async {
    bool? result;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: ElevatedButton(
              onPressed: () async {
                result = await CleanzaHandlingSheet.show(
                  context,
                  preselectManaged: false,
                );
              },
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cleanza Halletsin'));
    await tester.pump();
    await tester.tap(find.byKey(const Key('cleanza_handling_confirm')));
    await tester.pumpAndSettle();
    expect(result, isTrue);
  });

  testWidgets('dismissing the sheet returns null (no submit)', (tester) async {
    bool? result = false;
    var completed = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: ElevatedButton(
              onPressed: () async {
                result = await CleanzaHandlingSheet.show(
                  context,
                  preselectManaged: true,
                );
                completed = true;
              },
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.tapAt(const Offset(10, 10)); // barrier tap
    await tester.pumpAndSettle();
    expect(completed, isTrue);
    expect(result, isNull);
  });
}
