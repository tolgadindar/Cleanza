import 'models/job_intake_models.dart';
import 'pest_control_intake_schema.dart';

/// Builds the ordered wizard steps for a category (max 6 questions per details screen).
///
/// 2026-10-03 funnel simplification (ad traffic was at risk of dropping off at
/// a 10-step wizard): the separate "Mekan ve erişim" (kat/asansör/park) and
/// "Kısa açıklama" steps were removed, and details screens now hold up to 6
/// questions. The description is derived from the answers
/// (JobIntakeState.ensureDescription); floor/elevator/parking are optional
/// (the backend never required them).
class JobIntakeFlow {
  JobIntakeFlow._();

  static const int maxQuestionsPerScreen = 6;

  /// An order at an usta's fixed price: the jobs and their questions were
  /// answered on the order screen (lib/features/fixed_prices/).
  static const List<WizardStepDefinition> fixedPriceOrderSteps = [
    WizardStepDefinition(
      kind: WizardStepKind.media,
      title: 'İşin yapılacağı yerin fotoğrafını ekle',
      helperText:
          'Usta fotoğrafa bakıp siparişi onaylar. En az 1 fotoğraf veya video eklemelisin.',
    ),
    WizardStepDefinition(
      kind: WizardStepKind.scheduling,
      title: 'Ne zaman yapılmalı?',
      helperText:
          'Ustanın yanıt vermek için 24 saati var; tarihi buna göre seç.',
    ),
    WizardStepDefinition(
      kind: WizardStepKind.locationAddress,
      title: 'İş nerede yapılacak?',
      helperText: 'Kayıtlı adreslerinden birini seç veya yeni adres ekle.',
    ),
    WizardStepDefinition(
      kind: WizardStepKind.summary,
      title: 'Siparişini kontrol et',
      helperText:
          'Şimdi ödeme alınmaz. Usta onaylayınca haber veririz, o zaman ödersin.',
    ),
  ];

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
        kind: WizardStepKind.scheduling,
        title: 'Ne zaman yapılmalı?',
        helperText: 'Aciliyet ve tercih ettiğin zaman aralığını seç.',
      ),
      const WizardStepDefinition(
        kind: WizardStepKind.locationAddress,
        title: 'İş nerede yapılacak?',
        helperText: 'Kayıtlı adreslerinden birini seç veya yeni adres ekle.',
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
