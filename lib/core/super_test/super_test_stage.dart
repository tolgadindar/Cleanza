import '../../models/job_card.dart';
import '../marketplace/job_status_mapper.dart';
import 'super_test_persona.dart';

/// Basit Akış Testi aşamaları (keşif sıralı proje).
enum SuperTestFlowStage {
  discoveryRequest,
  operatorRequest,
  operatorSelection,
  discoveryPayment,
  activeDiscovery,
  discoveryReport,
  executionModel,
  firstJobApproval,
  providerOffer,
  jobPayment,
  providerWork,
  otp,
  nextJob,
  projectClose,
}

extension SuperTestFlowStageX on SuperTestFlowStage {
  int get index => SuperTestFlowStage.values.indexOf(this);

  String get labelTr => switch (this) {
    SuperTestFlowStage.discoveryRequest => 'Keşif talebi',
    SuperTestFlowStage.operatorRequest => 'Operatör isteği',
    SuperTestFlowStage.operatorSelection => 'Operatör seçimi',
    SuperTestFlowStage.discoveryPayment => 'Keşif ödemesi',
    SuperTestFlowStage.activeDiscovery => 'Aktif keşif',
    SuperTestFlowStage.discoveryReport => 'Keşif raporu',
    SuperTestFlowStage.executionModel => 'Çalışma modeli seçimi',
    SuperTestFlowStage.firstJobApproval => 'İlk iş kartı onayı',
    SuperTestFlowStage.providerOffer => 'Usta teklifi',
    SuperTestFlowStage.jobPayment => 'İş ödemesi',
    SuperTestFlowStage.providerWork => 'Usta uygulaması',
    SuperTestFlowStage.otp => 'OTP',
    SuperTestFlowStage.nextJob => 'Sıradaki iş',
    SuperTestFlowStage.projectClose => 'Proje kapanışı',
  };

  SuperTestPersona get expectedPersona => switch (this) {
    SuperTestFlowStage.discoveryRequest => SuperTestPersona.customer,
    SuperTestFlowStage.operatorRequest => SuperTestPersona.discoveryOperator,
    SuperTestFlowStage.operatorSelection => SuperTestPersona.customer,
    SuperTestFlowStage.discoveryPayment => SuperTestPersona.customer,
    SuperTestFlowStage.activeDiscovery => SuperTestPersona.discoveryOperator,
    SuperTestFlowStage.discoveryReport => SuperTestPersona.discoveryOperator,
    SuperTestFlowStage.executionModel => SuperTestPersona.customer,
    SuperTestFlowStage.firstJobApproval => SuperTestPersona.customer,
    SuperTestFlowStage.providerOffer => SuperTestPersona.providerNormal,
    SuperTestFlowStage.jobPayment => SuperTestPersona.customer,
    SuperTestFlowStage.providerWork => SuperTestPersona.providerNormal,
    SuperTestFlowStage.otp => SuperTestPersona.providerNormal,
    SuperTestFlowStage.nextJob => SuperTestPersona.customer,
    SuperTestFlowStage.projectClose => SuperTestPersona.customer,
  };
}

enum SuperTestStageStatus { completed, active, waiting, error }

class SuperTestStageSnapshot {
  const SuperTestStageSnapshot({
    required this.stage,
    required this.status,
    this.detail,
    this.targetJobId,
  });

  final SuperTestFlowStage stage;
  final SuperTestStageStatus status;
  final String? detail;
  final String? targetJobId;

  String get statusLabelTr => switch (status) {
    SuperTestStageStatus.completed => 'Tamamlandı',
    SuperTestStageStatus.active => 'Aktif',
    SuperTestStageStatus.waiting => 'Bekliyor',
    SuperTestStageStatus.error => 'Hata',
  };
}

/// Parent + children + requests → aşama durumu.
class SuperTestStageResolver {
  SuperTestStageResolver._();

