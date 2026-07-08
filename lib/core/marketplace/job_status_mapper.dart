import 'package:flutter/material.dart';

import '../../models/job_card.dart';
import '../theme/app_theme.dart';
import 'job_kind.dart';

/// Canonical Firestore `status` values for the shared job state machine.
class JobStatusValue {
  JobStatusValue._();

  static const draft = 'draft';
  static const pendingPhoneVerification = 'pending_phone_verification';
  static const waitingOffers = 'waiting_offers';
  static const offerReceived = 'offer_received';
  static const paymentPending = 'payment_pending';
  static const paymentReceived = 'payment_received';
  static const offerAccepted = 'offer_accepted';
  static const providerOnTheWay = 'provider_on_the_way';
  static const workStarted = 'work_started';
  static const workCompleted = 'work_completed';
  static const otpPending = 'otp_pending';
  static const completed = 'completed';
  static const cancelled = 'cancelled';
  static const expired = 'expired';
  static const disputed = 'disputed';
  static const discoveryRequired = 'discovery_required';

  static const unknownLabel = 'Durum Bilinmiyor';

  static const terminal = {completed, cancelled, expired};
  static const openForOffers = {waitingOffers, offerReceived};
  static const customerCancellable = {
    waitingOffers,
    offerReceived,
    paymentPending,
    offerAccepted,
  };
  static const customerNotCancellable = {
    providerOnTheWay,
    workStarted,
    workCompleted,
    otpPending,
  };
  static const postPaymentActive = {
    paymentReceived,
    offerAccepted,
    providerOnTheWay,
    workStarted,
    workCompleted,
    otpPending,
    completed,
  };
}

enum JobStatusChipTone {
  neutral,
  active,
  progress,
  success,
  warning,
  muted,
  destructive,
}

/// Shared status normalization, Turkish labels, transitions, and UI helpers.
///
/// Durum akışı: [CLEANZA_CORE_SPEC.md](../../../CLEANZA_CORE_SPEC.md) — Bölüm 7.
class JobStatusMapper {
  JobStatusMapper._();

  static const listingWindowDays = 7;

  static const customerTimelineSteps = [
    JobStatusValue.waitingOffers,
    JobStatusValue.paymentPending,
    JobStatusValue.offerAccepted,
    JobStatusValue.providerOnTheWay,
    JobStatusValue.workStarted,
    JobStatusValue.workCompleted,
    JobStatusValue.otpPending,
    JobStatusValue.completed,
  ];

  static String normalize(String? raw) {
    final value = raw?.trim().toLowerCase() ?? '';
    if (value.isEmpty) return JobStatusValue.waitingOffers;

    switch (value) {
      case 'draft':
        return JobStatusValue.draft;
      case 'pending_phone_verification':
        return JobStatusValue.pendingPhoneVerification;
      case 'waiting_offers':
      case 'open':
      case 'pending':
      case 'waiting_provider':
        return JobStatusValue.waitingOffers;
      case 'offer_received':
      case 'offer_submitted':
      case 'pending_offers':
      case 'published':
        return JobStatusValue.offerReceived;
      case 'payment_pending':
        return JobStatusValue.paymentPending;
      case 'payment_received':
      case 'paid':
        return JobStatusValue.paymentReceived;
      case 'offer_accepted':
      case 'active':
        return JobStatusValue.offerAccepted;
      case 'provider_on_the_way':
        return JobStatusValue.providerOnTheWay;
      case 'work_started':
      case 'inprogress':
        return JobStatusValue.workStarted;
      case 'work_completed':
        return JobStatusValue.workCompleted;
      case 'otp_pending':
      case 'work_completed_waiting_otp':
        return JobStatusValue.otpPending;
      case 'completed':
      case 'otp_confirmed':
        return JobStatusValue.completed;
      case 'cancelled':
        return JobStatusValue.cancelled;
      case 'expired':
        return JobStatusValue.expired;
      case 'disputed':
      case 'dispute':
        return JobStatusValue.disputed;
      case 'kesif_bekliyor':
      case 'discovery_required':
        return JobStatusValue.discoveryRequired;
      default:
        return value;
    }
  }

  static String resolveStatus(JobCard job) {
    final normalized = normalize(job.firestoreStatus);

    if (normalized == JobStatusValue.offerAccepted &&
        job.paymentStatus == PaymentStatus.odemeAlinmadi) {
      return JobStatusValue.paymentPending;
    }

    if (normalized == JobStatusValue.paymentPending &&
        job.paymentStatus == PaymentStatus.odemeAlindi) {
      return JobStatusValue.offerAccepted;
    }

    return normalized;
  }

