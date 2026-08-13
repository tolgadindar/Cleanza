import '../../models/job_card.dart';
import 'customer_job_lifecycle.dart';
import 'job_status_mapper.dart';
import 'workplan_child_ordering.dart';

/// Müşteri proje orkestrasyonu — Aktif İşim / Projem tek kaynak.
enum CustomerProjectActionType {
  selectExecutionModel,
  reviewDiscoveryReport,
  approveChildScope,
  publishForOffers,
  confirmParallelPublish,
  reviewChildOffers,
  reviewTeamOffers,
  teamProjectPayment,
  completePayment,
  waitProviderPrep,
  providerEnRoute,
  workInProgress,
  enterOtp,
  advanceToNext,
  waitDependency,
  projectComplete,
  none,
}

class ProjectOrchestrationSnapshot {
  const ProjectOrchestrationSnapshot({
    required this.parent,
    required this.children,
    required this.orderedChildren,
    required this.activeGroup,
    required this.activeChild,
    required this.nextChild,
    required this.blockedChildren,
    required this.completedChildCount,
    required this.totalRequiredChildCount,
    required this.progressPercent,
    required this.actionType,
    required this.actionTitle,
    required this.actionExplanation,
    required this.primaryButtonLabel,
    required this.nowLabel,
    required this.needToDoLabel,
    required this.nextStepLabel,
    required this.phaseLabel,
    required this.blockReason,
  });

  final JobCard parent;
  final List<JobCard> children;
  final List<JobCard> orderedChildren;
  final List<JobCard> activeGroup;
  final JobCard? activeChild;
  final JobCard? nextChild;
  final List<JobCard> blockedChildren;
  final int completedChildCount;
  final int totalRequiredChildCount;
  final int progressPercent;
  final CustomerProjectActionType actionType;
  final String actionTitle;
  final String actionExplanation;
  final String primaryButtonLabel;
  final String nowLabel;
  final String needToDoLabel;
  final String nextStepLabel;
  final String phaseLabel;
  final String? blockReason;

  bool get hasParallelChoice =>
      actionType == CustomerProjectActionType.confirmParallelPublish &&
      activeGroup.length > 1;

  List<String> get activeParallelGroupIds =>
      activeGroup.map((c) => c.id).toList();

  String? get activeChildJobId => activeChild?.id;
  String? get nextChildJobId => nextChild?.id;

  Map<String, Object?> toParentPatch() => {
    'activeChildJobId': activeChildJobId,
    'activeParallelGroupIds': activeParallelGroupIds,
    'nextChildJobId': nextChildJobId,
    'completedChildCount': completedChildCount,
    'totalRequiredChildCount': totalRequiredChildCount,
    'progressPercent': progressPercent,
    'customerActionRequired':
        actionType != CustomerProjectActionType.none &&
        actionType != CustomerProjectActionType.waitProviderPrep &&
        actionType != CustomerProjectActionType.providerEnRoute &&
        actionType != CustomerProjectActionType.workInProgress &&
        actionType != CustomerProjectActionType.waitDependency &&
        actionType != CustomerProjectActionType.projectComplete,
    'customerActionType': actionTypeWire(actionType),
  };

