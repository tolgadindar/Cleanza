import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/marketplace/workplan_child_ordering.dart';
import '../../core/theme/app_theme.dart';
import '../../core/time/job_timestamp_formatter.dart';
import '../../models/job_card.dart';
import '../../screens/customer_workplan_screen.dart';
import '../../services/discovery_flow_service.dart';
import '../../utils/feedback_utils.dart';
import 'discovery_report_summary_section.dart';

/// Keşif sonrası iş planı — müşteri onay bloğu.
class CustomerWorkPlanApprovalSection extends ConsumerStatefulWidget {
  const CustomerWorkPlanApprovalSection({super.key, required this.parentJob});

  final JobCard parentJob;

  @override
  ConsumerState<CustomerWorkPlanApprovalSection> createState() =>
      _CustomerWorkPlanApprovalSectionState();
}

class _CustomerWorkPlanApprovalSectionState
    extends ConsumerState<CustomerWorkPlanApprovalSection> {
  final _service = DiscoveryFlowService();
  bool _busy = false;

  bool get _needsApproval {
    final job = widget.parentJob;
    if (job.customerActionRequired) return true;
    final wp = job.workPlanStatus;
    return wp == 'waiting_customer_approval' ||
        wp == 'next_step_waiting_customer_approval' ||
        job.firestoreStatus == JobStatusValue.workplanWaitingCustomerApproval;
  }

  Future<void> _approve(List<String> ids) async {
    if (ids.isEmpty) return;
    setState(() => _busy = true);
    try {
      await _service.approveWorkPlanJobsForPublishing(
        parentJobId: widget.parentJob.id,
        childJobIds: ids,
      );
      if (mounted) {
        showThemedSnackBar(
          context,
          'İş kartı teklif almaya açıldı.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestRevision() async {
    String? selectedReason = 'Eksik iş adımı var';
    final noteCtrl = TextEditingController();
    final reasons = [
      'Eksik iş adımı var',
      'Yanlış kategori seçilmiş',
      'Açıklama eksik',
      'Sıralama yanlış',
      'Müşteri notu',
    ];

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Düzeltme Talep Et',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: selectedReason,
                dropdownColor: AppTheme.surfaceOlive,
                style: const TextStyle(color: AppTheme.textCream),
                items: reasons
                    .map((r) => DropdownMenuItem(value: r, child: Text(r)))
                    .toList(),
                onChanged: (v) => selectedReason = v,
                decoration: const InputDecoration(labelText: 'Neden'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: noteCtrl,
                maxLines: 3,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(
                  labelText: 'Not (opsiyonel)',
                  labelStyle: TextStyle(color: AppTheme.secondaryGrey),
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Gönder'),
          ),
        ],
      ),
    );

    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await _service.requestWorkPlanRevision(
        parentJobId: widget.parentJob.id,
        reason: selectedReason ?? '',
        note: noteCtrl.text.trim(),
      );
      if (mounted) {
        showThemedSnackBar(
          context,
          'Düzeltme talebiniz alındı.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.parentJob.discoveryReport == null &&
        (widget.parentJob.childJobIds == null ||
            widget.parentJob.childJobIds!.isEmpty)) {
      return const SizedBox.shrink();
    }

    return StreamBuilder<List<JobCard>>(
      stream: _service.watchChildJobs(widget.parentJob.id),
      builder: (context, snap) {
        final children = WorkPlanChildOrdering.sorted(
          snap.data ?? const <JobCard>[],
        );
        if (children.isEmpty && widget.parentJob.discoveryReport == null) {
          return const SizedBox.shrink();
        }

        final eligible = WorkPlanChildOrdering.firstEligibleGroup(children);
        final showParallel = eligible.length > 1;
        final waiting = children.where((c) {
          if (eligible.any((e) => e.id == c.id)) return false;
          if (c.customerApprovedForPublishing) return false;
          final st = JobStatusMapper.normalize(c.firestoreStatus);
          return st == JobStatusValue.waitingDependency ||
              st == JobStatusValue.draftWaitingCustomerApproval;
        }).toList();
        final published = children
            .where(
              (c) =>
                  c.customerApprovedForPublishing ||
                  JobStatusMapper.normalize(c.firestoreStatus) ==
                      JobStatusValue.readyForOffers,
            )
            .toList();
        final report = widget.parentJob.discoveryReport;

        return Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 16),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: AppTheme.accentMustard.withValues(alpha: 0.4),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Keşif Raporuna Göre İş Planınız Hazır',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Saha keşif raporuna göre işiniz adımlara ayrıldı. '
                'İlk iş adımını onayladığınızda uygun ustalardan teklif alınmaya başlanacaktır.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  height: 1.4,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => CustomerWorkPlanScreen(
                          parentJobId: widget.parentJob.id,
                        ),
                      ),
                    );
                  },
                  child: const Text('Raporu ve İş Planını İncele'),
                ),
              ),
              DiscoveryReportSummarySection(
                job: widget.parentJob,
                childJobs: children,
              ),
              if (children.isNotEmpty) ...[
                const Text(
                  'Oluşturulan iş adımları',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                ...children.map((c) => _childCard(c, children)),
              ],
              if (eligible.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(
                  showParallel
                      ? 'Aynı Anda Başlayabilecek İşler'
                      : 'İlk İş Adımı Hazır',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Keşif raporundaki ilk uygun iş adımı teklif almaya açılmak için onayınızı bekliyor.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    height: 1.4,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 8),
                ...eligible.map((c) {
                  final phase = WorkPlanChildOrdering.phaseSequenceLabel(c);
                  final name = WorkPlanChildOrdering.displayName(
                    c,
                    discoveryReport: report,
                  );
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      phase != null ? '• $name — $phase' : '• $name',
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 13,
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 12),
                if (_busy)
                  const LinearProgressIndicator(color: AppTheme.accentMustard),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed:
                        _busy || eligible.any((c) => c.catalogMappingRequired)
                        ? null
                        : () => _approve(eligible.map((c) => c.id).toList()),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                    ),
                    child: Text(
                      eligible.any((c) => c.catalogMappingRequired)
                          ? 'Hizmet tanımı kontrol ediliyor'
                          : showParallel
                          ? 'Bu İşleri Teklif Almaya Aç'
                          : 'Teklif Almaya Aç',
                    ),
                  ),
                ),
              ],
              if (widget.parentJob.isTestData == true &&
                  (widget.parentJob.testRunId?.isNotEmpty ?? false)) ...[
                const SizedBox(height: 12),
                if (widget.parentJob.customerExecutionModel ==
                    'step_by_step') ...[
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            setState(() => _busy = true);
                            try {
                              final res = await _service
                                  .prepareFirstWorkPlanJobs(
                                    parentJobId: widget.parentJob.id,
                                  );
                              if (mounted) {
                                showThemedSnackBar(
                                  context,
                                  'Hazırlanan işler: ${(res['preparedChildIds'] as List?)?.join(', ') ?? '—'}',
                                  type: FeedbackType.success,
                                );
                                setState(() {});
                              }
                            } catch (e) {
                              if (mounted) {
                                showThemedSnackBar(
                                  context,
                                  '$e',
                                  type: FeedbackType.error,
                                );
                              }
                            } finally {
                              if (mounted) setState(() => _busy = false);
                            }
                          },
                    child: const Text('İlk İş Kartını Hazırla'),
                  ),
                  const SizedBox(height: 8),
                ],
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          setState(() => _busy = true);
                          try {
                            final res = await _service
                                .mapProjectTradesToCatalog(
                                  parentJobId: widget.parentJob.id,
                                );
                            if (mounted) {
                              showThemedSnackBar(
                                context,
                                'Eşleşen: ${res['mappedTradeCount']}, '
                                'Çözülemeyen: ${res['unresolvedTradeCount']}, '
                                'Oluşturulan: ${res['createdChildCount']}, '
                                'Usta: ${res['matchingProviderCount']}',
                                type: FeedbackType.success,
                              );
                              setState(() {});
                            }
                          } catch (e) {
                            if (mounted) {
                              showThemedSnackBar(
                                context,
                                '$e',
                                type: FeedbackType.error,
                              );
                            }
                          } finally {
                            if (mounted) setState(() => _busy = false);
                          }
                        },
                  child: const Text('Proje İş Kalemlerini Kataloğa Eşleştir'),
                ),
              ],
              if (waiting.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text(
                  'Sırayla açılacak / bekleyen işler',
                  style: TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                ...waiting.map(
                  (c) => Text(
                    '• ${WorkPlanChildOrdering.displayName(c, discoveryReport: report)} (önceki işin tamamlanması bekleniyor)',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                      fontSize: 12.5,
                    ),
                  ),
                ),
              ],
              if (published.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(
                  'Teklif almaya açık: ${published.length} iş',
                  style: const TextStyle(
                    color: Colors.greenAccent,
                    fontSize: 12.5,
                  ),
                ),
              ],
              if (_needsApproval || children.isNotEmpty) ...[
                const SizedBox(height: 12),
                TextButton(
                  onPressed: _busy ? null : _requestRevision,
                  child: const Text(
                    'Düzeltme Talep Et',
                    style: TextStyle(color: Colors.orangeAccent),
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _childCard(JobCard c, List<JobCard> all) {
    final report = widget.parentJob.discoveryReport;
    final status = JobStatusMapper.turkishLabelForJob(c);
    final phase = WorkPlanChildOrdering.phaseSequenceLabel(c);
    final name = WorkPlanChildOrdering.displayName(c, discoveryReport: report);
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.25),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            name,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            c.description,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 12.5,
            ),
          ),
          const SizedBox(height: 6),
          FutureBuilder<String>(
            future: _availabilityLabel(c),
            builder: (context, snap) {
              final label = snap.data ?? '…';
              return Text(
                label,
                style: TextStyle(
                  color: AppTheme.accentMustard.withValues(alpha: 0.95),
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              );
            },
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              if (phase != null) _chip(phase),
              _chip(status),
              _chip('Teklif: ${c.offerCount}'),
              _chip(WorkPlanChildOrdering.dependencyStatusLabel(c, all)),
              if (c.canStartInParallel) _chip('Paralel'),
              _chip('Keşif raporundan oluşturuldu'),
              if (c.catalogMappingRequired) _chip('Katalog eşlemesi gerekli'),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            JobTimestampFormatter.createdLine(c.createdAt),
            style: const TextStyle(color: Colors.white38, fontSize: 11),
          ),
          if (c.publishedAt != null)
            Text(
              JobTimestampFormatter.publishedLine(c.publishedAt),
              style: const TextStyle(color: Colors.white38, fontSize: 11),
            ),
        ],
      ),
    );
  }

  Future<String> _availabilityLabel(JobCard c) async {
    if (c.catalogMappingRequired ||
        JobStatusMapper.normalize(c.firestoreStatus) ==
            JobStatusValue.catalogMappingRequired) {
      return 'Hizmet tanımı kontrol ediliyor';
    }
    final hasCatalog =
        (c.requiredTradeId?.isNotEmpty ?? false) ||
        (c.serviceId?.isNotEmpty ?? false) ||
        (c.categoryId?.isNotEmpty ?? false);
    if (!hasCatalog) return 'Hizmet tanımı kontrol ediliyor';
    final count = await _service.countMatchingProvidersForChild(c);
    if (count > 0) return 'Teklif almaya hazır';
    return 'Bölgenizde uygun usta ağı hazırlanıyor';
  }

  Widget _chip(String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        text,
        style: const TextStyle(color: AppTheme.accentMustard, fontSize: 11),
      ),
    );
  }
}
