import 'conduct_justice_principles.dart';

/// Canonical sanction levels (0–5). Irreversible outcomes require human review.
enum SanctionLevel {
  educationWarning,
  formalRecord,
  mandatoryRemediation,
  restrictedOperations,
  temporarySuspension,
  permanentRemoval,
}

extension SanctionLevelX on SanctionLevel {
  int get levelIndex {
    switch (this) {
      case SanctionLevel.educationWarning:
        return 0;
      case SanctionLevel.formalRecord:
        return 1;
      case SanctionLevel.mandatoryRemediation:
        return 2;
      case SanctionLevel.restrictedOperations:
        return 3;
      case SanctionLevel.temporarySuspension:
        return 4;
      case SanctionLevel.permanentRemoval:
        return 5;
    }
  }

  String get id {
    switch (this) {
      case SanctionLevel.educationWarning:
        return 'level_0_education_warning';
      case SanctionLevel.formalRecord:
        return 'level_1_formal_record';
      case SanctionLevel.mandatoryRemediation:
        return 'level_2_mandatory_remediation';
      case SanctionLevel.restrictedOperations:
        return 'level_3_restricted_operations';
      case SanctionLevel.temporarySuspension:
        return 'level_4_temporary_suspension';
      case SanctionLevel.permanentRemoval:
        return 'level_5_permanent_removal';
    }
  }

  String get titleTr {
    switch (this) {
      case SanctionLevel.educationWarning:
        return 'Seviye 0 — Bilgilendirme ve Uyarı';
      case SanctionLevel.formalRecord:
        return 'Seviye 1 — Resmi İhlal Kaydı';
      case SanctionLevel.mandatoryRemediation:
        return 'Seviye 2 — Zorunlu Düzeltme';
      case SanctionLevel.restrictedOperations:
        return 'Seviye 3 — Kısıtlı İşlem';
      case SanctionLevel.temporarySuspension:
        return 'Seviye 4 — Geçici Askıya Alma';
      case SanctionLevel.permanentRemoval:
        return 'Seviye 5 — Kalıcı Çıkarma ve Hukuki İnceleme';
    }
  }

  String get summaryTr {
    switch (this) {
      case SanctionLevel.educationWarning:
        return 'Bilgilendirici uyarı ve eğitim hatırlatması; hesap kısıtı yoktur.';
      case SanctionLevel.formalRecord:
        return 'Resmi kayıt, politika hatırlatması ve tekrar izleme.';
      case SanctionLevel.mandatoryRemediation:
        return 'Ücretsiz düzeltme, denetimli iş, puan düşümü, zorunlu eğitim veya belge güncelleme.';
      case SanctionLevel.restrictedOperations:
        return 'Ödeme/ödeme serbest bırakma bekletmesi (sözleşmeye uygunsa), kategori/teklif/konum kısıtı, belge yeniden doğrulama.';
      case SanctionLevel.temporarySuspension:
        return 'Geçici workspace, kategori veya ekip işlemi askıya alma.';
      case SanctionLevel.permanentRemoval:
        return 'Kalıcı platform veya düzenlemeli kategori çıkarma; hukuki/uyum incelemesi ve delil saklama. İnsan incelemesi zorunludur.';
    }
  }

  bool get requiresHumanReview =>
      this == SanctionLevel.temporarySuspension ||
      this == SanctionLevel.permanentRemoval;

  bool get isIrreversible => this == SanctionLevel.permanentRemoval;

  bool get availableInProductionTemplates =>
      this != SanctionLevel.permanentRemoval;

  static SanctionLevel? tryParse(String? raw) {
    final key = (raw ?? '').trim().toLowerCase();
    for (final level in SanctionLevel.values) {
      if (level.id == key || level.levelIndex.toString() == key) return level;
    }
    switch (key) {
      case '0':
      case 'education':
        return SanctionLevel.educationWarning;
      case '1':
      case 'formal':
        return SanctionLevel.formalRecord;
      case '2':
      case 'remediation':
        return SanctionLevel.mandatoryRemediation;
      case '3':
      case 'restricted':
        return SanctionLevel.restrictedOperations;
      case '4':
      case 'suspension':
        return SanctionLevel.temporarySuspension;
      case '5':
      case 'permanent':
        return SanctionLevel.permanentRemoval;
      default:
        return null;
    }
  }
}

/// Structured sanction definition (policy disclosure — not auto-enforcement).
class SanctionDefinition {
  const SanctionDefinition({
    required this.level,
    required this.applicableWorkspaces,
    required this.applicableCategories,
    required this.applicableLocations,
    required this.durationDescriptionTr,
    required this.reasonRequired,
    required this.evidenceRequirements,
    required this.policyVersion,
    required this.reviewerLevel,
    required this.appealEligible,
    required this.remediationRequirements,
    this.startAtSupported = true,
    this.endAtSupported = true,
  });

