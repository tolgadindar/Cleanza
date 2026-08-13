import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/dispute_service.dart';
import '../../utils/feedback_utils.dart';

/// Provider-side "İşi Tamamladım" for a scheduled düzeltme (correction) job
/// — CRM staff creates + schedules these from the disputes workspace; until
/// now there was no way for the provider to ever mark one complete.
class CorrectionJobBanner extends StatelessWidget {
  const CorrectionJobBanner({super.key, required this.jobId, required this.providerId});

  final String jobId;
  final String providerId;

  @override
  Widget build(BuildContext context) {
    if (providerId.isEmpty) return const SizedBox.shrink();
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: FirebaseFirestore.instance
          .collection('correction_jobs')
          .where('providerId', isEqualTo: providerId)
          .snapshots(),
      builder: (context, snapshot) {
        final docs = (snapshot.data?.docs ?? const [])
            .where((d) =>
                d.data()['originalJobId'] == jobId &&
                d.data()['status'] == 'scheduled')
            .toList();
        if (docs.isEmpty) return const SizedBox.shrink();
        final doc = docs.first;
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Planlanmış düzeltme işiniz var',
                  style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700, fontSize: 15),
                ),
                const SizedBox(height: 8),
                _CompleteButton(correctionJobId: doc.id),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _CompleteButton extends StatefulWidget {
  const _CompleteButton({required this.correctionJobId});

  final String correctionJobId;

  @override
  State<_CompleteButton> createState() => _CompleteButtonState();
}

class _CompleteButtonState extends State<_CompleteButton> {
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: FilledButton(
        onPressed: _busy ? null : _complete,
        style: FilledButton.styleFrom(
          backgroundColor: AppTheme.accentMustard,
          foregroundColor: AppTheme.backgroundOlive,
        ),
        child: const Text('Düzeltme İşini Tamamladım'),
      ),
    );
  }

  Future<void> _complete() async {
    setState(() => _busy = true);
    try {
      await DisputeService().completeCorrectionJob({
        'correctionJobId': widget.correctionJobId,
        'success': true,
      });
      if (mounted) {
        showThemedSnackBar(context, 'Düzeltme işi tamamlandı olarak işaretlendi.', type: FeedbackType.success);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
