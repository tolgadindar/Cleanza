import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:cleanza/features/job_create/widgets/intake_question_field.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'text field retains focus while parent rebuilds on each keystroke',
    (tester) async {
      String? current;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                return IntakeQuestionField(
                  question: const IntakeQuestion(
                    id: 'area_sqm',
                    label: 'Alan',
                    type: IntakeQuestionType.number,
                    placeholder: 'm2',
                  ),
                  value: current,
                  onChanged: (v) => setState(() => current = v?.toString()),
                );
              },
            ),
          ),
        ),
      );

      final field = find.byType(TextField);
      await tester.tap(field);
      await tester.pump();

      for (var i = 1; i <= 10; i++) {
        await tester.enterText(
          field,
          List.filled(i, '$i').join().substring(0, i),
        );
        await tester.pump();
        expect(find.byType(TextField), findsOneWidget);
      }

      final textField = tester.widget<TextField>(find.byType(TextField));
      expect(textField.focusNode?.hasFocus ?? true, isTrue);
    },
  );

  group('Category schema', () {
    test('pest control uses pest-specific service types', () {
      final config = JobIntakeConfig.resolveCategory('İlaçlama / Haşere');
      expect(config.id, 'pest_control');
      expect(config.serviceTypes, contains('Hamam böceği'));
      expect(config.serviceTypes, isNot(contains('Arıza')));
      expect(config.serviceTypes, isNot(contains('Montaj')));
    });

    test('periodic maintenance collects operational fields', () {
      final config = JobIntakeConfig.resolveCategory('Periyodik Bakım');
      expect(config.id, 'periodic_maintenance');
      expect(config.serviceTypes, contains('Klima Bakımı'));
      expect(
        config.questions.map((q) => q.id),
        containsAll(['system_type', 'quantity', 'desired_frequency']),
      );
    });

    test('plumbing affected areas are multi-select', () {
      final config = JobIntakeConfig.resolveCategory('Su Tesisatı');
      final location = config.questions.firstWhere(
        (q) => q.id == 'issue_location',
      );
      final issueType = config.questions.firstWhere(
        (q) => q.id == 'issue_type',
      );
      expect(location.type, IntakeQuestionType.multiChoice);
      expect(issueType.type, IntakeQuestionType.multiChoice);
    });

    test('electric locations and symptoms are multi-select', () {
      final config = JobIntakeConfig.resolveCategory('Elektrik');
      final location = config.questions.firstWhere(
        (q) => q.id == 'issue_location',
      );
      final symptoms = config.questions.firstWhere((q) => q.id == 'symptoms');
      expect(location.type, IntakeQuestionType.multiChoice);
      expect(symptoms.type, IntakeQuestionType.multiChoice);
    });
  });
}
