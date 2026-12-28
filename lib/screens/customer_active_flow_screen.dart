import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/customer_active_flow.dart';
import '../core/marketplace/customer_job_lifecycle.dart';
import '../core/marketplace/customer_open_jobs.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/errors/safe_user_error.dart';
import '../core/orchestration/current_action_resolver.dart';
import '../core/orchestration/current_action_result.dart';
import '../core/shell/shell_navigation.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/customer/customer_open_jobs_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../widgets/customer/customer_execution_model_section.dart';
import '../widgets/customer/customer_open_jobs_card.dart';
import '../widgets/customer/open_customer_job.dart';
import '../widgets/customer/provider_no_show_section.dart';
import '../widgets/messaging/platform_chat_entry_button.dart';
import '../widgets/customer/customer_universal_cancel_section.dart';
import '../widgets/customer/customer_team_project_section.dart';
import '../widgets/orchestration/current_action_directive_card.dart';
import '../core/teams/team_constants.dart';
import '../core/teams/customer_team_offer_query.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/super_test/super_test_run_providers.dart';
import '../core/teams/customer_team_offer_service.dart';
import '../models/team_project_offer_model.dart';
import 'customer/customer_team_offers_screen.dart';
import 'customer/customer_team_project_payment_screen.dart';
import 'customer_child_detail_screen.dart';
import 'customer_child_offers_screen.dart';
import 'customer_project_screen.dart';
import 'customer_quality_review_screen.dart';
import 'customer_workplan_screen.dart';
import 'job_detail_screen.dart';
import 'my_jobs_screen.dart';
import 'payment_pending_screen.dart';

/// Aktif İşim — yalnızca güncel müşteri aksiyonu.
class CustomerActiveFlowScreen extends ConsumerWidget {
  const CustomerActiveFlowScreen({
    super.key,
    this.embedded = false,
    this.overrideJobId,
  });

  final bool embedded;
  final String? overrideJobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(currentUserModelProvider);

