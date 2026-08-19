import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/customer_active_flow.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../core/shell/shell_navigation.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../widgets/customer/discovery_report_summary_section.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/super_test/super_test_run_providers.dart';
import '../core/teams/customer_team_offer_query.dart';
import '../core/teams/team_constants.dart';
import '../core/teams/team_project_status_labels.dart';
import '../models/team_project_model.dart';
import '../services/team_service.dart';
import 'customer/customer_team_offers_screen.dart';
import 'customer/customer_team_project_payment_screen.dart';
import 'customer/customer_execution_method_change_screen.dart';
import 'customer_child_detail_screen.dart';
import 'customer_child_offers_screen.dart';
import 'customer_workplan_screen.dart';

/// Projem — tam proje alanı (Aktif İşim’den ayrı).
///
/// [parentJobId] opens that exact canonical parent project when provided.
/// Otherwise falls back to the customer’s active project / Super Test parent.
class CustomerProjectScreen extends ConsumerWidget {
  const CustomerProjectScreen({
    super.key,
    this.parentJobId,
    this.embedded = false,
  });

  /// Canonical parent project (`jobs` doc id). Prefer over active-flow resolution.
  final String? parentJobId;
  final bool embedded;

  /// Resolves which project document to load. Explicit [parentJobId] wins.
  @visibleForTesting
  static String? resolveProjectJobId({
    required String? parentJobId,
    required String? activeJobId,
    String? superTestParentJobId,
  }) {
    final explicit = parentJobId?.trim();
    if (explicit != null && explicit.isNotEmpty) return explicit;
    final active = activeJobId?.trim();
    if (active != null && active.isNotEmpty) return active;
    final superTest = superTestParentJobId?.trim();
    if (superTest != null && superTest.isNotEmpty) return superTest;
    return null;
  }

  /// If [jobId] points at a child work package, return its parent id.
  @visibleForTesting
  static String canonicalParentJobId({
    required String jobId,
    required String? parentDiscoveryJobId,
  }) {
    final parent = parentDiscoveryJobId?.trim();
    if (parent != null && parent.isNotEmpty && parent != jobId) {
      return parent;
    }
    return jobId;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(currentUserModelProvider);

    return userAsync.when(
      loading: () => _wrap(
        const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
      ),
      error: (e, _) => _wrap(
        Center(
          child: Text('$e', style: const TextStyle(color: AppTheme.textCream)),
        ),
      ),
      data: (user) {
        String? activeId = CustomerActiveFlow.activeJobId(user);
        String? superTestId;
        if ((activeId == null || activeId.isEmpty) &&
            SuperTestGate.isEligibleUser(user)) {
          superTestId =
              SuperTestSession.activeSuperTestParentJobId?.trim() ??
              user?.activeSuperTestParentJobId?.trim() ??
              ref.watch(superTestParentJobIdProvider);
        }
        final jobId = resolveProjectJobId(
          parentJobId: parentJobId,
          activeJobId: activeId,
          superTestParentJobId: superTestId,
        );
        if (jobId == null || jobId.isEmpty) {
          return _wrap(
            const Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'Henüz bir projeniz yok.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppTheme.textCream),
                ),
              ),
            ),
          );
        }
        final jobAsync = ref.watch(jobByIdProvider(jobId));
        return jobAsync.when(
          loading: () => _wrap(
            const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          ),
          error: (e, _) => _wrap(
            Center(
              child: Text(
                '$e',
                style: const TextStyle(color: AppTheme.textCream),
              ),
            ),
          ),
          data: (job) {
            if (job == null) {
              return _wrap(
                const Center(
                  child: Text(
                    'Proje bulunamadı.',
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                ),
              );
            }
            final parentId = canonicalParentJobId(
              jobId: job.id,
              parentDiscoveryJobId: job.parentDiscoveryJobId,
            );
            if (parentId != job.id) {
              final parentAsync = ref.watch(jobByIdProvider(parentId));
              return parentAsync.when(
                loading: () => _wrap(
                  const Center(
                    child: CircularProgressIndicator(
                      color: AppTheme.accentMustard,
                    ),
                  ),
                ),
                error: (e, _) => _wrap(
                  Center(
                    child: Text(
                      '$e',
                      style: const TextStyle(color: AppTheme.textCream),
                    ),
                  ),
                ),
                data: (parentJob) {
                  if (parentJob == null) {
                    return _wrap(
                      const Center(
                        child: Text(
                          'Proje bulunamadı.',
                          style: TextStyle(color: AppTheme.textCream),
                        ),
                      ),
                    );
                  }
                  return _wrap(_ProjectBody(job: parentJob));
                },
              );
            }
            return _wrap(_ProjectBody(job: job));
          },
        );
      },
    );
  }

  Widget _wrap(Widget child) {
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
        title: 'Projem',
      ),
      body: child,
    );
  }
}

