import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/execution/current_step.dart';
import '../../core/execution/current_step_resolver.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/teams/team_constants.dart';
import '../../core/teams/team_project_status_labels.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/team_project_model.dart';
import '../../services/team_service.dart';
import '../../widgets/execution/current_step_action_card.dart';
import '../../widgets/marketplace/authorized_address_navigation_card.dart';
import 'team_leader_review_screen.dart';

/// Ekip lideri / üye — aktif proje yürütme paneli.
class TeamProjectExecutionScreen extends ConsumerStatefulWidget {
  const TeamProjectExecutionScreen({
    super.key,
    required this.teamId,
    required this.teamProjectId,
    this.persona,
    this.embedded = false,
  });

  final String teamId;
  final String teamProjectId;
  final SuperTestPersona? persona;
  final bool embedded;

  @override
  ConsumerState<TeamProjectExecutionScreen> createState() =>
      _TeamProjectExecutionScreenState();
}

class _TeamProjectExecutionScreenState
    extends ConsumerState<TeamProjectExecutionScreen> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() fn) async {
    setState(() => _busy = true);
    try {
      await fn();
    } catch (e) {
      if (mounted) {
        final msg = e.toString();
        final friendly =
            RegExp(r'message:\s*([^,\]]+)').firstMatch(msg)?.group(1)?.trim() ??
            msg.replaceFirst('Exception: ', '');
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(friendly)));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  bool get _isOwnerFacing {
    final persona = widget.persona ?? ref.watch(activeSuperTestPersonaProvider);
    if (persona == null) return true;
    final canonical = SuperTestPersonaX.canonicalize(persona);
    if (canonical == SuperTestPersona.teamMember) return false;
    return canonical == SuperTestPersona.teamLeader ||
        persona.isTeamWorkspace == false;
  }

  Widget _paymentPendingBody(TeamProjectModel project) {
    final owner = _isOwnerFacing;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          project.projectTitle ?? 'Proje',
          style: const TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w800,
            fontSize: 18,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          owner
              ? TeamProjectStatusLabels.teamOwnerFacing(project.status)
              : TeamProjectStatusLabels.teamMemberFacing(project.status),
          style: const TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Ekip: ${project.teamNameSnapshot ?? '—'}',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              const SizedBox(height: 6),
              Text(
                'Proje tutarı: ${project.customerTotal.toStringAsFixed(0)} TL',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                owner
                    ? 'Müşteri proje ödemesini tamamlayana kadar görev dağılımı '
                          've saha çalışması başlamaz. Roster / sözleşme hazırlığı '
                          'ödeme sonrası açılır.'
                    : 'Müşteri ödemesi bekleniyor. Size görev atanması ödeme ve '
                          'lider atamasından sonra görünür. Ekip üyeliği tek başına '
                          'paket ataması demek değildir.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    String? uid;
    try {
      uid = FirebaseAuth.instance.currentUser?.uid;
    } catch (_) {
      uid = null;
    }
    final service = ref.read(teamServiceProvider);
    final ownerFacing = _isOwnerFacing;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: widget.embedded
          ? null
          : AppBar(
              title: const Text('Aktif Ekip Projesi'),
              backgroundColor: AppTheme.surfaceOlive,
              foregroundColor: AppTheme.textCream,
            ),
      body: StreamBuilder<TeamProjectModel?>(
        stream: service.watchTeamProject(widget.teamProjectId),
        builder: (context, snap) {
          final project = snap.data;
          if (project == null) {
            return const Center(child: CircularProgressIndicator());
          }

          if (project.status == TeamProjectStatus.paymentPending) {
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [_paymentPendingBody(project)],
            );
          }

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                project.projectTitle ?? 'Proje',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                ),
              ),
              Text(
                'Durum: ${ownerFacing ? TeamProjectStatusLabels.teamOwnerFacing(project.status) : TeamProjectStatusLabels.teamMemberFacing(project.status)} · '
                '%${project.progressPercent.toStringAsFixed(0)}',
                style: const TextStyle(color: AppTheme.accentMustard),
              ),
              if (!ownerFacing &&
                  project.status == TeamProjectStatus.planningAssignments) ...[
                const SizedBox(height: 8),
                Text(
                  TeamProjectStatusLabels.teamMemberFacing(project.status),
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    height: 1.35,
                  ),
                ),
              ],
              const SizedBox(height: 16),
              StreamBuilder(
                stream: service.watchMilestones(widget.teamProjectId),
                builder: (context, msSnap) {
                  final milestones = msSnap.data ?? const [];
                  if (milestones.isEmpty) {
                    return Text(
                      ownerFacing
                          ? 'Aşamalar hazırlanıyor. Kısa süre sonra üye ataması yapabilirsiniz.'
                          : 'Henüz size atanmış bir aşama yok.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                      ),
                    );
                  }
                  return Column(
                    children: milestones.map((m) {
                      return Card(
                        color: AppTheme.surfaceOlive,
                        child: ExpansionTile(
                          title: Text(
                            m.title,
                            style: const TextStyle(color: AppTheme.textCream),
                          ),
                          subtitle: Text(
                            _milestoneLabel(m.status),
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.7),
                            ),
                          ),
                          children: [
                            if (ownerFacing &&
                                (project.status ==
                                        TeamProjectStatus.planningAssignments ||
                                    m.status ==
                                        TeamMilestoneStatus.waitingAssignment ||
                                    m.status ==
                                        TeamMilestoneStatus.readyToStart))
                              StreamBuilder(
                                stream: service
                                    .watchVisibleMilestoneAssignments(
                                      teamProjectId: widget.teamProjectId,
                                      milestoneId: m.milestoneId,
                                      viewerUid: uid ?? '',
                                      ownerFacing: ownerFacing,
                                    ),
                                builder: (context, preSnap) {
                                  final existing = preSnap.data ?? const [];
                                  if (existing.isNotEmpty) {
                                    return const SizedBox.shrink();
                                  }
                                  return Column(
                                    children: _ownerAssignTiles(
                                      project: project,
                                      milestone: m,
                                      uid: uid,
                                      service: service,
                                    ),
                                  );
                                },
                              ),
                            StreamBuilder(
                              stream: service.watchVisibleMilestoneAssignments(
                                teamProjectId: widget.teamProjectId,
                                milestoneId: m.milestoneId,
                                viewerUid: uid ?? '',
                                ownerFacing: ownerFacing,
                              ),
                              builder: (context, aSnap) {
                                final docs = aSnap.data ?? const [];
                                if (docs.isEmpty && !ownerFacing) {
                                  return const ListTile(
                                    title: Text(
                                      'Bu aşamada henüz atamanız yok.',
                                      style: TextStyle(
                                        color: AppTheme.textCream,
                                      ),
                                    ),
                                  );
                                }
                                return Column(
                                  children: docs.map((d) {
                                    final a = d.data();
                                    final id = d.id;
                                    final memberId =
                                        a['memberId']?.toString() ?? '';
                                    final isMine =
                                        uid != null && memberId == uid;
                                    if (!ownerFacing && !isMine) {
                                      return const SizedBox.shrink();
                                    }
                                    return _AssignmentCurrentStepTile(
                                      teamProjectId: widget.teamProjectId,
                                      teamId: widget.teamId,
                                      parentJobId: project.parentJobId,
                                      projectTitle: project.projectTitle,
                                      packageTitle: m.title.isNotEmpty
                                          ? m.title
                                          : null,
                                      milestoneId: m.milestoneId,
                                      assignmentId: id,
                                      assignmentData: a,
                                      viewerUid: uid,
                                      role: ownerFacing
                                          ? CurrentStepActorRole.teamLeader
                                          : CurrentStepActorRole.worker,
                                      milestoneAwaitingCustomer:
                                          m.status ==
                                          TeamMilestoneStatus
                                              .waitingCustomerApproval,
                                      busy: _busy,
                                      onRun: _run,
                                      service: service,
                                    );
                                  }).toList(),
                                );
                              },
                            ),
                          ],
                        ),
                      );
                    }).toList(),
                  );
                },
              ),
            ],
          );
        },
      ),
    );
  }

  List<Widget> _ownerAssignTiles({
    required TeamProjectModel project,
    required TeamMilestoneModel milestone,
    required String? uid,
    required TeamService service,
  }) {
    final wpIds = milestone.canonicalWorkPackageIds;

    Future<void> assign({
      required String memberId,
      String? workPackageId,
    }) async {
      if (project.parentJobId.trim().isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Proje ID eksik. Atama gönderilmedi.')),
        );
        return;
      }
      await service.assignTeamProjectMember(
        teamProjectId: widget.teamProjectId,
        milestoneId: milestone.milestoneId,
        memberId: memberId,
        workPackageId: workPackageId,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Üye iş paketine atandı.')));
    }

    if (wpIds.isEmpty) {
      return [
        ListTile(
          title: const Text(
            'Kendimi ata (Süper Test)',
            style: TextStyle(color: AppTheme.textCream),
          ),
          subtitle: Text(
            'Kanonik iş paketi ID’si kartta yoksa sunucu mevcut paketlerden onarır.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
            ),
          ),
          trailing: FilledButton(
            onPressed: _busy || uid == null
                ? null
                : () {
                    final memberId = uid;
                    _run(() => assign(memberId: memberId));
                  },
            child: const Text('Ata'),
          ),
        ),
      ];
    }

    return wpIds.map((workPackageId) {
      return ListTile(
        key: ValueKey('assign-$workPackageId'),
        title: const Text(
          'Kendimi ata (Süper Test)',
          style: TextStyle(color: AppTheme.textCream),
        ),
        subtitle: Text(
          'İş paketi: $workPackageId',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.55),
            fontSize: 11,
          ),
        ),
        trailing: FilledButton(
          onPressed: _busy || uid == null
              ? null
              : () {
                  final memberId = uid;
                  _run(
                    () => assign(
                      memberId: memberId,
                      workPackageId: workPackageId,
                    ),
                  );
                },
          child: const Text('Ata'),
        ),
      );
    }).toList();
  }
}