    return userAsync.when(
      loading: () => _wrap(
        context,
        Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
      ),
      error: (e, _) => _wrap(
        context,
        Center(
          child: Text(
            SafeUserError.messageFor(e),
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      ),
      data: (user) {
        // The "activeCustomerJobId" pointer names only the job created last, and
        // it is cleared when that one ends, so the customer's own job list
        // decides what is open. An explicit overrideJobId still wins.
        final wantsSpecificJob =
            overrideJobId != null && overrideJobId!.trim().isNotEmpty;
        String? onlyOpenJobId;
        if (!wantsSpecificJob && user != null) {
          final openJobs = ref.watch(customerOpenJobsProvider);
          // Only a project needs the step-by-step body below; for a plain job
          // it kept saying "Bekleyin" while an offer or a payment was waiting.
          final onlyProject =
              openJobs.length == 1 &&
              CustomerOpenJobs.isProject(openJobs.first.job);
          if (openJobs.isNotEmpty && !onlyProject) {
            return _wrap(context, _OpenJobsBody(jobs: openJobs));
          }
          if (onlyProject) onlyOpenJobId = openJobs.first.job.id;
        }
        String? jobId = overrideJobId?.trim();
        jobId = (jobId != null && jobId.isNotEmpty)
            ? jobId
            : onlyOpenJobId ?? CustomerActiveFlow.activeJobId(user);
        if ((jobId == null || jobId.isEmpty) &&
            SuperTestGate.isEligibleUser(user)) {
          jobId =
              SuperTestSession.activeSuperTestParentJobId?.trim() ??
              user?.activeSuperTestParentJobId?.trim() ??
              ref.watch(superTestParentJobIdProvider);
        }
        final hasFlow =
            jobId != null &&
            jobId.isNotEmpty &&
            (wantsSpecificJob ||
                onlyOpenJobId != null ||
                CustomerActiveFlow.hasActiveFlow(user) ||
                SuperTestGate.isEligibleUser(user));
        if (!hasFlow) {
          final jobsAsync = user == null
              ? null
              : ref.watch(customerJobsProvider(user.uid));
          return _wrap(
            context,
            jobsAsync != null && jobsAsync.isLoading && !jobsAsync.hasValue
                ? Center(
                    child: CircularProgressIndicator(
                      color: AppTheme.accentMustard,
                    ),
                  )
                : _NoOpenJobBody(
                    message: jobsAsync != null && jobsAsync.hasError
                        ? 'İşleriniz şu an yüklenemedi. Lütfen birazdan tekrar deneyin.'
                        : 'Şu an açık bir işiniz yok.\n'
                              'Yeni iş oluşturmak için Ana Sayfa’dan kategori seçin.',
                  ),
          );
        }
        final jobAsync = ref.watch(jobByIdProvider(jobId));
        return jobAsync.when(
          loading: () => _wrap(
            context,
            Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          ),
          error: (e, _) => _wrap(
            context,
            Center(
              child: Text(
                SafeUserError.messageFor(e),
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          ),
          data: (job) {
            if (job == null) {
              return _wrap(
                context,
                Center(
                  child: Text(
                    'Aktif iş bulunamadı.',
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                ),
              );
            }
            if (CustomerJobLifecycle.isTerminal(job.firestoreStatus)) {
              return _wrap(
                context,
                _TerminalActiveJobEmptyState(job: job, embedded: embedded),
              );
            }
            return _wrap(context, _ActiveJobBody(job: job, embedded: embedded));
          },
        );
      },
    );
  }

  Widget _wrap(BuildContext context, Widget child) {
    if (embedded) {
      return ColoredBox(
        color: AppTheme.backgroundOlive,
        child: SafeArea(child: child),
      );
    }
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Aktif İşim',
      ),
      body: child,
    );
  }
}

class _NoOpenJobBody extends StatelessWidget {
  const _NoOpenJobBody({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream, height: 1.45),
            ),
            const SizedBox(height: 8),
            const _JobHistoryLink(),
          ],
        ),
      ),
    );
  }
}

class _JobHistoryLink extends StatelessWidget {
  const _JobHistoryLink();

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: () => Navigator.of(
        context,
      ).push(MaterialPageRoute<void>(builder: (_) => const MyJobsScreen())),
      style: TextButton.styleFrom(foregroundColor: AppTheme.accentMustard),
      child: const Text('Geçmiş işlerim'),
    );
  }
}

/// Every open job with its own button, those waiting for the customer first.
class _OpenJobsBody extends StatelessWidget {
  const _OpenJobsBody({required this.jobs});

  final List<CustomerOpenJob> jobs;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        CustomerOpenJobsCard(
          jobs: jobs,
          onOpen: (job) => openCustomerJob(context, job),
        ),
        const _JobHistoryLink(),
      ],
    );
  }
}

class _ActiveJobBody extends ConsumerWidget {
  const _ActiveJobBody({required this.job, this.embedded = false});

  final JobCard job;
  final bool embedded;

  bool get _isTeamMode => CustomerTeamOfferQuery.isTeamExecutionProject(job);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    final needsModel = CustomerActiveFlow.needsExecutionModelSelection(job);

