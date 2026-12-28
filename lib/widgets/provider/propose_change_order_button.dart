import 'package:flutter/material.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/pricing/tl_amount.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../services/change_order_service.dart';
import '../../utils/feedback_utils.dart';

/// Provider-side entry point to propose a Change Order (ek iş / kapsam
/// değişikliği) mid-job — customer must accept (and pay any price delta)
/// before it activates.
class ProposeChangeOrderButton extends StatelessWidget {
  const ProposeChangeOrderButton({super.key, required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: () => _openDialog(context),
          icon: Icon(Icons.edit_note, size: 18, color: AppTheme.accentMustard),
          label: Text(
            'Ek İş Öner',
            style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }

  Future<void> _openDialog(BuildContext context) async {
    final reasonController = TextEditingController();
    final priceController = TextEditingController();
    var busy = false;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setState) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: Text('Ek İş Öner', style: TextStyle(color: AppTheme.textCream)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: reasonController,
                maxLines: 3,
                style: TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: 'Ek işin açıklaması',
                  labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.54)),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: priceController,
                keyboardType: TextInputType.number,
                style: TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: 'Ek ücret (TL, gerekmiyorsa boş bırakın)',
                  labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.54)),
                ),
              ),
            ],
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
                      final reason = reasonController.text.trim();
                      if (reason.length < 10) {
                        showThemedSnackBar(
                          dialogContext,
                          'Açıklama en az 10 karakter olmalı.',
                          type: FeedbackType.error,
                        );
                        return;
                      }
                      final extra = parseTlAmount(priceController.text);
                      if (extra == null && priceController.text.trim().isNotEmpty) {
                        showThemedSnackBar(
                          dialogContext,
                          'Geçerli bir ücret giriniz.',
                          type: FeedbackType.error,
                        );
                        return;
                      }
                      setState(() => busy = true);
                      try {
                        final basePrice = job.agreedPrice ?? 0;
                        await ChangeOrderService().createChangeOrder(
                          jobId: job.id,
                          changeReason: reason,
                          requiredPartyUserIds: [job.customerId],
                          oldPriceAmount: basePrice,
                          newPriceAmount: basePrice + (extra ?? 0),
                          isTestData: job.isTestData == true,
                          testRunId: job.testRunId,
                        );
                        if (dialogContext.mounted) Navigator.of(dialogContext).pop();
                        if (context.mounted) {
                          showThemedSnackBar(
                            context,
                            'Ek iş önerisi müşteriye gönderildi.',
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
