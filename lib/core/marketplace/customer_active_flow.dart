import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'job_status_mapper.dart';

/// Müşteri aktif akış tipleri (users/{id}.activeCustomerFlowType).
class CustomerFlowType {
  CustomerFlowType._();

  static const normalJob = 'normal_job';
  static const discoveryRequest = 'discovery_request';
  static const discoveryProject = 'discovery_project';
  static const implementationProject = 'implementation_project';
}

/// Müşteri aktif iş / proje yönlendirme yardımcıları.
class CustomerActiveFlow {
  CustomerActiveFlow._();

  static bool hasActiveFlow(UserModel? user) =>
      user?.hasActiveCustomerFlow == true;

  static String? activeJobId(UserModel? user) {
    final id = user?.activeCustomerJobId?.trim();
    if (id != null && id.isNotEmpty) return id;
    final project = user?.activeCustomerProjectId?.trim();
    if (project != null && project.isNotEmpty) return project;
    return null;
  }

  static const discoverySteps = <String>[
    'Keşif talebi oluşturuldu',
    'Operatör istekleri bekleniyor',
    'Operatör seçimi',
    'Keşif ödemesi',
    'Saha keşfi',
    'Keşif raporu hazır',
    'Çalışma modeli seçimi',
    'İş planı onayı',
    'Teklif',
    'Ödeme',
    'Uygulama',
    'Sonraki iş',
    'Final teslim',
  ];

  /// 0-based step index for discovery timeline UI.
  static int discoveryStepIndex(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    switch (st) {
      case JobStatusValue.discoveryRequestOpen:
        return 1;
      case JobStatusValue.discoveryPaymentPending:
        return 3;
      case JobStatusValue.discoveryPaidAssigned:
      case JobStatusValue.discoveryScheduled:
      case JobStatusValue.discoveryOperatorOnTheWay:
      case JobStatusValue.discoveryOperatorArrived:
      case JobStatusValue.discoveryInProgress:
        return 4;
      case JobStatusValue.discoveryReportSubmitted:
        return 5;
      case JobStatusValue.executionModelSelectionPending:
        return 6;
      case JobStatusValue.workplanWaitingFirstJobApproval:
      case JobStatusValue.workplanWaitingCustomerApproval:
      case JobStatusValue.workplanRevisionRequested:
        return 7;
      case JobStatusValue.teamOfferWaiting:
        return 6;
      case JobStatusValue.implementationWorkplanActive:
      case JobStatusValue.readyForOffers:
      case JobStatusValue.waitingOffers:
      case JobStatusValue.offerReceived:
        return 8;
      case JobStatusValue.paymentPending:
        return 9;
      case JobStatusValue.offerAccepted:
      case JobStatusValue.providerOnTheWay:
      case JobStatusValue.workStarted:
        return 10;
      case JobStatusValue.projectCompleted:
      case JobStatusValue.completed:
        return 12;
      default:
        if (job.customerActionType == 'select_execution_model') return 6;
        if (job.customerActionRequired) return 7;
        if (job.discoveryReport != null) return 5;
        return 0;
    }
  }