  static String actionTypeWire(CustomerProjectActionType t) {
    switch (t) {
      case CustomerProjectActionType.selectExecutionModel:
        return 'select_execution_model';
      case CustomerProjectActionType.reviewDiscoveryReport:
        return 'review_discovery_report';
      case CustomerProjectActionType.approveChildScope:
        return 'approve_child_scope';
      case CustomerProjectActionType.publishForOffers:
        return 'approve_first_workplan_jobs';
      case CustomerProjectActionType.confirmParallelPublish:
        return 'confirm_parallel_publish';
      case CustomerProjectActionType.reviewChildOffers:
        return 'review_child_offers';
      case CustomerProjectActionType.reviewTeamOffers:
        return 'review_team_offers';
      case CustomerProjectActionType.teamProjectPayment:
        return 'team_project_payment';
      case CustomerProjectActionType.completePayment:
        return 'complete_payment';
      case CustomerProjectActionType.enterOtp:
        return 'enter_otp';
      case CustomerProjectActionType.advanceToNext:
        return 'approve_next_workplan_jobs';
      case CustomerProjectActionType.waitDependency:
        return 'wait_dependency';
      case CustomerProjectActionType.projectComplete:
        return 'project_complete';
      case CustomerProjectActionType.waitProviderPrep:
        return 'wait_provider';
      case CustomerProjectActionType.providerEnRoute:
        return 'provider_en_route';
      case CustomerProjectActionType.workInProgress:
        return 'work_in_progress';
      case CustomerProjectActionType.none:
        return 'none';
    }
  }
}

class ProjectOrchestration {
  ProjectOrchestration._();

  static bool isCompletedChild(JobCard c) {
    final st = JobStatusMapper.normalize(c.firestoreStatus);
    return st == JobStatusValue.completed ||
        st == JobStatusValue.projectCompleted ||
        st == JobStatusValue.cancelled ||
        st == JobStatusValue.customerCancelled;
  }

  static bool isHotExecution(JobCard c) {
    final st = JobStatusMapper.normalize(c.firestoreStatus);
    return st == JobStatusValue.offerReceived ||
        st == JobStatusValue.paymentPending ||
        st == JobStatusValue.offerAccepted ||
        st == JobStatusValue.providerOnTheWay ||
        st == JobStatusValue.workStarted ||
        st == JobStatusValue.workCompleted ||
        st == JobStatusValue.otpPending ||
        c.offerStatus == JobOfferStatus.offersReceived ||
        (c.offerCount > 0 &&
            (st == JobStatusValue.readyForOffers ||
                st == JobStatusValue.waitingOffers ||
                st == JobStatusValue.offerWaiting));
  }

  static bool isPublishedWaiting(JobCard c) {
    final st = JobStatusMapper.normalize(c.firestoreStatus);
    return c.customerApprovedForPublishing &&
        c.visibleToNormalProviders &&
        (st == JobStatusValue.readyForOffers ||
            st == JobStatusValue.waitingOffers ||
            st == JobStatusValue.offerWaiting ||
            st == JobStatusValue.offerReceived);
  }

  static bool isScopeApprovalPending(JobCard c) {
    final st = JobStatusMapper.normalize(c.firestoreStatus);
    return st == JobStatusValue.draftWaitingCustomerApproval ||
        st == JobStatusValue.waitingCustomerPublishApproval ||
        st == JobStatusValue.catalogMappingRequired ||
        c.readyForCustomerApproval;
  }

  /// İlk bağımlılığı karşılanmış, tamamlanmamış iş / paralel grup.
  static List<JobCard> activeExecutionGroup(List<JobCard> children) {
    final ordered = WorkPlanChildOrdering.sorted(children);
    if (ordered.isEmpty) return const [];

    final eligibleHot = ordered
        .where(
          (c) =>
              !isCompletedChild(c) &&
              WorkPlanChildOrdering.depsSatisfied(c, ordered) &&
              isHotExecution(c),
        )
        .toList();
    if (eligibleHot.isNotEmpty) {
      return _groupAround(eligibleHot.first, ordered);
    }

    final published = ordered
        .where(
          (c) =>
              !isCompletedChild(c) &&
              WorkPlanChildOrdering.depsSatisfied(c, ordered) &&
              isPublishedWaiting(c),
        )
        .toList();
    if (published.isNotEmpty) {
      return _groupAround(published.first, ordered);
    }

    final approval = WorkPlanChildOrdering.firstEligibleGroup(ordered);
    if (approval.isNotEmpty) return approval;

    // Bağımlılık bekleyen ilk tamamlanmamış iş — Aktif İşim'de bekletme kartı.
    final firstIncomplete = ordered.where((c) => !isCompletedChild(c)).toList();
    if (firstIncomplete.isEmpty) return const [];
    final blocked = firstIncomplete.first;
    if (!WorkPlanChildOrdering.depsSatisfied(blocked, ordered)) {
      // Aktif olarak bağımlılık işlerini göster.
      final deps = blocked.dependencyJobIds ?? const [];
      final depJobs = ordered
          .where((c) => deps.contains(c.id) && !isCompletedChild(c))
          .toList();
      if (depJobs.isNotEmpty) return _groupAround(depJobs.first, ordered);
    }
    return [blocked];
  }

