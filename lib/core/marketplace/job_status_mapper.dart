import 'package:flutter/material.dart';

import '../../models/job_card.dart';
import '../theme/app_theme.dart';
import 'customer_cancellation_policy.dart';
import 'customer_job_lifecycle.dart';
import 'job_kind.dart';

/// Canonical Firestore `status` values for the shared job state machine.
class JobStatusValue {
  JobStatusValue._();

  static const draft = 'draft';
  static const pendingPhoneVerification = 'pending_phone_verification';
  static const corporateApprovalRequired = 'approval_required';
  static const waitingOffers = 'waiting_offers';
  static const offerReceived = 'offer_received';
  static const paymentPending = 'payment_pending';
  static const paymentReceived = 'payment_received';
  static const offerAccepted = 'offer_accepted';
  static const providerOnTheWay = 'provider_on_the_way';
  static const providerArrived = 'provider_arrived';
  static const workStarted = 'work_started';
  static const workCompleted = 'work_completed';
  static const correctionRequired = 'correction_required';
  static const correctionResubmitted = 'correction_resubmitted';
  static const otpPending = 'otp_pending';
  static const completed = 'completed';
  static const cancelled = 'cancelled';
  static const expired = 'expired';
  static const disputed = 'disputed';
  static const discoveryRequired = 'discovery_required';
  static const projectReviewRequired = 'project_review_required';
  static const discoveryRequestOpen = 'discovery_request_open';
  static const discoveryPaymentPending = 'discovery_payment_pending';
  static const discoveryPaidAssigned = 'discovery_paid_assigned';
  static const discoveryOperatorOnTheWay = 'discovery_operator_on_the_way';
  static const discoveryOperatorArrived = 'discovery_operator_arrived';
  static const discoveryAssignmentPending = 'discovery_assignment_pending';
  static const discoveryScheduled = 'discovery_scheduled';
  static const discoveryInProgress = 'discovery_in_progress';
  static const discoveryReportSubmitted = 'discovery_report_submitted';
  static const discoveryReportApproved = 'discovery_report_approved';
  static const discoveryCancelled = 'discovery_cancelled';
  static const convertedToNormalJobs = 'converted_to_normal_jobs';
  static const readyForOffers = 'ready_for_offers';
  static const waitingDependency = 'waiting_dependency';
  static const offerWaiting = 'offer_waiting';
  static const implementationWorkplanActive = 'implementation_workplan_active';
  static const workplanWaitingCustomerApproval =
      'workplan_waiting_customer_approval';
  static const workplanWaitingFirstJobApproval =
      'workplan_waiting_first_job_approval';
  static const executionModelSelectionPending =
      'execution_model_selection_pending';
  static const teamOfferWaiting = 'team_offer_waiting';
  static const teamOfferAcceptedPaymentPending =
      'team_offer_accepted_payment_pending';
  static const workplanRevisionRequested = 'workplan_revision_requested';
  static const draftWaitingCustomerApproval = 'draft_waiting_customer_approval';
  static const draftWaitingExecutionModel = 'draft_waiting_execution_model';
  static const waitingCustomerPublishApproval =
      'waiting_customer_publish_approval';
  static const catalogMappingRequired = 'catalog_mapping_required';
  static const projectCompleted = 'project_completed';
  static const customerCancelled = 'customer_cancelled';
  static const customerCancelRequested = 'customer_cancel_requested';

  static const unknownLabel = 'Durum Bilinmiyor';

