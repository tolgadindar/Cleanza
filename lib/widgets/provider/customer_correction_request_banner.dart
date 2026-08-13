import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/dispute_service.dart';
import '../../utils/feedback_utils.dart';

/// Provider-side "Düzeltmeyi Gönder" for a job the customer sent back via
/// [CustomerQualityReviewScreen] (job.status == correction_required). Reads
/// the open correction's reason from job_corrections so the provider knows
/// what to fix — see functions/src/marketplace/phase10_closure.ts
/// (requestJobCorrection / submitJobCorrection) for the server contract.
class CustomerCorrectionRequestBanner extends StatelessWidget {
  const CustomerCorrectionRequestBanner({super.key, required this.jobId});

  final String jobId;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: FirebaseFirestore.instance
          .collection('jobCorrections')
          .where('jobId', isEqualTo: jobId)
          .where('status', whereIn: ['open', 'resubmitted', 'in_progress'])
          .snapshots(),
      builder: (context, snapshot) {
        final docs = snapshot.data?.docs ?? const [];
        if (docs.isEmpty) return const SizedBox.shrink();
        final data = docs.first.data();
        final reason = '${data['reason'] ?? ''}';
        final alreadyResubmitted = '${data['status']}' == 'resubmitted';

        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.redAccent.withValues(alpha: 0.5)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Müşteri düzeltme istedi',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
                if (reason.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    reason,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                if (alreadyResubmitted)
                  const Text(
                    'Düzeltmeniz gönderildi, müşteri incelemesini bekliyor.',
                    style: TextStyle(color: AppTheme.accentMustard),
                  )
                else
                  _SubmitButton(jobId: jobId, correctionId: docs.first.id),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _SubmitButton extends StatefulWidget {
  const _SubmitButton({required this.jobId, required this.correctionId});

  final String jobId;
  final String correctionId;

  @override
  State<_SubmitButton> createState() => _SubmitButtonState();
}

class _SubmitButtonState extends State<_SubmitButton> {
  bool _busy = false;

  Future<void> _submit() async {
    setState(() => _busy = true);
    try {
      await DisputeService().submitJobCorrection(
        jobId: widget.jobId,
        correctionId: widget.correctionId,
      );
      if (mounted) {
        showThemedSnackBar(
          context,
          'Düzeltme gönderildi. Müşteri incelemesini bekleyin.',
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
    return SizedBox(
      width: double.infinity,
      child: FilledButton(
        onPressed: _busy ? null : _submit,
        style: FilledButton.styleFrom(
          backgroundColor: AppTheme.accentMustard,
          foregroundColor: Colors.black,
        ),
        child: _busy
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : const Text('Düzeltmeyi Gönderdim'),
      ),
    );
  }
}
