import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/child_job_scope.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../utils/feedback_utils.dart';
import 'customer_child_offers_screen.dart';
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
      appBar: AppBar(
        title: const Text('İş Detayı'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: childAsync.when(
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (e, _) => Center(
          child: Text('$e', style: const TextStyle(color: AppTheme.textCream)),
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
    final st = JobStatusMapper.normalize(child.firestoreStatus);
    String label = 'Geri Dön';
    Future<void> Function()? onTap;

    if (!blocked) {
      if (!child.scopeApprovedByCustomer &&
          (child.scope != null ||
              child.scopeSummary != null ||
              ProjectOrchestration.isScopeApprovalPending(child))) {
        label = 'Bilgileri Onayla';
        onTap = () async {
          await DiscoveryFlowService().approveChildJobScope(
            childJobId: child.id,
          );
          ref.invalidate(jobByIdProvider(child.id));
          if (context.mounted) {
            showThemedSnackBar(
              context,
              'Kapsam onaylandı.',
              type: FeedbackType.success,
            );
          }
        };
      } else if (ProjectOrchestration.isScopeApprovalPending(child) ||
          WorkPlanChildOrdering.isCandidateForApproval(
            child,
            all: orch?.orderedChildren ?? const [],
          )) {
        label = 'Teklif Almaya Aç';
        onTap = () async {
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
        };
      } else if (child.offerCount > 0 ||
          child.offerStatus == JobOfferStatus.offersReceived ||
          st == JobStatusValue.offerReceived) {
        label = 'Teklifleri İncele';
        onTap = () async {
          if (!context.mounted) return;
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => CustomerChildOffersScreen(
                parentJobId: parentJobId,
                childJobId: child.id,
              ),
            ),
          );
        };
      } else if (st == JobStatusValue.paymentPending ||
          child.acceptedOfferId != null) {
        label = 'Ödemeye Geç';
        onTap = () async {
          if (!context.mounted) return;
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => PaymentPendingScreen(
                jobId: child.id,
                acceptedOfferId: child.acceptedOfferId,
                acceptedProviderId: child.acceptedProviderId,
              ),
            ),
          );
        };
      }
    }

    return Column(
      children: [
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            onPressed: onTap == null
                ? () => Navigator.pop(context)
                : () async {
                    try {
                      await onTap!();
                    } catch (e) {
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          '$e',
                          type: FeedbackType.error,
                        );
                      }
                    }
                  },
            style: FilledButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            child: Text(
              label,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
        ),
        if (!child.scopeApprovedByCustomer) ...[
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
}
