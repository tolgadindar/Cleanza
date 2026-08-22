import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/execution/current_step.dart';
import '../../core/teams/team_leader_authority.dart';
import '../../core/teams/work_package_quality_checklist.dart';
import '../../core/shell/shell_navigation.dart';
import '../../core/conduct/contextual_conduct_warning_banner.dart';
import '../../core/conduct/contextual_warning_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../services/team_service.dart';
import '../../core/errors/safe_user_error.dart';

/// Team Leader quality-control review for a completed assignment.
class TeamLeaderReviewScreen extends ConsumerStatefulWidget {
  const TeamLeaderReviewScreen({
    super.key,
    required this.teamId,
    required this.teamProjectId,
    required this.assignmentId,
    required this.milestoneId,
    this.projectTitle,
    this.packageTitle,
    this.assignedWorkerName,
    this.assignedWorkerId,
    this.serviceId,
    this.categoryId,
    this.completionNotes,
    this.isLeaderSelfReview = false,
    this.embedded = false,
  });

  final String teamId;
  final String teamProjectId;
  final String assignmentId;
  final String milestoneId;
  final String? projectTitle;
  final String? packageTitle;
  final String? assignedWorkerName;
  final String? assignedWorkerId;
  final String? serviceId;
  final String? categoryId;
  final String? completionNotes;
  final bool isLeaderSelfReview;
  final bool embedded;

  @override
  ConsumerState<TeamLeaderReviewScreen> createState() =>
      _TeamLeaderReviewScreenState();
}

class _TeamLeaderReviewScreenState
    extends ConsumerState<TeamLeaderReviewScreen> {
  final _notesCtrl = TextEditingController();
  final _correctionCtrl = TextEditingController();
  bool _verbalOk = false;
  bool _busy = false;
  late final List<QualityCheckItem> _checks;
  late final Map<String, bool> _results;

  @override
  void initState() {
    super.initState();
    _checks = WorkPackageQualityChecklistCatalog.forService(
      serviceId: widget.serviceId,
      categoryId: widget.categoryId,
      packageTitle: widget.packageTitle,
    );
    _results = {for (final c in _checks) c.id: false};
  }

  @override
  void dispose() {
    _notesCtrl.dispose();
    _correctionCtrl.dispose();
    super.dispose();
  }

  TeamService get _service => ref.read(teamServiceProvider);

  Future<void> _approve({
    required bool hasBeforeEvidence,
    required bool hasAfterEvidence,
  }) async {
    final block = LeaderReviewGate.approveBlockReason(
      customerVerbalApprovalConfirmed: _verbalOk,
      hasBeforeEvidence: hasBeforeEvidence,
      hasAfterEvidence: hasAfterEvidence,
      checklistComplete: WorkPackageQualityChecklistCatalog.allRequiredPassed(
        _checks,
        _results,
      ),
      isLeader: true,
    );
    if (block != null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(block)));
      return;
    }
    setState(() => _busy = true);
    try {
      await _service.leaderReviewTeamAssignment(
        teamProjectId: widget.teamProjectId,
        assignmentId: widget.assignmentId,
        approve: true,
        customerVerbalApprovalConfirmed: true,
        qualityChecklist: {
          for (final c in _checks)
            c.id: {
              'labelTr': c.labelTr,
              'required': c.required,
              'passed': _results[c.id] == true,
            },
        },
        reviewNotes: _notesCtrl.text.trim().isEmpty
            ? null
            : _notesCtrl.text.trim(),
        isLeaderSelfReview: widget.isLeaderSelfReview,
      );
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(SafeUserError.messageFor(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestCorrection() async {
    final block = LeaderReviewGate.correctionBlockReason(
      reason: _correctionCtrl.text,
      isLeader: true,
    );
    if (block != null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(block)));
      return;
    }
    setState(() => _busy = true);
    try {
      await _service.leaderReviewTeamAssignment(
        teamProjectId: widget.teamProjectId,
        assignmentId: widget.assignmentId,
        approve: false,
        reason: _correctionCtrl.text.trim(),
        reviewNotes: _notesCtrl.text.trim().isEmpty
            ? null
            : _notesCtrl.text.trim(),
      );
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(SafeUserError.messageFor(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final content =
        StreamBuilder<List<QueryDocumentSnapshot<Map<String, dynamic>>>>(
          stream: _service.watchAssignmentEvidence(
            teamProjectId: widget.teamProjectId,
            assignmentId: widget.assignmentId,
          ),
          builder: (context, snap) {
            final docs = snap.data ?? const [];
            final before = docs
                .where(
                  (e) =>
                      (e.data()['evidenceStage']?.toString() ?? '') == 'before',
                )
                .map((e) => e.data())
                .toList();
            final after = docs
                .where(
                  (e) =>
                      (e.data()['evidenceStage']?.toString() ?? '') == 'after',
                )
                .map((e) => e.data())
                .toList();
            final hasBefore = before.isNotEmpty;
            final hasAfter = after.isNotEmpty;

            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const ContextualConductWarningBanner(
                  placement: ConductWarningPlacement.teamLeaderReview,
                ),
                Text(
                  widget.projectTitle ?? 'Proje',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w800,
                    fontSize: 18,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Aktif paket: ${widget.packageTitle ?? widget.milestoneId}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                  ),
                ),
                Text(
                  'Atanan usta: ${widget.assignedWorkerName ?? widget.assignedWorkerId ?? '—'}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                  ),
                ),
                if (widget.isLeaderSelfReview) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Lider öz-incelemesi — kanıt ve kalite adımları atlanamaz.',
                    style: TextStyle(
                      color: AppTheme.accentMustard.withValues(alpha: 0.95),
                      fontSize: 12,
                    ),
                  ),
                ],
                if ((widget.completionNotes ?? '').isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Text(
                    'Tamamlama notu: ${widget.completionNotes}',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.8),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                _sectionTitle('Önce kanıt'),
                _evidenceBlock(before),
                const SizedBox(height: 12),
                _sectionTitle('Sonra kanıt'),
                _evidenceBlock(after),
                const SizedBox(height: 16),
                _sectionTitle('Kalite kontrolleri'),
                ..._checks.map((c) {
                  return CheckboxListTile(
                    value: _results[c.id] == true,
                    onChanged: _busy
                        ? null
                        : (v) => setState(() => _results[c.id] = v == true),
                    title: Text(
                      c.labelTr,
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 13,
                      ),
                    ),
                    controlAffinity: ListTileControlAffinity.leading,
                    activeColor: AppTheme.accentMustard,
                    contentPadding: EdgeInsets.zero,
                  );
                }),
                const SizedBox(height: 8),
                TextField(
                  controller: _notesCtrl,
                  maxLines: 3,
                  style: const TextStyle(color: AppTheme.textCream),
                  decoration: const InputDecoration(
                    labelText: 'İnceleme notları',
                    labelStyle: TextStyle(color: AppTheme.textCream),
                  ),
                ),
                const SizedBox(height: 12),
                CheckboxListTile(
                  value: _verbalOk,
                  onChanged: _busy
                      ? null
                      : (v) => setState(() => _verbalOk = v == true),
                  title: const Text(
                    LeaderReviewGate.verbalApprovalTextTr,
                    style: TextStyle(color: AppTheme.textCream, fontSize: 13),
                  ),
                  controlAffinity: ListTileControlAffinity.leading,
                  activeColor: AppTheme.accentMustard,
                  contentPadding: EdgeInsets.zero,
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _correctionCtrl,
                  maxLines: 2,
                  style: const TextStyle(color: AppTheme.textCream),
                  decoration: const InputDecoration(
                    labelText: 'Düzeltme nedeni (Düzeltme İste için zorunlu)',
                    labelStyle: TextStyle(color: AppTheme.textCream),
                  ),
                ),
                const SizedBox(height: 20),
                if (_busy)
                  const Center(child: CircularProgressIndicator())
                else ...[
                  FilledButton(
                    onPressed: () => _approve(
                      hasBeforeEvidence: hasBefore,
                      hasAfterEvidence: hasAfter,
                    ),
                    child: const Text('Onayla'),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    onPressed: _requestCorrection,
                    child: const Text('Düzeltme İste'),
                  ),
                ],
                const SizedBox(height: 24),
              ],
            );
          },
        );

    if (widget.embedded) {
      return ColoredBox(color: AppTheme.backgroundOlive, child: content);
    }
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.teamLeader,
        title: 'Çalışmayı İncele',
      ),
      body: content,
    );
  }

  Widget _sectionTitle(String t) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Text(
      t,
      style: const TextStyle(
        color: AppTheme.accentMustard,
        fontWeight: FontWeight.w700,
      ),
    ),
  );

  Widget _evidenceBlock(List<Map<String, dynamic>> items) {
    if (items.isEmpty) {
      return Text(
        'Kanıt yok',
        style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.6)),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: items
          .map(
            (e) => Text(
              '• ${e['evidenceType'] ?? 'media'}'
              '${e['isTestMedia'] == true ? ' (test)' : ''}'
              '${(e['note']?.toString().isNotEmpty ?? false) ? ' — ${e['note']}' : ''}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                fontSize: 12,
              ),
            ),
          )
          .toList(),
    );
  }
}

