import 'discovery_answer_utils.dart';
import 'discovery_canonical_validator.dart';
import 'discovery_form_schemas.dart';
import 'discovery_inspection_steps.dart';
import 'discovery_media_step_logic.dart';
import 'discovery_trade_catalog.dart';

/// Keşif form doğrulama sonucu.
class DiscoveryValidationResult {
  const DiscoveryValidationResult({
    required this.isValid,
    this.missingByStep = const {},
    this.missingFieldIds = const {},
    this.missingMedia = const [],
    this.missingTradeIssues = const [],
    this.missingMediaGroupIds = const [],
    this.firstMissingStepIndex,
    this.firstMissingMediaGroupId,
    this.turkishExplanation = '',
  });

  final bool isValid;
  final Map<int, List<String>> missingByStep;
  final Map<String, String> missingFieldIds;
  final List<String> missingMedia;
  final List<String> missingTradeIssues;
  final List<String> missingMediaGroupIds;
  final int? firstMissingStepIndex;
  final String? firstMissingMediaGroupId;
  final String turkishExplanation;

  Map<String, List<String>> groupedByStepTitle() {
    final grouped = <String, List<String>>{};
    for (final entry in missingByStep.entries) {
      final title = DiscoveryInspectionStep.fromIndex(entry.key).title;
      grouped.putIfAbsent(title, () => []).addAll(entry.value);
    }
    if (missingMedia.isNotEmpty) {
      grouped
          .putIfAbsent(
            DiscoveryInspectionStep.photoVideo.title,
            () => [],
          )
          .addAll(missingMedia);
    }
    if (missingTradeIssues.isNotEmpty) {
      grouped
          .putIfAbsent(
            DiscoveryInspectionStep.requiredTrades.title,
            () => [],
          )
          .addAll(missingTradeIssues);
    }
    return grouped;
  }
}

class DiscoveryInspectionValidator {
  DiscoveryInspectionValidator._();

  static const stepBlockedMessage =
      'Bu adımdaki zorunlu alanları tamamlamadan devam edemezsiniz.';
  static const fieldRequiredMessage = 'Bu alan zorunludur.';

  /// Refactored facade — delegates to [DiscoveryCanonicalValidator].
  static DiscoveryValidationResult validate({
    required DiscoveryFormSchema schema,
    required Map<String, dynamic> answers,
    required List<SelectedDiscoveryTrade> selectedTrades,
    required Map<String, List<Map<String, dynamic>>> mediaByGroup,
    String discoveryId = '',
  }) {
    final c = DiscoveryCanonicalValidator.evaluate(
      discoveryId: discoveryId,
      schema: schema,
      answers: answers,
      selectedTrades: selectedTrades,
      mediaByGroup: mediaByGroup,
    );
    return DiscoveryValidationResult(
      isValid: c.isValid,
      missingByStep: c.missingFieldLabelsByStep,
      missingFieldIds: c.missingFieldIds,
      missingMedia: c.missingMediaLabels,
      missingTradeIssues: c.missingTradeIssues,
      missingMediaGroupIds: c.missingMediaGroupIds,
      firstMissingStepIndex: c.firstMissingStepIndex,
      firstMissingMediaGroupId: c.firstMissingMediaGroupId,
      turkishExplanation: c.turkishExplanation,
    );
  }

  static DiscoveryValidationResult validateStep({
    required DiscoveryFormSchema schema,
    required DiscoveryInspectionStep step,
    required Map<String, dynamic> answers,
    required List<SelectedDiscoveryTrade> selectedTrades,
    required Map<String, List<Map<String, dynamic>>> mediaByGroup,
    String discoveryId = '',
  }) {
    final c = DiscoveryCanonicalValidator.evaluate(
      discoveryId: discoveryId,
      schema: schema,
      answers: answers,
      selectedTrades: selectedTrades,
      mediaByGroup: mediaByGroup,
      currentStepIndex: step.stepIndex,
      onlyStep: step,
    );
    return DiscoveryValidationResult(
      isValid: c.isValid,
      missingByStep: c.missingFieldLabelsByStep,
      missingFieldIds: c.missingFieldIds,
      missingMedia: c.missingMediaLabels,
      missingTradeIssues: c.missingTradeIssues,
      missingMediaGroupIds: c.missingMediaGroupIds,
      firstMissingStepIndex: c.firstMissingStepIndex,
      firstMissingMediaGroupId: c.firstMissingMediaGroupId,
      turkishExplanation: c.turkishExplanation,
    );
  }

  static int countRequiredForStep(
    DiscoveryFormSchema schema,
    DiscoveryInspectionStep step,
    Map<String, dynamic> answers,
  ) {
    if (step == DiscoveryInspectionStep.photoVideo) {
      return _countRequiredMediaGroups(answers);
    }
    if (step == DiscoveryInspectionStep.requiredTrades) {
      return 1;
    }
    if (step == DiscoveryInspectionStep.taskSummary ||
        step == DiscoveryInspectionStep.submitReport) {
      return 0;
    }
    if (step == DiscoveryInspectionStep.executionModelBriefing) {
      return 5;
    }
    return schema
        .fieldsForStep(step)
        .where((f) => f.required && f.isVisible(answers))
        .length;
  }

  static int countCompletedForStep(
    DiscoveryFormSchema schema,
    DiscoveryInspectionStep step,
    Map<String, dynamic> answers, {
    List<SelectedDiscoveryTrade>? selectedTrades,
    Map<String, List<Map<String, dynamic>>>? mediaByGroup,
  }) {
    if (step == DiscoveryInspectionStep.photoVideo) {
      return _countCompletedMediaGroups(answers, mediaByGroup ?? const {});
    }
    if (step == DiscoveryInspectionStep.requiredTrades) {
      final trades = selectedTrades ?? const [];
      if (trades.isEmpty) return 0;
      final allValid =
          trades.every((t) => t.description.trim().isNotEmpty && t.priority >= 1);
      return allValid ? 1 : 0;
    }
    if (step == DiscoveryInspectionStep.taskSummary ||
        step == DiscoveryInspectionStep.submitReport) {
      return 0;
    }
    if (step == DiscoveryInspectionStep.executionModelBriefing) {
      var done = 0;
      if (answers['stepByStepExplained'] == true) done++;
      if (answers['teamModelExplained'] == true) done++;
      if (answers['paymentDifferenceExplained'] == true) done++;
      if (answers['customerWillChooseInApp'] == true) done++;
      final note = answers['executionModelOperatorNote']?.toString().trim() ?? '';
      if (note.length >= 10) done++;
      return done;
    }
    return schema.fieldsForStep(step).where((f) {
      if (!f.required || !f.isVisible(answers)) return false;
      return DiscoveryAnswerUtils.isAnswered(f, answers[f.id]);
    }).length;
  }

  static int _countRequiredMediaGroups(Map<String, dynamic> answers) {
    return DiscoveryMediaStepLogic.requiredCount(answers);
  }

  static int _countCompletedMediaGroups(
    Map<String, dynamic> answers,
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
  ) {
    return DiscoveryMediaStepLogic.completedCount(answers, mediaByGroup);
  }
}