    // Ekip modu — müşteriye tek bir birincil aksiyon göster.
    if (CustomerTeamOfferQuery.shouldShowTeamOfferReview(job) ||
        (_isTeamMode &&
            (st == JobStatusValue.teamOfferWaiting ||
                st == TeamConstants.parentPaymentPendingStatus ||
                st == 'team_offer_accepted_payment_pending' ||
                st == 'team_offers_received' ||
                st == 'team_project_planning' ||
                job.customerActionType == 'review_team_offers' ||
                job.customerActionType == 'team_project_payment' ||
                job.customerActionType == 'team_milestone_approval' ||
                job.customerActionType == 'team_final_approval'))) {
      // Payment UI only when the customer action/status is actually payment+.
      // Do NOT treat selectedTeamOfferId alone as payment — a premature accept
      // pointer must not hide "Ekip Tekliflerini İncele".
      final paymentOrLater = CustomerTeamOfferQuery.shouldShowTeamPaymentAction(
        job,
      );

      if (paymentOrLater) {
        return ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            Text(
              'Aktif İşim',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 24,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 16),
            CustomerTeamProjectSection(
              parentJobId: job.id,
              teamProjectId: job.selectedTeamProjectId,
            ),
            const SizedBox(height: 20),
            CustomerUniversalCancelSection(
              job: job,
              showPolicyBanner: false,
              onCancelled: () => ref.invalidate(currentUserModelProvider),
            ),
          ],
        );
      }

      return _TeamOfferReadyBody(job: job);
    }

    if (needsModel) {
      return ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
        children: [
          Text(
            'Aktif İşim',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 24,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            (job.serviceName?.isNotEmpty == true)
                ? job.serviceName!
                : job.category,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 16),
          _guidanceBlock(
            now: 'Keşif tamamlandı',
            need: 'Çalışma modelini seçin',
            next: 'İlk iş adımı onayına geçilecek',
          ),
          const SizedBox(height: 16),
          StreamBuilder<List<JobCard>>(
            stream: DiscoveryFlowService().watchChildJobs(job.id),
            builder: (context, snap) {
              return CustomerExecutionModelSection(
                parentJob: job,
                childJobs: snap.data ?? const [],
                onSelected: () => ref.invalidate(jobByIdProvider(job.id)),
              );
            },
          ),
          const SizedBox(height: 20),
          CustomerUniversalCancelSection(
            job: job,
            showPolicyBanner: false,
            onCancelled: () => ref.invalidate(currentUserModelProvider),
          ),
        ],
      );
    }

    return StreamBuilder<List<JobCard>>(
      stream: DiscoveryFlowService().watchChildJobs(job.id),
      builder: (context, snap) {
        final children = snap.data ?? const <JobCard>[];
        final orch = ProjectOrchestration.calculate(
          parent: job,
          children: children,
          discoveryReport: job.discoveryReport,
        );
        return ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            Text(
              'Aktif İşim',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 24,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              (job.serviceName?.isNotEmpty == true)
                  ? job.serviceName!
                  : (job.title.isNotEmpty ? job.title : job.category),
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                fontSize: 15,
              ),
            ),
            const SizedBox(height: 8),
            ...JobTimestampFormatter.cardLines(
              createdAt: job.createdAt,
              publishedAt: job.publishedAt,
              updatedAt: job.updatedAt,
            ).map(
              (l) => Text(
                l,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.38),
                  fontSize: 12,
                  height: 1.35,
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (!CustomerJobLifecycle.isTerminal(job.firestoreStatus))
              _guidanceBlock(
                now: _simpleJobGuidance(children)?.now ?? orch.nowLabel,
                need: _simpleJobGuidance(children)?.need ?? orch.needToDoLabel,
                next: _simpleJobGuidance(children)?.next ?? orch.nextStepLabel,
              ),
            if (CustomerJobLifecycle.isTerminal(job.firestoreStatus)) ...[
              _CancelledSummaryCard(job: job),
            ] else ...[
              const SizedBox(height: 18),
              _currentActionCard(
                context,
                ref,
                orch,
                discoveryChildren: children,
              ),
            ],
            const SizedBox(height: 14),
            OutlinedButton(
              onPressed: () {
                final child = orch.activeChild;
                if (child != null) {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => CustomerChildDetailScreen(
                        parentJobId: job.id,
                        childJobId: child.id,
                      ),
                    ),
                  );
                } else {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => JobDetailScreen(jobId: job.id),
                    ),
                  );
                }
              },
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.textCream,
                side: BorderSide(
                  color: AppTheme.accentMustard.withValues(alpha: 0.5),
                ),
              ),
              child: const Text('İş Detayını Gör'),
            ),
            const SizedBox(height: 20),
            CustomerUniversalCancelSection(
              job: job,
              showPolicyBanner: false,
              onClose: () => _leaveActiveFlow(context),
              onCancelled: () {
                ref.invalidate(currentUserModelProvider);
                _leaveActiveFlow(context);
              },
            ),
          ],
        );
      },
    );
  }

  void _leaveActiveFlow(BuildContext context) {
    if (embedded) {
      WorkspaceShellScope.openOrPush<void>(
        context: context,
        title: 'Ana Sayfa',
        selectDestinationId: 'home',
        embeddedPage: const SizedBox.shrink(),
        fullScreenPage: const MyJobsScreen(),
      );
      return;
    }
    if (Navigator.canPop(context)) {
      Navigator.pop(context);
      return;
    }
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(builder: (_) => const MyJobsScreen()),
    );
  }

  /// Basit (keşif/ekip paketi olmayan) işler için, orkestrasyonun hep
  /// "Bekleyin" dediği üç durumda gerçek yönlendirme metni — null dönerse
  /// çağıran orkestrasyonun kendi etiketlerini kullanmaya devam eder.
  ({String now, String need, String next})? _simpleJobGuidance(
    List<JobCard> children,
  ) {
    if (children.isNotEmpty) return null;
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    final now = JobStatusMapper.turkishLabel(job.firestoreStatus, job: job);
    switch (st) {
      case JobStatusValue.workCompleted:
      case JobStatusValue.correctionResubmitted:
        return (now: now, need: 'Kaliteyi onaylayın', next: 'Telefonunuza SMS ile onay kodu gelecek');
      case JobStatusValue.otpPending:
        return (now: now, need: 'Ustanıza SMS\'teki kodu söyleyin', next: 'Usta kodu girince iş kapanır');
      default:
        return null;
    }
  }

  Widget _guidanceBlock({
    required String now,
    required String need,
    required String next,
  }) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _guideRow('Şu Anda', now),
          const SizedBox(height: 8),
          _guideRow('Yapmanız Gereken', need),
          const SizedBox(height: 8),
          _guideRow('Sonraki Adım', next),
        ],
      ),
    );
  }

  Widget _guideRow(String label, String value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            color: AppTheme.accentMustard.withValues(alpha: 0.9),
            fontSize: 11,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 14,
            height: 1.35,
          ),
        ),
      ],
    );
  }

  Widget _currentActionCard(
    BuildContext context,
    WidgetRef ref,
    ProjectOrchestrationSnapshot orch, {
    required List<JobCard> discoveryChildren,
  }) {
    final parallel = orch.hasParallelChoice;

    if (!parallel) {
      final st = JobStatusMapper.normalize(job.firestoreStatus);
      // Basit işler (keşif/ekip paketi olmayan) için orkestrasyon motoru
      // çocuk iş yoksa HER ZAMAN "aktif paket yok" dalına düşer ve gerçek
      // iş durumundan bağımsız hep "Bekleyin" der — müşteri kalite onayı
      // (work_completed) ya da OTP (otp_pending) adımını hiçbir ekranda
      // GÖREMİYORDU (2026-10-07, canlı iş KCxaamXMXlvgIyiwTG1H ile
      // doğrulandı). Bu üç durumda gerçek, iş-durumu bazlı yönergeyi
      // kullan (CurrentActionResolver.fromJob, provider tarafıyla aynı
      // kanonik kaynak — bkz. _simpleJobGuidance); başka her durumda
      // orkestrasyon aynen kalır — çalışan akışlara dokunmadan sadece bu
      // boşluğu kapatıyoruz.
      final useJobDirective = _simpleJobGuidance(discoveryChildren) != null;
      final directive = useJobDirective
          ? CurrentActionResolver.fromJob(
              job,
              base: CurrentActionResolveContext(
                actorKey: 'supertest:customer',
                workspace: 'customer',
                authenticatedUid: job.customerId,
                subjectType: 'job',
                subjectId: job.id,
                isTestData: job.isTestData == true,
                testRunId: job.testRunId,
              ),
            )
          : CurrentActionResolver.fromOrchestration(orch);
      final awaitingProvider =
          st == JobStatusValue.providerOnTheWay ||
          st == JobStatusValue.providerArrived;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CurrentActionDirectiveCard(
            result: directive,
            onPrimaryAction: directive.isExecutable
                ? () => _onCurrentActionPrimary(context, ref, orch, directive)
                : null,
          ),
          if (awaitingProvider)
            ProviderNoShowSection(jobId: job.id, customerId: job.customerId),
          if ((job.acceptedProviderId ?? job.providerId)?.isNotEmpty == true)
            PlatformChatEntryButton(
              otherUserId: (job.acceptedProviderId ?? job.providerId)!,
              otherUserLabel: 'Usta',
              jobId: job.id,
            ),
        ],
      );
    }

    // Paralel paket seçimi yalnızca keşif/ekip projelerinde olur (her
    // zaman çocuk işi vardır) — orkestrasyon yönergesi burada değişmedi.
    final directive = CurrentActionResolver.fromOrchestration(orch);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.accentMustard, width: 1.4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            directive.labelTr,
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 10),
          ...orch.activeGroup.map(
            (c) => Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(
                children: [
                  Icon(
                    Icons.circle,
                    size: 8,
                    color: AppTheme.accentMustard,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      WorkPlanChildOrdering.displayName(
                        c,
                        discoveryReport: job.discoveryReport,
                      ),
                      style: TextStyle(color: AppTheme.textCream),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            directive.descriptionTr,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              height: 1.45,
              fontSize: 14,
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              key: const Key('current_action_primary'),
              onPressed: () => _publishGroup(context, ref, orch, all: true),
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              child: const Text(
                'İki İşi Birlikte Aç',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: () => _publishGroup(context, ref, orch, all: false),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.textCream,
                side: BorderSide(
                  color: AppTheme.accentMustard.withValues(alpha: 0.5),
                ),
              ),
              child: const Text('Tek Tek İlerle'),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _publishGroup(
    BuildContext context,
    WidgetRef ref,
    ProjectOrchestrationSnapshot orch, {
    required bool all,
  }) async {
    final ids = all
        ? orch.activeGroup.map((c) => c.id).toList()
        : [orch.activeGroup.first.id];
    try {
      await DiscoveryFlowService().approveWorkPlanJobsForPublishing(
        parentJobId: job.id,
        childJobIds: ids,
      );
      ref.invalidate(jobByIdProvider(job.id));
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(SafeUserError.messageFor(e))));
      }
    }
  }

  /// Routes the single primary CTA. [CurrentActionResolver] is the sole
  /// authority on the action key (see job_action_policy.dart); this screen
  /// must obey its routeTarget rather than re-deriving the action from
  /// orch.actionType, which predates and does not model quality-review /
  /// correction (the customer's "approve or request a fix" decision after a
  /// provider marks a job done — see phase10_closure.ts). Every other action
  /// key still falls through to the legacy orchestration switch in
  /// [_onPrimary].
  Future<void> _onCurrentActionPrimary(
    BuildContext context,
    WidgetRef ref,
    ProjectOrchestrationSnapshot orch,
    CurrentActionResult directive,
  ) async {
    if (directive.currentPrimaryActionKey == CurrentActionKeys.approveQuality) {
      final changed = await Navigator.push<bool>(
        context,
        MaterialPageRoute(
          builder: (_) => CustomerQualityReviewScreen(jobId: job.id),
        ),
      );
      if (changed == true) {
        ref.invalidate(jobByIdProvider(job.id));
      }
      return;
    }
    await _onPrimary(context, ref, orch);
  }

  Future<void> _onPrimary(
    BuildContext context,
    WidgetRef ref,
    ProjectOrchestrationSnapshot orch,
  ) async {
    final child = orch.activeChild;
    switch (orch.actionType) {
      case CustomerProjectActionType.reviewDiscoveryReport:
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => CustomerWorkPlanScreen(parentJobId: job.id),
          ),
        );
        return;
      case CustomerProjectActionType.approveChildScope:
        if (child == null) return;
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => CustomerChildDetailScreen(
              parentJobId: job.id,
              childJobId: child.id,
            ),
          ),
        );
        return;
      case CustomerProjectActionType.publishForOffers:
      case CustomerProjectActionType.advanceToNext:
        if (child == null) return;
        try {
          await DiscoveryFlowService().approveWorkPlanJobsForPublishing(
            parentJobId: job.id,
            childJobIds: [child.id],
          );
          ref.invalidate(jobByIdProvider(job.id));
        } catch (e) {
          if (context.mounted) {
            ScaffoldMessenger.of(
              context,
            ).showSnackBar(SnackBar(content: Text(SafeUserError.messageFor(e))));
          }
        }
        return;
      case CustomerProjectActionType.reviewChildOffers:
        if (child == null) return;
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => CustomerChildOffersScreen(
              parentJobId: job.id,
              childJobId: child.id,
            ),
          ),
        );
        return;
      case CustomerProjectActionType.reviewTeamOffers:
        final packageId =
            CustomerTeamOfferQuery.resolvePackageId(project: job)?.trim() ?? '';
        if (packageId.isEmpty) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Ekip paketi henüz hazır değil.')),
          );
          return;
        }
        WorkspaceShellScope.openOrPush<void>(
          context: context,
          title: 'Ekip Teklifleri',
          selectDestinationId: 'active_job',
          embeddedPage: CustomerTeamOffersScreen(
            projectId: job.id,
            packageId: packageId,
            embedded: true,
          ),
          fullScreenPage: CustomerTeamOffersScreen(
            projectId: job.id,
            packageId: packageId,
          ),
        );
        return;
      case CustomerProjectActionType.teamProjectPayment:
        WorkspaceShellScope.openOrPush<void>(
          context: context,
          title: 'Proje Ödemesi',
          selectDestinationId: 'active_job',
          embeddedPage: CustomerTeamProjectPaymentScreen(
            parentJobId: job.id,
            offerId: job.selectedTeamOfferId,
            teamProjectId: job.selectedTeamProjectId,
            embedded: true,
          ),
          fullScreenPage: CustomerTeamProjectPaymentScreen(
            parentJobId: job.id,
            offerId: job.selectedTeamOfferId,
            teamProjectId: job.selectedTeamProjectId,
          ),
        );
        return;
      case CustomerProjectActionType.completePayment:
        if (child == null) return;
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => PaymentPendingScreen(jobId: child.id),
          ),
        );
        return;
      case CustomerProjectActionType.enterOtp:
        if (child == null) return;
        Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => JobDetailScreen(jobId: child.id)),
        );
        return;
      case CustomerProjectActionType.projectComplete:
      case CustomerProjectActionType.none:
      case CustomerProjectActionType.waitDependency:
      case CustomerProjectActionType.waitProviderPrep:
      case CustomerProjectActionType.providerEnRoute:
      case CustomerProjectActionType.workInProgress:
        if (orch.actionType == CustomerProjectActionType.workInProgress &&
            job.customerExecutionModel == 'team') {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => CustomerProjectScreen(parentJobId: job.id),
            ),
          );
          return;
        }
        if (child != null) {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => CustomerChildDetailScreen(
                parentJobId: job.id,
                childJobId: child.id,
              ),
            ),
          );
        } else {
          Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => JobDetailScreen(jobId: job.id)),
          );
        }
        return;
      case CustomerProjectActionType.selectExecutionModel:
      case CustomerProjectActionType.confirmParallelPublish:
        return;
    }
  }
}