  static List<JobCard> _groupAround(JobCard seed, List<JobCard> ordered) {
    if (!seed.canStartInParallel) return [seed];
    final phase = seed.phaseIndex;
    final seq = seed.sequenceIndex;
    final peers = ordered.where((c) {
      if (isCompletedChild(c)) return false;
      if (!c.canStartInParallel) return false;
      if (phase != null && c.phaseIndex != phase) return false;
      if (seq != null && c.sequenceIndex != seq) return false;
      return WorkPlanChildOrdering.depsSatisfied(c, ordered);
    }).toList();
    if (peers.length > 1) return peers;
    return [seed];
  }

  static JobCard? nextEligibleChild(List<JobCard> children, {JobCard? after}) {
    final ordered = WorkPlanChildOrdering.sorted(children);
    final active = activeExecutionGroup(ordered);
    final activeIds = active.map((c) => c.id).toSet();
    for (final c in ordered) {
      if (isCompletedChild(c)) continue;
      if (activeIds.contains(c.id)) continue;
      if (after != null && identical(c, after)) continue;
      if (!WorkPlanChildOrdering.depsSatisfied(c, ordered)) continue;
      return c;
    }
    return null;
  }

  /// Premature offer: child has offers but dependencies incomplete.
  static bool isOfferDependencyBlocked(JobCard child, List<JobCard> all) {
    if (child.offerCount <= 0 &&
        child.offerStatus != JobOfferStatus.offersReceived) {
      return false;
    }
    return !WorkPlanChildOrdering.depsSatisfied(child, all);
  }

  static List<JobCard> blockedLaterChildren(List<JobCard> children) {
    final ordered = WorkPlanChildOrdering.sorted(children);
    final activeIds = activeExecutionGroup(ordered).map((c) => c.id).toSet();
    return ordered
        .where(
          (c) =>
              !isCompletedChild(c) &&
              !activeIds.contains(c.id) &&
              (!WorkPlanChildOrdering.depsSatisfied(c, ordered) ||
                  isOfferDependencyBlocked(c, ordered)),
        )
        .toList();
  }

