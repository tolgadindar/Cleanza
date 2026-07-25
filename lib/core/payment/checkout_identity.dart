import '../../models/job_card.dart';
import 'payment_messages.dart';
import 'payment_repository.dart';

/// Authoritative checkout scope — never invent an offer id client-side.
class CheckoutIdentity {
  const CheckoutIdentity({
    required this.jobId,
    required this.offerId,
    this.providerId,
    this.purpose,
  });

  final String jobId;
  final String offerId;
  final String? providerId;
  final String? purpose;
}

class CheckoutIdentityResolver {
  CheckoutIdentityResolver._();

  static const physicalDiscoveryPurpose = 'physical_discovery';

  /// Resolves the offer id for checkout. Throws [PaymentServiceException] when
  /// the accepted offer cannot be determined authoritatively.
  static CheckoutIdentity resolve({
    required JobCard job,
    String? offerId,
    String? providerId,
    String? purpose,
  }) {
    final jobId = job.id.trim();
    if (jobId.isEmpty) {
      throw PaymentServiceException(PaymentMessages.checkoutStartFailed);
    }

    final normalizedPurpose = (purpose ?? 'offer_accept').trim();
    final explicitOfferId = offerId?.trim();
    final resolvedOfferId = _resolveOfferId(
      job: job,
      purpose: normalizedPurpose,
      explicitOfferId: explicitOfferId,
    );

    final resolvedProviderId = _resolveProviderId(
      job: job,
      purpose: normalizedPurpose,
      explicitProviderId: providerId?.trim(),
    );

    return CheckoutIdentity(
      jobId: jobId,
      offerId: resolvedOfferId,
      providerId: resolvedProviderId,
      purpose: normalizedPurpose,
    );
  }

  static String _resolveOfferId({
    required JobCard job,
    required String purpose,
    String? explicitOfferId,
  }) {
    if (explicitOfferId != null && explicitOfferId.isNotEmpty) {
      return _validateExplicitOffer(job, explicitOfferId, purpose);
    }

    if (purpose == physicalDiscoveryPurpose) {
      final discoveryOfferId = job.acceptedDiscoveryOfferId?.trim();
      if (discoveryOfferId == null || discoveryOfferId.isEmpty) {
        throw PaymentServiceException(PaymentMessages.missingAcceptedOffer);
      }
      return discoveryOfferId;
    }

    final acceptedOfferId = job.acceptedOfferId?.trim();
    if (acceptedOfferId == null || acceptedOfferId.isEmpty) {
      throw PaymentServiceException(PaymentMessages.missingAcceptedOffer);
    }
    return acceptedOfferId;
  }

  static String _validateExplicitOffer(
    JobCard job,
    String offerId,
    String purpose,
  ) {
    final accepted = job.acceptedOfferId?.trim();
    final discoveryAccepted = job.acceptedDiscoveryOfferId?.trim();

    if (purpose == physicalDiscoveryPurpose) {
      if (discoveryAccepted != null &&
          discoveryAccepted.isNotEmpty &&
          discoveryAccepted != offerId) {
        throw PaymentServiceException(PaymentMessages.offerMismatch);
      }
      return offerId;
    }

    if (accepted != null && accepted.isNotEmpty && accepted != offerId) {
      throw PaymentServiceException(PaymentMessages.offerMismatch);
    }
    return offerId;
  }

  static String? _resolveProviderId({
    required JobCard job,
    required String purpose,
    String? explicitProviderId,
  }) {
    if (explicitProviderId != null && explicitProviderId.isNotEmpty) {
      return explicitProviderId;
    }
    if (purpose == physicalDiscoveryPurpose) {
      return job.acceptedDiscoveryProviderId?.trim() ?? job.providerId?.trim();
    }
    return job.acceptedProviderId?.trim() ?? job.providerId?.trim();
  }
}
