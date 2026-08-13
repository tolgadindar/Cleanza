import 'package:flutter/material.dart';

import '../../core/marketplace/category_evidence_checklist.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../models/job_workflow.dart';

enum _WorkflowStepState { locked, active, completed }

class ProviderActiveJobWorkflow extends StatelessWidget {
  const ProviderActiveJobWorkflow({
    super.key,
    required this.job,
    required this.beforeProofMet,
    required this.afterProofMet,
    required this.workflowUnlocked,
    required this.onLifecyclePressed,
    required this.lifecycleLabel,
    required this.lifecycleEnabled,
    required this.lifecycleLoading,
    required this.proofMediaSection,
    this.otpSection,
    this.lifecycleDisabledReason,
    this.addressNavigation,
  });

  final JobCard job;
  final bool beforeProofMet;
  final bool afterProofMet;
  final bool workflowUnlocked;
  final Widget proofMediaSection;
  final Widget? otpSection;
  final String? lifecycleLabel;
  final bool lifecycleEnabled;
  final bool lifecycleLoading;
  final String? lifecycleDisabledReason;
  final VoidCallback? onLifecyclePressed;

  /// Authorized address + Google/Yandex above the primary lifecycle action.
  final Widget? addressNavigation;

  @override
  Widget build(BuildContext context) {
    final status = JobStatusMapper.resolveStatus(job);
    final workflow = job.workflow ?? const JobWorkflowState();

    final departed = _hasPassed(status, JobStatusValue.providerOnTheWay);
    final arrived = departed;
    final beforeRequiredLabels = CategoryEvidenceChecklist.before(job.category);
    final afterRequiredLabels = CategoryEvidenceChecklist.after(job.category);
    final beforeDone =
        beforeProofMet ||
        (beforeRequiredLabels.isEmpty
            ? workflow.beforeMediaCompleted || workflow.beforeMedia.isNotEmpty
            : beforeRequiredLabels.every(
                workflow.beforeMedia.map((e) => e.label).whereType<String>().toSet().contains,
              ));
    final started = _hasPassed(status, JobStatusValue.workStarted);
    final afterDone =
        afterProofMet ||
        (afterRequiredLabels.isEmpty
            ? workflow.afterMediaCompleted || workflow.afterMedia.isNotEmpty
            : afterRequiredLabels.every(
                workflow.afterMedia.map((e) => e.label).whereType<String>().toSet().contains,
              ));
    final finished =
        _hasPassed(status, JobStatusValue.otpPending) ||
        status == JobStatusValue.completed;

    final steps = <_Step>[
      _Step(
        title: 'Yola Çıktım',
        state: _stepState(
          isDone: departed,
          isActive:
              workflowUnlocked && status == JobStatusValue.paymentReceived,
        ),
      ),
      _Step(
        title: 'Adresteyim',
        state: _stepState(
          isDone: arrived && status != JobStatusValue.paymentReceived,
          isActive:
              workflowUnlocked && status == JobStatusValue.paymentReceived,
          lockedReason: !workflowUnlocked ? 'Önce ödeme tamamlanmalı.' : null,
        ),
      ),
      _Step(
        title: 'İşe başlamadan önce foto/video',
        state: _stepState(
          isDone: beforeDone,
          isActive:
              workflowUnlocked &&
              status == JobStatusValue.providerOnTheWay &&
              !beforeDone,
          lockedReason:
              _statusRank(status) < _statusRank(JobStatusValue.providerOnTheWay)
              ? 'Önce yola çıkın.'
              : null,
        ),
      ),
      _Step(
        title: 'İşe Başladım',
        state: _stepState(
          isDone: started,
          isActive:
              workflowUnlocked &&
              status == JobStatusValue.providerOnTheWay &&
              beforeDone,
          lockedReason: !beforeDone ? 'Önce before foto/video yükleyin.' : null,
        ),
      ),
      _Step(
        title: 'İş sonrası foto/video',
        state: _stepState(
          isDone: afterDone,
          isActive:
              workflowUnlocked &&
              status == JobStatusValue.workStarted &&
              !afterDone,
          lockedReason: !started ? 'Önce işe başlayın.' : null,
        ),
      ),
      _Step(
        title: 'İşi Tamamladım',
        state: _stepState(
          isDone: finished,
          isActive:
              workflowUnlocked &&
              status == JobStatusValue.workStarted &&
              afterDone,
          lockedReason: !afterDone ? 'Önce after foto/video yükleyin.' : null,
        ),
      ),
      _Step(
        title: 'OTP / Tamamlandı',
        state: finished
            ? _WorkflowStepState.completed
            : (status == JobStatusValue.otpPending
                  ? _WorkflowStepState.active
                  : _WorkflowStepState.locked),
        lockedReason:
            _statusRank(status) < _statusRank(JobStatusValue.workStarted)
            ? 'Önce işi tamamlayın.'
            : null,
      ),
    ];

    return Container(
      width: double.infinity,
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
          const Text(
            'İş akışı',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w800,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 12),
          ...steps.map((step) => _StepRow(step: step)),
          const SizedBox(height: 14),
          proofMediaSection,
          if (status == JobStatusValue.otpPending && otpSection != null) ...[
            const SizedBox(height: 16),
            otpSection!,
          ],
          if (addressNavigation != null && workflowUnlocked) ...[
            const SizedBox(height: 16),
            addressNavigation!,
          ],
          if (lifecycleLabel != null) ...[
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: lifecycleEnabled && !lifecycleLoading
                    ? onLifecyclePressed
                    : null,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  disabledBackgroundColor: AppTheme.secondaryGrey.withValues(
                    alpha: 0.35,
                  ),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: lifecycleLoading
                    ? const SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: AppTheme.backgroundOlive,
                        ),
                      )
                    : Text(
                        lifecycleLabel!,
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 15,
                        ),
                      ),
              ),
            ),
            if (!lifecycleEnabled && lifecycleDisabledReason != null) ...[
              const SizedBox(height: 8),
              Text(
                lifecycleDisabledReason!,
                style: const TextStyle(
                  color: Colors.orangeAccent,
                  fontSize: 12,
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }

  int _statusRank(String status) {
    const order = [
      JobStatusValue.paymentReceived,
      JobStatusValue.offerAccepted,
      JobStatusValue.providerOnTheWay,
      JobStatusValue.workStarted,
      JobStatusValue.workCompleted,
      JobStatusValue.otpPending,
      JobStatusValue.completed,
    ];
    return order.indexOf(status);
  }

  bool _hasPassed(String status, String target) {
    final current = _statusRank(status);
    final targetIndex = _statusRank(target);
    if (current < 0 || targetIndex < 0) return false;
    return current >= targetIndex;
  }

  _WorkflowStepState _stepState({
    required bool isDone,
    required bool isActive,
    String? lockedReason,
  }) {
    if (isDone) return _WorkflowStepState.completed;
    if (isActive) return _WorkflowStepState.active;
    return _WorkflowStepState.locked;
  }
}

class _Step {
  const _Step({required this.title, required this.state, this.lockedReason});

  final String title;
  final _WorkflowStepState state;
  final String? lockedReason;
}

class _StepRow extends StatelessWidget {
  const _StepRow({required this.step});

  final _Step step;

  @override
  Widget build(BuildContext context) {
    final color = switch (step.state) {
      _WorkflowStepState.completed => AppTheme.accentMustard,
      _WorkflowStepState.active => Colors.lightGreenAccent,
      _WorkflowStepState.locked => AppTheme.secondaryGrey,
    };
    final icon = switch (step.state) {
      _WorkflowStepState.completed => Icons.check_circle,
      _WorkflowStepState.active => Icons.radio_button_checked,
      _WorkflowStepState.locked => Icons.lock_outline,
    };

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  step.title,
                  style: TextStyle(
                    color: step.state == _WorkflowStepState.locked
                        ? AppTheme.textCream.withValues(alpha: 0.55)
                        : AppTheme.textCream,
                    fontWeight: step.state == _WorkflowStepState.active
                        ? FontWeight.w700
                        : FontWeight.w500,
                  ),
                ),
                if (step.state == _WorkflowStepState.locked &&
                    step.lockedReason != null)
                  Text(
                    step.lockedReason!,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.45),
                      fontSize: 11,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
