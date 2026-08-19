import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/execution/current_step.dart';
import '../../core/execution/current_step_resolver.dart';
import '../../core/teams/team_constants.dart';
import '../../core/teams/team_project_status_labels.dart';
import '../../core/theme/app_theme.dart';
import '../../core/shell/shell_navigation.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/team_project_model.dart';
import '../../screens/customer/customer_team_project_payment_screen.dart';
import '../../services/team_service.dart';
import '../execution/current_step_action_card.dart';

@visibleForTesting
class CustomerTeamMilestoneListTileSurface extends StatelessWidget {
  const CustomerTeamMilestoneListTileSurface({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) =>
      Material(color: Colors.transparent, child: child);
}

/// Müşteri — ekip proje ödemesi, aşama OTP, final onay.
class CustomerTeamProjectSection extends ConsumerStatefulWidget {
  const CustomerTeamProjectSection({
    super.key,
    required this.parentJobId,
    this.teamProjectId,
  });

  final String parentJobId;
  final String? teamProjectId;

  @override
  ConsumerState<CustomerTeamProjectSection> createState() =>
      _CustomerTeamProjectSectionState();
}

class _CustomerTeamProjectSectionState
    extends ConsumerState<CustomerTeamProjectSection> {
  final _otpCtrl = TextEditingController();
  final _reviewCtrl = TextEditingController();
  int _ratingStars = 0;
  bool _busy = false;

  @override
  void dispose() {
    _otpCtrl.dispose();
    _reviewCtrl.dispose();
    super.dispose();
  }

  String _fmt(DateTime? d) =>
      d == null ? '—' : DateFormat('dd.MM.yyyy HH:mm:ss').format(d);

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

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final customerId = user?.uid.trim() ?? '';

    return StreamBuilder<TeamProjectModel?>(
      stream: ref
          .read(teamServiceProvider)
          .watchTeamProjectByParent(
            widget.parentJobId,
            customerId: customerId.isEmpty ? null : customerId,
            teamProjectId: widget.teamProjectId,
          ),
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting && !snap.hasData) {
          return const Padding(
            padding: EdgeInsets.symmetric(vertical: 24),
            child: Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          );
        }
        if (snap.hasError) {
          return Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Ekip seçildi — proje ödemesi bekleniyor',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Proje kaydı şu an okunamadı. Ödeme ekranını yine de açabilirsiniz.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () {
                    WorkspaceShellScope.openOrPush<void>(
                      context: context,
                      title: 'Proje Ödemesi',
                      selectDestinationId: 'active_job',
                      embeddedPage: CustomerTeamProjectPaymentScreen(
                        parentJobId: widget.parentJobId,
                        teamProjectId: widget.teamProjectId,
                        embedded: true,
                      ),
                      fullScreenPage: CustomerTeamProjectPaymentScreen(
                        parentJobId: widget.parentJobId,
                        teamProjectId: widget.teamProjectId,
                        embedded: false,
                      ),
                    );
                  },
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: Colors.black,
                  ),
                  child: const Text('Ödemeye Geç'),
                ),
              ],
            ),
          );
        }
        final project = snap.data;
        if (project == null) {
          return Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Ekip seçildi — proje ödemesi bekleniyor',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Ekip proje kaydı henüz görünmüyor. Ödeme ekranını açmayı deneyin.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () {
                    WorkspaceShellScope.openOrPush<void>(
                      context: context,
                      title: 'Proje Ödemesi',
                      selectDestinationId: 'active_job',
                      embeddedPage: CustomerTeamProjectPaymentScreen(
                        parentJobId: widget.parentJobId,
                        teamProjectId: widget.teamProjectId,
                        embedded: true,
                      ),
                      fullScreenPage: CustomerTeamProjectPaymentScreen(
                        parentJobId: widget.parentJobId,
                        teamProjectId: widget.teamProjectId,
                        embedded: false,
                      ),
                    );
                  },
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: Colors.black,
                  ),
                  child: const Text('Ödemeye Geç'),
                ),
              ],
            ),
          );
        }

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Aktif Projem — Ekip',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 18,
              ),
            ),
            const SizedBox(height: 8),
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
                    project.teamNameSnapshot ?? 'Ekip',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 16,
                    ),
                  ),
                  Text(
                    project.projectTitle ?? '',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Durum: ${TeamProjectStatusLabels.customerFacing(project.status)} · '
                    'İlerleme: %${project.progressPercent.toStringAsFixed(0)}',
                    style: const TextStyle(color: AppTheme.accentMustard),
                  ),
                  Text(
                    'Toplam: ${project.customerTotal.toStringAsFixed(0)} TL',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    'Güncelleme: ${_fmt(project.updatedAt)}',
                    style: const TextStyle(color: Colors.white38, fontSize: 11),
                  ),
                  if (project.status != TeamProjectStatus.paymentPending) ...[
                    const SizedBox(height: 12),
                    _CustomerActiveAssignmentProgress(
                      teamProjectId: project.teamProjectId,
                      parentJobId: project.parentJobId,
                      projectStatus: project.status,
                    ),
                  ],
                  const SizedBox(height: 12),
                  if (project.status == TeamProjectStatus.paymentPending)
                    FilledButton(
                      onPressed: _busy
                          ? null
                          : () {
                              WorkspaceShellScope.openOrPush<void>(
                                context: context,
                                title: 'Proje Ödemesi',
                                selectDestinationId: 'active_job',
                                embeddedPage: CustomerTeamProjectPaymentScreen(
                                  parentJobId: widget.parentJobId,
                                  offerId: project.selectedTeamOfferId,
                                  teamProjectId:
                                      widget.teamProjectId ??
                                      project.teamProjectId,
                                  embedded: true,
                                ),
                                fullScreenPage:
                                    CustomerTeamProjectPaymentScreen(
                                      parentJobId: widget.parentJobId,
                                      offerId: project.selectedTeamOfferId,
                                      teamProjectId:
                                          widget.teamProjectId ??
                                          project.teamProjectId,
                                      embedded: false,
                                    ),
                              );
                            },
                      style: FilledButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: Colors.black,
                      ),
                      child: const Text('Ödemeye Geç'),
                    ),
                  if (project.status ==
                      TeamProjectStatus.milestoneCustomerApproval)
                    _MilestoneApprovalBlock(
                      project: project,
                      otpCtrl: _otpCtrl,
                      busy: _busy,
                      onApprove: (milestoneId) => _run(() async {
                        await ref
                            .read(teamServiceProvider)
                            .customerApproveTeamMilestone(
                              teamProjectId: project.teamProjectId,
                              milestoneId: milestoneId,
                              otp: _otpCtrl.text.trim(),
                            );
                        _otpCtrl.clear();
                        if (!mounted) return;
                        ScaffoldMessenger.of(this.context).showSnackBar(
                          const SnackBar(content: Text('Aşama onaylandı.')),
                        );
                      }),
                    ),
                  if (project.status == TeamProjectStatus.finalCustomerApproval)
                    FilledButton(
                      onPressed: _busy
                          ? null
                          : () => _run(() async {
                              await ref
                                  .read(teamServiceProvider)
                                  .finalizeTeamProject(
                                    teamProjectId: project.teamProjectId,
                                  );
                              if (!mounted) return;
                              ScaffoldMessenger.of(this.context).showSnackBar(
                                const SnackBar(
                                  content: Text('Projeniz tamamlandı.'),
                                ),
                              );
                            }),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: Colors.black,
                      ),
                      child: const Text('Final Teslimi Onayla'),
                    ),
                  if (project.status == TeamProjectStatus.completed) ...[
                    const Text(
                      'Projeniz Tamamlandı',
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontWeight: FontWeight.w800,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 8),
                    StreamBuilder<bool>(
                      stream: ref
                          .read(teamServiceProvider)
                          .watchTeamProjectRatingSubmitted(
                            project.teamProjectId,
                            customerId,
                          ),
                      builder: (context, ratedSnap) {
                        if (ratedSnap.data == true) {
                          return const Text(
                            'Değerlendirmeniz için teşekkürler.',
                            style: TextStyle(color: AppTheme.textCream),
                          );
                        }
                        return TeamRatingForm(
                          busy: _busy,
                          ratingStars: _ratingStars,
                          reviewCtrl: _reviewCtrl,
                          onRatingChanged: (stars) =>
                              setState(() => _ratingStars = stars),
                          onSubmit: () => _run(() async {
                            await ref
                                .read(teamServiceProvider)
                                .submitTeamProjectRating(
                                  teamProjectId: project.teamProjectId,
                                  overall: _ratingStars.toDouble(),
                                  writtenReview: _reviewCtrl.text.trim().isEmpty
                                      ? null
                                      : _reviewCtrl.text.trim(),
                                );
                            _reviewCtrl.clear();
                            if (!mounted) return;
                            setState(() => _ratingStars = 0);
                            ScaffoldMessenger.of(this.context).showSnackBar(
                              const SnackBar(
                                content: Text('Değerlendirme kaydedildi.'),
                              ),
                            );
                          }),
                        );
                      },
                    ),
                  ],
                  if (project.status != TeamProjectStatus.completed &&
                      project.status != TeamProjectStatus.paymentPending)
                    TextButton(
                      onPressed: _busy
                          ? null
                          : () async {
                              final ctrl = TextEditingController();
                              final messenger = ScaffoldMessenger.of(context);
                              final ok = await showDialog<bool>(
                                context: context,
                                builder: (ctx) => AlertDialog(
                                  backgroundColor: AppTheme.surfaceOlive,
                                  title: const Text(
                                    'Sorun Bildir',
                                    style: TextStyle(color: AppTheme.textCream),
                                  ),
                                  content: TextField(
                                    controller: ctrl,
                                    style: const TextStyle(
                                      color: AppTheme.textCream,
                                    ),
                                    decoration: const InputDecoration(
                                      hintText: 'Açıklama',
                                    ),
                                  ),
                                  actions: [
                                    TextButton(
                                      onPressed: () =>
                                          Navigator.pop(ctx, false),
                                      child: const Text('Vazgeç'),
                                    ),
                                    FilledButton(
                                      onPressed: () => Navigator.pop(ctx, true),
                                      child: const Text('Gönder'),
                                    ),
                                  ],
                                ),
                              );
                              if (ok == true && ctrl.text.trim().isNotEmpty) {
                                await _run(() async {
                                  await ref
                                      .read(teamServiceProvider)
                                      .createTeamProjectIssue(
                                        teamProjectId: project.teamProjectId,
                                        description: ctrl.text.trim(),
                                        priority: 'high',
                                      );
                                });
                                if (!mounted) return;
                                messenger.showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Sorun bildirimi gönderildi.',
                                    ),
                                  ),
                                );
                              }
                            },
                      child: const Text('Sorun Bildir'),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            StreamBuilder(
              stream: ref
                  .read(teamServiceProvider)
                  .watchMilestones(project.teamProjectId),
              builder: (context, msSnap) {
                final list = msSnap.data ?? const [];
                if (list.isEmpty) return const SizedBox.shrink();
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Aşamalar',
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    ...list.map(
                      (m) => CustomerTeamMilestoneListTileSurface(
                        child: ListTile(
                          contentPadding: EdgeInsets.zero,
                          dense: true,
                          title: Text(
                          m.title,
                          style: const TextStyle(color: AppTheme.textCream),
                          ),
                          subtitle: Text(
                          '${_milestoneStatusLabel(m.status)} · '
                          '%${m.percentage.toStringAsFixed(0)} · '
                          '${m.customerAmount.toStringAsFixed(0)} TL',
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.65),
                            fontSize: 12,
                          ),
                          ),
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
          ],
        );
      },
    );
  }
}