class _TeamOfferReadyBody extends ConsumerWidget {
  const _TeamOfferReadyBody({required this.job});

  final JobCard job;

  void _openOffers(BuildContext context) {
    final packageId =
        CustomerTeamOfferQuery.resolvePackageId(project: job)?.trim() ?? '';
    if (packageId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ekip paketi henüz hazır değil.')),
      );
      return;
    }
    WorkspaceShellScope.openOrPush<void>(
      context: context,
      title: 'Ekip Teklifleri',
      selectDestinationId: 'active_job',
      embeddedPage: CustomerTeamOffersScreen(
        projectId: job.id,
        packageId: packageId,
        embedded: true,
      ),
      fullScreenPage: CustomerTeamOffersScreen(
        projectId: job.id,
        packageId: packageId,
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final packageId =
        CustomerTeamOfferQuery.resolvePackageId(project: job)?.trim() ?? '';
    final user = ref.watch(currentUserModelProvider).valueOrNull;

    if (packageId.isEmpty) {
      return ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
        children: [
          Text(
            'Aktif İşim',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 24,
              fontWeight: FontWeight.w800,
            ),
          ),
          SizedBox(height: 16),
          Text(
            'Ekip paketiniz hazırlanıyor. Uygun ekipler teklif gönderebilecek.',
            style: TextStyle(color: AppTheme.textCream, height: 1.4),
          ),
        ],
      );
    }

