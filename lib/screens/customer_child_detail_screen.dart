import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/errors/safe_user_error.dart';
import '../core/marketplace/child_job_scope.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/orchestration/current_action_resolver.dart';
import '../core/orchestration/current_action_result.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/orchestration/current_action_directive_card.dart';
import 'customer_child_offers_screen.dart';
import 'customer_quality_review_screen.dart';
import 'payment_pending_screen.dart';

/// Müşteri alt iş detayı — kapsam ve durum aksiyonu.
class CustomerChildDetailScreen extends ConsumerWidget {
  const CustomerChildDetailScreen({
    super.key,
    required this.parentJobId,
    required this.childJobId,
  });

  final String parentJobId;
  final String childJobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final childAsync = ref.watch(jobByIdProvider(childJobId));
    final parentAsync = ref.watch(jobByIdProvider(parentJobId));

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'İş Detayı',
      ),
      body: childAsync.when(
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (e, _) => Center(
          child: Text(
            SafeUserError.messageFor(e),
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
        data: (child) {
          if (child == null) {
            return const Center(
              child: Text(
                'İş bulunamadı.',
                style: TextStyle(color: AppTheme.textCream),
              ),
            );
          }
          return StreamBuilder<List<JobCard>>(
            stream: DiscoveryFlowService().watchChildJobs(parentJobId),
            builder: (context, snap) {
              final siblings = snap.data ?? const <JobCard>[];
              final parent = parentAsync.valueOrNull;
              final scope = ChildJobScope.fromJob(
                child,
                discoveryReport: parent?.discoveryReport,
                siblings: siblings,
              );
              final orch = parent == null
                  ? null
                  : ProjectOrchestration.calculate(
                      parent: parent,
                      children: siblings,
                      discoveryReport: parent.discoveryReport,
                    );
              final blocked = ProjectOrchestration.isOfferDependencyBlocked(
                child,
                siblings,
              );
              return ListView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
                children: [
                  Text(
                    scope.title,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    JobStatusMapper.turkishLabelForJob(child),
                    style: const TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (blocked) ...[
                    const SizedBox(height: 12),
                    _banner(
                      'Bu teklif sonraki bir iş aşamasına aittir.',
                      'Teklif saklandı. Önce önceki iş adımlarının tamamlanması gerekiyor.',
                    ),
                  ],
                  const SizedBox(height: 18),
                  _section('Bu İşte Ne Yapılacak?', scope.workItems),
                  _section('Nerede Yapılacak?', scope.exactLocations),
                  if (scope.measurements.isNotEmpty)
                    _mapSection('Ölçü ve Adetler', scope.measurements),
                  _section(
                    'Önce Tamamlanması Gereken İşler',
                    scope.dependencies.isEmpty
                        ? ['Bağımlılık yok']
                        : scope.dependencies,
                  ),
                  _section('Malzeme Bilgisi', [
                    if (scope.requiredMaterials.isNotEmpty)
                      ...scope.requiredMaterials,
                    if (scope.materialResponsibility != null)
                      'Sorumluluk: ${scope.materialResponsibility}',
                    if (scope.requiredMaterials.isEmpty &&
                        scope.materialResponsibility == null)
                      'Keşif notuna göre belirlenecek',
                  ]),
                  if (scope.estimatedDuration != null)
                    _section('Tahmini Süre', [scope.estimatedDuration!]),
                  if (scope.operatorNotes != null &&
                      scope.operatorNotes!.trim().isNotEmpty)
                    _section('Keşif Operatörü Notu', [scope.operatorNotes!]),
                  if (scope.risks.isNotEmpty) _section('Riskler', scope.risks),
                  const SizedBox(height: 16),
                  _primaryAction(context, ref, child, orch, blocked),
                ],
              );
            },
          );
        },
      ),
    );
  }

  Widget _banner(String title, String body) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.orange.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.orangeAccent.withValues(alpha: 0.5)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            body,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              height: 1.4,
            ),
          ),
        ],
      ),
    );
  }

  Widget _section(String title, List<String> items) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 8),
          ...items.map(
            (e) => Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    '• ',
                    style: TextStyle(color: AppTheme.accentMustard),
                  ),
                  Expanded(
                    child: Text(
                      e,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.9),
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _mapSection(String title, Map<String, String> map) {
    return _section(
      title,
      map.entries.map((e) => '${e.key}: ${e.value}').toList(),
    );
  }

  Widget _primaryAction(
    BuildContext context,
    WidgetRef ref,
    JobCard child,
    ProjectOrchestrationSnapshot? orch,
    bool blocked,
  ) {
    final directive = _resolveChildDirective(child, orch, blocked);

    return Column(
      children: [
        CurrentActionDirectiveCard(
          result: directive,
          onPrimaryAction: !directive.isExecutable
              ? null
              : () async {
                  try {
                    await _executeChildDirective(
                      context,
                      ref,
                      child,
                      orch,
                      directive,
                    );
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(
                        context,
                        SafeUserError.messageFor(e),
                        type: FeedbackType.error,
                      );
                    }
                  }
                },
        ),
        if (!child.scopeApprovedByCustomer &&
            directive.currentPrimaryActionKey == 'approve_child_scope') ...[
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: () {
              showThemedSnackBar(
                context,
                'Düzeltme talebiniz operatöre iletilecek.',
                type: FeedbackType.info,
              );
            },
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.textCream,
              side: BorderSide(
                color: AppTheme.accentMustard.withValues(alpha: 0.5),
              ),
            ),
            child: const Text('Düzeltme İste'),
          ),
        ],
      ],
    );
  }

  CurrentActionResult _resolveChildDirective(
    JobCard child,
    ProjectOrchestrationSnapshot? orch,
    bool blocked,
  ) {
    final base = CurrentActionResolveContext(
      actorKey: 'supertest:customer',
      workspace: 'customer',
      authenticatedUid: child.customerId,
      subjectType: 'work_package',
      subjectId: child.id,
      job: child,
      isTestData: child.isTestData == true,
      testRunId: child.testRunId,
    );

    if (blocked) {
      return CurrentActionResolver.resolve(
        CurrentActionResolveContext(
          actorKey: base.actorKey,
          workspace: base.workspace,
          authenticatedUid: base.authenticatedUid,
          subjectType: base.subjectType,
          subjectId: child.id,
          job: child,
          canonicalStateKey: 'waiting_dependency',
        ),
      );
    }

    if (!child.scopeApprovedByCustomer &&
        (child.scope != null ||
            child.scopeSummary != null ||
            ProjectOrchestration.isScopeApprovalPending(child))) {
      return const CurrentActionResult(
        actorKey: 'supertest:customer',
        workspace: 'customer',
        subjectType: 'work_package',
        currentStateKey: 'scope_approval_pending',
        currentPrimaryActionKey: 'approve_child_scope',
        labelTr: 'Bilgileri Onayla',
        descriptionTr: 'Paket kapsamını onaylayın.',
        isExecutable: true,
        routeTarget: 'approve_child_scope',
      );
    }

    if (ProjectOrchestration.isScopeApprovalPending(child) ||
        WorkPlanChildOrdering.isCandidateForApproval(
          child,
          all: orch?.orderedChildren ?? const [],
        )) {
      return const CurrentActionResult(
        actorKey: 'supertest:customer',
        workspace: 'customer',
        subjectType: 'work_package',
        currentStateKey: 'publish_pending',
        currentPrimaryActionKey: 'publish_for_offers',
        labelTr: 'Teklif Almaya Aç',
        descriptionTr: 'Bu iş paketini tekliflere açın.',
        isExecutable: true,
        routeTarget: 'publish_offers',
      );
    }

    return CurrentActionResolver.fromJob(child, base: base);
  }

  Future<void> _executeChildDirective(
    BuildContext context,
    WidgetRef ref,
    JobCard child,
    ProjectOrchestrationSnapshot? orch,
    CurrentActionResult directive,
  ) async {
    switch (directive.currentPrimaryActionKey) {
      case 'approve_child_scope':
        await DiscoveryFlowService().approveChildJobScope(childJobId: child.id);
        ref.invalidate(jobByIdProvider(child.id));
        if (context.mounted) {
          showThemedSnackBar(
            context,
            'Kapsam onaylandı.',
            type: FeedbackType.success,
          );
        }
        return;
      case 'publish_for_offers':
        await DiscoveryFlowService().approveWorkPlanJobsForPublishing(
          parentJobId: parentJobId,
          childJobIds: [child.id],
        );
        ref.invalidate(jobByIdProvider(parentJobId));
        if (context.mounted) {
          showThemedSnackBar(
            context,
            'İş teklif almaya açıldı.',
            type: FeedbackType.success,
          );
        }
        return;
      case CurrentActionKeys.reviewOffers:
        if (!context.mounted) return;
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => CustomerChildOffersScreen(
              parentJobId: parentJobId,
              childJobId: child.id,
            ),
          ),
        );
        return;
      case CurrentActionKeys.completePayment:
        if (!context.mounted) return;
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => PaymentPendingScreen(
              jobId: child.id,
              acceptedOfferId: child.acceptedOfferId,
              acceptedProviderId: child.acceptedProviderId,
            ),
          ),
        );
        return;
      case CurrentActionKeys.approveQuality:
        if (!context.mounted) return;
        final changed = await Navigator.push<bool>(
          context,
          MaterialPageRoute(
            builder: (_) => CustomerQualityReviewScreen(jobId: child.id),
          ),
        );
        if (changed == true) ref.invalidate(jobByIdProvider(child.id));
        return;
      default:
        if (context.mounted) Navigator.pop(context);
    }
  }
}