class _MilestoneApprovalBlock extends ConsumerWidget {
  const _MilestoneApprovalBlock({
    required this.project,
    required this.otpCtrl,
    required this.busy,
    required this.onApprove,
  });

  final TeamProjectModel project;
  final TextEditingController otpCtrl;
  final bool busy;
  final void Function(String milestoneId) onApprove;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return StreamBuilder(
      stream: ref
          .read(teamServiceProvider)
          .watchMilestones(project.teamProjectId),
      builder: (context, snap) {
        final waiting = (snap.data ?? const [])
            .where(
              (m) => m.status == TeamMilestoneStatus.waitingCustomerApproval,
            )
            .toList();
        if (waiting.isEmpty) {
          return const Text(
            'Aşama onayınızı bekliyor…',
            style: TextStyle(color: AppTheme.textCream),
          );
        }
        final m = waiting.first;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Onay bekleyen: ${m.title}',
              style: const TextStyle(color: AppTheme.textCream),
            ),
            const SizedBox(height: 4),
            Text(
              project.isTestData
                  ? 'Test projesi — sabit kod: 123456'
                  : 'Telefonunuza gönderilen 6 haneli onay kodunu girin.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: otpCtrl,
              keyboardType: TextInputType.number,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'Onay kodu'),
            ),
            if (!project.isTestData) ...[
              const SizedBox(height: 4),
              Align(
                alignment: Alignment.centerLeft,
                child: _ResendMilestoneOtpButton(
                  teamProjectId: project.teamProjectId,
                  milestoneId: m.milestoneId,
                  busy: busy,
                ),
              ),
            ],
            const SizedBox(height: 8),
            FilledButton(
              onPressed: busy ? null : () => onApprove(m.milestoneId),
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
              ),
              child: const Text('Aşamayı Onayla / OTP Gir'),
            ),
          ],
        );
      },
    );
  }
}