class _AssignmentCurrentStepTile extends ConsumerWidget {
  const _AssignmentCurrentStepTile({
    required this.teamProjectId,
    required this.parentJobId,
    required this.milestoneId,
    required this.assignmentId,
    required this.assignmentData,
    required this.viewerUid,
    required this.role,
    required this.milestoneAwaitingCustomer,
    required this.busy,
    required this.onRun,
    required this.service,
    this.packageTitle,
    this.projectTitle,
    this.teamId,
  });

  final String teamProjectId;
  final String parentJobId;
  final String milestoneId;
  final String assignmentId;
  final Map<String, dynamic> assignmentData;
  final String? viewerUid;
  final CurrentStepActorRole role;
  final bool milestoneAwaitingCustomer;
  final bool busy;
  final Future<void> Function(Future<void> Function()) onRun;
  final TeamService service;
  final String? packageTitle;
  final String? projectTitle;
  final String? teamId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final parentJob = parentJobId.trim().isEmpty
        ? null
        : ref.watch(jobByIdProvider(parentJobId)).valueOrNull;

    return StreamBuilder<List<QueryDocumentSnapshot<Map<String, dynamic>>>>(
      stream: service.watchAssignmentEvidence(
        teamProjectId: teamProjectId,
        assignmentId: assignmentId,
      ),
      builder: (context, evSnap) {
        final evidence = evSnap.data ?? const [];
        final map = Map<String, dynamic>.from(assignmentData);
        map['parentJobId'] = parentJobId;
        map['teamProjectId'] = teamProjectId;
        if ((packageTitle ?? '').isNotEmpty) {
          map['packageTitleSnapshot'] = packageTitle;
        }
        final facts = AssignmentStepFacts.fromMap(
          map,
          assignmentId: assignmentId,
          hasBeforeEvidence: TeamService.evidenceHasStage(evidence, 'before'),
          hasAfterEvidence: TeamService.evidenceHasStage(evidence, 'after'),
        );
        final snap = CurrentStepResolver.resolveAssignment(
          facts: facts,
          role: role,
          viewerUid: viewerUid,
          milestoneAwaitingCustomer: milestoneAwaitingCustomer,
        );

        final needsAddress =
            parentJob != null &&
            (snap.currentStepKey == CurrentStepKey.depart ||
                snap.currentStepKey == CurrentStepKey.arrive ||
                snap.primaryActionKey == CurrentStepActionKey.enRoute ||
                snap.primaryActionKey == CurrentStepActionKey.arrived ||
                (facts.enRouteAt != null && facts.completedAt == null));

        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
          child: CurrentStepActionCard(
            snapshot: snap,
            busy: busy,
            addressNavigation: needsAddress
                ? AuthorizedAddressNavigationCard(
                    job: parentJob,
                    viewerUid: viewerUid,
                    title: 'Servis Adresi',
                    showPhone: false,
                    showNavigationActions: true,
                    // Tile is only shown for own assignment when !ownerFacing.
                    isAssignedTeamMember: true,
                  )
                : null,
            onPrimaryAction: !snap.hasPrimaryAction
                ? null
                : () => onRun(() => _execute(context, snap)),
          ),
        );
      },
    );
  }

  Future<void> _execute(BuildContext context, CurrentStepSnapshot snap) async {
    final action = snap.primaryActionKey;
    switch (action) {
      case CurrentStepActionKey.beforeEvidence:
        await service.createTeamProjectEvidence(
          teamProjectId: teamProjectId,
          milestoneId: milestoneId,
          assignmentId: assignmentId,
          evidenceStage: 'before',
          isTestMedia: true,
        );
        return;
      case CurrentStepActionKey.afterEvidence:
        await service.createTeamProjectEvidence(
          teamProjectId: teamProjectId,
          milestoneId: milestoneId,
          assignmentId: assignmentId,
          evidenceStage: 'after',
          isTestMedia: true,
        );
        return;
      case CurrentStepActionKey.leaderApprove:
        final workerId = assignmentData['memberId']?.toString();
        await openTeamLeaderReview(
          context: context,
          teamId: teamId ?? '',
          teamProjectId: teamProjectId,
          assignmentId: assignmentId,
          milestoneId: milestoneId,
          projectTitle: projectTitle,
          packageTitle: packageTitle,
          assignedWorkerName: assignmentData['memberName']?.toString(),
          assignedWorkerId: workerId,
          serviceId: assignmentData['serviceId']?.toString(),
          categoryId: assignmentData['categoryId']?.toString(),
          completionNotes:
              assignmentData['completionNote']?.toString() ??
              assignmentData['note']?.toString(),
          isLeaderSelfReview:
              viewerUid != null && workerId != null && viewerUid == workerId,
        );
        return;
      case CurrentStepActionKey.accept:
      case CurrentStepActionKey.enRoute:
      case CurrentStepActionKey.arrived:
      case CurrentStepActionKey.start:
      case CurrentStepActionKey.complete:
        await service.updateTeamAssignmentFieldStatus(
          teamProjectId: teamProjectId,
          assignmentId: assignmentId,
          action: action,
        );
        return;
      default:
        return;
    }
  }
}

String _milestoneLabel(String? raw) {
  switch ((raw ?? '').trim()) {
    case TeamMilestoneStatus.waitingAssignment:
      return 'Üye ataması bekleniyor';
    case TeamMilestoneStatus.readyToStart:
      return 'Başlamaya hazır';
    case TeamMilestoneStatus.inProgress:
      return 'Devam ediyor';
    case TeamMilestoneStatus.waitingCustomerApproval:
      return 'Müşteri onayı bekleniyor';
    case TeamMilestoneStatus.completed:
      return 'Tamamlandı';
    default:
      return 'Aşama durumu güncelleniyor';
  }
}
