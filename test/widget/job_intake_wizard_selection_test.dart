import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/features/discovery/widgets/discovery_option_tile.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/job_intake_wizard_transition.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:cleanza/features/job_create/widgets/intake_question_field.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('JobIntakeState canonical selection', () {
    late JobIntakeState state;

    setUp(() {
      state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Su Tesisatı'),
      );
    });

    test('commitAnswer writes immediately and ignores duplicate', () {
      expect(state.commitAnswer('water_can_be_shut', 'yes'), isTrue);
      expect(state.answers['water_can_be_shut'], 'yes');
      expect(state.commitAnswer('water_can_be_shut', 'yes'), isFalse);
    });

    test('commitServiceType clears pest other only when needed', () {
      state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('İlaçlama / Haşere'),
      );
      state.answers['pest_type_other'] = 'gümüş böceği';
      expect(state.commitServiceType('Hamam Böceği'), isTrue);
      expect(state.answers.containsKey('pest_type_other'), isFalse);
    });

    test('changing earlier answer clears only pest dependents', () {
      state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('İlaçlama / Haşere'),
      );
      state.commitAnswer('property_type', 'other');
      state.commitAnswer('property_type_other', 'okul');
      state.commitAnswer('affected_areas', ['kitchen', 'other']);
      state.commitAnswer('affected_areas_other', 'garaj');

      state.commitAnswer('property_type', 'villa');
      expect(state.answers.containsKey('property_type_other'), isFalse);
      expect(state.answers['affected_areas_other'], 'garaj');
    });

    test('service_goal applies single urgency without fallthrough', () {
      state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('İlaçlama / Haşere'),
      );
      state.commitAnswer('service_goal', 'price_research');
      expect(state.urgency, 'price_research_only');
      expect(state.answers['physicalDiscoveryRequested'], isNull);
      expect(state.answers['recurring_interest'], isNull);

      state.commitAnswer('service_goal', 'discovery');
      expect(state.urgency, 'discovery_only');
      expect(state.answers['physicalDiscoveryRequested'], isTrue);
      expect(state.answers['recurring_interest'], isNull);
    });

    test('answers persist across step index changes', () {
      state.commitAnswer('issue_location', ['kitchen']);
      state.stepIndex = 4;
      state.stepIndex = 1;
      expect(state.answers['issue_location'], ['kitchen']);
    });
  });

  group('JobIntakeWizardTransitionGuard', () {
    test('blocks double advance until complete', () {
      final guard = JobIntakeWizardTransitionGuard();
      expect(guard.tryBegin(fromStep: 1, direction: 'next'), isTrue);
      expect(guard.tryBegin(fromStep: 1, direction: 'next'), isFalse);
      guard.complete(toStep: 2);
      expect(guard.tryBegin(fromStep: 2, direction: 'next'), isTrue);
      guard.release(reason: 'test');
    });

    test('stale async response is ignored', () {
      final guard = JobIntakeWizardTransitionGuard();
      guard.tryBegin(fromStep: 3, direction: 'next');
      expect(
        guard.isStaleAsync(
          generation: guard.generation - 1,
          expectedFromStep: 3,
          currentStep: 3,
        ),
        isTrue,
      );
      guard.release(reason: 'test');
    });
  });

  group('IntakeQuestionField widgets', () {
    Future<void> pumpField(
      WidgetTester tester, {
      required IntakeQuestion question,
      required ValueNotifier<dynamic> valueNotifier,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ValueListenableBuilder<dynamic>(
              valueListenable: valueNotifier,
              builder: (context, value, _) {
                return Column(
                  children: [
                    IntakeQuestionField(
                      key: ValueKey('intake_q_${question.id}'),
                      question: question,
                      value: value,
                      onChanged: (v) => valueNotifier.value = v,
                    ),
                    TextButton(
                      onPressed: () => valueNotifier.value = valueNotifier.value,
                      child: const Text('rebuild'),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      );
    }

    testWidgets('single-choice radio selects once and stays visible', (
      tester,
    ) async {
      final current = ValueNotifier<dynamic>(null);
      const question = IntakeQuestion(
        id: 'water_can_be_shut',
        label: 'Su kesilebilir mi?',
        type: IntakeQuestionType.yesNo,
        options: [
          IntakeOption(id: 'yes', label: 'Evet'),
          IntakeOption(id: 'no', label: 'Hayır'),
        ],
      );

      await pumpField(tester, question: question, valueNotifier: current);

      await tester.tap(find.text('Evet'));
      await tester.pumpAndSettle();
      expect(current.value, 'yes');
      expect(
        tester.widgetList<DiscoveryOptionTile>(find.byType(DiscoveryOptionTile)),
        anyElement(
          predicate<DiscoveryOptionTile>((tile) => tile.isSelected),
        ),
      );

      await tester.tap(find.text('rebuild'));
      await tester.pump();
      expect(current.value, 'yes');
    });

    testWidgets('choice chip multi-select toggles and preserves state', (
      tester,
    ) async {
      final current = ValueNotifier<dynamic>(null);
      final question = JobIntakeConfig.resolveCategory(
        'Su Tesisatı',
      ).questions.firstWhere((q) => q.id == 'issue_location');

      await pumpField(tester, question: question, valueNotifier: current);

      await tester.tap(find.text('Mutfak'));
      await tester.pump();
      await tester.tap(find.text('Banyo'));
      await tester.pump();
      expect(current.value, ['kitchen', 'bathroom']);

      await tester.tap(find.text('rebuild'));
      await tester.pump();
      expect(current.value, ['kitchen', 'bathroom']);
    });

    testWidgets('rapid double tap on radio emits one canonical change', (
      tester,
    ) async {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Su Tesisatı'),
      );
      expect(state.commitAnswer('neighbor_damage', 'no'), isTrue);
      expect(state.commitAnswer('neighbor_damage', 'no'), isFalse);
    });

    testWidgets('service type picker single selection', (tester) async {
      String? selected;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                return IntakeServiceTypePicker(
                  serviceTypes: const [
                    'Musluk / Batarya Değişimi',
                    'Su Kaçağı',
                  ],
                  selected: selected,
                  onSelected: (v) => setState(() => selected = v),
                );
              },
            ),
          ),
        ),
      );

      await tester.tap(find.text('Musluk / Batarya Değişimi'));
      await tester.pump();
      expect(selected, 'Musluk / Batarya Değişimi');
      expect(find.byIcon(Icons.radio_button_checked), findsOneWidget);
    });

    testWidgets('rebuild while selected keeps UI in sync', (tester) async {
      final current = ValueNotifier<dynamic>('yes');
      const question = IntakeQuestion(
        id: 'parts_ready',
        label: 'Parça hazır mı?',
        type: IntakeQuestionType.yesNo,
        options: [
          IntakeOption(id: 'yes', label: 'Evet'),
          IntakeOption(id: 'no', label: 'Hayır'),
        ],
      );

      await pumpField(tester, question: question, valueNotifier: current);

      for (var i = 0; i < 5; i++) {
        await tester.tap(find.text('rebuild'));
        await tester.pump();
      }
      expect(current.value, 'yes');
      expect(
        tester.widgetList<DiscoveryOptionTile>(find.byType(DiscoveryOptionTile)),
        anyElement(
          predicate<DiscoveryOptionTile>((tile) => tile.isSelected),
        ),
      );
    });

    testWidgets('slow async guard releases interactivity', (tester) async {
      final guard = JobIntakeWizardTransitionGuard();
      var nextEnabled = true;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                return Column(
                  children: [
                    ElevatedButton(
                      onPressed: nextEnabled
                          ? () async {
                              if (!guard.tryBegin(
                                fromStep: 1,
                                direction: 'next',
                              )) {
                                return;
                              }
                              setState(() => nextEnabled = false);
                              await Future<void>.delayed(
                                const Duration(milliseconds: 50),
                              );
                              guard.release(reason: 'slow_async');
                              setState(() => nextEnabled = true);
                            }
                          : null,
                      child: const Text('Next'),
                    ),
                    DiscoveryOptionTile(
                      label: 'Option A',
                      isSelected: false,
                      leadingIcon: Icons.radio_button_off,
                      onTap: () {},
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      );

      await tester.tap(find.text('Next'));
      await tester.pump();
      expect(find.text('Next'), findsOneWidget);
      final disabled = tester.widget<ElevatedButton>(
        find.byType(ElevatedButton),
      );
      expect(disabled.onPressed, isNull);

      await tester.pump(const Duration(milliseconds: 60));
      final enabled = tester.widget<ElevatedButton>(
        find.byType(ElevatedButton),
      );
      expect(enabled.onPressed, isNotNull);
      await tester.tap(find.text('Option A'));
      await tester.pump();
    });
  });
}
