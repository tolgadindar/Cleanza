import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import '../core/errors/safe_user_error.dart';
import '../core/theme/app_theme.dart';
import '../services/dispute_service.dart';
import '../utils/feedback_utils.dart';

/// Customer decision point once a provider marks a job "İşi Bitirdim"
/// (work_completed). The job cannot reach the code step until the
/// customer either approves quality here (-> otp_pending) or requests a
/// correction (-> correction_required). Canonical owner of
/// approveJobQualityReview / requestJobCorrection on the client — see
/// functions/src/marketplace/phase10_closure.ts for the server contract.
class CustomerQualityReviewScreen extends StatefulWidget {
  const CustomerQualityReviewScreen({super.key, required this.jobId});

  final String jobId;

  @override
  State<CustomerQualityReviewScreen> createState() =>
      _CustomerQualityReviewScreenState();
}

class _CustomerQualityReviewScreenState
    extends State<CustomerQualityReviewScreen> {
  final _service = DisputeService();
  bool _busy = false;

  Future<void> _approve() async {
    setState(() => _busy = true);
    try {
      await _service.approveJobQualityReview(jobId: widget.jobId);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'İşi onayladınız. Telefonunuza gelen 6 haneli kodu ustanıza söyleyin.',
        type: FeedbackType.success,
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestCorrection() async {
    final reasonController = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          'Düzeltme İste',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: TextField(
          controller: reasonController,
          autofocus: true,
          maxLines: 3,
          style: TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(
            labelText: 'Neyin düzeltilmesini istiyorsunuz?',
            hintText: 'Ör: Mutfak lavabosu hâlâ akıtıyor',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.of(ctx).pop(reasonController.text.trim()),
            child: const Text('Düzeltme Talebini Gönder'),
          ),
        ],
      ),
    );
    if (reason == null || reason.isEmpty) return;

    setState(() => _busy = true);
    try {
      await _service.requestJobCorrection(jobId: widget.jobId, reason: reason);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Düzeltme talebiniz ustaya iletildi.',
        type: FeedbackType.success,
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'İşi Değerlendir',
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            'Usta işi tamamladığını bildirdi',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 18,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'İşi kontrol edin. Her şey yolundaysa onaylayın; bir sorun varsa '
            'düzeltme isteyebilirsiniz. Onayladığınızda telefonunuza SMS ile '
            '6 haneli bir kod gelir. Kodu ustanıza söyleyin; usta girince '
            'iş kapanır.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 28),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: _busy ? null : _approve,
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
                minimumSize: const Size.fromHeight(48),
              ),
              child: _busy
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('İşi Onaylıyorum'),
            ),
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: _busy ? null : _requestCorrection,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.accentMustard,
                side: BorderSide(color: AppTheme.accentMustard),
                minimumSize: const Size.fromHeight(48),
              ),
              child: const Text('Düzeltme İste'),
            ),
          ),
        ],
      ),
    );
  }
}