  static const terminal = {
    completed,
    cancelled,
    expired,
    discoveryCancelled,
    convertedToNormalJobs,
    customerCancelled,
    projectCompleted,
  };
  static const openForOffers = {
    waitingOffers,
    offerReceived,
    readyForOffers,
    offerWaiting,
  };
  static const customerCancellable = {
    waitingOffers,
    offerReceived,
    paymentPending,
    offerAccepted,
    discoveryRequestOpen,
    discoveryRequired,
    discoveryPaymentPending,
    pendingPhoneVerification,
    readyForOffers,
    offerWaiting,
  };
  static const customerCancelReviewable = {
    discoveryPaidAssigned,
    discoveryScheduled,
    discoveryOperatorOnTheWay,
    discoveryOperatorArrived,
    discoveryInProgress,
    providerOnTheWay,
    providerArrived,
    workStarted,
  };
  static const customerNotCancellable = {
    providerOnTheWay,
    providerArrived,
    workStarted,
    workCompleted,
    otpPending,
    discoveryPaidAssigned,
    discoveryScheduled,
    discoveryOperatorOnTheWay,
    discoveryOperatorArrived,
    discoveryInProgress,
  };
  static const postPaymentActive = {
    paymentReceived,
    offerAccepted,
    providerOnTheWay,
    providerArrived,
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
    JobStatusValue.providerArrived,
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
      case 'approval_required':
      case 'approval_pending':
      case 'awaiting_approval':
        return JobStatusValue.corporateApprovalRequired;
      case 'project_review_required':
        return JobStatusValue.projectReviewRequired;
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
      case 'provider_arrived':
      case 'arrived':
        return JobStatusValue.providerArrived;
      case 'work_started':
      case 'inprogress':
        return JobStatusValue.workStarted;
      case 'work_completed':
        return JobStatusValue.workCompleted;
      case 'correction_required':
        return JobStatusValue.correctionRequired;
      case 'correction_resubmitted':
        return JobStatusValue.correctionResubmitted;
      case 'otp_pending':
      case 'work_completed_waiting_otp':
        return JobStatusValue.otpPending;
      case 'completed':
      case 'otp_confirmed':
        return JobStatusValue.completed;
      case 'cancelled':
        return JobStatusValue.cancelled;
      case 'canceled':
        return JobStatusValue.cancelled;
      case 'closed':
      case 'job_closed':
      case 'finalized':
      case 'archived':
        return 'closed';
      case 'rejected':
        return 'rejected';
      case 'provider_cancelled':
        return 'provider_cancelled';
      case 'expired':
        return JobStatusValue.expired;
      case 'disputed':
      case 'dispute':
        return JobStatusValue.disputed;
      case 'kesif_bekliyor':
      case 'discovery_required':
        return JobStatusValue.discoveryRequired;
      case 'discovery_request_open':
        return JobStatusValue.discoveryRequestOpen;
      case 'discovery_payment_pending':
        return JobStatusValue.discoveryPaymentPending;
      case 'discovery_paid_assigned':
        return JobStatusValue.discoveryPaidAssigned;
      case 'discovery_operator_on_the_way':
        return JobStatusValue.discoveryOperatorOnTheWay;
      case 'discovery_operator_arrived':
        return JobStatusValue.discoveryOperatorArrived;
      case 'discovery_assignment_pending':
        return JobStatusValue.discoveryAssignmentPending;
      case 'discovery_scheduled':
        return JobStatusValue.discoveryScheduled;
      case 'discovery_in_progress':
        return JobStatusValue.discoveryInProgress;
      case 'discovery_report_submitted':
        return JobStatusValue.discoveryReportSubmitted;
      case 'discovery_report_approved':
        return JobStatusValue.discoveryReportApproved;
      case 'discovery_cancelled':
        return JobStatusValue.discoveryCancelled;
      case 'converted_to_normal_jobs':
        return JobStatusValue.convertedToNormalJobs;
      case 'ready_for_offers':
        return JobStatusValue.readyForOffers;
      case 'waiting_dependency':
        return JobStatusValue.waitingDependency;
      case 'offer_waiting':
        return JobStatusValue.offerWaiting;
      case 'implementation_workplan_active':
        return JobStatusValue.implementationWorkplanActive;
      case 'workplan_waiting_customer_approval':
        return JobStatusValue.workplanWaitingCustomerApproval;
      case 'workplan_waiting_first_job_approval':
        return JobStatusValue.workplanWaitingFirstJobApproval;
      case 'execution_model_selection_pending':
        return JobStatusValue.executionModelSelectionPending;
      case 'team_offer_waiting':
        return JobStatusValue.teamOfferWaiting;
      case 'team_offer_accepted_payment_pending':
        return JobStatusValue.teamOfferAcceptedPaymentPending;
      case 'workplan_revision_requested':
        return JobStatusValue.workplanRevisionRequested;
      case 'draft_waiting_customer_approval':
        return JobStatusValue.draftWaitingCustomerApproval;
      case 'draft_waiting_execution_model':
        return JobStatusValue.draftWaitingExecutionModel;
      case 'waiting_customer_publish_approval':
        return JobStatusValue.waitingCustomerPublishApproval;
      case 'catalog_mapping_required':
        return JobStatusValue.catalogMappingRequired;
      case 'project_completed':
        return JobStatusValue.projectCompleted;
      case 'customer_cancelled':
        return JobStatusValue.customerCancelled;
      case 'customer_cancel_requested':
        return JobStatusValue.customerCancelRequested;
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
    // Parent keşif işi: iş planı onay bekliyorsa net mesaj.
    if (job != null) {
      final wp = job.workPlanStatus;
      if (job.firestoreStatus ==
              JobStatusValue.executionModelSelectionPending ||
          job.executionModelStatus == 'waiting_customer_selection' ||
          job.customerActionType == 'select_execution_model') {
        return 'Nasıl ilerleyeceğinizi seçin';
      }
      if (job.firestoreStatus ==
          JobStatusValue.workplanWaitingFirstJobApproval) {
        return 'İlk iş adımı onayınızı bekliyor';
      }
      if (job.firestoreStatus == JobStatusValue.teamOfferWaiting ||
          wp == 'team_mode_waiting') {
        return 'Uygun ekipler hazırlanıyor';
      }
      if (wp == 'waiting_customer_approval' ||
          job.firestoreStatus ==
              JobStatusValue.workplanWaitingCustomerApproval) {
        return 'Müşteri onayı bekleniyor';
      }
      if (wp == 'next_step_waiting_customer_approval' ||
          job.customerActionType == 'approve_next_workplan_jobs') {
        return 'Sıradaki iş adımı hazır';
      }
      if (wp == 'revision_requested' ||
          job.firestoreStatus == JobStatusValue.workplanRevisionRequested) {
        return 'İş planı düzeltme talebi';
      }
    }
    final status = job != null ? resolveStatus(job) : normalize(raw);
    // Ordered at one usta's fixed price: nobody else is asked for an offer.
    if (job != null &&
        job.isFixedPriceOrder &&
        JobStatusValue.openForOffers.contains(status)) {
      return job.offerCount > 0
          ? 'Ustanız onayladı, ödemenizi bekliyor'
          : 'Ustanızın onayı bekleniyor';
    }
    switch (status) {
      case JobStatusValue.draft:
        return 'Taslak';
      case JobStatusValue.pendingPhoneVerification:
        return 'Telefon Doğrulaması Bekleniyor';
      case JobStatusValue.corporateApprovalRequired:
        return 'Kurumsal onay bekleniyor';
      case JobStatusValue.projectReviewRequired:
        return 'Talebiniz Cleanza Proje Masası tarafından inceleniyor.';
      case JobStatusValue.waitingOffers:
        return 'Ustalardan teklif bekleniyor';
      case JobStatusValue.offerReceived:
        return 'Teklifleri incelemeniz gerekiyor';
      case JobStatusValue.paymentPending:
        return 'Ödeme bekleniyor';
      case JobStatusValue.paymentReceived:
        return 'Ödeme alındı';
      case JobStatusValue.offerAccepted:
        return 'Ustanız işe hazırlanıyor';
      case JobStatusValue.providerOnTheWay:
        return 'Ustanız yola çıktı';
      case JobStatusValue.providerArrived:
        return 'Ustanız adrese ulaştı';
      case JobStatusValue.workStarted:
        return 'Usta çalışıyor';
      case JobStatusValue.workCompleted:
        return 'İş tamamlandı';
      case JobStatusValue.otpPending:
        return 'Tamamlama kodu bekleniyor';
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
      case JobStatusValue.discoveryRequestOpen:
        return 'Keşif Operatörü İsteği Bekleniyor';
      case JobStatusValue.discoveryPaymentPending:
        return 'Keşif Ödemesi Bekliyor';
      case JobStatusValue.discoveryPaidAssigned:
        return 'Keşif Operatörü Atandı';
      case JobStatusValue.discoveryOperatorOnTheWay:
        return 'Keşif Operatörü Yolda';
      case JobStatusValue.discoveryOperatorArrived:
        return 'Keşif Operatörü Alanda';
      case JobStatusValue.discoveryAssignmentPending:
        return 'Keşif Operatörü Atanıyor';
      case JobStatusValue.discoveryScheduled:
        return 'Keşif Planlandı';
      case JobStatusValue.discoveryInProgress:
        return 'Keşif Yapılıyor';
      case JobStatusValue.discoveryReportSubmitted:
        return 'Keşif raporu hazır';
      case JobStatusValue.discoveryReportApproved:
        return 'Keşif Raporu Onaylandı';
      case JobStatusValue.discoveryCancelled:
        return 'Keşif İptal Edildi';
      case JobStatusValue.convertedToNormalJobs:
        return 'Normal İşlere Dönüştürüldü';
      case JobStatusValue.readyForOffers:
        return 'Ustalardan teklif bekleniyor';
      case JobStatusValue.waitingDependency:
        return 'Önceki iş adımının tamamlanması bekleniyor';
      case JobStatusValue.offerWaiting:
        return 'Ustalardan teklif bekleniyor';
      case JobStatusValue.implementationWorkplanActive:
        return 'Proje uygulaması devam ediyor';
      case JobStatusValue.executionModelSelectionPending:
        return 'Nasıl ilerleyeceğinizi seçin';
      case JobStatusValue.workplanWaitingFirstJobApproval:
        return 'İş kapsamı onayınızı bekliyor';
      case JobStatusValue.teamOfferWaiting:
        return 'Uygun ekipler hazırlanıyor';
      case JobStatusValue.teamOfferAcceptedPaymentPending:
        return 'Ekip seçildi — ödeme bekleniyor';
      case JobStatusValue.workplanWaitingCustomerApproval:
        return 'İş kapsamı onayınızı bekliyor';
      case JobStatusValue.draftWaitingExecutionModel:
        return 'Çalışma modeli seçimi bekleniyor';
      case JobStatusValue.workplanRevisionRequested:
        return 'İş planı düzeltme talebi';
      case JobStatusValue.draftWaitingCustomerApproval:
        return 'İş kapsamı onayınızı bekliyor';
      case JobStatusValue.waitingCustomerPublishApproval:
        return 'İş kapsamı onayınızı bekliyor';
      case JobStatusValue.catalogMappingRequired:
        return 'Hizmet tanımı kontrol ediliyor';
      case JobStatusValue.projectCompleted:
        return 'Tüm iş adımları tamamlandı';
      case JobStatusValue.customerCancelled:
        return 'Müşteri Tarafından İptal';
      case JobStatusValue.customerCancelRequested:
        return 'İptal Talebi İncelemede';
      default:
        return JobStatusValue.unknownLabel;
    }
  }

