import 'package:cleanza/features/job_create/job_intake_flow.dart';
import 'package:cleanza/features/job_create/job_intake_registry.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('address is requested only after job details and before summary', () {
    final steps = JobIntakeFlow.buildSteps(
      config: JobIntakeRegistry.resolve('Temizlik'),
    );
    final kinds = steps.map((step) => step.kind).toList();

    final lastDetailsIndex = kinds.lastIndexOf(WizardStepKind.detailsChunk);
    final addressIndex = kinds.indexOf(WizardStepKind.locationAddress);
    final summaryIndex = kinds.indexOf(WizardStepKind.summary);

    expect(lastDetailsIndex, greaterThanOrEqualTo(0));
    expect(addressIndex, greaterThan(lastDetailsIndex));
    expect(summaryIndex, equals(addressIndex + 1));
  });

  test(
    'funnel is short: no separate site-access or description step, '
    'questions are grouped up to 6 per screen',
    () {
      for (final label in ['Temizlik', 'Elektrik', 'Su Tesisatı']) {
        final steps = JobIntakeFlow.buildSteps(
          config: JobIntakeRegistry.resolve(label),
        );
        final kinds = steps.map((step) => step.kind).toList();

        expect(kinds, isNot(contains(WizardStepKind.locationSite)));
        expect(kinds, isNot(contains(WizardStepKind.description)));
        expect(JobIntakeFlow.maxQuestionsPerScreen, 6);
        for (final step in steps.where(
          (s) => s.kind == WizardStepKind.detailsChunk,
        )) {
          expect(step.questions.length, lessThanOrEqualTo(6));
        }
        // 10 adımlı akış sadeleştirildi: en fazla 7 adım (özet dahil).
        expect(steps.length, lessThanOrEqualTo(7), reason: label);
      }
    },
  );

  test('description is derived from the answers when the customer wrote none', () {
    final state = JobIntakeState(
      categoryConfig: JobIntakeRegistry.resolve('Elektrik'),
    );
    state.selectedServiceType = 'Arıza';
    expect(state.description, isEmpty);

    state.ensureDescription();

    expect(state.description.trim().length, greaterThanOrEqualTo(30));
    expect(state.description, contains('Elektrik'));
    expect(state.description, contains('Arıza'));
    // UI hints and trailing question marks from labels never leak in.
    expect(state.description, isNot(contains('(')));
    expect(state.description, isNot(contains('?')));
  });

  test('derived description keeps answered questions without UI hints', () {
    final config = JobIntakeRegistry.resolve('Elektrik');
    final state = JobIntakeState(categoryConfig: config);
    state.selectedServiceType = 'Arıza';
    final question = config.questions.firstWhere(
      (q) => q.type == IntakeQuestionType.singleChoice && q.options.isNotEmpty,
    );
    final option = question.options.first;
    state.commitAnswer(question.id, option.id);

    state.ensureDescription();

    expect(state.description, contains(option.label));
  });

  test('a customer-written description is never overwritten', () {
    final state = JobIntakeState(
      categoryConfig: JobIntakeRegistry.resolve('Elektrik'),
    );
    state.selectedServiceType = 'Arıza';
    const own =
        'Salondaki avize kısmen yanıyor, sigorta ara sıra atıyor.';
    state.description = own;

    state.ensureDescription();

    expect(state.description, own);
  });
}
