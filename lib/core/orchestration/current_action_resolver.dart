import '../execution/current_step.dart';
import '../execution/current_step_resolver.dart';
import '../marketplace/job_status_mapper.dart';
import '../marketplace/project_orchestration.dart';
import '../../models/job_card.dart';
import 'canonical_action_registry.dart';
import 'current_action_result.dart';
import 'regulated_current_action.dart';

/// Facts required to resolve one current primary directive (backend truth).
///
/// Do not pass UI button history, route history, or assumed previous screens.
class CurrentActionResolveContext {
  const CurrentActionResolveContext({
    required this.actorKey,
    required this.workspace,
    this.authenticatedUid,
    this.subjectType = 'none',
    this.subjectId,
    this.canonicalStateKey,
    this.isAuthenticated = true,
    this.isTestAccount = false,
    this.isSuperTestAccount = false,
    this.isTestData = false,
    this.testRunId,
    this.activeSuperTestRunId,
    this.legalSatisfied = true,
    this.paymentCompleted = false,
    this.assignmentActive = false,
    this.addressAccess = AddressAccessClassification.none,
    this.hasBeforeEvidence = false,
    this.hasAfterEvidence = false,
    this.reviewPending = false,
    this.correctionPending = false,
    this.otpEligible = false,
    this.subjectMissing = false,
    this.conflictDetected = false,
    this.wrongActor = false,
    this.wrongWorkspace = false,
    this.wrongOrganization = false,
    this.unassignedMember = false,
    this.job,
    this.orchestration,
    this.fieldStep,
    this.assignmentFacts,
    this.fieldRole,
    this.progressPercent,
    this.serverRevision,
    this.updatedAt,
    this.currentProjectId,
    this.currentPhaseId,
    this.currentWorkPackageId,
  });

  final String? authenticatedUid;
  final String actorKey;
  final String workspace;
  final String subjectType;
  final String? subjectId;
  final String? canonicalStateKey;
  final bool isAuthenticated;
  final bool isTestAccount;
  final bool isSuperTestAccount;
  final bool isTestData;
  final String? testRunId;
  final String? activeSuperTestRunId;
  final bool legalSatisfied;
  final bool paymentCompleted;
  final bool assignmentActive;
  final AddressAccessClassification addressAccess;
  final bool hasBeforeEvidence;
  final bool hasAfterEvidence;
  final bool reviewPending;
  final bool correctionPending;
  final bool otpEligible;
  final bool subjectMissing;
  final bool conflictDetected;
  final bool wrongActor;
  final bool wrongWorkspace;
  final bool wrongOrganization;
  final bool unassignedMember;
  final JobCard? job;
  final ProjectOrchestrationSnapshot? orchestration;
  final CurrentStepSnapshot? fieldStep;
  final AssignmentStepFacts? assignmentFacts;
  final CurrentStepActorRole? fieldRole;
  final double? progressPercent;
  final String? serverRevision;
  final DateTime? updatedAt;
  final String? currentProjectId;
  final String? currentPhaseId;
  final String? currentWorkPackageId;
}

/// Single canonical Current Action Resolver (Phase 03).
///
/// Resolution order: auth → test class → persona → workspace → subject →
/// authorization → prerequisites → exact primary directive.
///
/// UI display never grants permission — Cloud Functions / rules revalidate.
class CurrentActionResolver {
  CurrentActionResolver._();

  static const _safeConflict =
      'İşlem verilerinde bir tutarsızlık bulundu. Hiçbir işlem yapılmadı.';
  static const _safeUnauthorized = 'Bu işlem için yetkiniz bulunmuyor.';
  static const _safeInactive = 'İlgili iş artık aktif değil.';
  static const _safeUnknown =
      'İşlem durumu güncellendi. Lütfen tekrar kontrol edin.';

