import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/marketplace/customer_cancellation_policy.dart';
import '../../core/marketplace/job_action_policy.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/payment/mock_payment_completion_policy.dart';
import '../../core/payment/mock_payment_policy.dart';
import '../../core/services/customer_completion_checklist.dart';
import '../../core/services/service_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../screens/customer/customer_support_request_screen.dart';
import '../../utils/feedback_utils.dart';
import 'customer_job_cancel_sheet.dart';

/// Renders customer job actions based on [JobActionPolicy].
class CustomerJobActionsBar extends ConsumerStatefulWidget {
  const CustomerJobActionsBar({
    super.key,
    required this.job,
    this.onCancelled,
    this.onCompleted,
    this.onClose,
    this.onViewOffers,
    this.compact = false,
    this.showPolicyBanner = true,
    this.showComplaintAndClose = true,
  });

  final JobCard job;
  final VoidCallback? onCancelled;
  final VoidCallback? onCompleted;
  final VoidCallback? onClose;
  final VoidCallback? onViewOffers;
  final bool compact;
  final bool showPolicyBanner;
  final bool showComplaintAndClose;

  @override
  ConsumerState<CustomerJobActionsBar> createState() =>
      _CustomerJobActionsBarState();
}

class _CustomerJobActionsBarState extends ConsumerState<CustomerJobActionsBar> {
  bool _processing = false;