    return StreamBuilder<List<TeamProjectOfferModel>>(
      stream: ref
          .read(customerTeamOfferServiceProvider)
          .watchActionableOffers(
            projectId: job.id,
            packageId: packageId,
            customerId: user?.uid ?? job.customerId,
          ),
      builder: (context, snap) {
        final offers = snap.data ?? const <TeamProjectOfferModel>[];
        final ready =
            offers.isNotEmpty ||
            job.customerActionType == 'review_team_offers' ||
            job.firestoreStatus == 'team_offers_received' ||
            job.teamDelegationStatus == 'offers_received';
        final multi = offers.length > 1;
        final title = !ready
            ? 'Ekip teklifi bekleniyor'
            : (multi ? 'Ekip Teklifleriniz Hazır' : 'Ekip Teklifiniz Hazır');
        final body = !ready
            ? 'Uygun ekipler tekliflerini hazırlıyor. Teklif geldiğinde burada görünecek.'
            : (multi
                  ? 'Projeniz için ${offers.length} ekip teklifi aldınız.'
                  : 'Projenizi üstlenmek isteyen ekip teklifini inceleyebilirsiniz.');
        final primary = multi
            ? 'Ekip Tekliflerini İncele'
            : 'Ekip Teklifini İncele';

        return ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            Text(
              'Aktif İşim',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 24,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.white12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w800,
                      fontSize: 18,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    body,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.8),
                      height: 1.4,
                    ),
                  ),
                  if (ready) ...[
                    const SizedBox(height: 12),
                    Text(
                      'Şu anda: Projeniz için ekip teklifi hazır.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.75),
                        fontSize: 13,
                      ),
                    ),
                    Text(
                      'Yapmanız gereken: Ekip teklifini inceleyin.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.75),
                        fontSize: 13,
                      ),
                    ),
                    Text(
                      'Sonraki adım: Ekibi seçtikten sonra proje kadrosu ve ödeme aşamasına geçilecektir.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.75),
                        fontSize: 13,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  if (ready)
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: () => _openOffers(context),
                        style: FilledButton.styleFrom(
                          backgroundColor: AppTheme.accentMustard,
                          foregroundColor: Colors.black,
                        ),
                        child: Text(primary),
                      ),
                    ),
                  const SizedBox(height: 8),
                  SizedBox(
                    width: double.infinity,
                    child: TextButton(
                      onPressed: () {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) =>
                                CustomerProjectScreen(parentJobId: job.id),
                          ),
                        );
                      },
                      child: Text(
                        'Proje Detayını Gör',
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.7),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            CustomerUniversalCancelSection(
              job: job,
              showPolicyBanner: false,
              onCancelled: () => ref.invalidate(currentUserModelProvider),
            ),
          ],
        );
      },
    );
  }
}

