import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../../services/admin_operations_service.dart';
import '../../../utils/feedback_utils.dart';

/// Why applicants are left out, in the words the dialog shows.
const _skipLabels = <String, String>{
  'has_account': 'zaten hesabı var',
  'sent_today': 'son 24 saatte SMS aldı',
  'limit_reached': '3 SMS hakkı doldu',
  'opt_out': 'aranmak/mesaj istemiyor',
  'test': 'test kaydı',
  'no_phone': 'telefonu geçersiz',
};

/// "N applicants left out" lines of the preview dialog.
List<String> signupSmsSkipLines(Map<String, dynamic> preview) {
  final skipped = preview['skipped'];
  if (skipped is! Map) return const [];
  return [
    for (final entry in skipped.entries)
      '${entry.value} kişi: ${_skipLabels[entry.key] ?? entry.key}',
  ];
}

/// CRM "Ustalar" tab: sends the personal sign-up link SMS to applicants who
/// have no account (`sendProviderSignupSms`). Always shows the count and the
/// text first; nothing goes out without the second tap.
class CrmSignupSmsCard extends StatefulWidget {
  const CrmSignupSmsCard({super.key, this.send});

  /// Test seam; defaults to the callable.
  final Future<Map<String, dynamic>> Function({required bool dryRun})? send;

  @override
  State<CrmSignupSmsCard> createState() => _CrmSignupSmsCardState();
}

class _CrmSignupSmsCardState extends State<CrmSignupSmsCard> {
  bool _busy = false;

  Future<Map<String, dynamic>> _call({required bool dryRun}) =>
      (widget.send ?? AdminOperationsService().sendProviderSignupSms)(
        dryRun: dryRun,
      );

  Future<void> _start() async {
    setState(() => _busy = true);
    try {
      final preview = await _call(dryRun: true);
      if (!mounted) return;
      final eligible = (preview['eligible'] as num?)?.toInt() ?? 0;
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(
            eligible == 0
                ? 'Şu an SMS gönderilecek kimse yok'
                : 'SMS $eligible kişiye gidecek',
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (eligible > 0) ...[
                  Text('${preview['sampleText']}'),
                  const SizedBox(height: 12),
                ],
                if (eligible > 100)
                  const Text('Bu sefer en çok 100 SMS gönderilir.'),
                ...signupSmsSkipLines(preview).map(Text.new),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            if (eligible > 0)
              TextButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('SMS gönder'),
              ),
          ],
        ),
      );
      if (confirmed != true) return;
      final result = await _call(dryRun: false);
      if (!mounted) return;
      final failed = (result['failed'] as num?)?.toInt() ?? 0;
      showThemedSnackBar(
        context,
        '${result['sent'] ?? 0} SMS gönderildi.'
        '${failed > 0 ? ' $failed SMS gönderilemedi.' : ''}',
        type: failed > 0 ? FeedbackType.error : FeedbackType.success,
      );
    } catch (error) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        error is FirebaseFunctionsException && error.message != null
            ? error.message!
            : 'SMS gönderilemedi. Tekrar deneyin.',
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: EdgeInsets.zero,
      child: ListTile(
        dense: true,
        leading: const Icon(Icons.sms_outlined),
        title: const Text('Hesap bağlantısı SMS\'i'),
        subtitle: const Text(
          'Hesabı olmayan başvuru sahiplerine kayıt bağlantısı gönderir',
        ),
        trailing: _busy
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : const Icon(Icons.chevron_right),
        onTap: _busy ? null : _start,
      ),
    );
  }
}