class _ProjectBody extends ConsumerStatefulWidget {
  const _ProjectBody({required this.job});

  final JobCard job;

  @override
  ConsumerState<_ProjectBody> createState() => _ProjectBodyState();
}

class _ProjectBodyState extends ConsumerState<_ProjectBody> {
  bool _showDetails = false;

  JobCard get job => widget.job;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<JobCard>>(
      stream: DiscoveryFlowService().watchChildJobs(job.id),
      builder: (context, snap) {
        final children = snap.data ?? const <JobCard>[];
        final orch = ProjectOrchestration.calculate(
          parent: job,
          children: children,
          discoveryReport: job.discoveryReport,
        );
        final activeName = orch.activeChild == null
            ? '—'
            : WorkPlanChildOrdering.displayName(
                orch.activeChild!,
                discoveryReport: job.discoveryReport,
              );
        final nextName = orch.nextChild == null
            ? '—'
            : WorkPlanChildOrdering.displayName(
                orch.nextChild!,
                discoveryReport: job.discoveryReport,
              );

        return ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            const Text(
              'Projem',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 24,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 16),
            if (CustomerTeamOfferQuery.isTeamExecutionProject(job)) ...[
              _card(
                title: 'Çalışma Yöntemi',
                child: CustomerTeamOfferQuery.shouldShowTeamPaymentAction(job)
                    ? _TeamPaymentPendingCard(job: job)
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Ekip ile İlerle',
                            style: TextStyle(
                              color: AppTheme.accentMustard,
                              fontWeight: FontWeight.w800,
                              fontSize: 17,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'Projeniz, onaylı bir ekibin tüm aşamaları yönetmesi '
                            'için ekip tekliflerine açıldı.',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.85),
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 14),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: () {
                                final packageId =
                                    CustomerTeamOfferQuery.resolvePackageId(
                                      project: job,
                                    );
                                if (packageId == null || packageId.isEmpty) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(
                                      content: Text(
                                        'Ekip paketi henüz hazır değil.',
                                      ),
                                    ),
                                  );
                                  return;
                                }
                                Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => CustomerTeamOffersScreen(
                                      projectId: job.id,
                                      packageId: packageId,
                                    ),
                                  ),
                                );
                              },
                              style: FilledButton.styleFrom(
                                backgroundColor: AppTheme.accentMustard,
                                foregroundColor: Colors.black,
                              ),
                              child: const Text('Ekip Tekliflerini İncele'),
                            ),
                          ),
                        ],
                      ),
              ),
              const SizedBox(height: 12),
            ],
            _card(
              title: 'Proje Özeti',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    job.serviceName?.isNotEmpty == true
                        ? job.serviceName!
                        : (job.title.isNotEmpty ? job.title : job.category),
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 10),
                  _kv('İlerleme', '%${orch.progressPercent}'),
                  _kv(
                    'Tamamlanan',
                    '${orch.completedChildCount} / ${orch.totalRequiredChildCount}',
                  ),
                  if (!CustomerTeamOfferQuery.isTeamExecutionProject(job)) ...[
                    _kv('Aktif adım', activeName),
                    _kv('Sıradaki adım', nextName),
                  ],
                  _kv(
                    'Çalışma modeli',
                    CustomerTeamOfferQuery.isTeamExecutionProject(job)
                        ? 'Ekip ile İlerle'
                        : job.customerExecutionModel == 'step_by_step'
                        ? 'Adım Adım'
                        : 'Seçilmedi',
                  ),
                  if (job.updatedAt != null)
                    _kv(
                      'Son güncelleme',
                      JobTimestampFormatter.exact(job.updatedAt),
                    ),
                ],
              ),
            ),
            if (CustomerTeamOfferQuery.isTeamExecutionProject(job)) ...[
              const SizedBox(height: 12),
              _card(
                title: 'Proje Planı',
                child: Column(
                  children: [
                    for (final c in orch.orderedChildren)
                      _planRow(context, c, orch),
                    if (orch.orderedChildren.isEmpty)
                      const Text(
                        'İş planı adımları henüz oluşmadı.',
                        style: TextStyle(color: AppTheme.textCream),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              Center(
                child: TextButton(
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => CustomerExecutionMethodChangeScreen(
                          projectId: job.id,
                          currentExecutionModel: 'team',
                        ),
                      ),
                    );
                  },
                  child: Text(
                    'Çalışma Yöntemini Değiştir',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.55),
                      fontSize: 13,
                      decoration: TextDecoration.underline,
                      decorationColor: AppTheme.textCream.withValues(
                        alpha: 0.4,
                      ),
                    ),
                  ),
                ),
              ),
            ] else ...[
              TextButton(
                onPressed: () => setState(() => _showDetails = !_showDetails),
                child: Text(
                  _showDetails ? 'Detayları Gizle' : 'Detayları Göster',
                ),
              ),
              if (_showDetails) ...[
                _card(
                  title: 'Keşif Raporu',
                  child: job.discoveryReport == null
                      ? const Text(
                          'Keşif raporu henüz yok.',
                          style: TextStyle(color: AppTheme.textCream),
                        )
                      : DiscoveryReportSummarySection(
                          job: job,
                          childJobs: children,
                        ),
                ),
                _card(
                  title: 'İş Planı',
                  child: Column(
                    children: [
                      for (final c in orch.orderedChildren)
                        _planRow(context, c, orch),
                      if (orch.orderedChildren.isEmpty)
                        const Text(
                          'İş planı adımları henüz oluşmadı.',
                          style: TextStyle(color: AppTheme.textCream),
                        ),
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: () {
                          Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) =>
                                  CustomerWorkPlanScreen(parentJobId: job.id),
                            ),
                          );
                        },
                        child: const Text('Tam iş planını aç'),
                      ),
                    ],
                  ),
                ),
                _card(
                  title: 'Proje Teklifleri',
                  child: _ProjectOffersSection(
                    parent: job,
                    children: orch.orderedChildren,
                  ),
                ),
                _card(
                  title: 'Ödemeler',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      for (final c in orch.orderedChildren.where(
                        (c) =>
                            c.paymentStatus == PaymentStatus.odemeAlindi ||
                            c.paymentStatus == PaymentStatus.mockPaid ||
                            JobStatusMapper.normalize(c.firestoreStatus) ==
                                JobStatusValue.paymentPending,
                      ))
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Text(
                            '${WorkPlanChildOrdering.displayName(c, discoveryReport: job.discoveryReport)} — '
                            '${JobStatusMapper.turkishLabelForJob(c)}',
                            style: const TextStyle(color: AppTheme.textCream),
                          ),
                        ),
                      if (orch.orderedChildren.every(
                        (c) =>
                            c.paymentStatus != PaymentStatus.odemeAlindi &&
                            c.paymentStatus != PaymentStatus.mockPaid &&
                            JobStatusMapper.normalize(c.firestoreStatus) !=
                                JobStatusValue.paymentPending,
                      ))
                        const Text(
                          'Henüz ödeme kaydı yok.',
                          style: TextStyle(color: AppTheme.textCream),
                        ),
                    ],
                  ),
                ),
                _card(
                  title: 'Fotoğraf / Video',
                  child: Text(
                    (job.mediaCount ?? job.imageUrls?.length ?? 0) > 0
                        ? '${job.mediaCount ?? job.imageUrls?.length} medya kaydı'
                        : 'Henüz medya yok.',
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                ),
                _card(
                  title: 'Zaman Çizelgesi',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      for (final c in orch.orderedChildren)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Text(
                            '${WorkPlanChildOrdering.phaseSequenceLabel(c) ?? ''} · '
                            '${WorkPlanChildOrdering.displayName(c, discoveryReport: job.discoveryReport)}\n'
                            '${JobStatusMapper.turkishLabelForJob(c)}',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.9),
                              height: 1.35,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                _card(
                  title: 'Sorun / Destek',
                  child: const Text(
                    'Sorun yaşarsanız Profil → Destek üzerinden bize yazın.',
                    style: TextStyle(color: AppTheme.textCream, height: 1.4),
                  ),
                ),
              ],
            ],
          ],
        );
      },
    );
  }

  Widget _planRow(
    BuildContext context,
    JobCard c,
    ProjectOrchestrationSnapshot orch,
  ) {
    final name = WorkPlanChildOrdering.displayName(
      c,
      discoveryReport: job.discoveryReport,
    );
    final active = orch.activeChild?.id == c.id;
    final blocked = ProjectOrchestration.isOfferDependencyBlocked(
      c,
      orch.orderedChildren,
    );
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(
        name,
        style: TextStyle(
          color: active ? AppTheme.accentMustard : AppTheme.textCream,
          fontWeight: active ? FontWeight.w700 : FontWeight.w500,
        ),
      ),
      subtitle: Text(
        [
          JobStatusMapper.turkishLabelForJob(c),
          if (blocked) 'Önceki aşamanın tamamlanması bekleniyor',
          if (c.offerCount > 0) '${c.offerCount} teklif',
        ].join(' · '),
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.7),
          fontSize: 12,
        ),
      ),
      trailing: const Icon(Icons.chevron_right, color: AppTheme.textCream),
      onTap: () {
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => CustomerChildDetailScreen(
              parentJobId: job.id,
              childJobId: c.id,
            ),
          ),
        );
      },
    );
  }

  Widget _card({required String title, required Widget child}) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w800,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }

  Widget _kv(String k, String v) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              k,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 13,
              ),
            ),
          ),
          Expanded(
            child: Text(
              v,
              style: const TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
                fontSize: 13,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ProjectOffersSection extends ConsumerWidget {
  const _ProjectOffersSection({required this.parent, required this.children});

  final JobCard parent;
  final List<JobCard> children;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final withOffers = children.where((c) => c.offerCount > 0).toList();
    if (withOffers.isEmpty) {
      return const Text(
        'Henüz proje teklifi yok.',
        style: TextStyle(color: AppTheme.textCream),
      );
    }
    return Column(
      children: [
        for (final c in withOffers)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(
              WorkPlanChildOrdering.displayName(
                c,
                discoveryReport: parent.discoveryReport,
              ),
              style: const TextStyle(color: AppTheme.textCream),
            ),
            subtitle: Text(
              ProjectOrchestration.isOfferDependencyBlocked(c, children)
                  ? 'Önceki aşamanın tamamlanması bekleniyor · ${c.offerCount} teklif'
                  : '${c.offerCount} teklif',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 12,
              ),
            ),
            trailing: const Icon(
              Icons.chevron_right,
              color: AppTheme.textCream,
            ),
            onTap: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => CustomerChildOffersScreen(
                    parentJobId: parent.id,
                    childJobId: c.id,
                  ),
                ),
              );
            },
          ),
      ],
    );
  }
}