class _TerminalActiveJobEmptyState extends ConsumerStatefulWidget {
  const _TerminalActiveJobEmptyState({
    required this.job,
    this.embedded = false,
  });

  final JobCard job;
  final bool embedded;

  @override
  ConsumerState<_TerminalActiveJobEmptyState> createState() =>
      _TerminalActiveJobEmptyStateState();
}

class _TerminalActiveJobEmptyStateState
    extends ConsumerState<_TerminalActiveJobEmptyState> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _reconcile());
  }

  Future<void> _reconcile() async {
    try {
      await ref.read(firestoreServiceProvider).reconcileCustomerActiveFlow();
      if (mounted) {
        ref.invalidate(currentUserModelProvider);
      }
    } catch (error, stack) {
      debugPrint('CUSTOMER_TERMINAL_JOB_REDIRECTED reconcileFailed=$error');
      debugPrint('$stack');
    }
  }

  void _openHistory(BuildContext context) {
    Navigator.of(
      context,
    ).push(MaterialPageRoute<void>(builder: (_) => const MyJobsScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final cancelled = CustomerJobLifecycle.isCancelled(
      widget.job.firestoreStatus,
    );
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              cancelled ? Icons.cancel_outlined : Icons.check_circle_outline,
              color: AppTheme.accentMustard,
              size: 48,
            ),
            const SizedBox(height: 16),
            Text(
              cancelled
                  ? 'Bu iş talebi iptal edildi.\nAktif iş listenizde görünmez.'
                  : 'Bu iş talebi tamamlandı.\nAktif iş listenizde görünmez.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 16,
                height: 1.45,
              ),
            ),
            const SizedBox(height: 24),
            OutlinedButton(
              onPressed: () => _openHistory(context),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.accentMustard,
                side: BorderSide(
                  color: AppTheme.accentMustard.withValues(alpha: 0.55),
                ),
              ),
              child: const Text('İş Geçmişine Dön'),
            ),
          ],
        ),
      ),
    );
  }
}

