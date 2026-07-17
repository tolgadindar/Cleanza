import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/customer_active_flow.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/shell/shell_navigation.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../widgets/customer/customer_execution_model_section.dart';
import '../widgets/customer/customer_job_actions_bar.dart';
import '../widgets/customer/customer_team_project_section.dart';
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
import 'customer_workplan_screen.dart';
import 'job_detail_screen.dart';
import 'payment_pending_screen.dart';

/// Aktif İşim — yalnızca güncel müşteri aksiyonu.
class CustomerActiveFlowScreen extends ConsumerWidget {
  const CustomerActiveFlowScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(currentUserModelProvider);

    return userAsync.when(
      loading: () => _wrap(
        context,
        const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
      ),
      error: (e, _) => _wrap(
        context,
        Center(
          child: Text(
            'Hata: $e',
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
      ),
      data: (user) {
        String? jobId = CustomerActiveFlow.activeJobId(user);
        if ((jobId == null || jobId.isEmpty) &&
            SuperTestGate.isEligibleUser(user)) {
          jobId =
              SuperTestSession.activeSuperTestParentJobId?.trim() ??
              user?.activeSuperTestParentJobId?.trim() ??
              ref.watch(superTestParentJobIdProvider);
        }
        final hasFlow =
            CustomerActiveFlow.hasActiveFlow(user) ||
            (SuperTestGate.isEligibleUser(user) &&
                jobId != null &&
                jobId.isNotEmpty);
        if (!hasFlow) {
          return _wrap(
            context,
            const Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'Şu an devam eden bir işiniz yok.\n'
                  'Yeni iş oluşturmak için Ana Sayfa’dan kategori seçin.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppTheme.textCream, height: 1.45),
                ),
              ),
            ),
          );
        }
        if (jobId == null) {
          return _wrap(
            context,
            const Center(
              child: Text(
                'Aktif iş kaydı eksik. Destek ile iletişime geçin.',
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          );
        }
        final jobAsync = ref.watch(jobByIdProvider(jobId));
        return jobAsync.when(
          loading: () => _wrap(
            context,
            const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          ),
          error: (e, _) => _wrap(
            context,
            Center(
              child: Text(
                'İş yüklenemedi: $e',
                style: const TextStyle(color: AppTheme.textCream),
              ),
            ),
          ),
          data: (job) {
            if (job == null) {
              return _wrap(
                context,
                const Center(
                  child: Text(
                    'Aktif iş bulunamadı.',
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                ),
              );
            }
            return _wrap(context, _ActiveJobBody(job: job));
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
      appBar: AppBar(
        title: const Text('Aktif İşim'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: child,
    );
  }
}

class _ActiveJobBody extends ConsumerWidget {
  const _ActiveJobBody({required this.job});

  final JobCard job;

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
            const Text(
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
          ],
        );
      }

      return _TeamOfferReadyBody(job: job);
    }

    if (needsModel) {
      return ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
        children: [
          const Text(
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
            const Text(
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
                style: const TextStyle(
                  color: Colors.white38,
                  fontSize: 12,
                  height: 1.35,
                ),
              ),
            ),
            const SizedBox(height: 16),
            _guidanceBlock(
              now: orch.nowLabel,
              need: orch.needToDoLabel,
              next: orch.nextStepLabel,
            ),
            const SizedBox(height: 18),
            _currentActionCard(context, ref, orch),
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
            CustomerJobActionsBar(
              job: job,
              showPolicyBanner: false,
              onCancelled: () => ref.invalidate(currentUserModelProvider),
            ),
          ],
        );
      },
    );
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
          style: const TextStyle(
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
    ProjectOrchestrationSnapshot orch,
  ) {
    final parallel = orch.hasParallelChoice;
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
            orch.phaseLabel,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            orch.actionTitle,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          if (parallel) ...[
            const SizedBox(height: 10),
            ...orch.activeGroup.map(
              (c) => Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Row(
                  children: [
                    const Icon(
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
                        style: const TextStyle(color: AppTheme.textCream),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 10),
          Text(
            orch.actionExplanation,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              height: 1.45,
              fontSize: 14,
            ),
          ),
          const SizedBox(height: 16),
          if (parallel) ...[
            SizedBox(
              width: double.infinity,
              child: FilledButton(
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
          ] else
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () => _onPrimary(context, ref, orch),
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: Text(
                  orch.primaryButtonLabel,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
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
        ).showSnackBar(SnackBar(content: Text('$e')));
      }
    }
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
            ).showSnackBar(SnackBar(content: Text('$e')));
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
        children: const [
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
            const Text(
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
                    style: const TextStyle(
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
          ],
        );
      },
    );
  }
}