  static String turkishLabel(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    switch (status) {
      case JobStatusValue.draft:
        return 'Taslak';
      case JobStatusValue.pendingPhoneVerification:
        return 'Telefon Doğrulaması Bekleniyor';
      case JobStatusValue.waitingOffers:
        return 'Teklif Bekliyor';
      case JobStatusValue.offerReceived:
        return 'Teklif Geldi';
      case JobStatusValue.paymentPending:
        return 'Ödeme Bekliyor';
      case JobStatusValue.paymentReceived:
        return 'Ödeme Alındı';
      case JobStatusValue.offerAccepted:
        return 'Teklif Onaylandı';
      case JobStatusValue.providerOnTheWay:
        return 'Usta Yola Çıktı';
      case JobStatusValue.workStarted:
        return 'İşe Başlandı';
      case JobStatusValue.workCompleted:
        return 'İş Tamamlandı';
      case JobStatusValue.otpPending:
        return 'OTP Onayı Bekliyor';
      case JobStatusValue.completed:
        return 'Tamamlandı';
      case JobStatusValue.cancelled:
        return 'İptal Edildi';
      case JobStatusValue.expired:
        return 'Süresi Doldu';
      case JobStatusValue.disputed:
        return 'İtiraz / İnceleme';
      case JobStatusValue.discoveryRequired:
        return 'Keşif Bekliyor';
      default:
        return JobStatusValue.unknownLabel;
    }
  }

  static String turkishLabelForJob(JobCard job) => turkishLabel(job.firestoreStatus, job: job);

  static String urgencyLabel(JobCard job) {
    if (JobKind.isEmergency(job)) {
      return 'Acil İş - 1-3 saat içinde müdahale bekleniyor';
    }
    return 'Planlı İş';
  }

  static JobStatusChipTone chipTone(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    switch (status) {
      case JobStatusValue.cancelled:
        return JobStatusChipTone.destructive;
      case JobStatusValue.disputed:
        return JobStatusChipTone.warning;
      case JobStatusValue.expired:
      case JobStatusValue.draft:
        return JobStatusChipTone.muted;
      case JobStatusValue.completed:
        return JobStatusChipTone.success;
      case JobStatusValue.workCompleted:
      case JobStatusValue.otpPending:
        return JobStatusChipTone.progress;
      case JobStatusValue.offerAccepted:
      case JobStatusValue.providerOnTheWay:
      case JobStatusValue.workStarted:
        return JobStatusChipTone.active;
      default:
        return JobStatusChipTone.neutral;
    }
  }

  static Color chipColor(String? raw, {JobCard? job}) {
    switch (chipTone(raw, job: job)) {
      case JobStatusChipTone.destructive:
        return AppTheme.secondaryGrey;
      case JobStatusChipTone.warning:
        return const Color(0xFFC98A3D);
      case JobStatusChipTone.muted:
        return AppTheme.secondaryGrey;
      case JobStatusChipTone.success:
        return const Color(0xFF7FA35A);
      case JobStatusChipTone.progress:
      case JobStatusChipTone.active:
      case JobStatusChipTone.neutral:
        return AppTheme.accentMustard;
    }
  }

  static bool isKnownStatus(String? raw, {JobCard? job}) {
    return turkishLabel(raw, job: job) != JobStatusValue.unknownLabel;
  }

  static bool isOpenForOffers(String? raw) {
    return JobStatusValue.openForOffers.contains(normalize(raw));
  }

  static bool isOpenForOffersJob(JobCard job) {
    final status = resolveStatus(job);
    if (status == JobStatusValue.discoveryRequired) {
      if (job.offerStatus == JobOfferStatus.lockedUntilDiscovery) {
        return job.visibleToDiscoveryProviders;
      }
    }
    if (!JobStatusValue.openForOffers.contains(status) &&
        status != JobStatusValue.discoveryRequired) {
      return false;
    }
    if (job.offerStatus == JobOfferStatus.closed) return false;
    if (job.offerStatus == JobOfferStatus.offerAccepted ||
        job.offerStatus == JobOfferStatus.accepted) {
      return false;
    }
    if (job.offerStatus == JobOfferStatus.lockedUntilDiscovery &&
        status != JobStatusValue.discoveryRequired) {
      return false;
    }
    if (job.acceptedProviderId != null && job.acceptedProviderId!.trim().isNotEmpty) {
      return false;
    }
    if (job.providerId != null && job.providerId!.trim().isNotEmpty) return false;
    return true;
  }

  static bool isAcceptedOrLater(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    return JobStatusValue.postPaymentActive.contains(status);
  }

  static bool isTerminal(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    return JobStatusValue.terminal.contains(status) || status == JobStatusValue.cancelled;
  }

  static bool isWithinListingWindow(JobCard job, {DateTime? now}) {
    final anchor = now ?? DateTime.now();
    final cutoff = anchor.subtract(const Duration(days: listingWindowDays));
    return !job.createdAt.isBefore(cutoff);
  }

  static bool isVisibleInActiveProviderListings(JobCard job, {DateTime? now}) {
    if (!isWithinListingWindow(job, now: now)) return false;
    if (!isOpenForOffersJob(job)) return false;
    return !isTerminal(job.firestoreStatus, job: job);
  }

  static bool canCustomerCancel(JobCard job) {
    final status = resolveStatus(job);
    if (JobStatusValue.terminal.contains(status) || status == JobStatusValue.cancelled) {
      return false;
    }
    if (JobStatusValue.customerNotCancellable.contains(status)) return false;
    if (_providerRouteStarted(job)) return false;
    return JobStatusValue.customerCancellable.contains(status);
  }

