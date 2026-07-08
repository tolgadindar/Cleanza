import '../../models/job_card.dart';
import 'job_status_mapper.dart';

class ProviderOfferCardStatus {
  const ProviderOfferCardStatus({
    required this.label,
    required this.colorArgb,
    required this.isAccepted,
    required this.opensActiveJob,
  });

  final String label;
  final int colorArgb;
  final bool isAccepted;
  final bool opensActiveJob;
}

/// Provider-facing offer card labels — no customer user doc required.
class ProviderOfferDisplay {
  ProviderOfferDisplay._();

  static const activeJobStatuses = {
    JobStatusValue.paymentPending,
    JobStatusValue.paymentReceived,
    JobStatusValue.offerAccepted,
    JobStatusValue.providerOnTheWay,
    'provider_arrived',
    'before_media_required',
    JobStatusValue.workStarted,
    'in_progress',
    'after_media_required',
    JobStatusValue.otpPending,
    'completed_waiting_customer',
    JobStatusValue.workCompleted,
  };

  static String customerLabel(JobCard job) {
    final public = job.customerPublicName?.trim();
    if (public != null && public.isNotEmpty) return public;
    final name = job.customerName?.trim();
    if (name != null && name.isNotEmpty) return name;
    return 'Müşteri';
  }

  static bool isActiveJobForProvider(JobCard job, String providerId) {
    final accepted = job.acceptedProviderId?.trim() ?? job.providerId?.trim();
    if (accepted == null || accepted != providerId) return false;
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return activeJobStatuses.contains(status);
  }

  static ProviderOfferCardStatus resolveCardStatus({
    required String offerStatus,
    required JobCard job,
    required String providerId,
    bool providerLockedToJob = false,
  }) {
    final normalizedOffer = offerStatus.trim().toLowerCase();
    final isAcceptedProvider = isActiveJobForProvider(job, providerId);
    final paymentPending = job.paymentStatus == PaymentStatus.pending ||
        job.paymentStatus == PaymentStatus.odemeAlinmadi;
    final paymentReceived = job.paymentStatus == PaymentStatus.mockPaid ||
        job.paymentStatus == PaymentStatus.odemeAlindi ||
        job.paymentStatus == PaymentStatus.isTamamlandi;

    if (normalizedOffer == 'accepted' || isAcceptedProvider) {
      if (paymentReceived) {
        return const ProviderOfferCardStatus(
          label: 'Ödeme alındı - Aktif iş',
          colorArgb: 0xFF7FA35A,
          isAccepted: true,
          opensActiveJob: true,
        );
      }
      if (paymentPending ||
          JobStatusMapper.normalize(job.firestoreStatus) ==
              JobStatusValue.paymentPending) {
        return const ProviderOfferCardStatus(
          label: 'Kabul edildi • Ödeme bekleniyor',
          colorArgb: 0xFFC98A3D,
          isAccepted: true,
          opensActiveJob: true,
        );
      }
      return const ProviderOfferCardStatus(
        label: 'Kabul edildi',
        colorArgb: 0xFF7FA35A,
        isAccepted: true,
        opensActiveJob: true,
      );
    }

    if (normalizedOffer == 'not_selected') {
      return const ProviderOfferCardStatus(
        label: 'Seçilmedi',
        colorArgb: 0xFF9E9E9E,
        isAccepted: false,
        opensActiveJob: false,
      );
    }

    if (normalizedOffer == 'rejected' || normalizedOffer == 'cancelled') {
      return const ProviderOfferCardStatus(
        label: 'Reddedildi',
        colorArgb: 0xFFE57373,
        isAccepted: false,
        opensActiveJob: false,
      );
    }

    return const ProviderOfferCardStatus(
      label: 'Bekliyor',
      colorArgb: 0xFFC98A3D,
      isAccepted: false,
      opensActiveJob: false,
    );
  }
}