class _ResendMilestoneOtpButton extends ConsumerStatefulWidget {
  const _ResendMilestoneOtpButton({
    required this.teamProjectId,
    required this.milestoneId,
    required this.busy,
  });

  final String teamProjectId;
  final String milestoneId;
  final bool busy;

  @override
  ConsumerState<_ResendMilestoneOtpButton> createState() =>
      _ResendMilestoneOtpButtonState();
}

class _ResendMilestoneOtpButtonState
    extends ConsumerState<_ResendMilestoneOtpButton> {
  bool _resending = false;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: (widget.busy || _resending)
          ? null
          : () async {
              setState(() => _resending = true);
              try {
                await ref
                    .read(teamServiceProvider)
                    .resendTeamMilestoneOtp(
                      teamProjectId: widget.teamProjectId,
                      milestoneId: widget.milestoneId,
                    );
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Kod tekrar gönderildi.')),
                );
              } catch (e) {
                if (!mounted) return;
                ScaffoldMessenger.of(
                  context,
                ).showSnackBar(SnackBar(content: Text('Kod gönderilemedi: $e')));
              } finally {
                if (mounted) setState(() => _resending = false);
              }
            },
      child: Text(_resending ? 'Gönderiliyor…' : 'Kodu Tekrar Gönder'),
    );
  }
}

