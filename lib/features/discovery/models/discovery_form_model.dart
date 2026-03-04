
enum QuestionType {
  singleChoice,
  multipleChoice,
  text,
  photo,
  video,
  date,
  info, // Sadece bilgi vermek veya uyarı göstermek için
}

class DiscoveryForm {
  final String id;
  final String title;
  final int version;
  final List<DiscoveryStep> steps;

  DiscoveryForm({
    required this.id,
    required this.title,
    required this.version,
    required this.steps,
  });

  factory DiscoveryForm.fromJson(Map<String, dynamic> json) {
    return DiscoveryForm(
      id: json['id'] as String,
      title: json['title'] as String,
      version: json['version'] as int,
      steps: (json['steps'] as List)
          .map((e) => DiscoveryStep.fromJson(e))
          .toList(),
    );
  }
}

class DiscoveryStep {
  final String id;
  final String title;
  final String? description;
  final StepDependency? dependsOn;
  final List<DiscoveryQuestion> questions;

  DiscoveryStep({
    required this.id,
    required this.title,
    this.description,
    this.dependsOn,
    required this.questions,
  });

  factory DiscoveryStep.fromJson(Map<String, dynamic> json) {
    return DiscoveryStep(
      id: json['id'] as String,
      title: json['title'] as String,
      description: json['description'] as String?,
      dependsOn: json['depends_on'] != null
          ? StepDependency.fromJson(json['depends_on'])
          : null,
      questions: (json['questions'] as List)
          .map((e) => DiscoveryQuestion.fromJson(e))
          .toList(),
    );
  }
}

class StepDependency {
  final String stepId;
  final dynamic value; // String or List<String>
  final String questionId; // Hangi soruya bağlı olduğunu spesifikleştirmek için

  StepDependency({
    required this.stepId,
    required this.value,
    required this.questionId,
  });

  factory StepDependency.fromJson(Map<String, dynamic> json) {
    return StepDependency(
      stepId: json['step_id'] as String,
      value: json['value'],
      questionId: json['question_id'] as String,
    );
  }
}

class DiscoveryQuestion {
  final String id;
  final String label;
  final QuestionType type;
  final bool isRequired;
  final List<QuestionOption>? options;
  final String? placeholder;

  DiscoveryQuestion({
    required this.id,
    required this.label,
    required this.type,
    this.isRequired = true,
    this.options,
    this.placeholder,
  });

  factory DiscoveryQuestion.fromJson(Map<String, dynamic> json) {
    final typeRaw = json['type']?.toString();
    final normalizedType = typeRaw?.toLowerCase();
    final resolvedType = normalizedType == 'multichoice' ||
            normalizedType == 'multiplechoice' ||
            normalizedType == 'multi_choice' ||
            normalizedType == 'multiple_choice'
        ? QuestionType.multipleChoice
        : QuestionType.values.firstWhere(
            (e) => e.name.toLowerCase() == normalizedType,
            orElse: () => QuestionType.singleChoice,
          );
    return DiscoveryQuestion(
      id: json['id'] as String,
      label: json['label'] as String,
      type: resolvedType,
      isRequired: json['is_required'] ?? true,
      placeholder: json['placeholder'] as String?,
      options: json['options'] != null
          ? (json['options'] as List)
              .map((e) => QuestionOption.fromJson(e))
              .toList()
          : null,
    );
  }
}

class QuestionOption {
  final String id;
  final String label;
  final List<String>? flags;
  final String? systemWarning; // Kullanıcıya gösterilecek uyarı (Sistemsel Akıl)
  final double? priceImpact; // Fiyat etkisi (opsiyonel)

  QuestionOption({
    required this.id,
    required this.label,
    this.flags,
    this.systemWarning,
    this.priceImpact,
  });

  factory QuestionOption.fromJson(Map<String, dynamic> json) {
    return QuestionOption(
      id: json['id'] as String,
      label: json['label'] as String,
      flags: json['flags'] != null
          ? List<String>.from(json['flags'])
          : null,
      systemWarning: json['system_warning'] as String?,
      priceImpact: json['price_impact'] != null ? (json['price_impact'] as num).toDouble() : null,
    );
  }
}

extension DiscoveryFormFormatting on DiscoveryForm {
  /// Keşif formundaki cevapları etiketli açıklama metnine dönüştürür.
  /// Format: "Etiket: Değer" (usta sayfasında net anlaşılır).
  String generateReadableDescription(Map<String, dynamic> answers) {
    StringBuffer sb = StringBuffer();

    for (var step in steps) {
      StringBuffer stepSb = StringBuffer();
      bool hasContent = false;

      for (var question in step.questions) {
        // Fotoğraf ve info sorularını atla
        if (question.type.name == 'photo' || question.type.name == 'info') continue;

        final answer = answers[question.id];

        if (answer != null) {
          String valStr = "";

          if (answer is List) {
            // Multi choice - seçilen option'ların label'larını al
            List<String> labels = [];
            for (var a in answer) {
              final option = question.options?.firstWhere(
                (opt) => opt.id == a,
                orElse: () => QuestionOption(id: a, label: a),
              );
              if (option != null) {
                labels.add(option.label);
              }
            }
            valStr = labels.join(", ");
          } else {
            // Single choice veya text - option varsa label'ı al, yoksa değeri doğrudan kullan
            final option = question.options?.firstWhere(
              (opt) => opt.id == answer.toString(),
              orElse: () => QuestionOption(id: answer.toString(), label: answer.toString()),
            );
            valStr = option?.label ?? answer.toString();
          }

          if (valStr.isNotEmpty) {
            stepSb.writeln("${question.label}: $valStr");
            hasContent = true;
          }
        }
      }

      if (hasContent) {
        sb.writeln(stepSb.toString().trim());
      }
    }

    return sb.toString().trim();
  }
}
