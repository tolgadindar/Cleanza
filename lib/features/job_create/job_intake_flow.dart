import 'models/job_intake_models.dart';
import 'pest_control_intake_schema.dart';

/// Builds the ordered wizard steps for a category (max 3 questions per details screen).
class JobIntakeFlow {
  JobIntakeFlow._();

  static const int maxQuestionsPerScreen = 3;

  static List<WizardStepDefinition> buildSteps({
    required JobIntakeCategoryConfig config,
    bool includeCategoryStep = false,
  }) {
    final steps = <WizardStepDefinition>[];

    if (includeCategoryStep) {
      steps.add(
        const WizardStepDefinition(
          kind: WizardStepKind.category,
          title: 'Hangi hizmete ihtiyacın var?',
          helperText: 'Ana hizmet kategorisini seç.',
        ),
      );
    }

    steps.add(
      WizardStepDefinition(
        kind: WizardStepKind.serviceType,
        title: config.serviceTypeStepTitle ?? 'Tam olarak ne yapılacak?',
        helperText:
            config.serviceTypeStepHelper ??
            'İşin türünü seç; usta doğru teklif verebilsin.',
      ),
    );

    final questions = config.id == 'pest_control'
        ? PestControlIntakeSchema.questions
              .where((q) => q.id != 'pest_type_other')
              .toList()
        : config.questions
              .where((q) => q.type != IntakeQuestionType.photo)
              .toList();

    for (var i = 0; i < questions.length; i += maxQuestionsPerScreen) {
      final end = (i + maxQuestionsPerScreen).clamp(0, questions.length);
      final chunk = questions.sublist(i, end);
      steps.add(
        WizardStepDefinition(
          kind: WizardStepKind.detailsChunk,
          title: 'Ustanın bilmesi gerekenler',
          helperText: chunk.length == 1
              ? 'Bu bilgi ustanın doğru teklif verebilmesi için önemli.'
              : 'Kısa soruları yanıtla; usta sürpriz yaşamasın.',
          questions: chunk,
          chunkIndex: i ~/ maxQuestionsPerScreen,
        ),
      );
    }

    steps.addAll([
      const WizardStepDefinition(
        kind: WizardStepKind.media,
        title: 'Fotoğraf veya video ekle',
        helperText:
            'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.',
      ),
      const WizardStepDefinition(
        kind: WizardStepKind.locationAddress,
        title: 'İş nerede yapılacak?',
        helperText: 'İl, ilçe ve açık adres bilgisini gir.',
      ),
      const WizardStepDefinition(
        kind: WizardStepKind.locationSite,
        title: 'Mekan ve erişim',
        helperText:
            'Kat, asansör ve park bilgisi ustanın hazırlığı için gerekli.',
      ),
      const WizardStepDefinition(
        kind: WizardStepKind.scheduling,
        title: 'Ne zaman yapılmalı?',
        helperText: 'Aciliyet ve tercih ettiğin zaman aralığını seç.',
      ),
      WizardStepDefinition(
        kind: WizardStepKind.description,
        title: 'Kısa açıklama',
        helperText:
            config.descriptionHelper ??
            'Ustanın bilmesi gereken özel detayları yaz. Örnek: Ürün hazır, tavanda eski avize var, sadece montaj istiyorum.',
      ),
      const WizardStepDefinition(
        kind: WizardStepKind.summary,
        title: 'İş talebini kontrol et',
        helperText: 'Bilgileri kontrol et ve iş talebini oluştur.',
      ),
    ]);

    return steps;
  }
}
