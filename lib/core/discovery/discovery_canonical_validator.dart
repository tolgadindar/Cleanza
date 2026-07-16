import 'discovery_answer_utils.dart';
import 'discovery_form_schemas.dart';
import 'discovery_inspection_steps.dart';
import 'discovery_media_step_logic.dart';
import 'discovery_trade_catalog.dart';

/// Canonical discovery validation snapshot — single source for step UI, final
/// review, submit, and backend parity tests.
class DiscoveryCanonicalValidation {
  const DiscoveryCanonicalValidation({
    required this.discoveryId,
    required this.currentStepIndex,
    required this.isValid,
    required this.completedStepIndexes,
    required this.requiredMediaGroupIds,
    required this.completedMediaGroupIds,
    required this.missingMediaGroupIds,
    required this.missingMediaLabels,
    required this.missingFieldIds,
    required this.missingFieldLabelsByStep,
    required this.missingTradeIssues,
    required this.turkishExplanation,
    required this.firstMissingStepIndex,
    required this.firstMissingMediaGroupId,
  });

  final String discoveryId;
  final int currentStepIndex;
  final bool isValid;
  final List<int> completedStepIndexes;
  final List<String> requiredMediaGroupIds;
  final List<String> completedMediaGroupIds;
  final List<String> missingMediaGroupIds;
  final List<String> missingMediaLabels;
  final Map<String, String> missingFieldIds;
  final Map<int, List<String>> missingFieldLabelsByStep;
  final List<String> missingTradeIssues;
  final String turkishExplanation;
  final int? firstMissingStepIndex;
  final String? firstMissingMediaGroupId;

  List<String> get userFacingMissingLines {
    final lines = <String>[];
    for (final label in missingMediaLabels) {
      lines.add('Eksik: $label');
    }
    for (final entry in missingFieldLabelsByStep.entries) {
      for (final label in entry.value) {
        lines.add('Eksik: $label');
      }
    }
    for (final t in missingTradeIssues) {
      lines.add('Eksik: $t');
    }
    return lines;
  }
}

/// One canonical validator for discovery form completion.
class DiscoveryCanonicalValidator {
  DiscoveryCanonicalValidator._();

