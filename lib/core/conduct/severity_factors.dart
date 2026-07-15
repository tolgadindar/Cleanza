/// Structured severity factors. A single numeric score must never auto-create
/// a permanent sanction — irreversible outcomes require human review.
class SeverityFactorKeys {
  SeverityFactorKeys._();

  static const intent = 'intent';
  static const actualHarm = 'actual_harm';
  static const potentialSafetyRisk = 'potential_safety_risk';
  static const financialHarm = 'financial_harm';
  static const privacyImpact = 'privacy_impact';
  static const evidenceStrength = 'evidence_strength';
  static const recurrenceCount = 'recurrence_count';
  static const cooperation = 'cooperation';
  static const voluntaryCorrection = 'voluntary_correction';
  static const priorQualityHistory = 'prior_quality_history';
  static const documentFraud = 'document_fraud';
  static const regulatoryImpact = 'regulatory_impact';
  static const vulnerablePersonImpact = 'vulnerable_person_impact';
  static const attemptedConcealment = 'attempted_concealment';
  static const numberOfAffectedParties = 'number_of_affected_parties';

  static const all = [
    intent,
    actualHarm,
    potentialSafetyRisk,
    financialHarm,
    privacyImpact,
    evidenceStrength,
    recurrenceCount,
    cooperation,
    voluntaryCorrection,
    priorQualityHistory,
    documentFraud,
    regulatoryImpact,
    vulnerablePersonImpact,
    attemptedConcealment,
    numberOfAffectedParties,
  ];

  static const labelsTr = <String, String>{
    intent: 'Niyet',
    actualHarm: 'Gerçekleşen zarar',
    potentialSafetyRisk: 'Potansiyel güvenlik riski',
    financialHarm: 'Mali zarar',
    privacyImpact: 'Gizlilik etkisi',
    evidenceStrength: 'Kanıt gücü',
    recurrenceCount: 'Tekrar sayısı',
    cooperation: 'İşbirliği',
    voluntaryCorrection: 'Gönüllü düzeltme',
    priorQualityHistory: 'Önceki kalite geçmişi',
    documentFraud: 'Belge sahteciliği',
    regulatoryImpact: 'Düzenleyici etki',
    vulnerablePersonImpact: 'Hassas kişi etkisi',
    attemptedConcealment: 'Gizleme girişimi',
    numberOfAffectedParties: 'Etkilenen taraf sayısı',
  };
}

/// Input for advisory severity assessment (disclosure / review aid only).
class SeverityAssessmentInput {
  const SeverityAssessmentInput({
    this.intent = 0,
    this.actualHarm = 0,
    this.potentialSafetyRisk = 0,
    this.financialHarm = 0,
    this.privacyImpact = 0,
    this.evidenceStrength = 0,
    this.recurrenceCount = 0,
    this.cooperation = 0,
    this.voluntaryCorrection = 0,
    this.priorQualityHistory = 0,
    this.documentFraud = 0,
    this.regulatoryImpact = 0,
    this.vulnerablePersonImpact = 0,
    this.attemptedConcealment = 0,
    this.numberOfAffectedParties = 0,
  });

  /// Each factor is typically 0–5; cooperation/voluntaryCorrection are mitigations.
  final int intent;
  final int actualHarm;
  final int potentialSafetyRisk;
  final int financialHarm;
  final int privacyImpact;
  final int evidenceStrength;
  final int recurrenceCount;
  final int cooperation;
  final int voluntaryCorrection;
  final int priorQualityHistory;
  final int documentFraud;
  final int regulatoryImpact;
  final int vulnerablePersonImpact;
  final int attemptedConcealment;
  final int numberOfAffectedParties;
}

class SeverityAssessmentResult {
  const SeverityAssessmentResult({
    required this.advisoryScore,
    required this.suggestedMaxLevelIndex,
    required this.requiresHumanReview,
    required this.blocksAutomaticPermanentSanction,
    required this.factorBreakdown,
    required this.notesTr,
  });