  final SanctionLevel level;
  final List<String> applicableWorkspaces;
  final List<String> applicableCategories;
  final List<String> applicableLocations;
  final String durationDescriptionTr;
  final bool reasonRequired;
  final List<String> evidenceRequirements;
  final String policyVersion;
  final String reviewerLevel;
  final bool appealEligible;
  final List<String> remediationRequirements;
  final bool startAtSupported;
  final bool endAtSupported;
}

/// Canonical sanction catalog for disclosure.
class SanctionCatalog {
  SanctionCatalog._();

  static const policyVersion = ConductJusticePrinciples.policyVersion;

  static List<SanctionDefinition> get all => [
    SanctionDefinition(
      level: SanctionLevel.educationWarning,
      applicableWorkspaces: const ['all'],
      applicableCategories: const ['all'],
      applicableLocations: const ['all'],
      durationDescriptionTr: 'Anlık / kayıtlı uyarı',
      reasonRequired: true,
      evidenceRequirements: const ['policy_reference'],
      policyVersion: policyVersion,
      reviewerLevel: 'system_or_support',
      appealEligible: false,
      remediationRequirements: const ['acknowledge_policy'],
    ),
    SanctionDefinition(
      level: SanctionLevel.formalRecord,
      applicableWorkspaces: const ['all'],
      applicableCategories: const ['all'],
      applicableLocations: const ['all'],
      durationDescriptionTr: 'Kalıcı kayıt; izleme süresi olay bazlı',
      reasonRequired: true,
      evidenceRequirements: const ['case_evidence', 'policy_clause'],
      policyVersion: policyVersion,
      reviewerLevel: 'trust_reviewer',
      appealEligible: true,
      remediationRequirements: const ['policy_reminder_ack'],
    ),
    SanctionDefinition(
      level: SanctionLevel.mandatoryRemediation,
      applicableWorkspaces: const [
        'provider',
        'team_leader',
        'team_member',
        'customer',
        'corporate',
      ],
      applicableCategories: const ['all'],
      applicableLocations: const ['all'],
      durationDescriptionTr: 'Düzeltme tamamlanana kadar',
      reasonRequired: true,
      evidenceRequirements: const ['case_evidence', 'remediation_plan'],
      policyVersion: policyVersion,
      reviewerLevel: 'trust_reviewer',
      appealEligible: true,
      remediationRequirements: const [
        'free_correction',
        'supervised_work_or_training',
        'document_update_if_needed',
      ],
    ),
    SanctionDefinition(
      level: SanctionLevel.restrictedOperations,
      applicableWorkspaces: const [
        'provider',
        'team_leader',
        'team_member',
        'discovery',
        'corporate',
      ],
      applicableCategories: const ['scoped'],
      applicableLocations: const ['scoped'],
      durationDescriptionTr: 'Olay bazlı süre; başlangıç/bitiş zaman damgası',
      reasonRequired: true,
      evidenceRequirements: const ['case_evidence', 'proportionality_note'],
      policyVersion: policyVersion,
      reviewerLevel: 'senior_trust_reviewer',
      appealEligible: true,
      remediationRequirements: const [
        'document_reverification',
        'privilege_restoration_review',
      ],
    ),
    SanctionDefinition(
      level: SanctionLevel.temporarySuspension,
      applicableWorkspaces: const [
        'provider',
        'team_leader',
        'team_member',
        'discovery',
        'corporate',
        'customer',
      ],
      applicableCategories: const ['scoped'],
      applicableLocations: const ['all'],
      durationDescriptionTr: 'Geçici; başlangıç/bitiş zorunlu',
      reasonRequired: true,
      evidenceRequirements: const ['case_evidence', 'human_review_decision'],
      policyVersion: policyVersion,
      reviewerLevel: 'senior_trust_reviewer',
      appealEligible: true,
      remediationRequirements: const ['appeal_or_remediation_plan'],
    ),
    SanctionDefinition(
      level: SanctionLevel.permanentRemoval,
      applicableWorkspaces: const ['all'],
      applicableCategories: const ['all', 'regulated'],
      applicableLocations: const ['all'],
      durationDescriptionTr: 'Kalıcı; hukuki/uyum incelemesi',
      reasonRequired: true,
      evidenceRequirements: const [
        'case_evidence',
        'human_review_decision',
        'evidence_preservation',
      ],
      policyVersion: policyVersion,
      reviewerLevel: 'legal_compliance',
      appealEligible: true,
      remediationRequirements: const ['legal_compliance_review'],
    ),
  ];

  static SanctionDefinition forLevel(SanctionLevel level) =>
      all.firstWhere((s) => s.level == level);
}
