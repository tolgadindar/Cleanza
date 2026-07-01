import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/discovery_form_model.dart';
import '../models/discovery_form_presets.dart';
import '../../../services/firestore_service.dart';
import '../../auth/controller/firestore_provider.dart';

class DiscoveryState {
  final DiscoveryForm? form;
  final int currentStepIndex;
  final Map<String, dynamic> answers;
  final bool isLoading;

  DiscoveryState({
    this.form,
    this.currentStepIndex = 0,
    this.answers = const {},
    this.isLoading = false,
  });

  DiscoveryState copyWith({
    DiscoveryForm? form,
    int? currentStepIndex,
    Map<String, dynamic>? answers,
    bool? isLoading,
  }) {
    return DiscoveryState(
      form: form ?? this.form,
      currentStepIndex: currentStepIndex ?? this.currentStepIndex,
      answers: answers ?? this.answers,
      isLoading: isLoading ?? this.isLoading,
    );
  }
}

class DiscoveryNotifier extends StateNotifier<DiscoveryState> {
  final FirestoreService _firestoreService;

  DiscoveryNotifier(this._firestoreService) : super(DiscoveryState());

  Future<void> loadForm(String categoryId) async {
    state = state.copyWith(isLoading: true);

    try {
      final Map<String, dynamic>? formData =
          null;

      DiscoveryForm? form;
      if (formData != null) {
        form = DiscoveryForm.fromJson(formData);
      } else {
        if (categoryId == 'plumbing') {
          form = DiscoveryFormPresets.getPlumbingForm();
        } else if (categoryId == 'cleaning') {
          form = DiscoveryFormPresets.getCleaningForm();
        } else if (categoryId == 'painting') {
          form = DiscoveryFormPresets.getPaintingForm();
        } else if (categoryId == 'electric') {
          form = DiscoveryFormPresets.getElectricForm();
        } else if (categoryId == 'renovation') {
          form = DiscoveryFormPresets.getRenovationForm();
        } else if (categoryId == 'moving') {
          form = DiscoveryFormPresets.getMovingForm();
        } else if (categoryId == 'pest_control') {
          form = DiscoveryFormPresets.getPestControlForm();
        } else if (categoryId == 'combi_heating') {
          form = DiscoveryFormPresets.getCombiHeatingForm();
        } else if (categoryId == 'drain_opening') {
          form = DiscoveryFormPresets.getDrainOpeningForm();
        } else if (categoryId == 'door_window') {
          form = DiscoveryFormPresets.getDoorWindowForm();
        } else if (categoryId == 'installation') {
          form = DiscoveryFormPresets.getInstallationForm();
        } else if (categoryId == 'beyaz_esya') {
          form = DiscoveryFormPresets.getWhiteGoodsForm();
        } else if (categoryId == 'peyzaj') {
          form = DiscoveryFormPresets.getLandscapeForm();
        } else {
          form = DiscoveryFormPresets.getGenericForm();
        }
      }

      state = state.copyWith(
        form: form,
        isLoading: false,
        currentStepIndex: 0,
        answers: {},
      );
    } catch (e) {

      if (categoryId == 'plumbing') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getPlumbingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'cleaning') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getCleaningForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'painting') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getPaintingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'electric') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getElectricForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'renovation') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getRenovationForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'moving') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getMovingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'pest_control') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getPestControlForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'combi_heating') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getCombiHeatingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'drain_opening') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getDrainOpeningForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'door_window') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getDoorWindowForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'installation') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getInstallationForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'beyaz_esya') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getWhiteGoodsForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'peyzaj') {
        state = state.copyWith(
          form: DiscoveryFormPresets.getLandscapeForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else {
        state = state.copyWith(
          form: DiscoveryFormPresets.getGenericForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      }
    }
  }

  void setAnswer(String questionId, dynamic value) {
    final newAnswers = Map<String, dynamic>.from(state.answers);
    newAnswers[questionId] = value;
    state = state.copyWith(answers: newAnswers);
  }

  void goToStep(int index) {
    if (state.form == null) return;
    if (index < 0 || index >= state.form!.steps.length) return;
    state = state.copyWith(currentStepIndex: index);
  }

  void nextStep() {
    if (state.form == null) return;

    int nextIndex = state.currentStepIndex + 1;

    while (nextIndex < state.form!.steps.length) {
      final step = state.form!.steps[nextIndex];

      if (_isStepVisible(step)) {
        state = state.copyWith(currentStepIndex: nextIndex);
        return;
      }

      nextIndex++;
    }
  }

  void previousStep() {
    if (state.form == null || state.currentStepIndex <= 0) return;

    int prevIndex = state.currentStepIndex - 1;

    while (prevIndex >= 0) {
      final step = state.form!.steps[prevIndex];
      if (_isStepVisible(step)) {
        state = state.copyWith(currentStepIndex: prevIndex);
        return;
      }
      prevIndex--;
    }
  }

  bool _isStepVisible(DiscoveryStep step) {
    if (step.dependsOn == null) return true;
    final dep = step.dependsOn!;
    final questionId = dep.questionId;
    final givenAnswer = state.answers[questionId];
    if (givenAnswer == null) return false;

    if (givenAnswer == dep.value) return true;

    if (givenAnswer == 'both' && (dep.value == 'combi' || dep.value == 'climate')) {
      return true;
    }

    if (givenAnswer is List) {
      if (givenAnswer.contains(dep.value)) return true;
    }

    return false;
  }

  bool get canProceed {
    if (state.form == null) return false;
    final currentStep = state.form!.steps[state.currentStepIndex];

    for (var question in currentStep.questions) {
      if (question.isRequired) {
        final answer = state.answers[question.id];

        if (question.type == QuestionType.multipleChoice) {
          if (answer == null ||
              (answer is List && answer.isEmpty) ||
              (answer is String && answer.isEmpty)) {
            return false;
          }
        } else {
          if (answer == null || answer.toString().isEmpty) {
            return false;
          }
        }
      }
    }
    return true;
  }
}

final discoveryProvider =
    StateNotifierProvider<DiscoveryNotifier, DiscoveryState>((ref) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return DiscoveryNotifier(firestoreService);
    });