class _TeamPaymentPendingCard extends ConsumerWidget {
  const _TeamPaymentPendingCard({required this.job});

  final JobCard job;

  void _openPayment(BuildContext context, {String? offerId}) {
    WorkspaceShellScope.openOrPush<void>(
      context: context,
      title: 'Proje Ödemesi',
      selectDestinationId: 'project',
      embeddedPage: CustomerTeamProjectPaymentScreen(
        parentJobId: job.id,
        offerId: offerId ?? job.selectedTeamOfferId,
        teamProjectId: job.selectedTeamProjectId,
        embedded: true,
      ),
      fullScreenPage: CustomerTeamProjectPaymentScreen(
        parentJobId: job.id,
        offerId: offerId ?? job.selectedTeamOfferId,
        teamProjectId: job.selectedTeamProjectId,
        embedded: false,
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final customerId = user?.uid.trim() ?? '';
    final teamProjectId = job.selectedTeamProjectId?.trim() ?? '';

    return StreamBuilder<TeamProjectModel?>(
      stream: ref
          .read(teamServiceProvider)
          .watchTeamProjectByParent(
            job.id,
            customerId: customerId.isEmpty ? null : customerId,
            teamProjectId: teamProjectId.isEmpty ? null : teamProjectId,
          ),
      builder: (context, snap) {
        final project = snap.data;
        final teamName = project?.teamNameSnapshot?.trim();
        final amount = project?.customerTotal ?? 0;
        final paid =
            project != null &&
            project.status != TeamProjectStatus.paymentPending &&
            (project.paymentStatus == 'mock_paid' ||
                project.isMockPayment == true);
        final statusLine = project == null
            ? 'Müşteri ödemesi bekleniyor'
            : (paid
                  ? TeamProjectStatusLabels.customerFacing(project.status)
                  : 'Müşteri ödemesi bekleniyor');

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Ekip seçildi',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w800,
                fontSize: 17,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              statusLine,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                fontWeight: FontWeight.w600,
              ),
            ),
            if (teamName != null && teamName.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Seçilen ekip: $teamName',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                ),
              ),
            ],
            if (amount > 0) ...[
              const SizedBox(height: 6),
              Text(
                'Ödenecek tutar: ${amount.toStringAsFixed(0)} TL',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
            const SizedBox(height: 14),
            if (!paid)
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () => _openPayment(
                    context,
                    offerId: project?.selectedTeamOfferId,
                  ),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: Colors.black,
                  ),
                  child: const Text('Ödemeye Geç'),
                ),
              )
            else
              Text(
                'Ödeme alındı. Ekip planlamaya geçti.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                ),
              ),
          ],
        );
      },
    );
  }
}
