import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/job_action_policy.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/payment/mock_payment_completion_policy.dart';
import '../../core/payment/mock_payment_policy.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../utils/feedback_utils.dart';

/// Renders customer job actions based on [JobActionPolicy].
class CustomerJobActionsBar extends ConsumerWidget {
  const CustomerJobActionsBar({
    super.key,
    required this.job,
    this.onCancelled,
    this.onCompleted,
    this.onClose,
    this.onViewOffers,
    this.compact = false,
    this.showPolicyBanner = true,
  });

  final JobCard job;
  final VoidCallback? onCancelled;
  final VoidCallback? onCompleted;
  final VoidCallback? onClose;
  final VoidCallback? onViewOffers;
  final bool compact;
  final bool showPolicyBanner;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUser = ref.watch(currentUserModelProvider).value;
    final actions = JobActionPolicy.visibleActions(job, compact: compact);
    final showBanner =
        showPolicyBanner &&
        JobActionPolicy.shouldShowLateStagePolicyBanner(job);
    final awaitingOtp = JobActionPolicy.isAwaitingProviderOtp(job);
    final showTestOtp =
        awaitingOtp &&
        (MockPaymentPolicy.isLocalhostOrDebug() ||
            MockPaymentCompletionPolicy.isMockPaymentJob(job));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (awaitingOtp) ...[
          _PolicyBanner(
            title: JobActionPolicy.awaitingProviderOtpTitle,
            body: showTestOtp
                ? '${JobActionPolicy.awaitingProviderOtpBody}\n\nTest onay kodu: ${MockPaymentCompletionPolicy.testOtpCode}'
                : JobActionPolicy.awaitingProviderOtpBody,
          ),
          const SizedBox(height: 12),
        ],
        if (showBanner) ...[
          _PolicyBanner(
            title: JobActionPolicy.inProgressBlockedTitle,
            body: JobActionPolicy.inProgressBlockedBody,
          ),
          const SizedBox(height: 12),
        ],
        ...actions.map(
          (action) => Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: _buildActionButton(context, ref, action, currentUser?.uid),
          ),
        ),
      ],
    );
  }

  Widget _buildActionButton(
    BuildContext context,
    WidgetRef ref,
    JobCustomerAction action,
    String? customerId,
  ) {
    final label = JobActionPolicy.label(action, job: job);
    final isPrimary =
        action == JobCustomerAction.confirmOtp ||
        action == JobCustomerAction.completeJob;

    switch (action) {
      case JobCustomerAction.cancelRequest:
      case JobCustomerAction.requestCancelReview:
        return OutlinedButton(
          onPressed: customerId == null
              ? null
              : () => _handleCancel(context, ref, customerId, action),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.textCream,
            side: BorderSide(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.55),
            ),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: Text(label),
        );
      case JobCustomerAction.createComplaint:
        return OutlinedButton(
          onPressed: () {
            showThemedSnackBar(
              context,
              JobActionPolicy.completedNoCancelBody,
              type: FeedbackType.info,
            );
          },
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.accentMustard,
            side: BorderSide(
              color: AppTheme.accentMustard.withValues(alpha: 0.45),
            ),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: Text(label),
        );
      case JobCustomerAction.closeJob:
        return OutlinedButton(
          onPressed: () {
            onClose?.call();
            if (Navigator.canPop(context)) {
              Navigator.pop(context);
            }
          },
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.textCream,
            side: BorderSide(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
            ),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: Text(label),
        );
      case JobCustomerAction.viewOffers:
        return OutlinedButton(
          onPressed: onViewOffers,
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.accentMustard,
            side: BorderSide(
              color: AppTheme.accentMustard.withValues(alpha: 0.45),
            ),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: Text(label),
        );
      case JobCustomerAction.confirmOtp:
      case JobCustomerAction.completeJob:
        return ElevatedButton(
          onPressed: customerId == null
              ? null
              : () => _handleComplete(context, ref, customerId, action),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppTheme.accentMustard,
            foregroundColor: AppTheme.backgroundOlive,
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
            elevation: isPrimary ? 1 : 0,
          ),
          child: Text(label),
        );
      case JobCustomerAction.goToDetail:
        return const SizedBox.shrink();
    }
  }

  Future<void> _handleCancel(
    BuildContext context,
    WidgetRef ref,
    String customerId,
    JobCustomerAction action,
  ) async {
    final isReviewRequest = action == JobCustomerAction.requestCancelReview;
    final reasonController = TextEditingController();

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          isReviewRequest
              ? JobActionPolicy.requestCancelDialogTitle
              : JobActionPolicy.cancelDialogTitle,
          style: const TextStyle(color: AppTheme.textCream),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              isReviewRequest
                  ? JobActionPolicy.requestCancelDialogBody
                  : JobActionPolicy.cancelDialogBody,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: reasonController,
              maxLines: 3,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: JobActionPolicy.cancelReasonHint,
                labelStyle: const TextStyle(color: AppTheme.secondaryGrey),
                enabledBorder: OutlineInputBorder(
                  borderSide: BorderSide(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.5),
                  ),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderSide: BorderSide(color: AppTheme.accentMustard),
                ),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(JobActionPolicy.cancelDialogDismiss),
          ),
          ElevatedButton(
            onPressed: () {
              if (reasonController.text.trim().isEmpty) return;
              Navigator.pop(dialogContext, true);
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
            ),
            child: Text(
              JobActionPolicy.cancelDialogConfirm,
              style: const TextStyle(color: AppTheme.backgroundOlive),
            ),
          ),
        ],
      ),
    );

    if (confirmed != true || !context.mounted) return;

    final reason = reasonController.text.trim();
    if (reason.isEmpty) {
      showThemedSnackBar(
        context,
        'İptal nedeni gerekli.',
        type: FeedbackType.error,
      );
      return;
    }

    try {
      await ref
          .read(firestoreServiceProvider)
          .cancelCustomerJob(
            jobId: job.id,
            customerId: customerId,
            cancelReason: reason,
          );
      ref.invalidate(jobByIdProvider(job.id));
      ref.invalidate(customerJobsProvider(customerId));
      ref.invalidate(pendingJobsProvider);
      if (!context.mounted) return;
      final message = isReviewRequest
          ? 'İptal talebiniz oluşturuldu. İnceleme süreci başlatıldı.'
          : 'Talep iptal edildi.';
      showThemedSnackBar(context, message, type: FeedbackType.success);
      onCancelled?.call();
      if (!isReviewRequest && Navigator.canPop(context)) {
        Navigator.pop(context);
      }
    } catch (error, stack) {
      debugPrint(
        '[CustomerJobActionsBar] cancelFailed jobId=${job.id} error=$error',
      );
      debugPrint('[CustomerJobActionsBar] stack=$stack');
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        'İşlem tamamlanamadı.',
        type: FeedbackType.error,
      );
    }
  }

  Future<void> _handleComplete(
    BuildContext context,
    WidgetRef ref,
    String customerId,
    JobCustomerAction action,
  ) async {
    final status = JobActionPolicy.resolveStatus(job);

    if (status == JobStatusValue.completed &&
        job.paymentStage == PaymentStage.releaseable) {
      if (MockPaymentCompletionPolicy.isMockPaymentJob(job)) {
        try {
          await ref.read(firestoreServiceProvider).releasePayment(job.id);
          ref.invalidate(jobByIdProvider(job.id));
          if (!context.mounted) return;
          showThemedSnackBar(
            context,
            'Test ödemesi tamamlandı. İş kapatıldı.',
            type: FeedbackType.success,
          );
          onCompleted?.call();
        } catch (e) {
          if (!context.mounted) return;
          showThemedSnackBar(
            context,
            'İş tamamlanamadı: $e',
            type: FeedbackType.error,
          );
        }
      } else if (context.mounted) {
        showThemedSnackBar(
          context,
          MockPaymentCompletionPolicy.providerReleasePendingMessage(),
          type: FeedbackType.info,
        );
        onCompleted?.call();
      }
      return;
    }

    final isOtp = action == JobCustomerAction.confirmOtp;
    String? otpInput;
    if (isOtp && MockPaymentPolicy.isLocalhostOrDebug()) {
      otpInput = await showDialog<String>(
        context: context,
        builder: (dialogContext) {
          final controller = TextEditingController(
            text: MockPaymentCompletionPolicy.testOtpCode,
          );
          return AlertDialog(
            backgroundColor: AppTheme.surfaceOlive,
            title: const Text(
              'OTP Onayı',
              style: TextStyle(color: AppTheme.textCream),
            ),
            content: TextField(
              controller: controller,
              keyboardType: TextInputType.number,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Test OTP (123456)',
                labelStyle: TextStyle(color: AppTheme.secondaryGrey),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('Vazgeç'),
              ),
              ElevatedButton(
                onPressed: () =>
                    Navigator.pop(dialogContext, controller.text.trim()),
                child: const Text('Onayla'),
              ),
            ],
          );
        },
      );
      if (otpInput == null || !context.mounted) return;
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          isOtp
              ? JobActionPolicy.otpDialogTitle
              : JobActionPolicy.completeDialogTitle,
          style: const TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          isOtp
              ? JobActionPolicy.otpDialogBody
              : JobActionPolicy.completeDialogBody,
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(JobActionPolicy.cancelDialogDismiss),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
            ),
            child: Text(
              isOtp
                  ? JobActionPolicy.otpDialogConfirm
                  : JobActionPolicy.completeDialogConfirm,
              style: const TextStyle(color: AppTheme.backgroundOlive),
            ),
          ),
        ],
      ),
    );

    if (confirmed != true || !context.mounted) return;

    try {
      await ref
          .read(firestoreServiceProvider)
          .confirmJobOtp(
            jobId: job.id,
            customerId: customerId,
            otpCode: otpInput,
          );
      ref.invalidate(jobByIdProvider(job.id));
      ref.invalidate(customerJobsProvider(customerId));
      if (!context.mounted) return;
      showThemedSnackBar(context, 'İş tamamlandı.', type: FeedbackType.success);
      onCompleted?.call();
    } catch (e) {
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        'Onay verilemedi: $e',
        type: FeedbackType.error,
      );
    }
  }
}

class _PolicyBanner extends StatelessWidget {
  const _PolicyBanner({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.info_outline,
            color: AppTheme.accentMustard.withValues(alpha: 0.9),
          ),
          const SizedBox(width: 10),
          Expanded(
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
                    color: AppTheme.textCream.withValues(alpha: 0.82),
                    height: 1.4,
                    fontSize: 13,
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