  final int advisoryScore;
  final int suggestedMaxLevelIndex;
  final bool requiresHumanReview;
  final bool blocksAutomaticPermanentSanction;
  final Map<String, int> factorBreakdown;
  final List<String> notesTr;
}

/// Advisory severity model — never auto-applies permanent sanctions.
class SeverityFactorModel {
  SeverityFactorModel._();

  static SeverityAssessmentResult assess(SeverityAssessmentInput input) {
    final aggravating =
        input.intent +
        input.actualHarm +
        input.potentialSafetyRisk +
        input.financialHarm +
        input.privacyImpact +
        input.evidenceStrength +
        input.recurrenceCount +
        input.documentFraud +
        input.regulatoryImpact +
        input.vulnerablePersonImpact +
        input.attemptedConcealment +
        input.numberOfAffectedParties +
        (input.priorQualityHistory < 0 ? -input.priorQualityHistory : 0);

    final mitigating = input.cooperation + input.voluntaryCorrection;
    final score = (aggravating - mitigating).clamp(0, 100);

    var suggested = 0;
    if (score >= 8) suggested = 1;
    if (score >= 16) suggested = 2;
    if (score >= 28) suggested = 3;
    if (score >= 40) suggested = 4;
    if (score >= 55) suggested = 5;

    final seriousSafety =
        input.potentialSafetyRisk >= 4 || input.vulnerablePersonImpact >= 4;
    final fraud = input.documentFraud >= 3 || input.attemptedConcealment >= 4;
    final requiresHuman =
        suggested >= 4 || seriousSafety || fraud || input.regulatoryImpact >= 3;

    // Hard rule: numerical score alone cannot create permanent sanction.
    final blocksAutoPermanent = true;
    if (suggested >= 5) {
      suggested = 5; // advisory only
    }

    final notes = <String>[
      'Bu skor yalnızca inceleme yardımındır; otomatik kalıcı yaptırım uygulanmaz.',
      if (requiresHuman)
        'Ciddi veya geri dönüşü zor sonuçlar için insan incelemesi zorunludur.',
      if (seriousSafety)
        'Yüksek güvenlik / hassas kişi etkisi insan incelemesi gerektirir.',
      if (fraud)
        'Belge sahteciliği veya gizleme iddiası insan incelemesi gerektirir.',
    ];

    return SeverityAssessmentResult(
      advisoryScore: score,
      suggestedMaxLevelIndex: suggested,
      requiresHumanReview: requiresHuman,
      blocksAutomaticPermanentSanction: blocksAutoPermanent,
      factorBreakdown: {
        SeverityFactorKeys.intent: input.intent,
        SeverityFactorKeys.actualHarm: input.actualHarm,
        SeverityFactorKeys.potentialSafetyRisk: input.potentialSafetyRisk,
        SeverityFactorKeys.financialHarm: input.financialHarm,
        SeverityFactorKeys.privacyImpact: input.privacyImpact,
        SeverityFactorKeys.evidenceStrength: input.evidenceStrength,
        SeverityFactorKeys.recurrenceCount: input.recurrenceCount,
        SeverityFactorKeys.cooperation: input.cooperation,
        SeverityFactorKeys.voluntaryCorrection: input.voluntaryCorrection,
        SeverityFactorKeys.priorQualityHistory: input.priorQualityHistory,
        SeverityFactorKeys.documentFraud: input.documentFraud,
        SeverityFactorKeys.regulatoryImpact: input.regulatoryImpact,
        SeverityFactorKeys.vulnerablePersonImpact: input.vulnerablePersonImpact,
        SeverityFactorKeys.attemptedConcealment: input.attemptedConcealment,
        SeverityFactorKeys.numberOfAffectedParties:
            input.numberOfAffectedParties,
      },
      notesTr: notes,
    );
  }

  /// Permanent / irreversible recommendations always require human review.
  static bool mayAutoApplyPermanentSanction({
    required int advisorySuggestedLevel,
  }) {
    // Explicit product rule: never.
    return false;
  }
}