  static SuperTestFlowStage resolveActive({
    required JobCard? parent,
    required List<JobCard> children,
    required int operatorRequestCount,
  }) {
    if (parent == null) return SuperTestFlowStage.discoveryRequest;
    final st = JobStatusMapper.normalize(parent.firestoreStatus);

    if (st == JobStatusValue.projectCompleted ||
        st == JobStatusValue.completed) {
      return SuperTestFlowStage.projectClose;
    }

    final published = children
        .where(
          (c) =>
              c.customerApprovedForPublishing ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.readyForOffers ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.offerReceived ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.paymentPending ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.offerAccepted ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.workStarted ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.otpPending ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.completed,
        )
        .toList();

    if (published.isNotEmpty) {
      final activeChild = published.firstWhere(
        (c) =>
            JobStatusMapper.normalize(c.firestoreStatus) !=
            JobStatusValue.completed,
        orElse: () => published.last,
      );
      final cst = JobStatusMapper.normalize(activeChild.firestoreStatus);
      if (cst == JobStatusValue.otpPending) return SuperTestFlowStage.otp;
      if (cst == JobStatusValue.workStarted ||
          cst == JobStatusValue.providerOnTheWay ||
          cst == JobStatusValue.offerAccepted) {
        return SuperTestFlowStage.providerWork;
      }
      if (cst == JobStatusValue.paymentPending) {
        return SuperTestFlowStage.jobPayment;
      }
      if (cst == JobStatusValue.offerReceived) {
        return SuperTestFlowStage.providerOffer;
      }
      if (cst == JobStatusValue.readyForOffers ||
          cst == JobStatusValue.waitingOffers) {
        return SuperTestFlowStage.providerOffer;
      }
      if (cst == JobStatusValue.completed) {
        final waitingNext = children.any(
          (c) =>
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.waitingCustomerPublishApproval ||
              c.readyForCustomerApproval,
        );
        if (waitingNext) return SuperTestFlowStage.nextJob;
        if (children.every(
          (c) =>
              JobStatusMapper.normalize(c.firestoreStatus) ==
              JobStatusValue.completed,
        )) {
          return SuperTestFlowStage.projectClose;
        }
        return SuperTestFlowStage.nextJob;
      }
    }

    if (st == JobStatusValue.workplanWaitingFirstJobApproval ||
        st == JobStatusValue.workplanWaitingCustomerApproval ||
        children.any((c) => c.readyForCustomerApproval)) {
      return SuperTestFlowStage.firstJobApproval;
    }
    if (st == JobStatusValue.executionModelSelectionPending ||
        parent.customerActionType == 'select_execution_model' ||
        parent.executionModelStatus == 'waiting_customer_selection') {
      return SuperTestFlowStage.executionModel;
    }
    if (parent.discoveryReport != null ||
        st == JobStatusValue.discoveryReportSubmitted ||
        st == JobStatusValue.discoveryReportApproved) {
      if (st == JobStatusValue.executionModelSelectionPending) {
        return SuperTestFlowStage.executionModel;
      }
      if (children.isEmpty) return SuperTestFlowStage.discoveryReport;
      return SuperTestFlowStage.executionModel;
    }
    if (st == JobStatusValue.discoveryInProgress ||
        st == JobStatusValue.discoveryOperatorOnTheWay ||
        st == JobStatusValue.discoveryOperatorArrived ||
        st == JobStatusValue.discoveryScheduled ||
        st == JobStatusValue.discoveryPaidAssigned) {
      return SuperTestFlowStage.activeDiscovery;
    }
    if (st == JobStatusValue.discoveryPaymentPending) {
      return SuperTestFlowStage.discoveryPayment;
    }
    if (parent.selectedDiscoveryOperatorId != null &&
        parent.selectedDiscoveryOperatorId!.trim().isNotEmpty) {
      return SuperTestFlowStage.discoveryPayment;
    }
    if (operatorRequestCount > 0) {
      return SuperTestFlowStage.operatorSelection;
    }
    if (st == JobStatusValue.discoveryRequestOpen) {
      return SuperTestFlowStage.operatorRequest;
    }
    return SuperTestFlowStage.discoveryRequest;
  }

  static List<SuperTestStageSnapshot> buildTimeline({
    required JobCard? parent,
    required List<JobCard> children,
    required int operatorRequestCount,
    bool hasError = false,
    String? errorDetail,
  }) {
    final active = resolveActive(
      parent: parent,
      children: children,
      operatorRequestCount: operatorRequestCount,
    );
    final activeIdx = active.index;
    String? targetFor(SuperTestFlowStage s) {
      switch (s) {
        case SuperTestFlowStage.providerOffer:
        case SuperTestFlowStage.jobPayment:
        case SuperTestFlowStage.providerWork:
        case SuperTestFlowStage.otp:
          for (final c in children) {
            final st = JobStatusMapper.normalize(c.firestoreStatus);
            if (st == JobStatusValue.completed) continue;
            if (c.customerApprovedForPublishing || c.visibleToNormalProviders) {
              return c.id;
            }
          }
          return children.isNotEmpty ? children.first.id : parent?.id;
        case SuperTestFlowStage.nextJob:
          for (final c in children) {
            if (c.readyForCustomerApproval) return c.id;
          }
          return parent?.id;
        default:
          return parent?.id;
      }
    }

    return SuperTestFlowStage.values.map((stage) {
      final idx = stage.index;
      SuperTestStageStatus status;
      if (hasError && stage == active) {
        status = SuperTestStageStatus.error;
      } else if (idx < activeIdx) {
        status = SuperTestStageStatus.completed;
      } else if (idx == activeIdx) {
        status = SuperTestStageStatus.active;
      } else {
        status = SuperTestStageStatus.waiting;
      }
      return SuperTestStageSnapshot(
        stage: stage,
        status: status,
        detail: status == SuperTestStageStatus.error ? errorDetail : null,
        targetJobId: targetFor(stage),
      );
    }).toList();
  }
}
