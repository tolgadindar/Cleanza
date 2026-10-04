import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/scheduling_service.dart';
import '../../utils/feedback_utils.dart';

/// Shows the provider an active "usta gelmedi" (no-show) report filed
/// against them for this job, with a way to dispute it with a statement —
/// mirrors the customer-facing ProviderNoShowSection's entry-point pattern.
class ProviderNoShowDisputeBanner extends StatelessWidget {
  const ProviderNoShowDisputeBanner({
    super.key,
    required this.jobId,
    required this.providerId,
  });

  final String jobId;
  final String providerId;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: FirebaseFirestore.instance
          .collection('providerNoShowReports')
          .where('jobId', isEqualTo: jobId)
          .where('providerId', isEqualTo: providerId)
          .where('status', isEqualTo: 'reported')
          .limit(1)
          .snapshots(),
      builder: (context, snapshot) {
        final docs = snapshot.data?.docs ?? const [];
        if (docs.isEmpty) return const SizedBox.shrink();
        final reportId = docs.first.id;
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.red.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.redAccent.withValues(alpha: 0.4)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(Icons.report_problem_outlined, size: 18, color: Colors.redAccent),
                    SizedBox(width: 8),
                    Text(
                      'Müşteri bu işte "gelmedi" bildirdi',
                      style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  'Bu bildirime katılmıyorsanız açıklama ekleyerek itiraz edebilirsiniz.',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85), height: 1.4),
                ),
                const SizedBox(height: 10),
                Align(
                  alignment: Alignment.centerLeft,
                  child: OutlinedButton(
                    onPressed: () => _openDisputeDialog(context, reportId),
                    style: OutlinedButton.styleFrom(foregroundColor: AppTheme.accentMustard),
                    child: const Text('İtiraz Et'),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _openDisputeDialog(BuildContext context, String reportId) async {
    final controller = TextEditingController();
    var busy = false;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setState) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: Text('İtiraz Açıklaması', style: TextStyle(color: AppTheme.textCream)),
          content: TextField(
            controller: controller,
            maxLines: 4,
            style: TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              hintText: 'Ne olduğunu açıklayın (en az 10 karakter)...',
              hintStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.38)),
            ),
          ),
          actions: [
            TextButton(
              onPressed: busy ? null : () => Navigator.of(dialogContext).pop(),
              child: const Text('Vazgeç'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      final statement = controller.text.trim();
                      if (statement.length < 10) {
                        showThemedSnackBar(
                          dialogContext,
                          'Açıklama en az 10 karakter olmalı.',
                          type: FeedbackType.error,
                        );
                        return;
                      }
                      setState(() => busy = true);
                      try {
                        await SchedulingService().disputeProviderNoShowReport(
                          reportId: reportId,
                          statement: statement,
                        );
                        if (dialogContext.mounted) {
                          Navigator.of(dialogContext).pop();
                        }
                        if (context.mounted) {
                          showThemedSnackBar(
                            context,
                            'İtirazınız kaydedildi.',
                            type: FeedbackType.success,
                          );
                        }
                      } catch (e) {
                        setState(() => busy = false);
                        if (dialogContext.mounted) {
                          showThemedSnackBar(
                            dialogContext,
                            SafeUserError.messageFor(e),
                            type: FeedbackType.error,
                          );
                        }
                      }
                    },
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
              ),
              child: const Text('Gönder'),
            ),
          ],
        ),
      ),
    );
  }
}
