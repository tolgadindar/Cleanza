import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/discovery/discovery_measurement_labels.dart';
import '../core/errors/safe_user_error.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/customer/customer_job_actions_bar.dart';
import '../widgets/customer/customer_execution_model_section.dart';
import '../widgets/customer/discovery_report_summary_section.dart';
import 'customer/customer_execution_method_change_screen.dart';

/// Dedicated customer screen: Keşif Raporu ve İş Planı.
class CustomerWorkPlanScreen extends ConsumerStatefulWidget {
  const CustomerWorkPlanScreen({super.key, required this.parentJobId});

  final String parentJobId;

  @override
  ConsumerState<CustomerWorkPlanScreen> createState() =>
      _CustomerWorkPlanScreenState();
}

class _CustomerWorkPlanScreenState
    extends ConsumerState<CustomerWorkPlanScreen> {
  final _service = DiscoveryFlowService();
  bool _busy = false;

  Future<void> _approve(String parentId, List<String> ids) async {
    if (ids.isEmpty) return;
    setState(() => _busy = true);
    try {
      await _service.approveWorkPlanJobsForPublishing(
        parentJobId: parentId,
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
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(e),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestRevision(String parentId) async {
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
        title: Text(
          'Düzeltme Talep Et',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            DropdownButtonFormField<String>(
              initialValue: selectedReason,
              dropdownColor: AppTheme.surfaceOlive,
              style: TextStyle(color: AppTheme.textCream),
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
              style: TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: 'Not (opsiyonel)',
                labelStyle: TextStyle(color: AppTheme.secondaryGrey),
              ),
            ),
          ],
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
        parentJobId: parentId,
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
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(e),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _sectionTitle(String title) {
    return Padding(
      padding: const EdgeInsets.only(top: 18, bottom: 8),
      child: Text(
        title,
        style: TextStyle(
          color: AppTheme.accentMustard,
          fontWeight: FontWeight.w700,
          fontSize: 15,
        ),
      ),
    );
  }

  Widget _childTile(
    JobCard c, {
    required String badge,
    required JobCard parent,
    required List<JobCard> all,
  }) {
    final report = parent.discoveryReport;
    final name = WorkPlanChildOrdering.displayName(c, discoveryReport: report);
    final phaseLabel = WorkPlanChildOrdering.phaseSequenceLabel(c);
    final depLabel = WorkPlanChildOrdering.dependencyStatusLabel(c, all);
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.25),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            name,
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            badge,
            style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
          ),
          if (phaseLabel != null)
            Text(
              phaseLabel,
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.54), fontSize: 12),
            ),
          Text(
            depLabel,
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.54), fontSize: 12),
          ),
          Text(
            'Teklif sayısı: ${c.offerCount}',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.54), fontSize: 12),
          ),
          Text(
            JobTimestampFormatter.createdLine(c.createdAt),
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.38), fontSize: 11),
          ),
          if (c.publishedAt != null)
            Text(
              JobTimestampFormatter.publishedLine(c.publishedAt),
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.38), fontSize: 11),
            ),
          const SizedBox(height: 4),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            decoration: BoxDecoration(
              color: AppTheme.accentMustard.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              'Keşif raporundan oluşturuldu',
              style: TextStyle(color: AppTheme.accentMustard, fontSize: 11),
            ),
          ),
        ],
      ),
    );
  }

  Widget _approvalCard({
    required JobCard parent,
    required List<JobCard> group,
    required List<JobCard> all,
  }) {
    final report = parent.discoveryReport;
    final parallel = group.length > 1;
    final measurementRows = DiscoveryMeasurementLabels.formatRows(
      report?['measurements'],
    );

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 8, bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard, width: 1.2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            parallel ? 'Aynı Anda Başlayabilecek İşler' : 'İlk İş Adımı Hazır',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 17,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Keşif raporundaki ilk uygun iş adımı teklif almaya açılmak için onayınızı bekliyor.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          ...group.map((c) {
            final name = WorkPlanChildOrdering.displayName(
              c,
              discoveryReport: report,
            );
            final phase = WorkPlanChildOrdering.phaseSequenceLabel(c);
            final deps = c.dependencyJobIds ?? const [];
            final parallelPeers = all
                .where(
                  (o) =>
                      o.id != c.id &&
                      o.canStartInParallel &&
                      o.phaseIndex == c.phaseIndex,
                )
                .map(
                  (o) => WorkPlanChildOrdering.displayName(
                    o,
                    discoveryReport: report,
                  ),
                )
                .toList();
            return Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'İş adı: $name',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (c.description.trim().isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Açıklama: ${c.description.trim()}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.85),
                        height: 1.35,
                        fontSize: 13,
                      ),
                    ),
                  ],
                  if (phase != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      phase,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 12.5,
                      ),
                    ),
                  ],
                  Text(
                    deps.isEmpty
                        ? 'Önceki bağımlılık: Yok'
                        : 'Önceki bağımlılık: ${WorkPlanChildOrdering.dependencyStatusLabel(c, all)}',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                      fontSize: 12.5,
                    ),
                  ),
                  if (parallelPeers.isNotEmpty)
                    Text(
                      'Aynı anda yapılabilecek işler: ${parallelPeers.join(', ')}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 12.5,
                      ),
                    ),
                ],
              ),
            );
          }),
          if (measurementRows.isNotEmpty) ...[
            Text(
              'İlgili ölçüler',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 4),
            ...measurementRows.map(
              (r) => Text(
                '• $r',
                style: TextStyle(color: AppTheme.textCream, fontSize: 13),
              ),
            ),
            const SizedBox(height: 8),
          ],
          Text(
            'İlgili keşif fotoğrafları',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            (parent.resolvedMediaCount) > 0
                ? '${parent.resolvedMediaCount} keşif medyası mevcut (iş detayında görüntülenir).'
                : 'Keşif medyası eklenmemiş.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 12.5,
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: _busy
                  ? null
                  : () => _approve(parent.id, group.map((e) => e.id).toList()),
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              child: Text(
                parallel ? 'Bu İşleri Teklif Almaya Aç' : 'Teklif Almaya Aç',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final parentAsync = ref.watch(jobByIdProvider(widget.parentJobId));

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Keşif Raporu ve İş Planı',
      ),
      body: parentAsync.when(
        loading: () => Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (e, _) => Center(
          child: Text('$e', style: TextStyle(color: AppTheme.textCream)),
        ),
        data: (parent) {
          if (parent == null) {
            return Center(
              child: Text(
                'İş bulunamadı',
                style: TextStyle(color: AppTheme.textCream),
              ),
            );
          }
          return StreamBuilder<List<JobCard>>(
            stream: _service.watchChildJobs(parent.id),
            builder: (context, snap) {
              final children = WorkPlanChildOrdering.sorted(
                snap.data ?? const <JobCard>[],
              );
              final eligible = WorkPlanChildOrdering.firstEligibleGroup(
                children,
              );
              final eligibleIds = eligible.map((e) => e.id).toSet();
              final waiting = children.where((c) {
                final st = JobStatusMapper.normalize(c.firestoreStatus);
                if (eligibleIds.contains(c.id)) return false;
                if (c.readyForCustomerApproval) return false;
                if (c.customerApprovedForPublishing &&
                    c.visibleToNormalProviders) {
                  return false;
                }
                return st == JobStatusValue.waitingDependency ||
                    st == JobStatusValue.draftWaitingCustomerApproval ||
                    st == JobStatusValue.draftWaitingExecutionModel;
              }).toList();
              final published = children
                  .where(
                    (c) =>
                        c.customerApprovedForPublishing ||
                        (JobStatusMapper.normalize(c.firestoreStatus) ==
                                JobStatusValue.readyForOffers &&
                            c.visibleToNormalProviders),
                  )
                  .toList();

              final report = parent.discoveryReport ?? {};
              final measurementRows = DiscoveryMeasurementLabels.formatRows(
                report['measurements'],
              );
              final riskNotes = report['riskNotes']?.toString().trim() ?? '';
              final trades = (report['selectedTrades'] as List?) ?? const [];
              final summaryText = () {
                final s = report['summary']?.toString().trim() ?? '';
                if (s.isNotEmpty) return s;
                final cs = report['customerSummary'];
                if (cs is Map) {
                  final ws = cs['workSummary']?.toString().trim() ?? '';
                  if (ws.isNotEmpty) return ws;
                }
                return 'Rapor özeti mevcut.';
              }();

              final allDone =
                  children.isNotEmpty &&
                  children.every(
                    (c) =>
                        JobStatusMapper.normalize(c.firestoreStatus) ==
                        JobStatusValue.completed,
                  );

              final needsModel = CustomerExecutionModelSection.shouldShow(
                parent,
              );
              final modelSelected =
                  parent.customerExecutionModel == 'step_by_step';

              return ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 40),
                children: [
                  DiscoveryReportSummarySection(
                    job: parent,
                    childJobs: children,
                  ),
                  if (needsModel) ...[
                    const SizedBox(height: 12),
                    CustomerExecutionModelSection(
                      parentJob: parent,
                      childJobs: children,
                      onSelected: () =>
                          ref.invalidate(jobByIdProvider(widget.parentJobId)),
                    ),
                  ],
                  if (parent.customerExecutionModel == 'team') ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppTheme.surfaceOlive,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            'Çalışma yöntemi: Ekip ile İlerle',
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w700,
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'Projeniz ekip tekliflerine açıldı. Adım adım yönteme '
                            'doğrudan geçilemez.',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.8),
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextButton(
                            onPressed: () {
                              Navigator.of(context).push(
                                MaterialPageRoute<void>(
                                  builder: (_) =>
                                      CustomerExecutionMethodChangeScreen(
                                        projectId: parent.id,
                                        currentExecutionModel: 'team',
                                      ),
                                ),
                              );
                            },
                            child: Text(
                              'Çalışma Yöntemini Değiştir',
                              style: TextStyle(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.55,
                                ),
                                fontSize: 13,
                                decoration: TextDecoration.underline,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  if (allDone) ...[
                    const SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.green.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Text(
                        'Tüm iş adımları tamamlandı.',
                        style: TextStyle(
                          color: Colors.greenAccent,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                  _sectionTitle('1. Keşif Raporu Özeti'),
                  Text(
                    summaryText,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.9),
                      height: 1.4,
                    ),
                  ),
                  _sectionTitle('2. Ölçüler'),
                  if (measurementRows.isEmpty)
                    Text(
                      'Ölçü notu yok.',
                      style: TextStyle(color: AppTheme.textCream),
                    )
                  else
                    ...measurementRows.map(
                      (r) => Text(
                        '• $r',
                        style: TextStyle(
                          color: AppTheme.textCream,
                          height: 1.4,
                        ),
                      ),
                    ),
                  _sectionTitle('3. Risk Notları'),
                  Text(
                    riskNotes.isNotEmpty ? riskNotes : 'Risk notu yok.',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      height: 1.4,
                    ),
                  ),
                  _sectionTitle('4. Gerekli Usta Kategorileri'),
                  if (trades.isEmpty)
                    Text(
                      'Kategori bilgisi yok.',
                      style: TextStyle(color: AppTheme.textCream),
                    )
                  else
                    ...trades.map((t) {
                      if (t is Map) {
                        final label =
                            t['label'] ?? t['categoryName'] ?? t['tradeKey'];
                        return Text(
                          '• $label',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            height: 1.4,
                          ),
                        );
                      }
                      return Text(
                        '• $t',
                        style: TextStyle(color: AppTheme.textCream),
                      );
                    }),
                  if (modelSelected && eligible.isNotEmpty) ...[
                    _sectionTitle('Onay'),
                    _approvalCard(
                      parent: parent,
                      group: eligible,
                      all: children,
                    ),
                  ],
                  _sectionTitle('5. Oluşturulan İş Kartları'),
                  if (children.isEmpty)
                    Text(
                      'Henüz iş kartı yok.',
                      style: TextStyle(color: AppTheme.textCream),
                    )
                  else
                    ...children.map(
                      (c) => _childTile(
                        c,
                        badge: JobStatusMapper.turkishLabel(
                          c.firestoreStatus,
                          job: c,
                        ),
                        parent: parent,
                        all: children,
                      ),
                    ),
                  if (modelSelected) ...[
                    _sectionTitle('6. Şimdi Açılabilecek İşler'),
                    if (eligible.isEmpty)
                      Text(
                        'Şu an onaylanacak iş kartı yok.',
                        style: TextStyle(color: AppTheme.textCream),
                      )
                    else
                      ...eligible.map(
                        (c) => _childTile(
                          c,
                          badge: 'Müşteri onayı bekleniyor',
                          parent: parent,
                          all: children,
                        ),
                      ),
                    _sectionTitle('7. Sırada Bekleyen İşler'),
                    if (waiting.isEmpty && published.isEmpty)
                      Text(
                        'Bekleyen ek adım yok.',
                        style: TextStyle(color: AppTheme.textCream),
                      )
                    else ...[
                      ...waiting.map(
                        (c) => _childTile(
                          c,
                          badge: 'Önceki işin tamamlanması bekleniyor',
                          parent: parent,
                          all: children,
                        ),
                      ),
                      ...published.map(
                        (c) => _childTile(
                          c,
                          badge: 'Teklif almaya açık',
                          parent: parent,
                          all: children,
                        ),
                      ),
                    ],
                  ],
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: _busy ? null : () => _requestRevision(parent.id),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.textCream,
                    ),
                    child: const Text('Düzeltme Talep Et'),
                  ),
                  const SizedBox(height: 8),
                  CustomerJobActionsBar(job: parent, showPolicyBanner: false),
                  if (_busy)
                    Padding(
                      padding: EdgeInsets.only(top: 12),
                      child: LinearProgressIndicator(
                        color: AppTheme.accentMustard,
                      ),
                    ),
                ],
              );
            },
          );
        },
      ),
    );
  }
}