/// Interactive 1-5 star + free-text review, mirroring the single-provider
/// job review pattern (customer_job_review_section.dart) so team and
/// non-team ratings feel like the same product surface.
@visibleForTesting
class TeamRatingForm extends StatelessWidget {
  const TeamRatingForm({
    super.key,
    required this.busy,
    required this.ratingStars,
    required this.reviewCtrl,
    required this.onRatingChanged,
    required this.onSubmit,
  });

  final bool busy;
  final int ratingStars;
  final TextEditingController reviewCtrl;
  final ValueChanged<int> onRatingChanged;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Ekibi değerlendirin',
          style: TextStyle(color: AppTheme.textCream),
        ),
        const SizedBox(height: 4),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: List.generate(5, (i) {
            final starIndex = i + 1;
            return IconButton(
              onPressed: busy ? null : () => onRatingChanged(starIndex),
              icon: Icon(
                starIndex <= ratingStars ? Icons.star : Icons.star_border,
                color: AppTheme.accentMustard,
                size: 32,
              ),
            );
          }),
        ),
        TextField(
          controller: reviewCtrl,
          maxLines: 3,
          enabled: !busy,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(
            hintText: 'Deneyiminizi kısaca anlatın (opsiyonel)',
            hintStyle: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.5),
            ),
            filled: true,
            fillColor: AppTheme.backgroundOlive,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: (busy || ratingStars == 0) ? null : onSubmit,
          style: FilledButton.styleFrom(
            backgroundColor: AppTheme.accentMustard,
            foregroundColor: Colors.black,
          ),
          child: const Text('Değerlendirmeyi Gönder'),
        ),
      ],
    );
  }
}

