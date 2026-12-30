import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../super_test/super_test_constants.dart';
import '../super_test/super_test_gate.dart';
import '../super_test/super_test_offer_reason_code.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/test_eligibility_resolver.dart';
import 'job_visibility_service.dart';

class ProviderOfferEligibilityResult {
  const ProviderOfferEligibilityResult._({
    required this.allowed,
    this.userMessage,
    this.logCode,
  });

  final bool allowed;
  final String? userMessage;
  final String? logCode;

  static const allowedResult = ProviderOfferEligibilityResult._(allowed: true);

  factory ProviderOfferEligibilityResult.blocked({
    required String userMessage,
    required String logCode,
  }) {
    return ProviderOfferEligibilityResult._(
      allowed: false,
      userMessage: userMessage,
      logCode: logCode,
    );
  }
}

/// Offer eligibility gate before write — spec alias: OfferService (read path).
///
/// Teklif yazma: `FirestoreService.submitOffer`. Anayasa:
/// [CLEANZA_CORE_SPEC.md](../../../CLEANZA_CORE_SPEC.md) — Bölüm 4, Bölüm 10 (AT-04–AT-10).
class ProviderOfferEligibility {
  ProviderOfferEligibility._();

  static const documentsMissingMessage =
      'Teklif verebilmek için belgelerinizi yükleyip onay sürecini tamamlamalısınız.';
  static const documentsPendingMessage =
      'Belgeleriniz incelemede. Onay sonrası teklif verebilirsiniz.';
  static const serviceAreaMessage = 'Bu iş çalışma bölgenin dışında. O şehirdeysen İlanlar sayfasında '
      '"Yakınımdaki İşler"e dokunup şehri açabilirsin.';
  static const serviceCategoryMessage =
      'Bu hizmet alanı profilinizde onaylı değil.';
  static const selfJobMessage = 'Kendi açtığınız işe teklif veremezsiniz.';
  static const discoveryPendingMessage =
      'Bu iş için önce keşif raporu tamamlanmalıdır.';
  static const discoveryOperatorBlockedMessage =
      'Saha Keşif Operatörü normal işe teklif veremez';
  static const pestLicenseMessage =
      'Bu iş için geçerli ilaçlama yetki belgesi gerekir.';

  static ProviderOfferEligibilityResult evaluate({
    required UserModel provider,
    required JobCard job,
  }) {
    // Order: auth actor → Super Test boundary → actor separation → category
    // → regulated credentials (via visibility) → production ownership deny.
    final actor = SuperTestPersonaService.resolveActiveActor(provider);
    final persona =
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(actor.activeTestPersona);

    debugPrint(
      'PROVIDER_OFFER_ELIGIBILITY_CHECK_STARTED providerId=${actor.uid} jobId=${job.id} '
      'persona=${persona?.storageValue ?? actor.activeTestPersona}',
    );

    if (job.customerId == actor.uid) {
      final bypass = SuperTestGate.canBypassOwnJobForProviderOffer(
        actor: actor,
        job: job,
        activePersona: persona,
      );
      if (!bypass) {
        final code = _selfOfferDenyCode(
          actor: actor,
          job: job,
          persona: persona,
        );
        debugPrint(
          'PROVIDER_OFFER_BLOCKED_SELF_JOB code=$code jobId=${job.id} '
          'providerId=${actor.uid}',
        );
        return ProviderOfferEligibilityResult.blocked(
          userMessage: selfJobMessage,
          logCode: code,
        );
      }
    }

    if (!actor.isApprovedProvider || !actor.documentsApproved) {
      return ProviderOfferEligibilityResult.blocked(
        userMessage: 'Belgeleriniz onaylanmadan teklif veremezsiniz.',
        logCode: SuperTestOfferReasonCode.documentsNotApproved,
      );
    }

    if (actor.isDiscoveryOperatorRole && !actor.canSubmitNormalOffersResolved) {
      return ProviderOfferEligibilityResult.blocked(
        userMessage: discoveryOperatorBlockedMessage,
        logCode: SuperTestOfferReasonCode.discoveryOperatorBlocked,
      );
    }

    final rejection = JobVisibilityService.explainProviderRejection(actor, job);
    if (rejection != null) {
      return ProviderOfferEligibilityResult.blocked(
        userMessage: _messageForVisibilityReason(rejection),
        logCode: _logCodeForVisibilityReason(rejection),
      );
    }

    if (!JobVisibilityService.canProviderOffer(actor, job)) {
      return ProviderOfferEligibilityResult.blocked(
        userMessage: 'Bu iş için teklif veremezsiniz.',
        logCode: SuperTestOfferReasonCode.genericBlocked,
      );
    }

    return ProviderOfferEligibilityResult.allowedResult;
  }

