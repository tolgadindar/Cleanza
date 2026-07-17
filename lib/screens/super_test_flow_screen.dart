import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/super_test/super_test_constants.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/shell/shell_navigation.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/super_test/super_test_run_providers.dart';
import '../core/super_test/super_test_stage.dart';
import '../core/super_test/super_test_stage_service.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/job_card.dart';
import '../services/team_service.dart';
import 'customer_active_flow_screen.dart';
import 'home_screen.dart';
import 'customer_child_offers_screen.dart';
import 'customer_project_screen.dart';
import 'job_detail_screen.dart';
import 'provider_discovery_active_screen.dart';
import 'provider_home_screen.dart';
import 'provider_job_detail_screen.dart';

/// Süper Test Merkezi — persona, run, onarım ve teşhis (Auth switch yok).

Widget _customerShellHome({bool openActive = false}) {
  return HomeScreen(
    initialDestinationId: openActive ? 'active_job' : 'home',
    openNestedOnStart: openActive
        ? const WorkspaceNestedOpen(
            title: 'Aktif İşim',
            selectDestinationId: 'active_job',
            page: CustomerActiveFlowScreen(embedded: true),
          )
        : null,
  );
}

class SuperTestFlowScreen extends ConsumerStatefulWidget {
  const SuperTestFlowScreen({super.key});

  @override
  ConsumerState<SuperTestFlowScreen> createState() =>
      _SuperTestFlowScreenState();
}

class _SuperTestFlowScreenState extends ConsumerState<SuperTestFlowScreen> {
  bool _busy = false;
  bool _showTechnical = false;
  String? _error;
  String? _info;
  String? _primaryReason;
  Map<String, dynamic>? _technical;
  final _stageService = SuperTestStageService();

  static const _scenarios = <String, String>{
    'normal_job': 'Normal Elektrik İşi',
    'discovery_sequential_project': 'Keşifli Tadilat — Sıralı',
    'discovery_parallel_project': 'Keşifli Tadilat — Paralel',
    'customer_cancel_before_payment': 'Müşteri İptal Akışı',
    'provider_otp_completion': 'OTP Tamamlama Akışı',
  };