  static String turkishLabelForJob(JobCard job) =>
      turkishLabel(job.firestoreStatus, job: job);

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
        return const Color(0xFFF59E0B);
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
    if (job.acceptedProviderId != null &&
        job.acceptedProviderId!.trim().isNotEmpty) {
      return false;
    }
    if (job.providerId != null && job.providerId!.trim().isNotEmpty) {
      return false;
    }
    return true;
  }

  static bool isAcceptedOrLater(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    return JobStatusValue.postPaymentActive.contains(status);
  }

  static bool isTerminal(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    if (CustomerJobLifecycle.isTerminal(status)) return true;
    return JobStatusValue.terminal.contains(status) ||
        status == JobStatusValue.cancelled ||
        status == JobStatusValue.customerCancelRequested;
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

  static bool canCustomerCancel(JobCard job, {String? actorUid}) =>
      CustomerCancellationPolicy.canDirectCancel(job, actorUid: actorUid);

  static bool canCustomerRequestCancelReview(JobCard job, {String? actorUid}) =>
      CustomerCancellationPolicy.canRequestReview(job, actorUid: actorUid);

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
      JobStatusValue.providerOnTheWay: {JobStatusValue.providerArrived},
      JobStatusValue.providerArrived: {JobStatusValue.workStarted},
      JobStatusValue.workStarted: {JobStatusValue.workCompleted},
      JobStatusValue.workCompleted: {JobStatusValue.otpPending},
      JobStatusValue.otpPending: {JobStatusValue.completed},
    };

    return allowed[current]?.contains(next) ?? false;
  }

  static String? providerActionTargetStatus(
    String? currentStatus, {
    JobCard? job,
  }) {
    final current = job != null ? resolveStatus(job) : normalize(currentStatus);
    switch (current) {
      case JobStatusValue.paymentReceived:
      case JobStatusValue.offerAccepted:
        return JobStatusValue.providerOnTheWay;
      case JobStatusValue.providerOnTheWay:
        return JobStatusValue.providerArrived;
      case JobStatusValue.providerArrived:
        return JobStatusValue.workStarted;
      case JobStatusValue.workStarted:
        return JobStatusValue.workCompleted;
      default:
        return null;
    }
  }

  static String? providerActionButtonLabel(
    String? currentStatus, {
    JobCard? job,
  }) {
    final target = providerActionTargetStatus(currentStatus, job: job);
    if (target == null) return null;
    switch (target) {
      case JobStatusValue.providerOnTheWay:
        return 'Yola Çık';
      case JobStatusValue.providerArrived:
        return 'Ulaştım';
      case JobStatusValue.workStarted:
        return 'Başladım';
      case JobStatusValue.workCompleted:
        return 'İşi Bitirdim';
      default:
        return null;
    }
  }

  static String customerTimelineLabel(String stepStatus) =>
      turkishLabel(stepStatus);

  static int timelineIndex(JobCard job) =>
      timelineIndexForStatus(job.firestoreStatus, job: job);

  static int timelineIndexForStatus(String? raw, {JobCard? job}) {
    final status = job != null ? resolveStatus(job) : normalize(raw);
    if (status == JobStatusValue.offerReceived) {
      return customerTimelineSteps.indexOf(JobStatusValue.waitingOffers);
    }
    if (status == JobStatusValue.disputed) {
      return customerTimelineSteps.indexOf(JobStatusValue.workStarted);
    }
    // Paid, usta not on the way yet: without this the customer's timeline
    // jumped back to "Ustalardan teklif bekleniyor" right after the payment.
    if (status == JobStatusValue.paymentReceived) {
      return customerTimelineSteps.indexOf(JobStatusValue.offerAccepted);
    }
    if (status == JobStatusValue.correctionRequired ||
        status == JobStatusValue.correctionResubmitted) {
      return customerTimelineSteps.indexOf(JobStatusValue.workCompleted);
    }
    final index = customerTimelineSteps.indexOf(status);
    if (index >= 0) return index;
    if (status == JobStatusValue.cancelled ||
        status == JobStatusValue.expired) {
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
      JobStatusValue.paymentPending: [
        JobStatusValue.offerAccepted,
        JobStatusValue.cancelled,
      ],
      JobStatusValue.offerAccepted: [
        JobStatusValue.providerOnTheWay,
        JobStatusValue.cancelled,
      ],
      JobStatusValue.providerOnTheWay: [JobStatusValue.providerArrived],
      JobStatusValue.providerArrived: [JobStatusValue.workStarted],
      JobStatusValue.workStarted: [JobStatusValue.workCompleted],
      JobStatusValue.workCompleted: [JobStatusValue.otpPending],
      JobStatusValue.otpPending: [JobStatusValue.completed],
    };
    return allowed[current] ?? const [];
  }
}