  @override
  Widget build(BuildContext context) {
    final actorUid = ref.watch(currentUserModelProvider).value?.uid;
    final actions = JobActionPolicy.visibleActions(
      widget.job,
      compact: widget.compact,
      actorUid: actorUid,
    );
    final showBanner =
        widget.showPolicyBanner &&
        JobActionPolicy.shouldShowLateStagePolicyBanner(
          widget.job,
          actorUid: actorUid,
        );
    // Only once the code has been sent: while the finished work still waits
    // for the customer's approval there is no code to talk about.
    final awaitingOtp =
        JobActionPolicy.resolveStatus(widget.job) == JobStatusValue.otpPending;
    final showTestOtp =
        awaitingOtp &&
        (MockPaymentPolicy.isLocalhostOrDebug() ||
            MockPaymentCompletionPolicy.isMockPaymentJob(widget.job));

    final filteredActions = widget.showComplaintAndClose
        ? actions
        : actions
              .where(
                (a) =>
                    a != JobCustomerAction.createComplaint &&
                    a != JobCustomerAction.closeJob,
              )
              .toList();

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
          if (!showTestOtp)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                key: const Key('customer_resend_job_code'),
                onPressed: _processing ? null : _resendCode,
                child: const Text('Kod gelmedi, tekrar gönder'),
              ),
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
        ...filteredActions.map(
          (action) => Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: _buildActionButton(context, action, actorUid),
          ),
        ),
      ],
    );
  }

  Future<void> _resendCode() async {
    setState(() => _processing = true);
    try {
      await ref
          .read(firestoreServiceProvider)
          .resendJobOtp(jobId: widget.job.id);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Kod telefonunuza tekrar gönderildi.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: 'Kod gönderilemedi. Bir dakika sonra tekrar deneyin.'),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  Widget _buildActionButton(
    BuildContext context,
    JobCustomerAction action,
    String? customerId,
  ) {
    final label = action == JobCustomerAction.cancelRequest
        ? CustomerCancellationPolicy.directCancelLabel
        : JobActionPolicy.label(action, job: widget.job);
    final isPrimary =
        action == JobCustomerAction.confirmOtp ||
        action == JobCustomerAction.completeJob;
    final isCancelAction =
        action == JobCustomerAction.cancelRequest ||
        action == JobCustomerAction.requestCancelReview;

    switch (action) {
      case JobCustomerAction.cancelRequest:
      case JobCustomerAction.requestCancelReview:
        return OutlinedButton(
          onPressed: _processing || customerId == null
              ? null
              : () => _handleCancel(context, customerId, action),
          style: OutlinedButton.styleFrom(
            foregroundColor: isCancelAction
                ? Colors.redAccent.shade100
                : AppTheme.textCream,
            side: BorderSide(
              color: isCancelAction
                  ? Colors.redAccent.withValues(alpha: 0.55)
                  : AppTheme.secondaryGrey.withValues(alpha: 0.55),
            ),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: _processing && isCancelAction
              ? const SizedBox(
                  height: 18,
                  width: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : Text(label),
        );
      case JobCustomerAction.createComplaint:
        return OutlinedButton(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => CustomerSupportRequestScreen(
                relatedJobId: widget.job.id,
                testRunId: widget.job.testRunId,
                initialCategory: 'complaint',
                initialSubject: 'Tamamlanan işle ilgili şikâyet',
              ),
            ),
          ),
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
            widget.onClose?.call();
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
          onPressed: widget.onViewOffers,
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
              : () => _handleComplete(context, customerId, action),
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
    String customerId,
    JobCustomerAction action,
  ) async {
    debugPrint('CUSTOMER_JOB_CANCEL_TAPPED jobId=${widget.job.id}');
    final isReviewRequest = action == JobCustomerAction.requestCancelReview;
    final result = await CustomerJobCancelSheet.show(
      context,
      job: widget.job,
      isReviewRequest: isReviewRequest,
    );

    if (result == null || !context.mounted) return;
    debugPrint('CUSTOMER_JOB_CANCEL_CONFIRMED jobId=${widget.job.id}');

    setState(() => _processing = true);
    try {
      await ref
          .read(firestoreServiceProvider)
          .cancelCustomerJob(
            jobId: widget.job.id,
            customerId: customerId,
            cancelReason: result.reasonText,
            cancellationReasonCode: result.reasonCode,
            requestReview: isReviewRequest,
          );
      ref.invalidate(jobByIdProvider(widget.job.id));
      ref.invalidate(customerJobsProvider(customerId));
      ref.invalidate(pendingJobsProvider);
      ref.invalidate(currentUserModelProvider);
      if (!context.mounted) return;
      final message = isReviewRequest
          ? 'İptal talebiniz alındı. İnceleme süreci başlatıldı.'
          : CustomerCancellationPolicy.successMessage;
      showThemedSnackBar(context, message, type: FeedbackType.success);
      widget.onCancelled?.call();
      if (!isReviewRequest && Navigator.canPop(context)) {
        Navigator.pop(context);
      }
    } catch (error, stack) {
      debugPrint(
        '[CustomerJobActionsBar] cancelFailed jobId=${widget.job.id} error=$error',
      );
      debugPrint('[CustomerJobActionsBar] stack=$stack');
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        customerCancelErrorMessage(error),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  Future<void> _handleComplete(
    BuildContext context,
    String customerId,
    JobCustomerAction action,
  ) async {
    final status = JobActionPolicy.resolveStatus(widget.job);

    if (status == JobStatusValue.completed &&
        widget.job.paymentStage == PaymentStage.releaseable) {
      if (MockPaymentCompletionPolicy.isMockPaymentJob(widget.job)) {
        try {
          await ref.read(firestoreServiceProvider).releasePayment(widget.job.id);
          ref.invalidate(jobByIdProvider(widget.job.id));
          if (!context.mounted) return;
          showThemedSnackBar(
            context,
            'Test ödemesi tamamlandı. İş kapatıldı.',
            type: FeedbackType.success,
          );
          widget.onCompleted?.call();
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
        widget.onCompleted?.call();
      }
      return;
    }

    final isOtp = action == JobCustomerAction.confirmOtp;
    String? otpInput;
    if (isOtp) {
      // Previously gated on isLocalhostOrDebug() — production customers
      // never saw this dialog at all, so confirmJobOtp was always called
      // with no code and failed outright. Now shown unconditionally; only
      // the pre-filled test convenience value stays debug-only.
      final isDebug = MockPaymentPolicy.isLocalhostOrDebug();
      // Shown alongside the OTP field itself — not a separate/blocking step
      // — so the customer sees what to inspect at the exact moment they're
      // asked to confirm completion. Suggestion only: it never gates
      // confirmJobOtp, the decision to confirm stays with the customer.
      final service = ServiceCatalog.resolveOrFallback(
        serviceId: widget.job.serviceId,
        serviceName: widget.job.serviceName ?? widget.job.serviceType,
        categoryId: widget.job.categoryId,
        categoryName: widget.job.categoryName ?? widget.job.category,
      );
      final checklist = CustomerCompletionChecklist.forServiceId(
        service.serviceId,
      );
      otpInput = await showDialog<String>(
        context: context,
        builder: (dialogContext) {
          final controller = TextEditingController(
            text: isDebug ? MockPaymentCompletionPolicy.testOtpCode : '',
          );
          var resending = false;
          return StatefulBuilder(
            builder: (dialogContext, setDialogState) {
              return AlertDialog(
                backgroundColor: AppTheme.surfaceOlive,
                title: Text(
                  'Onay Kodu',
                  style: TextStyle(color: AppTheme.textCream),
                ),
                content: SingleChildScrollView(
                  child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Telefonunuza gönderilen 6 haneli onay kodunu girin.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppTheme.backgroundOlive.withValues(alpha: 0.5),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: AppTheme.accentMustard.withValues(alpha: 0.35),
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Onaylamadan önce kontrol edin',
                            style: TextStyle(
                              color: AppTheme.accentMustard,
                              fontWeight: FontWeight.w700,
                              fontSize: 12.5,
                            ),
                          ),
                          const SizedBox(height: 6),
                          ...checklist.map(
                            (tip) => Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '•  ',
                                    style: TextStyle(
                                      color: AppTheme.textCream.withValues(
                                        alpha: 0.8,
                                      ),
                                    ),
                                  ),
                                  Expanded(
                                    child: Text(
                                      tip,
                                      style: TextStyle(
                                        color: AppTheme.textCream.withValues(
                                          alpha: 0.8,
                                        ),
                                        fontSize: 12.5,
                                        height: 1.35,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller,
                      keyboardType: TextInputType.number,
                      style: TextStyle(color: AppTheme.textCream),
                      decoration: InputDecoration(
                        labelText: isDebug ? 'Test OTP (123456)' : 'Onay kodu',
                        labelStyle: TextStyle(
                          color: AppTheme.secondaryGrey,
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton(
                        onPressed: resending
                            ? null
                            : () async {
                                setDialogState(() => resending = true);
                                try {
                                  await ref
                                      .read(firestoreServiceProvider)
                                      .resendJobOtp(jobId: widget.job.id);
                                  if (dialogContext.mounted) {
                                    showThemedSnackBar(
                                      dialogContext,
                                      'Kod tekrar gönderildi.',
                                      type: FeedbackType.info,
                                    );
                                  }
                                } catch (e) {
                                  if (dialogContext.mounted) {
                                    showThemedSnackBar(
                                      dialogContext,
                                      'Kod gönderilemedi: $e',
                                      type: FeedbackType.error,
                                    );
                                  }
                                } finally {
                                  setDialogState(() => resending = false);
                                }
                              },
                        child: Text(
                          resending ? 'Gönderiliyor…' : 'Kodu Tekrar Gönder',
                        ),
                      ),
                    ),
                  ],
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
        },
      );
      if (otpInput == null || otpInput.isEmpty || !context.mounted) return;
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          isOtp
              ? JobActionPolicy.otpDialogTitle
              : JobActionPolicy.completeDialogTitle,
          style: TextStyle(color: AppTheme.textCream),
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
              style: TextStyle(color: AppTheme.backgroundOlive),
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
            jobId: widget.job.id,
            customerId: customerId,
            otpCode: otpInput,
          );
      ref.invalidate(jobByIdProvider(widget.job.id));
      ref.invalidate(customerJobsProvider(customerId));
      if (!context.mounted) return;
      showThemedSnackBar(context, 'İş tamamlandı.', type: FeedbackType.success);
      widget.onCompleted?.call();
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
                  style: TextStyle(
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