  /// Exact boolean that blocked same-UID offer (for Test Center / debug).
  static String _selfOfferDenyCode({
    required UserModel actor,
    required JobCard job,
    required SuperTestPersona? persona,
  }) {
    final isSuper =
        UserModel.parseBool(actor.isTestAccount) == true &&
        (UserModel.parseBool(actor.isSuperTestAccount) == true ||
            SuperTestConstants.isSuperTestEmail(actor.email));
    if (!isSuper || !SuperTestConstants.isTestRuntime()) {
      return SuperTestOfferReasonCode.selfOfferProductionBlocked;
    }
    if (!TestEligibilityResolver.isIsolatedSuperTestActor(user: actor)) {
      return SuperTestOfferReasonCode.activeTestRunMissing;
    }
    if (UserModel.parseBool(job.isTestData) != true) {
      return SuperTestOfferReasonCode.superTestUserNotAuthorized;
    }
    final jobRun = job.testRunId?.trim() ?? '';
    final active =
        (SuperTestSession.activeSuperTestRunId ?? actor.activeSuperTestRunId)
            ?.trim() ??
        '';
    if (jobRun.isEmpty || active.isEmpty) {
      return SuperTestOfferReasonCode.activeTestRunMissing;
    }
    if (jobRun != active) {
      return SuperTestOfferReasonCode.testRunMismatch;
    }
    if (persona == null ||
        (!persona.isProviderWorkspace &&
            persona != SuperTestPersona.discoveryOperator &&
            !persona.isTeamWorkspace)) {
      return SuperTestOfferReasonCode.providerPersonaInvalid;
    }
    final reqKey =
        (job.requesterActorKey ??
                job.customerActorKey ??
                SuperTestConstants.actorCustomer)
            .trim();
    final offerKey = persona.actorKey.trim();
    if (reqKey == offerKey) {
      return SuperTestOfferReasonCode.requesterProviderActorSame;
    }
    if (!SuperTestConstants.isRequesterActorKey(reqKey) ||
        !SuperTestConstants.isProviderSideActorKey(offerKey)) {
      return SuperTestOfferReasonCode.providerPersonaInvalid;
    }
    return SuperTestOfferReasonCode.selfOfferProductionBlocked;
  }

  static String _logCodeForVisibilityReason(String reason) {
    switch (reason) {
      case 'own_job':
        return SuperTestOfferReasonCode.selfOfferProductionBlocked;
      case 'discovery_only':
        return 'PROVIDER_OFFER_BLOCKED_DISCOVERY';
      case 'wrong_district':
      case 'service_area_missing':
      case 'outside_service_area':
        return 'PROVIDER_OFFER_BLOCKED_SERVICE_AREA';
      case 'wrong_category':
      case 'capability_not_approved':
      case 'service_not_approved':
        return SuperTestOfferReasonCode.categoryNotAuthorized;
      case 'documents_missing':
      case 'interview_missing':
      case 'not_approved':
        return SuperTestOfferReasonCode.documentsNotApproved;
      case 'pest_license_required':
        return SuperTestOfferReasonCode.regulatedTestCredentialMissing;
      case 'pest_permit_expired':
        return SuperTestOfferReasonCode.regulatedTestCredentialExpired;
      case 'pest_scope_denied':
        return SuperTestOfferReasonCode.categoryNotAuthorized;
      default:
        return 'PROVIDER_OFFER_BLOCKED_$reason';
    }
  }

  static String _messageForVisibilityReason(String reason) {
    switch (reason) {
      case 'own_job':
        return selfJobMessage;
      case 'discovery_only':
        return discoveryPendingMessage;
      case 'wrong_district':
      case 'service_area_missing':
      case 'outside_service_area':
        return serviceAreaMessage;
      case 'wrong_category':
      case 'capability_not_approved':
      case 'service_not_approved':
        return serviceCategoryMessage;
      case 'pest_license_required':
      case 'pest_permit_expired':
      case 'pest_scope_denied':
        return pestLicenseMessage;
      default:
        return 'Bu iş için teklif veremezsiniz.';
    }
  }
}