  /// Primary entry — never returns null for a resolved context.
  static CurrentActionResult resolve(CurrentActionResolveContext ctx) {
    if (!ctx.isAuthenticated) {
      return _blocked(
        ctx,
        actionKey: CurrentActionKeys.blockedUnauthorized,
        stateKey: 'unauthenticated',
        message: 'Oturum açmanız gerekiyor.',
        reasonKey: 'unauthenticated',
      );
    }

    if (ctx.wrongActor ||
        ctx.wrongWorkspace ||
        ctx.wrongOrganization ||
        ctx.unassignedMember) {
      return _blocked(
        ctx,
        actionKey: CurrentActionKeys.blockedUnauthorized,
        stateKey: ctx.canonicalStateKey ?? 'unauthorized',
        message: _safeUnauthorized,
        reasonKey: ctx.wrongOrganization
            ? 'wrong_organization'
            : ctx.unassignedMember
            ? 'unassigned_member'
            : ctx.wrongWorkspace
            ? 'wrong_workspace'
            : 'wrong_actor',
      );
    }

    if (ctx.conflictDetected) {
      return _blocked(
        ctx,
        actionKey: CurrentActionKeys.blockedConflict,
        stateKey: 'conflict',
        message: _safeConflict,
        reasonKey: 'conflicting_active_pointers',
      );
    }

    if (ctx.subjectMissing) {
      return _directive(
        ctx,
        actionKey: CurrentActionKeys.cleanWorkspace,
        stateKey: 'subject_missing',
        label: 'Temiz çalışma alanı',
        description:
            'İlgili kayıt artık aktif değil. Yeni bir talep oluşturabilirsiniz.',
        executable: false,
        blockingReasonKey: 'subject_inactive',
        safeBlocking: _safeInactive,
        subjectType: 'workspace',
      );
    }

    // Phase 09 — regulated pest / periodic primary action (single CTA).
    if (ctx.job != null) {
      final jobMap = <String, dynamic>{
        'jobId': ctx.job!.id,
        'id': ctx.job!.id,
        'category':
            ctx.job!.categoryId ?? ctx.job!.serviceId ?? ctx.job!.category,
        'serviceId': ctx.job!.serviceId,
        'status': ctx.job!.firestoreStatus,
        'paymentStatus': ctx.job!.paymentStatus.name,
        'acceptedProviderId': ctx.job!.acceptedProviderId,
        'providerId': ctx.job!.providerId,
        'acceptedOfferId': ctx.job!.acceptedOfferId,
        'kind': ctx.job!.toMap()['kind'],
        'maintenancePlanId': ctx.job!.toMap()['maintenancePlanId'],
        'maintenanceOccurrenceId': ctx.job!.toMap()['maintenanceOccurrenceId'],
        'workflowStatus': ctx.job!.toMap()['workflowStatus'],
        'requestType': ctx.job!.toMap()['requestType'],
      };
      final isProviderWorkspace =
          ctx.workspace == 'provider' ||
          ctx.actorKey.contains('provider') ||
          ctx.actorKey.contains('pest') ||
          ctx.actorKey.contains('periodic');
      final regulated = isProviderWorkspace
          ? RegulatedCurrentAction.forProvider(
              actorKey: ctx.actorKey,
              job: jobMap,
              workspace: ctx.workspace,
            )
          : RegulatedCurrentAction.forCustomer(
              actorKey: ctx.actorKey,
              job: jobMap,
              workspace: ctx.workspace,
            );
      if (regulated != null) return regulated;
    }

    if (ctx.orchestration != null) {
      return fromOrchestration(ctx.orchestration!, base: ctx);
    }

    if (ctx.fieldStep != null) {
      return fromFieldStep(ctx.fieldStep!, base: ctx);
    }

    if (ctx.assignmentFacts != null && ctx.fieldRole != null) {
      final step = CurrentStepResolver.resolveAssignment(
        facts: ctx.assignmentFacts!,
        role: ctx.fieldRole!,
        viewerUid: ctx.authenticatedUid,
      );
      return fromFieldStep(step, base: ctx);
    }

    if (ctx.job != null) {
      return fromJob(ctx.job!, base: ctx);
    }

    if ((ctx.subjectType == 'none' || ctx.subjectType == 'workspace') &&
        (ctx.subjectId == null || ctx.subjectId!.isEmpty)) {
      return cleanWorkspace(base: ctx);
    }

    final state = (ctx.canonicalStateKey ?? '').trim();
    if (state.isEmpty) {
      return _blocked(
        ctx,
        actionKey: CurrentActionKeys.blockedUnknown,
        stateKey: 'unknown',
        message: _safeUnknown,
        reasonKey: 'unknown_state',
      );
    }

    return fromCanonicalState(state, base: ctx);
  }

  static CurrentActionResult cleanWorkspace({
    CurrentActionResolveContext? base,
    String actorKey = 'supertest:customer',
    String workspace = 'customer',
  }) {
    final ctx =
        base ??
        CurrentActionResolveContext(actorKey: actorKey, workspace: workspace);
    final isCustomer =
        workspace == 'customer' ||
        actorKey.contains('customer') ||
        actorKey.contains('requester');
    if (isCustomer) {
      return _directive(
        ctx,
        actionKey: CurrentActionKeys.createRequest,
        stateKey: 'clean_workspace',
        label: 'Yeni iş talebi oluştur',
        description:
            'Şu an devam eden bir işiniz yok. Ana Sayfa’dan kategori seçerek başlayın.',
        executable: true,
        routeTarget: 'home_categories',
        subjectType: 'workspace',
        secondary: const [
          CurrentActionKeys.secondaryHelp,
          CurrentActionKeys.secondaryHistory,
        ],
      );
    }
    return _directive(
      ctx,
      actionKey: CurrentActionKeys.waitForAssignment,
      stateKey: 'clean_workspace',
      label: 'Atama bekleniyor',
      description: 'Size atanmış aktif bir görev bulunmuyor.',
      executable: false,
      subjectType: 'workspace',
    );
  }

  /// Map [ProjectOrchestrationSnapshot] → one directive (customer project).
  static CurrentActionResult fromOrchestration(
    ProjectOrchestrationSnapshot orch, {
    CurrentActionResolveContext? base,
  }) {
    final ctx =
        base ??
        CurrentActionResolveContext(
          actorKey: 'supertest:customer',
          workspace: 'customer',
          subjectType: 'project',
          subjectId: orch.parent.id,
          job: orch.parent,
          progressPercent: orch.progressPercent.toDouble(),
        );

    if (!ctx.legalSatisfied) {
      return _reviewContracts(
        ctx,
        nextBusinessKey: _orchActionKey(orch.actionType),
      );
    }

    final mapped = _mapOrchAction(orch.actionType);
    final executable =
        mapped.executable &&
        orch.actionType != CustomerProjectActionType.none &&
        orch.actionType != CustomerProjectActionType.waitProviderPrep &&
        orch.actionType != CustomerProjectActionType.providerEnRoute &&
        orch.actionType != CustomerProjectActionType.workInProgress &&
        orch.actionType != CustomerProjectActionType.waitDependency &&
        orch.actionType != CustomerProjectActionType.projectComplete;

    return _directive(
      ctx,
      actionKey: mapped.actionKey,
      stateKey: ProjectOrchestrationSnapshot.actionTypeWire(orch.actionType),
      label: orch.primaryButtonLabel.isNotEmpty
          ? orch.primaryButtonLabel
          : mapped.labelTr,
      description: orch.actionExplanation.isNotEmpty
          ? orch.actionExplanation
          : orch.needToDoLabel,
      executable: executable,
      routeTarget: mapped.route,
      progress: orch.progressPercent.toDouble(),
      nextState: mapped.nextState,
      payment:
          orch.actionType == CustomerProjectActionType.completePayment ||
              orch.actionType == CustomerProjectActionType.teamProjectPayment
          ? PrerequisiteStatus.missing
          : PrerequisiteStatus.unknown,
      otpEligible: orch.actionType == CustomerProjectActionType.enterOtp,
      subjectType: 'project',
      subjectId: orch.parent.id,
      projectId: orch.parent.id,
      workPackageId: orch.activeChild?.id,
      safeBlocking: orch.blockReason,
      blockingReasonKey: orch.blockReason != null
          ? 'orchestration_block'
          : null,
      secondary: _utilitiesForAddress(ctx.addressAccess),
    );
  }