/// Opens review from current-step primary action (leader_approve).
Future<bool?> openTeamLeaderReview({
  required BuildContext context,
  required String teamId,
  required String teamProjectId,
  required String assignmentId,
  required String milestoneId,
  String? projectTitle,
  String? packageTitle,
  String? assignedWorkerName,
  String? assignedWorkerId,
  String? serviceId,
  String? categoryId,
  String? completionNotes,
  bool isLeaderSelfReview = false,
}) {
  final inShell = WorkspaceShellScope.maybeOf(context) != null;
  final page = TeamLeaderReviewScreen(
    teamId: teamId,
    teamProjectId: teamProjectId,
    assignmentId: assignmentId,
    milestoneId: milestoneId,
    projectTitle: projectTitle,
    packageTitle: packageTitle,
    assignedWorkerName: assignedWorkerName,
    assignedWorkerId: assignedWorkerId,
    serviceId: serviceId,
    categoryId: categoryId,
    completionNotes: completionNotes,
    isLeaderSelfReview: isLeaderSelfReview,
    embedded: inShell,
  );
  return WorkspaceShellScope.openOrPush<bool>(
    context: context,
    title: 'Çalışmayı İncele',
    embeddedPage: page,
    fullScreenPage: TeamLeaderReviewScreen(
      teamId: teamId,
      teamProjectId: teamProjectId,
      assignmentId: assignmentId,
      milestoneId: milestoneId,
      projectTitle: projectTitle,
      packageTitle: packageTitle,
      assignedWorkerName: assignedWorkerName,
      assignedWorkerId: assignedWorkerId,
      serviceId: serviceId,
      categoryId: categoryId,
      completionNotes: completionNotes,
      isLeaderSelfReview: isLeaderSelfReview,
    ),
  );
}

/// Marker used by tests — primary action key for opening this screen.
const kLeaderReviewPrimaryAction = CurrentStepActionKey.leaderApprove;
