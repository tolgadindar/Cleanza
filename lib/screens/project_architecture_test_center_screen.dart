import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/project_title_resolver.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/super_test/super_test_run_providers.dart';
import '../core/shell/shell_navigation.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/job_card.dart';
import 'customer_active_flow_screen.dart';
import 'customer_child_detail_screen.dart';
import 'customer_project_screen.dart';
import 'home_screen.dart';

/// Proje Mimarisi Test Merkezi — Super Test / CRM.
class ProjectArchitectureTestCenterScreen extends ConsumerStatefulWidget {
  const ProjectArchitectureTestCenterScreen({super.key});

  @override
  ConsumerState<ProjectArchitectureTestCenterScreen> createState() =>
      _ProjectArchitectureTestCenterScreenState();
}

class _ProjectArchitectureTestCenterScreenState
    extends ConsumerState<ProjectArchitectureTestCenterScreen> {
  bool _busy = false;
  String? _info;
  String? _error;
  String? _blockReason;
  Map<String, dynamic>? _repairResult;

  Future<void> _repair() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await ref
          .read(superTestPersonaServiceProvider)
          .repairCustomerProjectFlow();
      if (!mounted) return;
      setState(() {
        _repairResult = res;
        _info =
            'Onarım: parent=${res['parentJobId']} '
            'aktif=${res['trueActiveChildTitle'] ?? res['trueActiveChildId']} '
            'title=${res['projectTitle'] ?? '—'}';
      });
      ref.invalidate(superTestChildJobsProvider);
      ref.invalidate(superTestParentJobProvider);
      _refreshReason();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _refreshReason() {
    final parent = ref.read(superTestParentJobProvider).valueOrNull;
    final children =
        ref.read(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
    if (parent == null) {
      setState(() => _blockReason = 'Aktif test projesi yok.');
      return;
    }
    final orch = ProjectOrchestration.calculate(
      parent: parent,
      children: children,
      discoveryReport: parent.discoveryReport,
    );
    setState(() {
      _blockReason = ProjectOrchestration.diagnoseBlockReason(orch);
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    if (!SuperTestGate.isEligibleUser(user)) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text('Proje Mimarisi Test Merkezi'),
          backgroundColor: AppTheme.surfaceOlive,
          foregroundColor: AppTheme.textCream,
        ),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'Bu ekran yalnızca süper test hesabı için açıktır.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream),
            ),
          ),
        ),
      );
    }

    final runId = ref.watch(superTestActiveRunIdProvider);
    final parent = ref.watch(superTestParentJobProvider).valueOrNull;
    final children =
        ref.watch(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
    final orch = parent == null
        ? null
        : ProjectOrchestration.calculate(
            parent: parent,
            children: children,
            discoveryReport: parent.discoveryReport,
          );
    final service = ref.read(superTestPersonaServiceProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Proje Mimarisi Test Merkezi'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null)
            Text(_error!, style: const TextStyle(color: Colors.orangeAccent)),
          if (_info != null)
            Text(_info!, style: const TextStyle(color: Colors.greenAccent)),
          _card(
            title: 'Aktif Test',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _line('testRunId', runId ?? '—'),
                _line('requestType', parent?.customerActionType ?? '—'),
                _line('projectId / parent', parent?.id ?? '—'),
                _line(
                  'projectTitle',
                  parent == null
                      ? '—'
                      : (ProjectTitleResolver.isTradeOnlyTitle(parent.title)
                            ? '⚠️ Trade-only: ${parent.title}'
                            : parent.title),
                ),
                _line(
                  'Aktif faz / paket',
                  orch?.activeChild == null
                      ? '—'
                      : '${orch!.phaseLabel} · ${WorkPlanChildOrdering.displayName(orch.activeChild!, discoveryReport: parent?.discoveryReport)}',
                ),
                _line(
                  'Teklif (aktif)',
                  '${orch?.activeChild?.offerCount ?? 0}',
                ),
                _line('Bloklu paket', '${orch?.blockedChildren.length ?? 0}'),
                _line(
                  'Paralel grup',
                  orch == null || orch.activeGroup.length < 2
                      ? '—'
                      : orch.activeGroup
                            .map(
                              (c) => WorkPlanChildOrdering.displayName(
                                c,
                                discoveryReport: parent?.discoveryReport,
                              ),
                            )
                            .join(', '),
                ),
                _line('Müşteri aksiyonu', orch?.needToDoLabel ?? '—'),
                _line(
                  'Provider-görünür',
                  '${children.where((c) => c.visibleToNormalProviders).length}',
                ),
                _line(
                  'Son güncelleme',
                  JobTimestampFormatter.exact(parent?.updatedAt),
                ),
                if (_blockReason != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Akış nedeni: $_blockReason',
                    style: const TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: _busy
                ? null
                : () async {
                    setState(() => _busy = true);
                    try {
                      await service.startScenario('banyo_tadilati');
                      if (!mounted) return;
                      setState(
                        () => _info = 'Yeni temiz proje testi başlatıldı.',
                      );
                    } catch (e) {
                      if (!mounted) return;
                      setState(() => _error = '$e');
                    } finally {
                      if (mounted) setState(() => _busy = false);
                    }
                  },
            child: const Text('Yeni Temiz Proje Testi Başlat'),
          ),
          OutlinedButton(
            onPressed: _busy
                ? null
                : () => service.routeToPersonaHome(context, ref),
            child: const Text('Mevcut Teste Devam Et'),
          ),
          OutlinedButton(
            onPressed: _busy
                ? null
                : () async {
                    await service.switchPersona(ref, SuperTestPersona.customer);
                    if (!mounted) return;
                    await service.routeToPersonaHome(context, ref);
                  },
            child: const Text('Beklenen Role Geç (Müşteri)'),
          ),
          OutlinedButton(
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => HomeScreen(
                    initialDestinationId: 'active_job',
                    openNestedOnStart: const WorkspaceNestedOpen(
                      title: 'Aktif İşim',
                      selectDestinationId: 'active_job',
                      page: CustomerActiveFlowScreen(embedded: true),
                    ),
                  ),
                ),
              );
            },
            child: const Text('Aktif İşim Ekranına Git'),
          ),
          OutlinedButton(
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) =>
                      const HomeScreen(initialDestinationId: 'project'),
                ),
              );
            },
            child: const Text('Projem Ekranına Git'),
          ),
          OutlinedButton(
            onPressed: orch?.activeChild == null
                ? null
                : () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => CustomerChildDetailScreen(
                          parentJobId: parent!.id,
                          childJobId: orch!.activeChild!.id,
                        ),
                      ),
                    );
                  },
            child: const Text('Aktif İş Paketine Git'),
          ),
          OutlinedButton(
            onPressed: _busy
                ? null
                : () {
                    ref.invalidate(superTestParentJobProvider);
                    ref.invalidate(superTestChildJobsProvider);
                    _refreshReason();
                    setState(() => _info = 'Durum yenilendi.');
                  },
            child: const Text('Durumu Yenile'),
          ),
          OutlinedButton(
            onPressed: _busy ? null : _refreshReason,
            child: const Text('Akış Neden İlerlemiyor?'),
          ),
          OutlinedButton(
            onPressed: _busy ? null : _repair,
            child: const Text('Proje Mimarisini Onar'),
          ),
          OutlinedButton(
            onPressed: _busy
                ? null
                : () async {
                    await service.resetActiveRun();
                    if (!mounted) return;
                    setState(() => _info = 'Test sıfırlandı.');
                  },
            style: OutlinedButton.styleFrom(
              foregroundColor: Colors.orangeAccent,
            ),
            child: const Text('Bu Testi Sıfırla'),
          ),
          if (_repairResult != null) ...[
            const SizedBox(height: 12),
            _card(
              title: 'Son Onarım Özeti',
              child: Text(
                _repairResult.toString(),
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 11,
                  height: 1.35,
                ),
              ),
            ),
          ],
          const SizedBox(height: 16),
          _card(
            title: 'İş Paketleri',
            child: Column(
              children: [
                for (final c in WorkPlanChildOrdering.sorted(children))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    title: Text(
                      WorkPlanChildOrdering.displayName(
                        c,
                        discoveryReport: parent?.discoveryReport,
                      ),
                      style: const TextStyle(color: AppTheme.textCream),
                    ),
                    subtitle: Text(
                      [
                        WorkPlanChildOrdering.phaseSequenceLabel(c) ?? '',
                        c.firestoreStatus,
                        if (c.offerCount > 0) '${c.offerCount} teklif',
                        if (ProjectOrchestration.isOfferDependencyBlocked(
                          c,
                          children,
                        ))
                          'bloklu teklif',
                      ].where((e) => e.isNotEmpty).join(' · '),
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 11,
                      ),
                    ),
                  ),
                if (children.isEmpty)
                  const Text(
                    'Henüz iş paketi yok.',
                    style: TextStyle(color: AppTheme.textCream),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _card({required String title, required Widget child}) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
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
            ),
          ),
          const SizedBox(height: 8),
          child,
        ],
      ),
    );
  }

  Widget _line(String k, String v) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Text(
        '$k: $v',
        style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
      ),
    );
  }
}