class _CustomerActiveAssignmentProgress extends ConsumerWidget {
  const _CustomerActiveAssignmentProgress({
    required this.teamProjectId,
    required this.parentJobId,
    required this.projectStatus,
  });

  final String teamProjectId;
  final String parentJobId;
  final String projectStatus;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final service = ref.read(teamServiceProvider);
    return StreamBuilder<List<QueryDocumentSnapshot<Map<String, dynamic>>>>(
      stream: service.watchTeamProjectAssignments(teamProjectId),
      builder: (context, snap) {
        final docs = snap.data ?? const [];
        if (docs.isEmpty) {
          if (projectStatus == TeamProjectStatus.planningAssignments ||
              projectStatus == TeamProjectStatus.readyToStart) {
            final waiting = CurrentStepResolver.resolveAssignmentRequired(
              role: CurrentStepActorRole.requester,
              projectId: parentJobId,
            );
            return CurrentStepActionCard(snapshot: waiting, showPackage: false);
          }
          return const SizedBox.shrink();
        }

        // Prefer in-progress assignment; else first non-completed; else last.
        QueryDocumentSnapshot<Map<String, dynamic>> active = docs.first;
        for (final d in docs) {
          final st = d.data()['assignmentStatus']?.toString() ?? '';
          if (st == TeamAssignmentStatus.inProgress ||
              st == TeamAssignmentStatus.accepted ||
              st == TeamAssignmentStatus.assigned) {
            active = d;
            break;
          }
        }

        return StreamBuilder<List<QueryDocumentSnapshot<Map<String, dynamic>>>>(
          stream: service.watchAssignmentEvidence(
            teamProjectId: teamProjectId,
            assignmentId: active.id,
          ),
          builder: (context, evSnap) {
            final evidence = evSnap.data ?? const [];
            final map = Map<String, dynamic>.from(active.data());
            map['parentJobId'] = parentJobId;
            map['teamProjectId'] = teamProjectId;
            final facts = AssignmentStepFacts.fromMap(
              map,
              assignmentId: active.id,
              hasBeforeEvidence: TeamService.evidenceHasStage(
                evidence,
                'before',
              ),
              hasAfterEvidence: TeamService.evidenceHasStage(evidence, 'after'),
            );
            final step = CurrentStepResolver.resolveAssignment(
              facts: facts,
              role: CurrentStepActorRole.requester,
              viewerUid: null,
              milestoneAwaitingCustomer:
                  projectStatus == TeamProjectStatus.milestoneCustomerApproval,
              projectFinalApproval:
                  projectStatus == TeamProjectStatus.finalCustomerApproval,
            );
            return CurrentStepActionCard(snapshot: step, showPackage: true);
          },
        );
      },
    );
  }
}

String _milestoneStatusLabel(String? raw) {
  switch ((raw ?? '').trim()) {
    case TeamMilestoneStatus.waitingDependency:
      return 'Bağımlılık bekleniyor';
    case TeamMilestoneStatus.waitingAssignment:
      return 'Atama bekleniyor';
    case TeamMilestoneStatus.readyToStart:
      return 'Başlamaya hazır';
    case TeamMilestoneStatus.inProgress:
      return 'Devam ediyor';
    case TeamMilestoneStatus.waitingCustomerApproval:
      return 'Müşteri onayı bekleniyor';
    case TeamMilestoneStatus.completed:
      return 'Tamamlandı';
    default:
      if ((raw ?? '').isEmpty) return 'Durum güncelleniyor';
      return 'Aşama durumu güncelleniyor';
  }
}
