import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:flutter_test/flutter_test.dart';

/// A service tapped on the home page opens the form with the service known and
/// its questions unanswered. The form used to open after those questions, and
/// the last step then refused every request ("... için zorunlu").
void main() {
  for (final label in JobIntakeConfig.mainCategoryLabels) {
    final config = JobIntakeConfig.resolveCategory(label);
    for (final service in config.serviceTypes) {
      test('$label / $service: no unanswered step is passed over', () {
        final state = JobIntakeState(categoryConfig: config)
          ..selectedServiceType = service;
        final first = state.firstStepAfterKnownAnswers();
        for (final step in state.steps.take(first)) {
          expect(step.kind, isNot(WizardStepKind.detailsChunk));
          expect(state.validateStep(step), isNull);
        }
        expect(state.steps[first].kind, isNot(WizardStepKind.summary));
      });
    }
  }

  test('a missing answer is named', () {
    final config = JobIntakeConfig.resolveCategory('Temizlik');
    final state = JobIntakeState(categoryConfig: config)
      ..selectedServiceType = config.serviceTypes.first;
    final step = state.steps.firstWhere(
      (step) => step.kind == WizardStepKind.detailsChunk,
    );
    expect(
      state.validateStep(step),
      contains(step.questions.firstWhere((q) => q.required).label),
    );
  });

  test('questions answered in the chat are not asked again', () {
    final config = JobIntakeConfig.resolveCategory('Montaj');
    final state = JobIntakeState(categoryConfig: config)
      ..selectedServiceType = config.serviceTypes.first;
    for (final step in state.steps) {
      for (final question in step.questions) {
        state.answers[question.id] = 'cevap';
      }
    }
    expect(
      state.steps[state.firstStepAfterKnownAnswers()].kind,
      WizardStepKind.media,
    );
  });

  test('a half finished chat opens at the first missing answer', () {
    final config = JobIntakeConfig.resolveCategory('Montaj');
    final state = JobIntakeState(categoryConfig: config)
      ..selectedServiceType = config.serviceTypes.first
      ..answers['unrelated'] = 'x';
    expect(
      state.steps[state.firstStepAfterKnownAnswers()].kind,
      WizardStepKind.detailsChunk,
    );
  });
}