  /// Map [CurrentStepSnapshot] → one directive (field execution).
  static CurrentActionResult fromFieldStep(
    CurrentStepSnapshot step, {
    CurrentActionResolveContext? base,
  }) {
    final ctx =
        base ??
        CurrentActionResolveContext(
          actorKey: 'supertest:team_member',
          workspace: 'team',
          subjectType: 'assignment',
          subjectId: step.activeAssignmentId,
        );

    if (!ctx.legalSatisfied && step.hasPrimaryAction) {
      return _reviewContracts(
        ctx,
        nextBusinessKey: _fieldActionToCanonical(step.primaryActionKey),
      );
    }

    final actionKey = step.hasPrimaryAction
        ? _fieldActionToCanonical(step.primaryActionKey)
        : _waitingKeyForStep(step.currentStepKey);

    final label = step.hasPrimaryAction
        ? step.primaryActionLabel
        : (step.waitingReason?.isNotEmpty == true
              ? step.currentStepLabel
              : step.currentStepLabel);

    final description = step.hasPrimaryAction
        ? step.currentStatusDescription
        : (step.waitingReason ?? step.currentStatusDescription);

    return _directive(
      ctx,
      actionKey: actionKey,
      stateKey: step.currentStepKey,
      label: label.isNotEmpty ? label : _registryLabel(actionKey),
      description: description,
      executable: step.hasPrimaryAction,
      projectId: step.activeProjectId,
      phaseId: step.activePhaseId,
      workPackageId: step.activeWorkPackageId,
      subjectType: 'assignment',
      subjectId: step.activeAssignmentId,
      nextState: step.nextStepKeyInternal,
      addressAccess: ctx.addressAccess,
      secondary: _utilitiesForAddress(ctx.addressAccess),
      otpEligible:
          step.primaryActionKey == CurrentStepActionKey.customerOtp ||
          step.primaryActionKey == CurrentStepActionKey.customerFinal,
      evidence: step.currentStepKey == CurrentStepKey.beforeEvidence
          ? PrerequisiteStatus.missing
          : step.currentStepKey == CurrentStepKey.afterEvidence
          ? PrerequisiteStatus.missing
          : PrerequisiteStatus.unknown,
      review: step.currentStepKey == CurrentStepKey.leaderReview
          ? PrerequisiteStatus.missing
          : PrerequisiteStatus.unknown,
      assignment: PrerequisiteStatus.satisfied,
      payment: PrerequisiteStatus.satisfied,
    );
  }

  /// Resolve from a [JobCard] status for customer / provider / operator.
  static CurrentActionResult fromJob(
    JobCard job, {
    required CurrentActionResolveContext base,
  }) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    final ctx = CurrentActionResolveContext(
      authenticatedUid: base.authenticatedUid,
      actorKey: base.actorKey,
      workspace: base.workspace,
      subjectType: base.subjectType == 'none' ? 'job' : base.subjectType,
      subjectId: job.id,
      canonicalStateKey: st,
      isAuthenticated: base.isAuthenticated,
      isTestAccount: base.isTestAccount,
      isSuperTestAccount: base.isSuperTestAccount,
      isTestData: job.isTestData == true || base.isTestData,
      testRunId: job.testRunId ?? base.testRunId,
      activeSuperTestRunId: base.activeSuperTestRunId,
      legalSatisfied: base.legalSatisfied,
      paymentCompleted: base.paymentCompleted,
      assignmentActive: base.assignmentActive,
      addressAccess: base.addressAccess != AddressAccessClassification.none
          ? base.addressAccess
          : _addressFromJob(job, base),
      hasBeforeEvidence: base.hasBeforeEvidence,
      hasAfterEvidence: base.hasAfterEvidence,
      reviewPending: base.reviewPending,
      correctionPending: base.correctionPending,
      otpEligible: base.otpEligible,
      subjectMissing: false,
      conflictDetected: base.conflictDetected,
      wrongActor: base.wrongActor,
      wrongWorkspace: base.wrongWorkspace,
      wrongOrganization: base.wrongOrganization,
      unassignedMember: base.unassignedMember,
      job: job,
      progressPercent: base.progressPercent,
      serverRevision: base.serverRevision,
      updatedAt: base.updatedAt,
      currentProjectId: job.id,
    );

    if (JobStatusValue.terminal.contains(st) ||
        st == JobStatusValue.projectCompleted ||
        st == JobStatusValue.completed) {
      return _directive(
        ctx,
        actionKey: CurrentActionKeys.viewCompletedSummary,
        stateKey: st,
        label: 'İş Geçmişini Gör',
        description: 'Bu iş tamamlandı.',
        executable: true,
        routeTarget: 'job_summary',
        subjectType: 'job',
        subjectId: job.id,
        projectId: job.id,
        secondary: const [
          CurrentActionKeys.secondaryDetail,
          CurrentActionKeys.secondaryHistory,
        ],
      );
    }

    if (!ctx.legalSatisfied) {
      return _reviewContracts(
        ctx,
        nextBusinessKey: _customerActionForStatus(st),
      );
    }

