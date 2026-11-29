enum IntakeQuestionType {
  singleChoice,
  multiChoice,
  text,
  number,
  photo,
  yesNo,
}

class IntakeOption {
  const IntakeOption({required this.id, required this.label});
  final String id;
  final String label;
}

class IntakeQuestion {
  const IntakeQuestion({
    required this.id,
    required this.label,
    required this.type,
    this.options = const [],
    this.required = true,
    this.placeholder,
  });

  final String id;
  final String label;
  final IntakeQuestionType type;
  final List<IntakeOption> options;
  final bool required;
  final String? placeholder;
}

class JobIntakeCategoryConfig {
  const JobIntakeCategoryConfig({
    required this.id,
    required this.label,
    required this.icon,
    required this.serviceTypes,
    required this.questions,
    this.photosRecommended = false,
    this.photosRequired = false,
    this.serviceTypeStepTitle,
    this.serviceTypeStepHelper,
    this.descriptionHelper,
    this.serviceTypePickerTitle,
  });

  final String id;
  final String label;
  final String icon;
  final List<String> serviceTypes;
  final List<IntakeQuestion> questions;
  final bool photosRecommended;
  final bool photosRequired;
  final String? serviceTypeStepTitle;
  final String? serviceTypeStepHelper;
  final String? descriptionHelper;
  final String? serviceTypePickerTitle;
}

enum WizardStepKind {
  category,
  serviceType,
  detailsChunk,
  media,
  locationAddress,
  locationSite,
  scheduling,
  description,
  summary,
}

class WizardStepDefinition {
  const WizardStepDefinition({
    required this.kind,
    required this.title,
    this.helperText,
    this.questions = const [],
    this.chunkIndex = 0,
  });

  final WizardStepKind kind;
  final String title;
  final String? helperText;
  final List<IntakeQuestion> questions;
  final int chunkIndex;

  /// Relative effort for this step, used to weight the progress bar instead
  /// of a flat 1/totalSteps (2026-10-26 red-team finding: "Adım 3/7" looked
  /// identical whether the step held 1 question or 6, understating effort
  /// on short steps and overstating it on long ones). A detailsChunk's
  /// weight is its question count; every other step kind (media, scheduling,
  /// location, summary, ...) still takes real customer time without being
  /// modeled as questions, so it gets a flat weight comparable to a small
  /// question chunk rather than counting as 0.
  int get weight => questions.isNotEmpty ? questions.length : 2;
}