  static ProjectOrchestrationSnapshot calculate({
    required JobCard parent,
    required List<JobCard> children,
    Map<String, dynamic>? discoveryReport,
  }) {
    final ordered = WorkPlanChildOrdering.sorted(children);
    final completed = ordered.where(isCompletedChild).length;
    final total = ordered.isEmpty ? 1 : ordered.length;
    final progress = ((completed / total) * 100).round().clamp(0, 100);

    if (CustomerJobLifecycle.isTerminal(parent.firestoreStatus)) {
      final cancelled = CustomerJobLifecycle.isCancelled(
        parent.firestoreStatus,
      );
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: const [],
        active: null,
        next: null,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.none,
        title: parent.title,
        explanation: cancelled
            ? 'Bu iş talebi iptal edildi.'
            : 'Bu iş tamamlandı.',
        button: 'İş Geçmişine Dön',
        now: JobStatusMapper.turkishLabel(parent.firestoreStatus, job: parent),
        need: cancelled ? 'Bu iş talebi iptal edildi.' : 'İşlem gerekmiyor',
        nextStep: '',
        phase: cancelled ? 'İptal' : 'Tamamlandı',
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (CustomerActiveFlowNeeds.needsExecutionModel(parent)) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: const [],
        active: null,
        next: ordered.isEmpty ? null : ordered.first,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.selectExecutionModel,
        title: 'Çalışma modeli',
        explanation:
            'Projenize nasıl devam edeceğinizi seçin: adım adım veya ekip.',
        button: 'Nasıl ilerleyeceğinizi seçin',
        now: 'Keşif tamamlandı',
        need: 'Çalışma modelini seçin',
        nextStep: 'İlk iş adımı onayına geçilecek',
        phase: 'Hazırlık',
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    // Team mode: same canonical children for progress; marketplace actions differ.
    if (parent.customerExecutionModel == 'team') {
      final teamSnap = _teamModeSnapshot(
        parent: parent,
        children: children,
        ordered: ordered,
        completed: completed,
        total: total,
        progress: progress,
        discoveryReport: discoveryReport,
      );
      if (teamSnap != null) return teamSnap;
    }

    final st = JobStatusMapper.normalize(parent.firestoreStatus);
    if (ordered.isEmpty &&
        (st == JobStatusValue.discoveryReportSubmitted ||
            st == JobStatusValue.workplanWaitingCustomerApproval ||
            parent.discoveryReport != null)) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: const [],
        active: null,
        next: null,
        completed: 0,
        total: 1,
        progress: 0,
        action: CustomerProjectActionType.reviewDiscoveryReport,
        title: 'Keşif raporu',
        explanation: 'Keşif raporunuz hazır. İş planını inceleyebilirsiniz.',
        button: 'Raporu İncele',
        now: 'Keşif raporu hazır',
        need: 'Raporu ve iş planını inceleyin',
        nextStep: 'İlk iş adımı açılacak',
        phase: 'Keşif',
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (ordered.isNotEmpty && ordered.every(isCompletedChild)) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: const [],
        active: null,
        next: null,
        completed: completed,
        total: total,
        progress: 100,
        action: CustomerProjectActionType.projectComplete,
        title: 'Proje tamamlandı',
        explanation: 'Tüm iş adımları tamamlandı.',
        button: 'Proje Özetini Gör',
        now: 'Proje tamamlandı',
        need: 'İşlem gerekmiyor',
        nextStep: '—',
        phase: 'Final',
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    final group = activeExecutionGroup(ordered);
    final active = group.isEmpty ? null : group.first;
    final next = nextEligibleChild(ordered, after: active);
    final blocked = blockedLaterChildren(ordered);

    if (active == null) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: null,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.none,
        title: parent.title,
        explanation: 'Şu an bekleyen bir işlem yok.',
        button: 'Projem’e Git',
        now: JobStatusMapper.turkishLabel(st, job: parent),
        need: 'Bekleyin',
        nextStep: next == null
            ? '—'
            : WorkPlanChildOrdering.displayName(
                next,
                discoveryReport: discoveryReport,
              ),
        phase: 'Proje',
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    final name = WorkPlanChildOrdering.displayName(
      active,
      discoveryReport: discoveryReport,
    );
    final phaseLabel =
        WorkPlanChildOrdering.phaseSequenceLabel(active) ?? 'Güncel aşama';
    final childSt = JobStatusMapper.normalize(active.firestoreStatus);

    if (!WorkPlanChildOrdering.depsSatisfied(active, ordered) &&
        !isHotExecution(active)) {
      final depLabel = WorkPlanChildOrdering.dependencyStatusLabel(
        active,
        ordered,
      );
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.waitDependency,
        title: name,
        explanation: depLabel,
        button: 'İş Detayını Gör',
        now: name,
        need: 'Önceki iş adımının tamamlanması bekleniyor',
        nextStep: next == null
            ? '—'
            : WorkPlanChildOrdering.displayName(
                next,
                discoveryReport: discoveryReport,
              ),
        phase: phaseLabel,
        blockReason: 'previous_dependency_incomplete',
        discoveryReport: discoveryReport,
      );
    }

    // Paralel onay bekleyen grup
    if (group.length > 1 &&
        group.every(
          (c) =>
              WorkPlanChildOrdering.isCandidateForApproval(c, all: ordered) &&
              !c.customerApprovedForPublishing,
        )) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.confirmParallelPublish,
        title: 'Bu Aşamada İki İş Birlikte İlerleyebilir',
        explanation:
            'Bu iki çalışma birbirine engel olmadan aynı dönemde yapılabilir.',
        button: 'İki İşi Birlikte Aç',
        now: phaseLabel,
        need: 'Paralel işleri birlikte veya tek tek açın',
        nextStep: 'Ustalardan teklif beklenir',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (isScopeApprovalPending(active) &&
        !active.customerApprovedForPublishing) {
      final needsScopeConfirm = active.scopeApprovedByCustomer != true;
      if (needsScopeConfirm &&
          (active.scope != null || active.scopeSummary != null)) {
        return _snap(
          parent: parent,
          children: children,
          ordered: ordered,
          activeGroup: group,
          active: active,
          next: next,
          completed: completed,
          total: total,
          progress: progress,
          action: CustomerProjectActionType.approveChildScope,
          title: name,
          explanation:
              'İş kapsamını inceleyerek bilgileri onaylayın veya düzeltme isteyin.',
          button: 'Bilgileri Onayla',
          now: name,
          need: 'İş kapsamını onaylayın',
          nextStep: 'Teklif almaya açılabilecek',
          phase: phaseLabel,
          blockReason: null,
          discoveryReport: discoveryReport,
        );
      }
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.publishForOffers,
        title: name,
        explanation:
            'Projenizin bu aşaması hazır. İş kapsamını inceleyerek ustalardan '
            'teklif almaya açabilirsiniz.',
        button: 'Teklif Almaya Aç',
        now: name,
        need: 'İşi teklif almaya açın',
        nextStep: 'Ustalardan teklif gelir',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (childSt == JobStatusValue.paymentPending) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.completePayment,
        title: name,
        explanation: 'Seçilen teklif için ödeme bekleniyor.',
        button: 'Ödemeyi Tamamla',
        now: name,
        need: 'Ödemeyi tamamlayın',
        nextStep: 'Usta işe hazırlanır',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (childSt == JobStatusValue.otpPending ||
        childSt == JobStatusValue.workCompleted) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.enterOtp,
        title: name,
        explanation: 'İş tamamlandı. Tamamlama kodunu girmeniz gerekiyor.',
        button: 'OTP Kodunu Gir',
        now: name,
        need: 'Tamamlama kodunu girin',
        nextStep: next == null ? 'Proje ilerlemesi güncellenir' : 'Sıradaki iş',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (childSt == JobStatusValue.providerOnTheWay) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.providerEnRoute,
        title: name,
        explanation: 'Ustanız yola çıktı.',
        button: 'İş Detayını Gör',
        now: name,
        need: 'Ustanızı bekleyin',
        nextStep: 'Usta çalışmaya başlar',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (childSt == JobStatusValue.workStarted) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.workInProgress,
        title: name,
        explanation: 'Usta çalışıyor.',
        button: 'İş Detayını Gör',
        now: name,
        need: 'İşin bitmesini bekleyin',
        nextStep: 'Tamamlama kodu',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (childSt == JobStatusValue.offerAccepted ||
        childSt == JobStatusValue.paymentReceived) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.waitProviderPrep,
        title: name,
        explanation: 'Ustanız işe hazırlanıyor.',
        button: 'İş Detayını Gör',
        now: name,
        need: 'Ustanın yola çıkmasını bekleyin',
        nextStep: 'Saha çalışması',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    final offerCount = active.offerCount;
    final hasOffers =
        offerCount > 0 ||
        active.offerStatus == JobOfferStatus.offersReceived ||
        childSt == JobStatusValue.offerReceived;
    if (hasOffers && WorkPlanChildOrdering.depsSatisfied(active, ordered)) {
      final n = offerCount > 0 ? offerCount : 1;
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.reviewChildOffers,
        title: name,
        explanation: n == 1
            ? 'Bu iş adımı için 1 teklif aldınız.'
            : 'Bu iş adımı için $n teklif aldınız.',
        button: 'Teklifleri İncele',
        now: name,
        need: 'Teklifleri inceleyin',
        nextStep: 'Ödeme ve usta ataması',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (isPublishedWaiting(active)) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.none,
        title: name,
        explanation: 'Ustalardan teklif bekleniyor.',
        button: 'İş Detayını Gör',
        now: name,
        need: 'Teklif gelmesini bekleyin',
        nextStep: 'Teklifleri inceleme',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (isCompletedChild(active) == false &&
        childSt == JobStatusValue.completed) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: group,
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.advanceToNext,
        title: name,
        explanation: 'Bu iş adımı tamamlandı.',
        button: 'Sıradaki İş Adımına Geç',
        now: name,
        need: 'Sıradaki adıma geçin',
        nextStep: next == null
            ? 'Proje kapanışı'
            : WorkPlanChildOrdering.displayName(
                next,
                discoveryReport: discoveryReport,
              ),
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    return _snap(
      parent: parent,
      children: children,
      ordered: ordered,
      activeGroup: group,
      active: active,
      next: next,
      completed: completed,
      total: total,
      progress: progress,
      action: CustomerProjectActionType.publishForOffers,
      title: name,
      explanation: JobStatusMapper.turkishLabel(childSt, job: active),
      button: 'İş Detayını Gör',
      now: name,
      need: JobStatusMapper.turkishLabel(childSt, job: active),
      nextStep: next == null
          ? '—'
          : WorkPlanChildOrdering.displayName(
              next,
              discoveryReport: discoveryReport,
            ),
      phase: phaseLabel,
      blockReason: null,
      discoveryReport: discoveryReport,
    );
  }

  /// Team execution uses the same children for progress; actions are team-specific.
  static ProjectOrchestrationSnapshot? _teamModeSnapshot({
    required JobCard parent,
    required List<JobCard> children,
    required List<JobCard> ordered,
    required int completed,
    required int total,
    required int progress,
    Map<String, dynamic>? discoveryReport,
  }) {
    final st = JobStatusMapper.normalize(parent.firestoreStatus);
    final raw = (parent.firestoreStatus ?? '').toLowerCase();
    final actionWire = parent.customerActionType ?? '';
    final active = ordered.where((c) => !isCompletedChild(c)).isEmpty
        ? null
        : ordered.firstWhere(
            (c) => !isCompletedChild(c),
            orElse: () => ordered.first,
          );
    final next = nextEligibleChild(ordered, after: active);
    final phaseLabel = active == null
        ? 'Ekip'
        : 'Aşama ${(active.phaseIndex ?? 0) + 1}';

    if (ordered.isNotEmpty && ordered.every(isCompletedChild)) {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: const [],
        active: null,
        next: null,
        completed: completed,
        total: total,
        progress: 100,
        action: CustomerProjectActionType.projectComplete,
        title: 'Proje tamamlandı',
        explanation: 'Tüm iş paketleri tamamlandı.',
        button: 'Proje Özetini Gör',
        now: 'Proje tamamlandı',
        need: 'İşlem gerekmiyor',
        nextStep: '—',
        phase: 'Final',
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (raw.contains('payment_pending') ||
        st == JobStatusValue.teamOfferAcceptedPaymentPending ||
        actionWire == 'team_project_payment') {
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: active == null ? const [] : [active],
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.teamProjectPayment,
        title: 'Proje ödemesi',
        explanation: 'Seçilen ekip teklifi için ödeme bekleniyor.',
        button: 'Proje Ödemesini Tamamla',
        now: parent.selectedTeamId != null
            ? 'Ekip seçildi'
            : 'Teklif kabul edildi',
        need: 'Ödemeyi tamamlayın',
        nextStep: 'Ekip görev dağılımını hazırlayacak',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    if (st == JobStatusValue.teamOfferWaiting ||
        raw == 'team_offer_waiting' ||
        raw == 'team_offers_received' ||
        actionWire == 'review_team_offers' ||
        parent.teamDelegationStatus == 'offers_received' ||
        (parent.teamProjectPackageId != null &&
            parent.teamProjectPackageId!.trim().isNotEmpty &&
            (raw.contains('team_offer') ||
                actionWire.isEmpty ||
                actionWire == 'review_team_offers'))) {
      final hasPackage = (parent.teamProjectPackageId ?? '').trim().isNotEmpty;
      final reviewing =
          actionWire == 'review_team_offers' ||
          raw == 'team_offers_received' ||
          parent.teamDelegationStatus == 'offers_received';
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: const [],
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.reviewTeamOffers,
        title: reviewing ? 'Ekip Teklifiniz Hazır' : 'Ekip teklifleri',
        explanation: reviewing
            ? 'Projenizi üstlenmek isteyen ekiplerin tekliflerini inceleyebilirsiniz.'
            : 'Uygun ekipler aynı iş paketleri için teklif verir. Tek ekiple ilerlersiniz.',
        button: 'Ekip Tekliflerini İncele',
        now: reviewing ? 'Ekip teklifi alındı' : 'Ekibe Devret seçildi',
        need: reviewing
            ? 'Ekip tekliflerini inceleyin'
            : (hasPackage
                  ? 'Ekip tekliflerini bekleyin'
                  : 'Ekip paketi hazırlanıyor'),
        nextStep: 'Ekip seçimi ve ödeme',
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    // Planning / in progress under team — still one primary customer action.
    if (raw.contains('planning') ||
        raw.contains('team_project') ||
        parent.selectedTeamProjectId != null) {
      final needOtp = ordered.any((c) {
        final cs = JobStatusMapper.normalize(c.firestoreStatus);
        return cs == JobStatusValue.otpPending;
      });
      if (needOtp) {
        return _snap(
          parent: parent,
          children: children,
          ordered: ordered,
          activeGroup: active == null ? const [] : [active],
          active: active,
          next: next,
          completed: completed,
          total: total,
          progress: progress,
          action: CustomerProjectActionType.enterOtp,
          title: 'Tamamlama onayı',
          explanation: 'Bu aşama için onay kodunuzu girin.',
          button: 'OTP Kodunu Gir',
          now: active == null
              ? 'Ekip çalışması'
              : WorkPlanChildOrdering.displayName(
                  active,
                  discoveryReport: discoveryReport,
                ),
          need: 'OTP girin',
          nextStep: next == null
              ? 'Final teslim'
              : WorkPlanChildOrdering.displayName(
                  next,
                  discoveryReport: discoveryReport,
                ),
          phase: phaseLabel,
          blockReason: null,
          discoveryReport: discoveryReport,
        );
      }
      return _snap(
        parent: parent,
        children: children,
        ordered: ordered,
        activeGroup: active == null ? const [] : [active],
        active: active,
        next: next,
        completed: completed,
        total: total,
        progress: progress,
        action: CustomerProjectActionType.workInProgress,
        title: active == null
            ? 'Ekip çalışması'
            : WorkPlanChildOrdering.displayName(
                active,
                discoveryReport: discoveryReport,
              ),
        explanation:
            'Ekibiniz kanonik iş paketlerini sırayla yürütüyor. Detaylar Projem’de.',
        button: 'Projem’i Aç',
        now: active == null
            ? 'Ekip planlıyor / çalışıyor'
            : WorkPlanChildOrdering.displayName(
                active,
                discoveryReport: discoveryReport,
              ),
        need: 'Şimdilik bekleyin veya Projem’den takip edin',
        nextStep: next == null
            ? 'Final teslim'
            : WorkPlanChildOrdering.displayName(
                next,
                discoveryReport: discoveryReport,
              ),
        phase: phaseLabel,
        blockReason: null,
        discoveryReport: discoveryReport,
      );
    }

    return null;
  }

  /// Basit Akış — tek satır neden ilerlemiyor.
  static String diagnoseBlockReason(ProjectOrchestrationSnapshot snap) {
    switch (snap.actionType) {
      case CustomerProjectActionType.selectExecutionModel:
        return 'Çalışma modeli seçimi bekleniyor.';
      case CustomerProjectActionType.reviewDiscoveryReport:
        return 'Keşif raporu incelemesi bekleniyor.';
      case CustomerProjectActionType.approveChildScope:
        return 'İlk iş kapsamı müşteri onayı bekliyor.';
      case CustomerProjectActionType.publishForOffers:
      case CustomerProjectActionType.confirmParallelPublish:
        return 'İlk iş teklif almaya açılmadı.';
      case CustomerProjectActionType.reviewChildOffers:
        return 'Gelen teklif müşteri incelemesi bekliyor.';
      case CustomerProjectActionType.reviewTeamOffers:
        return 'Ekip teklifi incelemesi bekleniyor.';
      case CustomerProjectActionType.teamProjectPayment:
        return 'Ekip proje ödemesi bekleniyor.';
      case CustomerProjectActionType.completePayment:
        return 'Ödeme bekleniyor.';
      case CustomerProjectActionType.waitProviderPrep:
      case CustomerProjectActionType.providerEnRoute:
      case CustomerProjectActionType.workInProgress:
        return 'Usta işi tamamlamadı.';
      case CustomerProjectActionType.enterOtp:
        return 'OTP bekleniyor.';
      case CustomerProjectActionType.waitDependency:
        return 'Önceki iş bağımlılığı tamamlanmadı.';
      case CustomerProjectActionType.advanceToNext:
        return 'Sonraki paralel işler müşteri onayı bekliyor.';
      case CustomerProjectActionType.projectComplete:
        return 'Proje tamamlandı.';
      case CustomerProjectActionType.none:
        final active = snap.activeChild;
        if (active != null &&
            active.offerCount == 0 &&
            ProjectOrchestration.isPublishedWaiting(active)) {
          return 'Henüz teklif gelmedi.';
        }
        return 'Henüz teklif gelmedi.';
    }
  }

  static ProjectOrchestrationSnapshot _snap({
    required JobCard parent,
    required List<JobCard> children,
    required List<JobCard> ordered,
    required List<JobCard> activeGroup,
    required JobCard? active,
    required JobCard? next,
    required int completed,
    required int total,
    required int progress,
    required CustomerProjectActionType action,
    required String title,
    required String explanation,
    required String button,
    required String now,
    required String need,
    required String nextStep,
    required String phase,
    required String? blockReason,
    Map<String, dynamic>? discoveryReport,
  }) {
    return ProjectOrchestrationSnapshot(
      parent: parent,
      children: children,
      orderedChildren: ordered,
      activeGroup: activeGroup,
      activeChild: active,
      nextChild: next,
      blockedChildren: blockedLaterChildren(ordered),
      completedChildCount: completed,
      totalRequiredChildCount: total,
      progressPercent: progress,
      actionType: action,
      actionTitle: title,
      actionExplanation: explanation,
      primaryButtonLabel: button,
      nowLabel: now,
      needToDoLabel: need,
      nextStepLabel: nextStep,
      phaseLabel: phase,
      blockReason: blockReason,
    );
  }
}

/// Küçük yardımcı — customer_active_flow ile döngüsel import yok.
class CustomerActiveFlowNeeds {
  static bool needsExecutionModel(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    return st == JobStatusValue.executionModelSelectionPending ||
        job.customerActionType == 'select_execution_model' ||
        job.executionModelStatus == 'waiting_customer_selection';
  }
}