  static DiscoveryCanonicalValidation evaluate({
    required String discoveryId,
    required DiscoveryFormSchema schema,
    required Map<String, dynamic> answers,
    required List<SelectedDiscoveryTrade> selectedTrades,
    required Map<String, List<Map<String, dynamic>>> mediaByGroup,
    int currentStepIndex = 0,
    DiscoveryInspectionStep? onlyStep,
  }) {
    final missingFieldLabelsByStep = <int, List<String>>{};
    final missingFieldIds = <String, String>{};
    final missingTradeIssues = <String>[];

    final shouldValidateFields =
        onlyStep == null ||
        onlyStep == DiscoveryInspectionStep.addressAccess ||
        onlyStep == DiscoveryInspectionStep.customerInterview ||
        onlyStep == DiscoveryInspectionStep.generalArea ||
        onlyStep == DiscoveryInspectionStep.categorySpecific ||
        onlyStep == DiscoveryInspectionStep.measurements ||
        onlyStep == DiscoveryInspectionStep.riskMaterials ||
        onlyStep == DiscoveryInspectionStep.reportSummary ||
        onlyStep == DiscoveryInspectionStep.workSequence;

    if (shouldValidateFields) {
      final fields = onlyStep == null
          ? schema.allVisibleFields(answers)
          : schema.fieldsForStep(onlyStep).where((f) => f.isVisible(answers));

      for (final field in fields) {
        if (!field.required) continue;
        final value = answers[field.id];
        if (!DiscoveryAnswerUtils.isAnswered(field, value)) {
          missingFieldLabelsByStep.putIfAbsent(field.stepIndex, () => []);
          final list = missingFieldLabelsByStep[field.stepIndex]!;
          if (!list.contains(field.label)) list.add(field.label);
          missingFieldIds[field.id] =
              DiscoveryInspectionStep.fieldRequiredMessage;
        }
      }
    }

    final validateMedia =
        onlyStep == null || onlyStep == DiscoveryInspectionStep.photoVideo;
    final requiredMedia = validateMedia
        ? DiscoveryMediaStepLogic.requiredVisible(answers)
        : const <DiscoveryMediaRequirement>[];
    final requiredIds = requiredMedia.map((r) => r.id).toList();
    final completedIds = <String>[];
    final missingIds = <String>[];
    final missingMediaLabels = <String>[];

    if (validateMedia) {
      for (final req in requiredMedia) {
        if (DiscoveryMediaStepLogic.isGroupComplete(req, mediaByGroup)) {
          completedIds.add(req.id);
        } else {
          missingIds.add(req.id);
          final have = DiscoveryMediaStepLogic.mediaCountForGroup(
            req.id,
            mediaByGroup,
          );
          missingMediaLabels.add(
            '${req.label} fotoğrafı (en az ${req.requiredCount}, mevcut $have)',
          );
        }
      }
    }

    if (onlyStep == null ||
        onlyStep == DiscoveryInspectionStep.requiredTrades) {
      if (selectedTrades.isEmpty) {
        missingTradeIssues.add('En az bir usta kategorisi seçilmeli');
      }
      for (final trade in selectedTrades) {
        if (trade.description.trim().isEmpty) {
          missingTradeIssues.add('${trade.label}: iş açıklaması zorunlu');
        }
        if (trade.priority < 1) {
          missingTradeIssues.add('${trade.label}: öncelik sırası zorunlu');
        }
      }
    }

    if (onlyStep == null ||
        onlyStep == DiscoveryInspectionStep.executionModelBriefing ||
        onlyStep == DiscoveryInspectionStep.submitReport) {
      final briefingMissing = <String>[];
      if (answers['stepByStepExplained'] != true) {
        briefingMissing.add('Adım adım çalışma modeli müşteriye açıklandı');
      }
      if (answers['teamModelExplained'] != true) {
        briefingMissing.add('Ekibe devretme modeli müşteriye açıklandı');
      }
      if (answers['paymentDifferenceExplained'] != true) {
        briefingMissing.add(
          'Ayrı teklif ve ödeme yapıları müşteriye açıklandı',
        );
      }
      if (answers['customerWillChooseInApp'] != true) {
        briefingMissing.add(
          'Müşterinin nihai seçimi uygulama üzerinden yapacağı açıklandı',
        );
      }
      final note =
          answers['executionModelOperatorNote']?.toString().trim() ?? '';
      if (note.length < 10) {
        briefingMissing.add(
          'Müşteriye yapılan açıklama notu (en az 10 karakter)',
        );
      }
      if (briefingMissing.isNotEmpty) {
        missingFieldLabelsByStep[DiscoveryInspectionStep
                .executionModelBriefing
                .stepIndex] =
            briefingMissing;
      }
    }

    final isValid =
        missingFieldLabelsByStep.isEmpty &&
        missingIds.isEmpty &&
        missingTradeIssues.isEmpty;

    int? firstMissingStep;
    String? firstMissingGroup;
    if (missingIds.isNotEmpty) {
      firstMissingStep = DiscoveryInspectionStep.photoVideo.stepIndex;
      firstMissingGroup = missingIds.first;
    } else if (missingTradeIssues.isNotEmpty) {
      firstMissingStep = DiscoveryInspectionStep.requiredTrades.stepIndex;
    } else if (missingFieldLabelsByStep.isNotEmpty) {
      final keys = missingFieldLabelsByStep.keys.toList()..sort();
      firstMissingStep = keys.first;
    }

    final completedSteps = <int>[];
    if (onlyStep == null) {
      for (final step in DiscoveryInspectionStep.values) {
        if (step == DiscoveryInspectionStep.submitReport ||
            step == DiscoveryInspectionStep.taskSummary) {
          continue;
        }
        final stepResult = evaluate(
          discoveryId: discoveryId,
          schema: schema,
          answers: answers,
          selectedTrades: selectedTrades,
          mediaByGroup: mediaByGroup,
          currentStepIndex: step.stepIndex,
          onlyStep: step,
        );
        if (stepResult.isValid) completedSteps.add(step.stepIndex);
      }
    }

    final explanation = isValid
        ? 'Tüm zorunlu alanlar tamam. Raporu gönderebilirsiniz.'
        : () {
            final lines = <String>[];
            for (final label in missingMediaLabels) {
              lines.add('Eksik: $label');
            }
            for (final entry in missingFieldLabelsByStep.entries) {
              for (final label in entry.value) {
                lines.add('Eksik: $label');
              }
            }
            for (final t in missingTradeIssues) {
              lines.add('Eksik: $t');
            }
            if (lines.isEmpty) {
              return DiscoveryInspectionStep.submitBlockedMessage;
            }
            return lines.take(3).join(' · ');
          }();

    return DiscoveryCanonicalValidation(
      discoveryId: discoveryId,
      currentStepIndex: currentStepIndex,
      isValid: isValid,
      completedStepIndexes: completedSteps,
      requiredMediaGroupIds: requiredIds,
      completedMediaGroupIds: completedIds,
      missingMediaGroupIds: missingIds,
      missingMediaLabels: missingMediaLabels,
      missingFieldIds: missingFieldIds,
      missingFieldLabelsByStep: missingFieldLabelsByStep,
      missingTradeIssues: missingTradeIssues,
      turkishExplanation: explanation,
      firstMissingStepIndex: firstMissingStep,
      firstMissingMediaGroupId: firstMissingGroup,
    );
  }

  /// Backend-compatible media check (same rules as client).
  static Map<String, dynamic> mediaManifestForBackend({
    required Map<String, dynamic> answers,
    required Map<String, List<Map<String, dynamic>>> mediaByGroup,
  }) {
    final required = DiscoveryMediaStepLogic.requiredVisible(answers);
    final completed = <String>[];
    final missing = <String>[];
    for (final req in required) {
      if (DiscoveryMediaStepLogic.isGroupComplete(req, mediaByGroup)) {
        completed.add(req.id);
      } else {
        missing.add(req.id);
      }
    }
    return {
      'requiredMediaGroupIds': required.map((r) => r.id).toList(),
      'completedMediaGroupIds': completed,
      'missingMediaGroupIds': missing,
      'isMediaValid': missing.isEmpty,
    };
  }
}
