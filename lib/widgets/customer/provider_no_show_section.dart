import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../services/scheduling_service.dart';
import '../../utils/feedback_utils.dart';

/// Customer self-service "usta gelmedi" (provider no-show) entry point —
/// shown only while the customer is waiting for the provider (on the way /
/// arrived but not started). Tries the existing backup-provider mechanism
/// first; falls back to the existing cancellation-review (refund) path.
class ProviderNoShowSection extends ConsumerStatefulWidget {
  const ProviderNoShowSection({
    super.key,
    required this.jobId,
    required this.customerId,
  });

  final String jobId;
  final String customerId;

  @override
  ConsumerState<ProviderNoShowSection> createState() => _ProviderNoShowSectionState();
}

class _ProviderNoShowSectionState extends ConsumerState<ProviderNoShowSection> {
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: _busy ? null : _openSheet,
          icon: const Icon(Icons.report_problem_outlined, size: 18, color: AppTheme.accentMustard),
          label: const Text(
            'Usta gelmedi mi?',
            style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }

  Future<void> _openSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (sheetContext) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Usta gelmedi mi?',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 18,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Ustanız beklenenden geç kaldıysa yedek bir usta atamayı deneyebilir veya işi iptal edip iade talep edebilirsiniz.',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85), height: 1.4),
            ),
            const SizedBox(height: 18),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _busy ? null : () => _tryBackupProvider(sheetContext),
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                ),
                child: const Text('Yedek Usta Ata'),
              ),
            ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: _busy ? null : () => _requestCancelReview(sheetContext),
                style: OutlinedButton.styleFrom(foregroundColor: AppTheme.textCream),
                child: const Text('İptal / İade Talebi Oluştur'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _tryBackupProvider(BuildContext sheetContext) async {
    setState(() => _busy = true);
    final service = SchedulingService();
    try {
      try {
        await service.reportProviderNoShow(jobId: widget.jobId, activateSlot: 'backup_1');
      } on Exception {
        await service.reportProviderNoShow(jobId: widget.jobId, activateSlot: 'backup_2');
      }
      if (sheetContext.mounted) {
        Navigator.of(sheetContext).pop();
      }
      if (mounted) {
        showThemedSnackBar(
          context,
          'Yeni bir usta atandı. Detayları takip edebilirsiniz.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(
            e,
            fallback: 'Şu anda uygun yedek usta bulunamadı. İptal / iade talebi oluşturabilirsiniz.',
          ),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestCancelReview(BuildContext sheetContext) async {
    setState(() => _busy = true);
    try {
      await ref.read(firestoreServiceProvider).cancelCustomerJob(
            jobId: widget.jobId,
            customerId: widget.customerId,
            cancelReason: 'Usta gelmedi',
            requestReview: true,
          );
      if (sheetContext.mounted) {
        Navigator.of(sheetContext).pop();
      }
      if (mounted) {
        showThemedSnackBar(
          context,
          'İptal talebiniz alındı; ekibimiz inceleyip sizinle iletişime geçecek.',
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
}