  /// Primary CTA label for the active flow screen.
  static String primaryActionLabel(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    if (st == JobStatusValue.projectCompleted ||
        st == JobStatusValue.completed) {
      return 'Tüm iş adımları tamamlandı';
    }
    if (st == JobStatusValue.executionModelSelectionPending ||
        job.customerActionType == 'select_execution_model' ||
        job.executionModelStatus == 'waiting_customer_selection') {
      return 'Nasıl ilerleyeceğinizi seçin';
    }
    if (st == JobStatusValue.workplanWaitingFirstJobApproval) {
      return 'İlk İş Adımı Hazır — Teklif Almaya Aç';
    }
    if (st == JobStatusValue.teamOfferWaiting) {
      return 'Uygun ekipler hazırlanıyor';
    }
    if (st == JobStatusValue.workplanWaitingCustomerApproval ||
        st == JobStatusValue.workplanRevisionRequested ||
        job.customerActionType == 'approve_first_workplan_jobs' ||
        job.customerActionType == 'approve_next_workplan_jobs') {
      return 'Keşif Raporunu ve İş Planını İncele';
    }
    if (st == JobStatusValue.implementationWorkplanActive) {
      return 'Sıradaki İş Adımını Gör';
    }
    if (st == JobStatusValue.discoveryRequestOpen) {
      return 'Keşif Operatörlerini Gör';
    }
    if (st == JobStatusValue.discoveryPaymentPending) {
      return 'Keşif Ödemesine Geç';
    }
    if (st == JobStatusValue.discoveryPaidAssigned ||
        st == JobStatusValue.discoveryScheduled) {
      return 'Keşif Operatörü Bekleniyor';
    }
    if (st == JobStatusValue.discoveryOperatorOnTheWay ||
        st == JobStatusValue.discoveryOperatorArrived) {
      return 'Keşif Operatörü Yolda';
    }
    if (st == JobStatusValue.discoveryInProgress) {
      return 'Keşif Yapılıyor';
    }
    if (st == JobStatusValue.paymentPending) {
      return 'Ödeme Yap';
    }
    if (st == JobStatusValue.offerReceived ||
        st == JobStatusValue.waitingOffers) {
      return 'Teklifleri Gör';
    }
    if (st == JobStatusValue.providerOnTheWay ||
        st == JobStatusValue.workStarted ||
        st == JobStatusValue.offerAccepted) {
      return 'Usta İş Başında';
    }
    return 'İş Detayına Git';
  }

  static bool showReportReadyCard(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    if (needsExecutionModelSelection(job)) return false;
    return st == JobStatusValue.workplanWaitingCustomerApproval ||
        st == JobStatusValue.workplanWaitingFirstJobApproval ||
        (job.discoveryReport != null &&
            job.customerActionRequired &&
            (job.customerActionType == 'approve_first_workplan_jobs' ||
                job.customerActionType == 'approve_next_workplan_jobs'));
  }

  static bool needsExecutionModelSelection(JobCard job) {
    // Already locked to team or step-by-step — never re-prompt.
    if (job.customerExecutionModel == 'team' ||
        job.executionOwnerType == 'team' ||
        job.executionModelStatus == 'selected' ||
        (job.teamProjectPackageId?.trim().isNotEmpty == true) ||
        (job.activeTeamPackageId?.trim().isNotEmpty == true)) {
      return false;
    }
    if (job.customerExecutionModel == 'step_by_step') return false;
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    return st == JobStatusValue.executionModelSelectionPending ||
        job.customerActionType == 'select_execution_model' ||
        job.executionModelStatus == 'waiting_customer_selection';
  }

  static String cancelButtonLabel(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    if (JobStatusValue.terminal.contains(st) ||
        st == JobStatusValue.projectCompleted ||
        st == JobStatusValue.completed) {
      return 'Şikayet Oluştur';
    }
    if (JobStatusValue.customerCancellable.contains(st) ||
        st == JobStatusValue.discoveryRequestOpen ||
        st == JobStatusValue.discoveryPaymentPending ||
        st == JobStatusValue.waitingOffers ||
        st == JobStatusValue.readyForOffers ||
        st == JobStatusValue.executionModelSelectionPending ||
        st == JobStatusValue.workplanWaitingFirstJobApproval ||
        st == JobStatusValue.teamOfferWaiting) {
      return 'Talebi İptal Et';
    }
    return 'İptal Talebi Oluştur';
  }

  static bool canCancel(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    return !JobStatusValue.terminal.contains(st) &&
        st != JobStatusValue.customerCancelRequested;
  }

  static const activeFlowBlockedMessage =
      'Devam eden bir işiniz var. Yeni iş açmadan önce mevcut işinizi '
      'tamamlamanız veya iptal etmeniz gerekir.';
}
