import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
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
  static const serviceAreaMessage = 'Bu bölge hizmet alanınızda değil.';
  static const serviceCategoryMessage = 'Bu hizmet alanı profilinizde onaylı değil.';
  static const selfJobMessage = 'Kendi açtığınız işe teklif veremezsiniz.';
  static const discoveryPendingMessage =
      'Bu iş için önce keşif raporu tamamlanmalıdır.';

  static ProviderOfferEligibilityResult evaluate({
    required UserModel provider,
    required JobCard job,
  }) {
    debugPrint(
      'PROVIDER_OFFER_ELIGIBILITY_CHECK_STARTED providerId=${provider.uid} jobId=${job.id}',
    );

    if (job.customerId == provider.uid) {
      debugPrint('PROVIDER_OFFER_BLOCKED_SELF_JOB jobId=${job.id} providerId=${provider.uid}');
      return ProviderOfferEligibilityResult.blocked(
        userMessage: selfJobMessage,
        logCode: 'PROVIDER_OFFER_BLOCKED_SELF_JOB',
      );
    }

    if (!provider.isApprovedProvider) {
      return ProviderOfferEligibilityResult.blocked(
        userMessage: 'Belgeleriniz onaylanmadan teklif veremezsiniz.',
        logCode: 'PROVIDER_OFFER_BLOCKED_DOCUMENTS',
      );
    }

    if (!JobVisibilityService.canProviderOffer(provider, job)) {
      return ProviderOfferEligibilityResult.blocked(
        userMessage: 'Bu iş için teklif veremezsiniz.',
        logCode: 'PROVIDER_OFFER_BLOCKED_GENERIC',
      );
    }

    return ProviderOfferEligibilityResult.allowedResult;
  }
}