class _CancelledSummaryCard extends StatelessWidget {
  const _CancelledSummaryCard({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    final cancelled = CustomerJobLifecycle.isCancelled(job.firestoreStatus);
    final statusLabel = JobStatusMapper.turkishLabel(
      job.firestoreStatus,
      job: job,
    );
    final eventAt = job.lastStatusAt ?? job.updatedAt;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                cancelled ? Icons.cancel_outlined : Icons.check_circle_outline,
                color: AppTheme.accentMustard,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  cancelled
                      ? 'Bu iş talebi iptal edildi.'
                      : 'Bu iş talebi sonuçlandı.',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            (job.serviceName?.isNotEmpty == true)
                ? job.serviceName!
                : job.title,
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
          ),
          const SizedBox(height: 8),
          Text(
            'Durum: $statusLabel',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 13,
            ),
          ),
          if (eventAt != null) ...[
            const SizedBox(height: 4),
            Text(
              cancelled
                  ? 'İptal tarihi: ${_formatDate(eventAt)}'
                  : 'Son güncelleme: ${_formatDate(eventAt)}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 13,
              ),
            ),
          ],
        ],
      ),
    );
  }

  String _formatDate(DateTime date) {
    final d = date.day.toString().padLeft(2, '0');
    final m = date.month.toString().padLeft(2, '0');
    return '$d.$m.${date.year}';
  }
}