  Future<void> _startScenario(String type) async {
    final existing = ref.read(superTestActiveRunIdProvider);
    if (existing != null && existing.isNotEmpty) {
      final choice = await showDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: const Text(
            'Devam eden bir test var.',
            style: TextStyle(color: AppTheme.textCream),
          ),
          content: const Text(
            'Yeni parent job oluşturmadan mevcut teste devam edebilirsiniz. '
            'Yeni test yalnızca mevcut testi sildikten sonra başlar.',
            style: TextStyle(color: AppTheme.textCream),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, 'continue'),
              child: const Text('Aktif Teste Devam Et'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, 'new'),
              child: const Text('Tüm Testi Sıfırla ve Yeni Başlat'),
            ),
          ],
        ),
      );
      if (choice == null || choice == 'continue') {
        setState(() => _info = 'Mevcut teste devam ediliyor.');
        return;
      }
      final service = ref.read(superTestPersonaServiceProvider);
      await service.resetActiveRun(testRunId: existing);
    }

    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final service = ref.read(superTestPersonaServiceProvider);
      await service.ensureAccount();
      final res = await service.startScenario(type);
      await service.switchPersona(ref, SuperTestPersona.customer);
      if (!mounted) return;
      setState(() {
        _info = 'Yeni test başlatıldı: ${res['scenarioName']}';
      });
      if (!mounted) return;
      await service.routeToPersonaHome(
        context,
        ref,
        persona: SuperTestPersona.customer,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Test başlatılamadı: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _diagnose() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await ref.read(superTestPersonaServiceProvider).diagnose();
      if (!mounted) return;
      final expectedRole = res['currentExpectedRole']?.toString();
      final expectedAction = res['currentExpectedAction']?.toString();
      if (expectedRole != null && expectedRole.isNotEmpty) {
        SuperTestSession.expectedPersona = expectedRole;
      }
      if (expectedAction != null && expectedAction.isNotEmpty) {
        SuperTestSession.expectedAction = expectedAction;
      }

      final parent = ref.read(superTestParentJobProvider).valueOrNull;
      final children =
          ref.read(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
      String? flowReason = res['primaryReason']?.toString();
      if (parent != null) {
        final orch = ProjectOrchestration.calculate(
          parent: parent,
          children: children,
          discoveryReport: parent.discoveryReport,
        );
        flowReason = ProjectOrchestration.diagnoseBlockReason(orch);
        _technical = {
          ...?((res['technical'] is Map)
              ? Map<String, dynamic>.from(res['technical'] as Map)
              : null),
          'parentJobId': parent.id,
          'trueActiveChildId': orch.activeChildJobId,
          'trueActiveChildTitle': orch.activeChild == null
              ? null
              : WorkPlanChildOrdering.displayName(
                  orch.activeChild!,
                  discoveryReport: parent.discoveryReport,
                ),
          'phase': orch.activeChild?.phaseIndex,
          'sequence': orch.activeChild?.sequenceIndex,
          'offerCount': orch.activeChild?.offerCount,
          'customerAction': orch.actionType.name,
          'nextChildId': orch.nextChildJobId,
          'depsLabel': orch.activeChild == null
              ? null
              : WorkPlanChildOrdering.dependencyStatusLabel(
                  orch.activeChild!,
                  orch.orderedChildren,
                ),
        };
      }

      setState(() {
        _primaryReason = flowReason;
        _info = 'Teşhis tamamlandı.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _repairCustomerProjectFlow() async {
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
        _info =
            'Proje onarımı: parent=${res['parentJobId']} '
            'aktif=${res['trueActiveChildTitle'] ?? res['trueActiveChildId']} '
            'aksiyon=${res['nextCustomerAction']} '
            'teklif=${(res['offersFound'] is List) ? (res['offersFound'] as List).length : 0} '
            'bloklu=${(res['blockedLaterChildren'] is List) ? (res['blockedLaterChildren'] as List).length : 0}';
        _technical = Map<String, dynamic>.from(res);
      });
      ref.invalidate(superTestChildJobsProvider);
      ref.invalidate(superTestParentJobProvider);
      await _diagnose();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _repairStuckWorkplan() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await ref
          .read(superTestPersonaServiceProvider)
          .repairStuckImplementationWorkplan();
      if (!mounted) return;
      final repairs = res['repairs'];
      final eligible = res['eligibleChildJobIds'];
      setState(() {
        _info =
            'Onarım: ${(repairs is List) ? repairs.join(', ') : repairs} | '
            'Uygun child: ${(eligible is List) ? eligible.join(', ') : eligible}';
        _technical = Map<String, dynamic>.from(res);
      });
      ref.invalidate(superTestRunDocProvider);
      ref.invalidate(superTestChildJobsProvider);
      await _diagnose();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _repairActiveRun() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final res = await ref
          .read(superTestPersonaServiceProvider)
          .repairActiveRun();
      if (!mounted) return;
      setState(() {
        _info =
            'Aktif test onarıldı · run=${res['testRunId'] ?? '—'} · '
            'onarım=${(res['repaired'] is List) ? (res['repaired'] as List).join(', ') : res['repaired']} · '
            'atlan=${(res['skipped'] is List) ? (res['skipped'] as List).join(', ') : res['skipped']} · '
            'team=${res['teamRepaired']}';
        _technical = Map<String, dynamic>.from(res);
        _showTechnical = true;
      });
      ref.invalidate(superTestRunDocProvider);
      ref.invalidate(superTestActiveRunIdProvider);
      await _diagnose();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _repairRolesCredentialsAndOrg() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final service = ref.read(superTestPersonaServiceProvider);
      final roles = await service.repairRolesAndRoutes(ref);
      await service.ensureAccount();
      final team = await TeamService().ensureSuperTestTeam();
      if (!mounted) return;
      setState(() {
        _info =
            'Roller/rotalar/belgeler/kurum/ekip onarıldı · '
            'team=${team['teamId'] ?? team['id']} · '
            'onarım=${(roles['repaired'] is List) ? (roles['repaired'] as List).join(', ') : roles}';
        _technical = {'roles': roles, 'team': team};
        _showTechnical = true;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cleanupAll() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Tüm Test Verilerini Temizle',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: const Text(
          'Yalnızca test verileri silinecek. Gerçek kayıtlar etkilenmeyecek.',
          style: TextStyle(color: AppTheme.textCream),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Temizle'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await ref
          .read(superTestPersonaServiceProvider)
          .cleanupAllTestData();
      if (!mounted) return;
      setState(() {
        _info = 'Temizlik tamamlandı. Silinen: ${res['deletedCount'] ?? 0}';
        _primaryReason = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _switchRole(
    BuildContext context,
    SuperTestPersonaService service,
    SuperTestPersona persona,
  ) async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      await service.routeToPersonaHome(context, ref, persona: persona);
    } catch (e) {
      if (!mounted) return;
      final msg = e.toString().replaceFirst('Exception: ', '');
      setState(() => _error = msg);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openStageTarget(SuperTestStageSnapshot snap) async {
    final service = ref.read(superTestPersonaServiceProvider);
    final persona = snap.stage.expectedPersona;
    final jobId = snap.targetJobId;

    setState(() => _busy = true);
    try {
      await service.switchPersona(ref, persona);
      if (!mounted) return;

      Widget screen;
      switch (snap.stage) {
        case SuperTestFlowStage.discoveryRequest:
        case SuperTestFlowStage.operatorSelection:
        case SuperTestFlowStage.discoveryPayment:
        case SuperTestFlowStage.executionModel:
        case SuperTestFlowStage.firstJobApproval:
        case SuperTestFlowStage.nextJob:
        case SuperTestFlowStage.projectClose:
          screen = _customerShellHome(openActive: true);
          break;
        case SuperTestFlowStage.operatorRequest:
          screen = ProviderHomeScreen(
            key: ValueKey('super_test_shell_${persona.storageValue}'),
          );
          break;
        case SuperTestFlowStage.activeDiscovery:
        case SuperTestFlowStage.discoveryReport:
          if (jobId != null && jobId.isNotEmpty) {
            screen = ProviderDiscoveryActiveScreen(jobId: jobId);
          } else {
            screen = ProviderHomeScreen(
              key: ValueKey('super_test_shell_${persona.storageValue}'),
            );
          }
          break;
        case SuperTestFlowStage.providerOffer:
        case SuperTestFlowStage.providerWork:
        case SuperTestFlowStage.otp:
          if (jobId != null && jobId.isNotEmpty) {
            screen = ProviderJobDetailScreen(jobId: jobId);
          } else {
            screen = ProviderHomeScreen(
              key: ValueKey('super_test_shell_${persona.storageValue}'),
            );
          }
          break;
        case SuperTestFlowStage.jobPayment:
          if (jobId != null && jobId.isNotEmpty) {
            screen = JobDetailScreen(jobId: jobId);
          } else {
            screen = _customerShellHome(openActive: true);
          }
          break;
      }

      if (!mounted) return;
      await Navigator.of(
        context,
      ).push(MaterialPageRoute(builder: (_) => screen));
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _repairStage() async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    final parent = ref.read(superTestParentJobProvider).valueOrNull;
    final children =
        ref.read(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
    final stage = ref.read(superTestActiveStageProvider);
    if (user == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await _stageService.repairCurrentStage(
        user: user,
        stage: stage,
        parent: parent,
        children: children,
      );
      if (!mounted) return;
      setState(() {
        _info = 'Aşama onarımı: ${res['action'] ?? res['message'] ?? res}';
      });
      ref.invalidate(superTestRunDocProvider);
      ref.invalidate(superTestChildJobsProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _partialClear() async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    final parent = ref.read(superTestParentJobProvider).valueOrNull;
    final children =
        ref.read(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
    final stage = ref.read(superTestActiveStageProvider);
    if (user == null) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Bu Aşamadaki Test Verisini Temizle',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          '${stage.labelTr} aşamasına ait test verileri silinir. '
          'Parent proje ve önceki aşamalar korunur.',
          style: const TextStyle(color: AppTheme.textCream),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Temizle'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await _stageService.clearCurrentStageData(
        user: user,
        stage: stage,
        parent: parent,
        children: children,
      );
      if (!mounted) return;
      setState(() {
        _info =
            'Kısmi temizlik: silinen=${res['deletedCount'] ?? 0} ${res['message'] ?? ''}';
      });
      ref.invalidate(superTestOperatorRequestsProvider);
      ref.invalidate(superTestChildJobsProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    if (!SuperTestGate.isEligibleUser(user)) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text('Süper Test Merkezi'),
          backgroundColor: AppTheme.surfaceOlive,
          foregroundColor: AppTheme.textCream,
        ),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'Bu ekran yalnızca süper test hesabı ve localhost/debug için açıktır.\n\n'
              '${SuperTestConstants.email}',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream),
            ),
          ),
        ),
      );
    }

    final persona =
        ref.watch(activeSuperTestPersonaProvider) ?? SuperTestPersona.customer;
    final service = ref.read(superTestPersonaServiceProvider);
    final runId = ref.watch(superTestActiveRunIdProvider);
    final runAsync = ref.watch(superTestRunDocProvider);
    final runDoc = runAsync.valueOrNull;
    final parentId = ref.watch(superTestParentJobIdProvider);
    final parent = ref.watch(superTestParentJobProvider).valueOrNull;
    final children =
        ref.watch(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
    final timeline = ref.watch(superTestStageTimelineProvider);
    final activeStage = ref.watch(superTestActiveStageProvider);
    final live = ref.watch(superTestLiveConnectionProvider);
    final expected = SuperTestPersonaX.tryParse(
      SuperTestSession.expectedPersona ??
          runDoc?['currentExpectedRole']?.toString(),
    );
    final hasActive = runId != null && runId.isNotEmpty;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Süper Test Merkezi'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (_busy)
            const LinearProgressIndicator(color: AppTheme.accentMustard),
          _liveBanner(live),
          const SizedBox(height: 8),
          Text(
            persona.badgeLabel,
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 12),
          if (_error != null)
            Text(_error!, style: const TextStyle(color: Colors.orangeAccent)),
          if (_info != null)
            Text(_info!, style: const TextStyle(color: Colors.greenAccent)),
          if (hasActive) ...[
            _card(
              title: 'Devam Eden Test',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _line(
                    'Senaryo',
                    SuperTestSession.activeSuperTestScenario ??
                        runDoc?['scenarioName']?.toString() ??
                        '—',
                  ),
                  _line('testRunId', runId),
                  _line('Parent job', parentId ?? '—'),
                  _line(
                    'Child job',
                    SuperTestSession.activeSuperTestChildJobId ??
                        (children.isNotEmpty ? children.first.id : '—'),
                  ),
                  if (parent != null) ...[
                    Builder(
                      builder: (_) {
                        final orch = ProjectOrchestration.calculate(
                          parent: parent,
                          children: children,
                          discoveryReport: parent.discoveryReport,
                        );
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            _line(
                              'Gerçek aktif child',
                              orch.activeChild == null
                                  ? '—'
                                  : '${orch.activeChildJobId} · ${WorkPlanChildOrdering.displayName(orch.activeChild!, discoveryReport: parent.discoveryReport)}',
                            ),
                            _line(
                              'Faz / sıra',
                              WorkPlanChildOrdering.phaseSequenceLabel(
                                    orch.activeChild ?? parent,
                                  ) ??
                                  '—',
                            ),
                            _line(
                              'Bağımlılık',
                              orch.activeChild == null
                                  ? '—'
                                  : WorkPlanChildOrdering.dependencyStatusLabel(
                                      orch.activeChild!,
                                      orch.orderedChildren,
                                    ),
                            ),
                            _line(
                              'Teklif sayısı',
                              '${orch.activeChild?.offerCount ?? 0}',
                            ),
                            _line('Müşteri aksiyonu', orch.needToDoLabel),
                            _line(
                              'Sıradaki grup',
                              orch.nextChild == null
                                  ? '—'
                                  : WorkPlanChildOrdering.displayName(
                                      orch.nextChild!,
                                      discoveryReport: parent.discoveryReport,
                                    ),
                            ),
                          ],
                        );
                      },
                    ),
                  ],
                  _line('Aşama', activeStage.labelTr),
                  _line('Persona', persona.labelTr),
                  _line(
                    'Beklenen rol',
                    expected?.labelTr ??
                        SuperTestSession.expectedPersona ??
                        '—',
                  ),
                  _line(
                    'Beklenen işlem',
                    SuperTestSession.expectedAction ??
                        runDoc?['currentExpectedAction']?.toString() ??
                        '—',
                  ),
                  _line(
                    'Son güncelleme',
                    _formatTs(runDoc?['updatedAt'] ?? parent?.updatedAt),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _busy
                        ? null
                        : () => service.routeToPersonaHome(context, ref),
                    child: const Text('Aktif Teste Devam Et'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _diagnose,
                    child: const Text('Bu Aşamayı Kontrol Et'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () => service.routeToActiveTestJob(context, ref),
                    child: const Text('Aktif İşe Git'),
                  ),
                  const SizedBox(height: 6),
                  FilledButton(
                    onPressed:
                        (_busy || expected == null || persona == expected)
                        ? null
                        : () => _switchRole(context, service, expected),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                    ),
                    child: Text(
                      persona == expected
                          ? 'Beklenen Roldesiniz'
                          : 'Beklenen Role Geç',
                    ),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            await service.routeToPersonaHome(
                              context,
                              ref,
                              persona: SuperTestPersona.teamOwner,
                            );
                          },
                    child: const Text('Aktif Ekip Paketine Git'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _diagnose,
                    child: const Text('Durumu Yenile'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _repairActiveRun,
                    child: const Text('Aktif Test Çalıştırmasını Onar'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _repairRolesCredentialsAndOrg,
                    child: const Text('Super Test Rollerini ve Rotaları Onar'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _repairRolesCredentialsAndOrg,
                    child: const Text('Test Belgelerini / Kurumu / Ekibi Onar'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _diagnose,
                    child: const Text('Test Durum Raporunu Göster'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _diagnose,
                    child: const Text('Akış Neden İlerlemiyor?'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _repairStage,
                    child: const Text('Bu Aşamayı Yeniden Hazırla'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _repairStuckWorkplan,
                    child: const Text('Takılmış İş Planını Onar'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _repairCustomerProjectFlow,
                    child: const Text('Mevcut Proje Akışını Onar'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) =>
                                    _customerShellHome(openActive: true),
                              ),
                            );
                          },
                    child: const Text('Aktif İşim Ekranına Git'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => const CustomerProjectScreen(),
                              ),
                            );
                          },
                    child: const Text('Projem Ekranına Git'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () {
                            final orchParent = parent;
                            if (orchParent == null) return;
                            final orch = ProjectOrchestration.calculate(
                              parent: orchParent,
                              children: children,
                              discoveryReport: orchParent.discoveryReport,
                            );
                            final childId = orch.activeChildJobId;
                            if (childId == null) {
                              setState(
                                () => _info =
                                    'Aktif child yok — teklif açılamaz.',
                              );
                              return;
                            }
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => CustomerChildOffersScreen(
                                  parentJobId: orchParent.id,
                                  childJobId: childId,
                                ),
                              ),
                            );
                          },
                    child: const Text('Teklifleri Gör'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy ? null : _partialClear,
                    child: const Text('Bu Aşamadaki Test Verisini Temizle'),
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            await service.resetActiveRun();
                            if (!mounted) return;
                            setState(() => _info = 'Aktif test sıfırlandı.');
                          },
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.orangeAccent,
                    ),
                    child: const Text('Tüm Testi Sıfırla'),
                  ),
                ],
              ),
            ),
            _card(
              title: 'Akış Aşamaları',
              child: Column(
                children: [
                  for (final snap in timeline)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text(
                        '${snap.stage.index + 1}. ${snap.stage.labelTr}',
                        style: TextStyle(
                          color: snap.status == SuperTestStageStatus.active
                              ? AppTheme.accentMustard
                              : AppTheme.textCream,
                          fontWeight: snap.status == SuperTestStageStatus.active
                              ? FontWeight.w700
                              : FontWeight.w500,
                          fontSize: 13,
                        ),
                      ),
                      subtitle: Text(
                        snap.statusLabelTr +
                            (snap.detail != null ? ' — ${snap.detail}' : ''),
                        style: TextStyle(
                          color: snap.status == SuperTestStageStatus.error
                              ? Colors.orangeAccent
                              : AppTheme.textCream.withValues(alpha: 0.7),
                          fontSize: 11.5,
                        ),
                      ),
                      trailing: snap.status == SuperTestStageStatus.active
                          ? const Icon(
                              Icons.arrow_forward_ios,
                              size: 14,
                              color: AppTheme.accentMustard,
                            )
                          : null,
                      onTap:
                          snap.status == SuperTestStageStatus.active ||
                              snap.status == SuperTestStageStatus.completed
                          ? () => _openStageTarget(snap)
                          : null,
                    ),
                ],
              ),
            ),
          ],
          _card(
            title: 'Rol Değiştir',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => _switchRole(
                          context,
                          service,
                          SuperTestPersona.customer,
                        ),
                  child: const Text('Müşteri'),
                ),
                const SizedBox(height: 6),
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => _switchRole(
                          context,
                          service,
                          SuperTestPersona.providerNormal,
                        ),
                  child: const Text('Normal Usta'),
                ),
                const SizedBox(height: 6),
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => _switchRole(
                          context,
                          service,
                          SuperTestPersona.discoveryOperator,
                        ),
                  child: const Text('Keşif Operatörü'),
                ),
              ],
            ),
          ),
          if (_primaryReason != null)
            _card(
              title: 'Teşhis',
              child: Text(
                _primaryReason!,
                style: const TextStyle(
                  color: Colors.orangeAccent,
                  fontWeight: FontWeight.w700,
                  height: 1.35,
                ),
              ),
            ),
          _card(
            title: hasActive
                ? 'Yeni Senaryo (mevcut testi siler)'
                : 'Yeni Temiz Test',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final e in _scenarios.entries) ...[
                  OutlinedButton(
                    onPressed: _busy ? null : () => _startScenario(e.key),
                    child: Text(e.value),
                  ),
                  const SizedBox(height: 6),
                ],
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _busy ? null : _cleanupAll,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.orangeAccent,
                  ),
                  child: const Text('Tüm Test Verilerini Temizle'),
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: () => setState(() => _showTechnical = !_showTechnical),
            child: Text(
              _showTechnical
                  ? 'Teknik Ayrıntıları Gizle'
                  : 'Teknik Ayrıntıları Göster',
            ),
          ),
          if (_showTechnical && _technical != null)
            _card(
              title: 'Teknik',
              child: SelectableText(
                _technical.toString(),
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontFamily: 'monospace',
                  fontSize: 12,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _liveBanner(
    ({bool connected, DateTime? lastDataAt, String? error}) live,
  ) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: live.connected
              ? Colors.greenAccent.withValues(alpha: 0.4)
              : Colors.orangeAccent.withValues(alpha: 0.5),
        ),
      ),
      child: Row(
        children: [
          Icon(
            live.connected ? Icons.wifi : Icons.wifi_off,
            color: live.connected ? Colors.greenAccent : Colors.orangeAccent,
            size: 18,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  live.connected
                      ? 'Canlı bağlantı: Aktif'
                      : 'Canlı bağlantı kesildi',
                  style: TextStyle(
                    color: live.connected
                        ? Colors.greenAccent
                        : Colors.orangeAccent,
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
                Text(
                  'Son veri: ${live.lastDataAt != null ? JobTimestampFormatter.exact(live.lastDataAt!) : '—'}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                    fontSize: 11.5,
                  ),
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: () {
              ref.invalidate(superTestRunDocProvider);
              ref.invalidate(superTestChildJobsProvider);
              ref.invalidate(superTestOperatorRequestsProvider);
              ref.invalidate(currentUserModelProvider);
              setState(() => _info = 'Bağlantı yenilendi.');
            },
            child: const Text('Bağlantıyı Yenile'),
          ),
        ],
      ),
    );
  }

  Widget _card({required String title, required Widget child}) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 10),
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
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.9),
          fontSize: 13,
        ),
      ),
    );
  }

  String _formatTs(dynamic value) {
    if (value is DateTime) return JobTimestampFormatter.exact(value);
    if (value is Timestamp) {
      return JobTimestampFormatter.exact(value.toDate());
    }
    return '—';
  }
}
