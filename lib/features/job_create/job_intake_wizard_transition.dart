import 'package:flutter/foundation.dart';

/// Guards wizard step transitions so one user action yields at most one step change.
class JobIntakeWizardTransitionGuard {
  bool _locked = false;
  int _generation = 0;

  bool get isLocked => _locked;

  int get generation => _generation;

  bool tryBegin({required int fromStep, required String direction}) {
    if (_locked) {
      if (kDebugMode) {
        debugPrint(
          'WIZARD_STALE_TRANSITION_IGNORED reason=lock_active '
          'from=$fromStep direction=$direction',
        );
      }
      return false;
    }
    _locked = true;
    _generation++;
    if (kDebugMode) {
      debugPrint(
        'WIZARD_TRANSITION_STARTED from=$fromStep direction=$direction '
        'gen=$_generation',
      );
    }
    return true;
  }

  void complete({required int toStep}) {
    if (kDebugMode) {
      debugPrint('WIZARD_TRANSITION_COMPLETED to=$toStep gen=$_generation');
    }
    _locked = false;
  }

  void release({required String reason}) {
    if (_locked && kDebugMode) {
      debugPrint('WIZARD_TRANSITION_RELEASED reason=$reason gen=$_generation');
    }
    _locked = false;
  }

  bool isStaleAsync({
    required int generation,
    required int expectedFromStep,
    required int currentStep,
  }) {
    if (generation != _generation || expectedFromStep != currentStep) {
      if (kDebugMode) {
        debugPrint(
          'WIZARD_STALE_TRANSITION_IGNORED gen=$generation current_gen=$_generation '
          'expected_from=$expectedFromStep current_step=$currentStep',
        );
      }
      return true;
    }
    return false;
  }
}
