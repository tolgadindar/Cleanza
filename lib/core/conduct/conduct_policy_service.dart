import '../legal/legal_document_types.dart';
import 'conduct_justice_principles.dart';
import 'contextual_warning_catalog.dart';
import 'sanction_levels.dart';
import 'severity_factors.dart';
import 'violation_catalog.dart';

/// What a role may see in public disclosure (never hidden thresholds / Constitution internals).
class ConductDisclosureView {
  const ConductDisclosureView({
    required this.role,
    required this.policyVersion,
    required this.effectiveDateIso,
    required this.justiceSummaryTr,
    required this.applicableViolations,
    required this.sanctionLevels,
    required this.evidencePrinciplesTr,
    required this.temporaryMeasuresTr,
    required this.remediationTr,
    required this.appealProcessTr,
    required this.attorneyReviewBanner,
    required this.showsHiddenConstitution,
    required this.showsInternalThresholds,
    required this.legalReviewStatus,
  });

  final String role;
  final String policyVersion;
  final String effectiveDateIso;
  final String justiceSummaryTr;
  final List<ViolationTypeDefinition> applicableViolations;
  final List<SanctionDefinition> sanctionLevels;
  final List<String> evidencePrinciplesTr;
  final List<String> temporaryMeasuresTr;
  final List<String> remediationTr;
  final List<String> appealProcessTr;
  final String attorneyReviewBanner;
  final bool showsHiddenConstitution;
  final bool showsInternalThresholds;
  final String legalReviewStatus;
}

/// Policy/disclosure service — no automatic irreversible sanctions.
class ConductPolicyService {
  ConductPolicyService._();

  static const legalReviewStatus = 'approved_for_test';
  static const policyVersion = ConductJusticePrinciples.policyVersion;
  static const effectiveDateIso = ConductJusticePrinciples.effectiveDateIso;

  static const hiddenInternalThresholdKeys = [
    'anti_fraud_score_threshold',
    'detection_signal_weights',
    'reviewer_only_ops_notes',
    'hidden_constitution_enforcement_map',
  ];

  /// Disclosure filtered by actor role. Never exposes Constitution enforcement map
  /// or internal anti-fraud thresholds.
  static ConductDisclosureView disclosureForRole(String role) {
    final side = _sideForRole(role);
    final violations = ViolationCatalog.forActor(side);
    return ConductDisclosureView(
      role: role,
      policyVersion: policyVersion,
      effectiveDateIso: effectiveDateIso,
      justiceSummaryTr: ConductJusticePrinciples.publicSummaryTr,
      applicableViolations: violations,
      sanctionLevels: SanctionCatalog.all,
      evidencePrinciplesTr: const [
        'İhlal iddiaları kanıta dayalı incelenir.',
        'Kanıtsız yaptırım uygulanmaz.',
        'Taraflar ilgili delilleri sunabilir.',
      ],
      temporaryMeasuresTr: const [
        'Geçici koruyucu tedbirler, orantılı ve gerekçeli olabilir.',
        'Geçici tedbirler nihai yaptırım değildir.',
      ],
      remediationTr: const [
        'Uygun hallerde düzeltme, eğitim veya belge güncelleme istenebilir.',
        'Düzeltme fırsatı her ihlal için geçerli olmayabilir.',
      ],
      appealProcessTr: const [
        'İtiraz hakkı, ilgili yaptırım seviyesinde tanınır.',
        'İtiraz süreci Şikâyet ve İtiraz Politikası ile yürütülür.',
        'İtiraz, gerekçeli ve kanıta dayalı olmalıdır.',
      ],
      attorneyReviewBanner: ContextualWarningCatalog.attorneyBanner,
      showsHiddenConstitution: false,
      showsInternalThresholds: false,
      legalReviewStatus: legalReviewStatus,
    );
  }

  /// Enforcement of a sanction is denied if the user never accepted/shown the
  /// applicable obligation document types.
  static bool mayEnforceSanction({
    required String violationId,
    required Set<String> acceptedOrShownDocumentTypes,
    required bool isTestData,
  }) {
    final violation = ViolationCatalog.byId(violationId);
    if (violation == null) return false;

    final required = <String>{
      violation.publicPolicyDocumentType,
      ...violation.workspaceAgreements,
    };
    for (final doc in required) {
      if (!acceptedOrShownDocumentTypes.contains(doc)) {
        return false;
      }
    }

    // Production irreversible sanctions unavailable without production-approved policy.
    if (!isTestData) {
      if (violation.maxSanction.isIrreversible) return false;
      if (legalReviewStatus != 'approved_for_production') {
        // Monetary / irreversible consequences remain blocked in production.
        if (violation.maxSanction.levelIndex >=
            SanctionLevel.restrictedOperations.levelIndex) {
          return false;
        }
      }
    }
    return true;
  }

  /// Permanent sanction recommendation always requires human review; never auto.
  static bool canAutoImposePermanentSanction({
    required SeverityAssessmentResult severity,
  }) {
    if (severity.blocksAutomaticPermanentSanction) return false;
    return SeverityFactorModel.mayAutoApplyPermanentSanction(
      advisorySuggestedLevel: severity.suggestedMaxLevelIndex,
    );
  }

  static bool isInternalThresholdKeyVisibleToUser(String key) =>
      !hiddenInternalThresholdKeys.contains(key);

  static bool shouldExposeConstitutionInternalsToUser() => false;

  static ViolationActorSide _sideForRole(String role) {
    final r = role.trim().toLowerCase();
    if (r.contains('corporate')) return ViolationActorSide.corporate;
    if (r.contains('team')) return ViolationActorSide.team;
    if (r.contains('discovery')) return ViolationActorSide.discovery;
    if (r.contains('provider') || r.contains('usta')) {
      return ViolationActorSide.provider;
    }
    if (r.contains('customer') || r.contains('musteri')) {
      return ViolationActorSide.customer;
    }
    return ViolationActorSide.any;
  }

  /// Document types users must have seen before related enforcement.
  static List<String> obligationDocumentsForViolation(String violationId) {
    final v = ViolationCatalog.byId(violationId);
    if (v == null) return const [];
    return [
      v.publicPolicyDocumentType,
      LegalDocumentType.sanctionsPolicy,
      ...v.workspaceAgreements,
      ...v.transactionDocuments,
    ];
  }
}