  static bool _providerRouteStarted(JobCard job) {
    final raw = normalize(job.firestoreStatus);
    if (raw == JobStatusValue.providerOnTheWay ||
        raw == JobStatusValue.workStarted ||
        raw == JobStatusValue.workCompleted ||
        raw == JobStatusValue.otpPending) {
      return true;
    }
    final providerLocation = job.providerLocation;
    if (providerLocation != null && providerLocation.isNotEmpty) return true;
    return false;
  }

  static bool canTransition(String? from, String to, {JobCard? job}) {
    final current = job != null ? resolveStatus(job) : normalize(from);
    final next = normalize(to);
    if (current == next) return true;
    if (JobStatusValue.terminal.contains(current) ||
        current == JobStatusValue.cancelled ||
        current == JobStatusValue.expired) {
      return false;
    }

    const allowed = {
      JobStatusValue.draft: {JobStatusValue.waitingOffers},
      JobStatusValue.waitingOffers: {
        JobStatusValue.offerReceived,
        JobStatusValue.expired,
        JobStatusValue.cancelled,
      },
      JobStatusValue.offerReceived: {
        JobStatusValue.paymentPending,
        JobStatusValue.expired,
        JobStatusValue.cancelled,
      },
      JobStatusValue.paymentPending: {
        JobStatusValue.paymentReceived,
        JobStatusValue.offerAccepted,
        JobStatusValue.cancelled,
      },
      JobStatusValue.paymentReceived: {
        JobStatusValue.providerOnTheWay,
        JobStatusValue.cancelled,
      },
      JobStatusValue.offerAccepted: {
        JobStatusValue.providerOnTheWay,
        JobStatusValue.cancelled,
      },
      JobStatusValue.providerOnTheWay: {JobStatusValue.workStarted},
      JobStatusValue.workStarted: {JobStatusValue.workCompleted},
      JobStatusValue.workCompleted: {JobStatusValue.otpPending},
      JobStatusValue.otpPending: {JobStatusValue.completed},
    };

    return allowed[current]?.contains(next) ?? false;
  }

  static String? providerActionTargetStatus(String? currentStatus, {JobCard? job}) {
    final current = job != null ? resolveStatus(job) : normalize(currentStatus);
    switch (current) {
      case JobStatusValue.paymentReceived:
      case JobStatusValue.offerAccepted:
        return JobStatusValue.providerOnTheWay;
      case JobStatusValue.providerOnTheWay:
        return JobStatusValue.workStarted;
      case JobStatusValue.workStarted:
        return JobStatusValue.workCompleted;
      default:
        return null;
    }
  }

  static String? providerActionButtonLabel(String? currentStatus, {JobCard? job}) {
    final target = providerActionTargetStatus(currentStatus, job: job);
    if (target == null) return null;
    switch (target) {
      case JobStatusValue.providerOnTheWay:
        return 'Yola Çıktım';
      case JobStatusValue.workStarted:
        return 'İşe Başladım';
      case JobStatusValue.workCompleted:
        return 'İşi Bitirdim';
      default:
        return null;
    }
  }

  static String customerTimelineLabel(String stepStatus) => turkishLabel(stepStatus);

  static int timelineIndex(JobCard job) => timelineIndexForStatus(job.firestoreStatus, job: job);

  static int timelineIndexForStatus(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    if (status == JobStatusValue.offerReceived) {
      return customerTimelineSteps.indexOf(JobStatusValue.waitingOffers);
    }
    if (status == JobStatusValue.disputed) {
      return customerTimelineSteps.indexOf(JobStatusValue.workStarted);
    }
    final index = customerTimelineSteps.indexOf(status);
    if (index >= 0) return index;
    if (status == JobStatusValue.cancelled || status == JobStatusValue.expired) {
      return 0;
    }
    return 0;
  }

  static List<String> allowedNextStatuses(String? raw, {JobCard? job}) {
    final current = job != null ? resolveStatus(job) : normalize(raw);
    const allowed = {
      JobStatusValue.draft: [JobStatusValue.waitingOffers],
      JobStatusValue.waitingOffers: [
        JobStatusValue.offerReceived,
        JobStatusValue.expired,
        JobStatusValue.cancelled,
      ],
      JobStatusValue.offerReceived: [
        JobStatusValue.paymentPending,
        JobStatusValue.expired,
        JobStatusValue.cancelled,
      ],
      JobStatusValue.paymentPending: [JobStatusValue.offerAccepted, JobStatusValue.cancelled],
      JobStatusValue.offerAccepted: [JobStatusValue.providerOnTheWay, JobStatusValue.cancelled],
      JobStatusValue.providerOnTheWay: [JobStatusValue.workStarted],
      JobStatusValue.workStarted: [JobStatusValue.workCompleted],
      JobStatusValue.workCompleted: [JobStatusValue.otpPending],
      JobStatusValue.otpPending: [JobStatusValue.completed],
    };
    return allowed[current] ?? const [];
  }
}