    // Persona-specific branches
    if (_isProviderActor(ctx.actorKey) || ctx.workspace == 'provider') {
      return _providerFromStatus(st, ctx, job);
    }
    if (_isOperatorActor(ctx.actorKey) || ctx.workspace == 'discovery') {
      return _operatorFromStatus(st, ctx, job);
    }
    if (_isTeamLeader(ctx.actorKey) || ctx.workspace == 'team_leader') {
      return _teamLeaderFromStatus(st, ctx, job);
    }
    if (_isTeamMember(ctx.actorKey) || ctx.workspace == 'team_member') {
      if (!ctx.assignmentActive && !ctx.unassignedMember) {
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForAssignment,
          stateKey: st,
          label: 'Atama bekleniyor',
          description: 'Ekip lideri size paket atayana kadar bekleyin.',
        );
      }
    }

    return _customerFromStatus(st, ctx, job);
  }

  static CurrentActionResult fromCanonicalState(
    String state, {
    required CurrentActionResolveContext base,
  }) {
    return _customerFromStatus(state, base, base.job);
  }

  // --- Persona helpers -----------------------------------------------------

  static CurrentActionResult _customerFromStatus(
    String st,
    CurrentActionResolveContext ctx,
    JobCard? job,
  ) {
    if (job != null && _needsExecutionModel(job)) {
      return _exec(
        ctx,
        'select_execution_model',
        st,
        'Nasıl ilerleyeceğinizi seçin',
        'Çalışma modelini seçin.',
        route: 'execution_model',
      );
    }

    final fixedPriceOrder = job?.isFixedPriceOrder ?? false;
    switch (st) {
      case JobStatusValue.discoveryRequired:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForOffers,
          stateKey: st,
          label: 'Bekleyin',
          description:
              'Keşif operatörlerinin kabul isteği göndermesini bekleyin.',
        );
      case JobStatusValue.discoveryRequestOpen:
        return _exec(
          ctx,
          'discovery_review_report',
          st,
          'Keşif Operatörlerini Gör',
          'Gelen operatör isteklerini inceleyin.',
          route: 'discovery_operators',
          executableOverride: true,
        );
      case JobStatusValue.discoveryPaymentPending:
        return _exec(
          ctx,
          CurrentActionKeys.discoveryPay,
          st,
          'Keşif Ödemesine Geç',
          'Keşif ücretini ödeyerek operatör atamasını başlatın.',
          route: 'discovery_payment',
          payment: PrerequisiteStatus.missing,
        );
      case JobStatusValue.discoveryPaidAssigned:
      case JobStatusValue.discoveryScheduled:
      case JobStatusValue.discoveryOperatorOnTheWay:
      case JobStatusValue.discoveryOperatorArrived:
      case JobStatusValue.discoveryInProgress:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForProvider,
          stateKey: st,
          label: 'Keşif operatörü bekleniyor',
          description: 'Operatör saha keşfini tamamlayana kadar bekleyin.',
        );
      case JobStatusValue.discoveryReportSubmitted:
      case JobStatusValue.workplanWaitingCustomerApproval:
      case JobStatusValue.workplanRevisionRequested:
        return _exec(
          ctx,
          'discovery_review_report',
          st,
          'Keşif Raporunu ve İş Planını İncele',
          'Raporu inceleyip onaylayın.',
          route: 'workplan_review',
        );
      case JobStatusValue.workplanWaitingFirstJobApproval:
        return _exec(
          ctx,
          'publish_for_offers',
          st,
          'İlk İş Adımı Hazır — Teklif Almaya Aç',
          'İlk paketi tekliflere açın.',
          route: 'publish_offers',
        );
      case JobStatusValue.teamOfferWaiting:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForOffers,
          stateKey: st,
          label: 'Ekip teklifi bekleniyor',
          description: 'Uygun ekipler hazırlanıyor.',
        );
      case JobStatusValue.waitingOffers:
      case JobStatusValue.readyForOffers:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForOffers,
          stateKey: st,
          label: fixedPriceOrder
              ? 'Ustanızın onayı bekleniyor'
              : 'Teklif bekleniyor',
          description: fixedPriceOrder
              ? 'Usta en geç 24 saat içinde yanıt verir. Henüz ödeme alınmadı.'
              : 'Sağlayıcılardan teklif bekleniyor.',
        );
      case JobStatusValue.offerReceived:
        return _exec(
          ctx,
          CurrentActionKeys.reviewOffers,
          st,
          fixedPriceOrder ? 'İncele ve Öde' : 'Teklifleri Gör',
          fixedPriceOrder
              ? 'Ustanız siparişi onayladı. Ödemeniz bekleniyor.'
              : 'Gelen teklifleri inceleyip birini kabul edin.',
          route: 'review_offers',
        );
      case JobStatusValue.paymentPending:
      case JobStatusValue.teamOfferAcceptedPaymentPending:
        return _exec(
          ctx,
          CurrentActionKeys.completePayment,
          st,
          'Ödeme Yap',
          'Ödemeyi açıkça onaylayarak ilerleyin.',
          route: 'payment',
          payment: PrerequisiteStatus.missing,
        );
      case JobStatusValue.offerAccepted:
      case JobStatusValue.paymentReceived:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForProvider,
          stateKey: st,
          label: 'Ustanın yola çıkması bekleniyor',
          description: 'Atanan usta yola çıkana kadar bekleyin.',
        );
      case JobStatusValue.providerOnTheWay:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForProvider,
          stateKey: st,
          label: 'Usta yolda',
          description: 'Usta adrese doğru yola çıktı.',
        );
      case JobStatusValue.providerArrived:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForProvider,
          stateKey: st,
          label: 'Usta adreste',
          description: 'Usta adrese ulaştı; işe başlaması bekleniyor.',
        );
      case JobStatusValue.workStarted:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForProvider,
          stateKey: st,
          label: 'İş devam ediyor',
          description: 'Usta işi yürütüyor.',
        );
      case JobStatusValue.workCompleted:
        return _exec(
          ctx,
          CurrentActionKeys.approveQuality,
          st,
          'Kaliteyi onayla',
          'Kanıtları inceleyip onaylayın veya düzeltme isteyin.',
          route: 'customer_quality_review',
        );
      case JobStatusValue.correctionResubmitted:
        return _exec(
          ctx,
          CurrentActionKeys.approveQuality,
          st,
          'Düzeltmeyi incele',
          'Gönderilen düzeltmeyi onaylayın veya yeniden düzeltme isteyin.',
          route: 'customer_quality_review',
        );
      case JobStatusValue.correctionRequired:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForCorrection,
          stateKey: st,
          label: 'Düzeltme bekleniyor',
          description: 'Usta düzeltme kanıtını gönderene kadar bekleyin.',
        );
      case JobStatusValue.otpPending:
        // Usta girer, müşteri bekler (owner kararı 2026-10-07) — bu zaten
        // job_action_policy.dart'ın `isAwaitingProviderOtp` / `visibleActions`
        // davranışıydı ("Provider drives OTP; customer waits"); bu dal eskiden
        // ona ters, müşteriye kendi "OTP ile onayla" eylemini veriyordu —
        // ikisi çelişiyordu. confirmJobOtp (backend) zaten usta+müşteri
        // ikisini de kabul ediyor, değişiklik gerekmedi.
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForProvider,
          stateKey: st,
          label: 'Kodu ustanıza söyleyin',
          description:
              'Telefonunuza SMS ile gelen 6 haneli kodu ustanıza söyleyin; '
              'usta girince iş kapanır.',
        );
      case JobStatusValue.executionModelSelectionPending:
        return _exec(
          ctx,
          'select_execution_model',
          st,
          'Nasıl ilerleyeceğinizi seçin',
          'Çalışma modelini seçin.',
          route: 'execution_model',
        );
      default:
        return _exec(
          ctx,
          CurrentActionKeys.secondaryDetail,
          st.isEmpty ? 'unknown' : st,
          'İş Detayına Git',
          'İş durumunu inceleyin.',
          route: 'job_detail',
          executableOverride: true,
        );
    }
  }

  static CurrentActionResult _providerFromStatus(
    String st,
    CurrentActionResolveContext ctx,
    JobCard job,
  ) {
    // Only one current field step — never show future CTAs.
    switch (st) {
      case JobStatusValue.waitingOffers:
      case JobStatusValue.readyForOffers:
      case JobStatusValue.offerReceived:
        return _exec(
          ctx,
          CurrentActionKeys.offerSubmit,
          st,
          'Teklif gönder',
          'Bu iş için teklifinizi gönderin.',
          route: 'provider_offer',
        );
      case JobStatusValue.paymentPending:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForPayment,
          stateKey: st,
          label: 'Ödeme bekleniyor',
          description: 'Müşteri ödemesini tamamlayana kadar bekleyin.',
        );
      case JobStatusValue.offerAccepted:
      case JobStatusValue.paymentReceived:
        if (!ctx.assignmentActive &&
            job.acceptedProviderId != null &&
            ctx.authenticatedUid != null &&
            job.acceptedProviderId != ctx.authenticatedUid) {
          return _blocked(
            ctx,
            actionKey: CurrentActionKeys.blockedUnauthorized,
            stateKey: st,
            message: _safeUnauthorized,
            reasonKey: 'wrong_actor',
          );
        }
        return _exec(
          ctx,
          CurrentActionKeys.travelToJob,
          st,
          'Yola Çık',
          'İşe gitmek için yola çıkın.',
          route: 'provider_en_route',
          addressAccess: AddressAccessClassification.fullAuthorized,
        );
      case JobStatusValue.providerOnTheWay:
        return _exec(
          ctx,
          CurrentActionKeys.arriveAtJob,
          st,
          'Ulaştım',
          'Adrese vardığınızı bildirin.',
          route: 'provider_arrive',
          addressAccess: AddressAccessClassification.fullAuthorized,
        );
      case JobStatusValue.providerArrived:
        return _exec(
          ctx,
          CurrentActionKeys.startWork,
          st,
          'Başladım',
          'İşe başladığınızı bildirin.',
          route: 'provider_start',
          addressAccess: AddressAccessClassification.fullAuthorized,
        );
      case JobStatusValue.workStarted:
        if (!ctx.hasAfterEvidence && ctx.hasBeforeEvidence) {
          return _exec(
            ctx,
            CurrentActionKeys.uploadAfterEvidence,
            st,
            'Son kanıt yükle',
            'Bitiriş kanıtını yükleyin.',
            route: 'evidence_after',
          );
        }
        if (!ctx.hasBeforeEvidence) {
          return _exec(
            ctx,
            CurrentActionKeys.uploadBeforeEvidence,
            st,
            'Ön kanıt yükle',
            'Başlangıç kanıtını yükleyin.',
            route: 'evidence_before',
          );
        }
        return _exec(
          ctx,
          CurrentActionKeys.workerComplete,
          st,
          'İşi Bitirdim',
          'İşi tamamladığınızı bildirin.',
          route: 'provider_complete',
        );
      case JobStatusValue.otpPending:
        // Usta girer (owner kararı 2026-10-07): bu dal eskiden "Müşteri
        // onayı bekleniyor" diyordu ama job_action_policy.dart'ın
        // isAwaitingProviderOtp/visibleActions'ı zaten "Provider drives
        // OTP; customer waits" varsayıyordu — ikisi çelişiyordu, usta hiç
        // net bir OTP yönergesi görmüyordu. executable:false: bu kart genel
        // "ileri al" düğmesini tetikler (advanceJobLifecycle), OTP girişi
        // onun işi değil — zaten var olan özel kutudan (aşağıda,
        // _buildOtpConfirmSection) girilmeli; bu kart sadece oraya işaret
        // eder.
        return _directive(
          ctx,
          actionKey: CurrentActionKeys.enterOtp,
          stateKey: st,
          label: 'Onay kodunu girin',
          description:
              'Müşteriden aldığınız 6 haneli kodu aşağıdaki kutuya girin.',
          executable: false,
          otpEligible: true,
        );
      case JobStatusValue.workCompleted:
      case JobStatusValue.correctionResubmitted:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForCustomer,
          stateKey: st,
          label: 'Müşteri onayı bekleniyor',
          description:
              'Müşteri kalite onayını tamamlayana kadar bekleyin.',
        );
      case JobStatusValue.correctionRequired:
        return _exec(
          ctx,
          CurrentActionKeys.submitCorrection,
          st,
          'Düzeltmeyi gönder',
          'İstenen düzeltme kanıtını yükleyip yeniden gönderin.',
          route: 'provider_correction',
        );
      case JobStatusValue.completed:
      case JobStatusValue.projectCompleted:
        return _directive(
          ctx,
          actionKey: CurrentActionKeys.viewCompletedSummary,
          stateKey: st,
          label: 'İş Geçmişini Gör',
          description: 'Bu iş tamamlandı.',
          executable: true,
          routeTarget: 'job_summary',
        );
      default:
        // Before start — Başladım only after Ulaştım path handled above.
        if (st == JobStatusValue.providerOnTheWay) {
          return _exec(
            ctx,
            CurrentActionKeys.arriveAtJob,
            st,
            'Ulaştım',
            'Adrese vardığınızı bildirin.',
            route: 'provider_arrive',
          );
        }
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForCustomer,
          stateKey: st,
          label: 'Bekleniyor',
          description: 'Müşteri veya sistem adımı bekleniyor.',
        );
    }
  }

  static CurrentActionResult _operatorFromStatus(
    String st,
    CurrentActionResolveContext ctx,
    JobCard job,
  ) {
    switch (st) {
      case JobStatusValue.discoveryRequestOpen:
        return _exec(
          ctx,
          'discovery_accept_agreement',
          st,
          'Keşif isteği gönder',
          'Müşteriye keşif operatörü isteği gönderin.',
          route: 'operator_request',
        );
      case JobStatusValue.discoveryPaymentPending:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForPayment,
          stateKey: st,
          label: 'Ödeme bekleniyor',
          description: 'Müşteri keşif ödemesini tamamlayana kadar bekleyin.',
        );
      case JobStatusValue.discoveryPaidAssigned:
      case JobStatusValue.discoveryScheduled:
        return _exec(
          ctx,
          'discovery_depart',
          st,
          'Yola Çık',
          'Keşif adresine yola çıkın.',
          route: 'discovery_depart',
          addressAccess: AddressAccessClassification.fullAuthorized,
        );
      case JobStatusValue.discoveryOperatorOnTheWay:
        return _exec(
          ctx,
          'discovery_arrive',
          st,
          'Ulaştım',
          'Adrese vardığınızı bildirin.',
          route: 'discovery_arrive',
        );
      case JobStatusValue.discoveryOperatorArrived:
        return _exec(
          ctx,
          'discovery_start_inspection',
          st,
          'Keşfe Başladım',
          'Keşfe başlayın.',
          route: 'discovery_start',
        );
      case JobStatusValue.discoveryInProgress:
        return _exec(
          ctx,
          'discovery_submit_report',
          st,
          'Keşif raporunu gönder',
          'Keşif formunu tamamlayıp raporu gönderin.',
          route: 'discovery_report',
        );
      case JobStatusValue.discoveryReportSubmitted:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForCustomer,
          stateKey: st,
          label: 'Müşteri kararı bekleniyor',
          description: 'Müşteri keşif raporunu inceleyene kadar bekleyin.',
        );
      default:
        return _waiting(
          ctx,
          actionKey: CurrentActionKeys.waitForCustomer,
          stateKey: st,
          label: 'Bekleniyor',
          description: 'Müşteri adımı bekleniyor.',
        );
    }
  }

  static CurrentActionResult _teamLeaderFromStatus(
    String st,
    CurrentActionResolveContext ctx,
    JobCard job,
  ) {
    if (st == JobStatusValue.teamOfferWaiting ||
        st == JobStatusValue.readyForOffers ||
        st == JobStatusValue.waitingOffers) {
      return _exec(
        ctx,
        CurrentActionKeys.teamOfferSubmit,
        st,
        'Ekip teklifi gönder',
        'Bu proje için ekip teklifi gönderin.',
        route: 'team_offer',
      );
    }
    if (ctx.reviewPending) {
      return _exec(
        ctx,
        'leader_review',
        st,
        'Lider incelemesi',
        'Üye işini inceleyin.',
        route: 'leader_review',
      );
    }
    if (ctx.correctionPending) {
      return _waiting(
        ctx,
        actionKey: CurrentActionKeys.waitForCorrection,
        stateKey: st,
        label: 'Düzeltme bekleniyor',
        description: 'Üye düzeltmeyi tamamlayana kadar bekleyin.',
      );
    }
    return _waiting(
      ctx,
      actionKey: CurrentActionKeys.waitForAssignment,
      stateKey: st,
      label: 'Paket ataması',
      description: 'Gerekli paketi nitelikli üyeye atayın.',
    );
  }

  // --- builders ------------------------------------------------------------

  static CurrentActionResult _reviewContracts(
    CurrentActionResolveContext ctx, {
    required String nextBusinessKey,
  }) {
    return _directive(
      ctx,
      actionKey: CurrentActionKeys.reviewContracts,
      stateKey: ctx.canonicalStateKey ?? 'legal_required',
      label: 'Sözleşmeleri İncele',
      description:
          'Gerekli sözleşmeleri okuyup kabul edin. İşlem otomatik çalışmaz; '
          'kabul sonrası iş ekranına dönüp ilgili düğmeye basmalısınız.',
      executable: true,
      routeTarget: 'legal_acceptance',
      legal: PrerequisiteStatus.missing,
      nextState: nextBusinessKey,
      secondary: const [CurrentActionKeys.secondaryHelp],
    );
  }

  static CurrentActionResult _waiting(
    CurrentActionResolveContext ctx, {
    required String actionKey,
    required String stateKey,
    required String label,
    required String description,
  }) {
    return _directive(
      ctx,
      actionKey: actionKey,
      stateKey: stateKey,
      label: label,
      description: description,
      executable: false,
      secondary: const [
        CurrentActionKeys.secondaryDetail,
        CurrentActionKeys.secondaryHelp,
      ],
    );
  }

  static CurrentActionResult _exec(
    CurrentActionResolveContext ctx,
    String actionKey,
    String stateKey,
    String label,
    String description, {
    String? route,
    PrerequisiteStatus payment = PrerequisiteStatus.unknown,
    bool otp = false,
    AddressAccessClassification? addressAccess,
    bool? executableOverride,
  }) {
    return _directive(
      ctx,
      actionKey: actionKey,
      stateKey: stateKey,
      label: label,
      description: description,
      executable: executableOverride ?? true,
      routeTarget: route,
      payment: payment,
      otpEligible: otp,
      addressAccess: addressAccess ?? ctx.addressAccess,
      secondary: _utilitiesForAddress(addressAccess ?? ctx.addressAccess),
    );
  }

  static CurrentActionResult _blocked(
    CurrentActionResolveContext ctx, {
    required String actionKey,
    required String stateKey,
    required String message,
    required String reasonKey,
  }) {
    return _directive(
      ctx,
      actionKey: actionKey,
      stateKey: stateKey,
      label: 'Bu adım şu anda kullanılamıyor',
      description: message,
      executable: false,
      blockingReasonKey: reasonKey,
      safeBlocking: message,
      secondary: const [CurrentActionKeys.secondaryHelp],
    );
  }

  static CurrentActionResult _directive(
    CurrentActionResolveContext ctx, {
    required String actionKey,
    required String stateKey,
    required String label,
    required String description,
    required bool executable,
    String? routeTarget,
    String? subjectType,
    String? subjectId,
    String? projectId,
    String? phaseId,
    String? workPackageId,
    String? nextState,
    double? progress,
    String? blockingReasonKey,
    String? safeBlocking,
    PrerequisiteStatus legal = PrerequisiteStatus.unknown,
    PrerequisiteStatus payment = PrerequisiteStatus.unknown,
    PrerequisiteStatus assignment = PrerequisiteStatus.unknown,
    AddressAccessClassification? addressAccess,
    PrerequisiteStatus evidence = PrerequisiteStatus.unknown,
    PrerequisiteStatus review = PrerequisiteStatus.unknown,
    bool otpEligible = false,
    List<String> secondary = const [],
  }) {
    final resolvedKey =
        CanonicalActionRegistry.resolveLegacy(actionKey)?.id ?? actionKey;
    final registryLabel = CanonicalActionRegistry.byId(resolvedKey)?.labelTr;
    return CurrentActionResult(
      authenticatedUid: ctx.authenticatedUid,
      actorKey: ctx.actorKey,
      workspace: ctx.workspace,
      subjectType: subjectType ?? ctx.subjectType,
      subjectId: subjectId ?? ctx.subjectId,
      currentStateKey: stateKey,
      currentPrimaryActionKey: resolvedKey,
      labelTr: (registryLabel != null && (label.isEmpty || label == actionKey))
          ? registryLabel
          : label,
      descriptionTr: description,
      isExecutable: executable,
      routeTarget: routeTarget,
      permittedCommandKey: executable ? resolvedKey : null,
      currentProjectId: projectId ?? ctx.currentProjectId,
      currentPhaseId: phaseId ?? ctx.currentPhaseId,
      currentWorkPackageId: workPackageId ?? ctx.currentWorkPackageId,
      secondaryUtilityIds: secondary,
      blockingReasonKey: blockingReasonKey,
      safeBlockingMessageTr: safeBlocking,
      nextExpectedState: nextState,
      progressPercent: progress ?? ctx.progressPercent,
      legalPrerequisite: legal != PrerequisiteStatus.unknown
          ? legal
          : (ctx.legalSatisfied
                ? PrerequisiteStatus.satisfied
                : PrerequisiteStatus.missing),
      paymentPrerequisite: payment,
      assignmentStatus: assignment,
      addressAccess: addressAccess ?? ctx.addressAccess,
      evidenceStatus: evidence,
      reviewCorrectionStatus: review,
      otpEligible: otpEligible || ctx.otpEligible,
      serverRevision: ctx.serverRevision,
      updatedAt: ctx.updatedAt,
      isTestData: ctx.isTestData,
      testRunId: ctx.testRunId,
    );
  }

  static String _registryLabel(String actionKey) =>
      CanonicalActionRegistry.byId(actionKey)?.labelTr ??
      CanonicalActionRegistry.resolveLegacy(actionKey)?.labelTr ??
      actionKey;

  static List<String> _utilitiesForAddress(AddressAccessClassification a) {
    final list = <String>[
      CurrentActionKeys.secondaryDetail,
      CurrentActionKeys.secondaryHelp,
      CurrentActionKeys.secondaryReport,
    ];
    if (a == AddressAccessClassification.fullAuthorized) {
      list.addAll([
        CurrentActionKeys.secondaryMapsGoogle,
        CurrentActionKeys.secondaryMapsYandex,
      ]);
    }
    return list;
  }

  static AddressAccessClassification _addressFromJob(
    JobCard job,
    CurrentActionResolveContext ctx,
  ) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    final postPay =
        JobStatusValue.postPaymentActive.contains(st) ||
        st == JobStatusValue.paymentReceived ||
        st == JobStatusValue.offerAccepted ||
        st == JobStatusValue.providerOnTheWay ||
        st == JobStatusValue.workStarted ||
        st == JobStatusValue.discoveryPaidAssigned ||
        st == JobStatusValue.discoveryOperatorOnTheWay ||
        st == JobStatusValue.discoveryOperatorArrived ||
        st == JobStatusValue.discoveryInProgress;
    if (!postPay) return AddressAccessClassification.localityOnly;
    if (_isProviderActor(ctx.actorKey) ||
        _isOperatorActor(ctx.actorKey) ||
        _isTeamMember(ctx.actorKey)) {
      if (ctx.assignmentActive ||
          (job.acceptedProviderId != null &&
              job.acceptedProviderId == ctx.authenticatedUid)) {
        return AddressAccessClassification.fullAuthorized;
      }
    }
    if (ctx.workspace == 'customer') {
      return AddressAccessClassification.fullAuthorized;
    }
    return AddressAccessClassification.localityOnly;
  }

  static String _customerActionForStatus(String st) {
    switch (st) {
      case JobStatusValue.paymentPending:
        return CurrentActionKeys.completePayment;
      case JobStatusValue.discoveryPaymentPending:
        return CurrentActionKeys.discoveryPay;
      case JobStatusValue.offerReceived:
        return CurrentActionKeys.reviewOffers;
      default:
        return CurrentActionKeys.requestSubmit;
    }
  }

  static String _fieldActionToCanonical(String key) {
    switch (key) {
      case CurrentStepActionKey.enRoute:
        return CurrentActionKeys.travelToJob;
      case CurrentStepActionKey.arrived:
        return CurrentActionKeys.arriveAtJob;
      case CurrentStepActionKey.start:
        return CurrentActionKeys.startWork;
      case CurrentStepActionKey.beforeEvidence:
        return CurrentActionKeys.uploadBeforeEvidence;
      case CurrentStepActionKey.afterEvidence:
        return CurrentActionKeys.uploadAfterEvidence;
      case CurrentStepActionKey.complete:
        return CurrentActionKeys.workerComplete;
      case CurrentStepActionKey.leaderApprove:
        return 'leader_review';
      case CurrentStepActionKey.customerOtp:
      case CurrentStepActionKey.customerFinal:
        return CurrentActionKeys.enterOtp;
      case CurrentStepActionKey.pay:
        return CurrentActionKeys.completePayment;
      case CurrentStepActionKey.accept:
        return 'assignment_accept';
      default:
        return CanonicalActionRegistry.resolveLegacy(key)?.id ?? key;
    }
  }

  static String _waitingKeyForStep(String stepKey) {
    switch (stepKey) {
      case CurrentStepKey.paymentPending:
        return CurrentActionKeys.waitForPayment;
      case CurrentStepKey.leaderReview:
        return CurrentActionKeys.waitForLeaderReview;
      case CurrentStepKey.customerApproval:
        return CurrentActionKeys.waitForCustomer;
      case CurrentStepKey.completed:
        return CurrentActionKeys.viewCompletedSummary;
      default:
        return CurrentActionKeys.waitForProvider;
    }
  }

  static ({
    String actionKey,
    String labelTr,
    String? route,
    String? nextState,
    bool executable,
  })
  _mapOrchAction(CustomerProjectActionType t) {
    switch (t) {
      case CustomerProjectActionType.selectExecutionModel:
        return (
          actionKey: 'select_execution_model',
          labelTr: 'Uygulama modelini seç',
          route: 'execution_model',
          nextState: 'workplan',
          executable: true,
        );
      case CustomerProjectActionType.reviewDiscoveryReport:
        return (
          actionKey: 'discovery_review_report',
          labelTr: 'Keşif raporunu incele',
          route: 'workplan_review',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.approveChildScope:
        return (
          actionKey: 'approve_child_scope',
          labelTr: 'Paket kapsamını onayla',
          route: 'child_scope',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.publishForOffers:
      case CustomerProjectActionType.confirmParallelPublish:
        return (
          actionKey: 'publish_for_offers',
          labelTr: 'Tekliflere aç',
          route: 'publish_offers',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.reviewChildOffers:
        return (
          actionKey: CurrentActionKeys.reviewOffers,
          labelTr: 'Teklifleri Gör',
          route: 'child_offers',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.reviewTeamOffers:
        return (
          actionKey: 'team_offer_accept',
          labelTr: 'Ekip tekliflerini incele',
          route: 'team_offers',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.teamProjectPayment:
        return (
          actionKey: 'team_payment_initiate',
          labelTr: 'Ekip projesini öde',
          route: 'team_payment',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.completePayment:
        return (
          actionKey: CurrentActionKeys.completePayment,
          labelTr: 'Ödeme Yap',
          route: 'payment',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.enterOtp:
        return (
          actionKey: CurrentActionKeys.enterOtp,
          labelTr: 'OTP ile onayla',
          route: 'customer_otp',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.advanceToNext:
        return (
          actionKey: 'advance_to_next',
          labelTr: 'Sonraki pakete geç',
          route: 'advance',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.projectComplete:
        return (
          actionKey: CurrentActionKeys.viewCompletedSummary,
          labelTr: 'Proje Özetini Gör',
          route: 'project_summary',
          nextState: null,
          executable: true,
        );
      case CustomerProjectActionType.waitProviderPrep:
      case CustomerProjectActionType.providerEnRoute:
      case CustomerProjectActionType.workInProgress:
        return (
          actionKey: CurrentActionKeys.waitForProvider,
          labelTr: 'Usta bekleniyor',
          route: null,
          nextState: null,
          executable: false,
        );
      case CustomerProjectActionType.waitDependency:
        return (
          actionKey: CurrentActionKeys.waitForProvider,
          labelTr: 'Bağımlılık bekleniyor',
          route: null,
          nextState: null,
          executable: false,
        );
      case CustomerProjectActionType.none:
        return (
          actionKey: CurrentActionKeys.cleanWorkspace,
          labelTr: 'Bekleniyor',
          route: null,
          nextState: null,
          executable: false,
        );
    }
  }

  static String _orchActionKey(CustomerProjectActionType t) =>
      _mapOrchAction(t).actionKey;

  static bool _needsExecutionModel(JobCard job) {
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

  static bool _isProviderActor(String k) =>
      k.contains('provider') && !k.contains('discovery');
  static bool _isOperatorActor(String k) =>
      k.contains('discovery') || k.contains('operator');
  static bool _isTeamLeader(String k) =>
      k.contains('team_owner') ||
      k.contains('team_leader') ||
      k.contains('leader');
  static bool _isTeamMember(String k) =>
      k.contains('team_member') || k.contains('member');
}
