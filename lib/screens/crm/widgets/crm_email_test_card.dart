import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../services/notification_dispatch_service.dart';

/// One-tap check that e-mail delivery works in production: sends a test
/// message to the signed-in staff member's own address through the same SMTP
/// path every notification uses. (The same test exists in notification
/// settings, but only in debug builds.)
class CrmEmailTestCard extends StatefulWidget {
  const CrmEmailTestCard({super.key});

  @override
  State<CrmEmailTestCard> createState() => _CrmEmailTestCardState();
}

class _CrmEmailTestCardState extends State<CrmEmailTestCard> {
  bool _busy = false;
  String? _result;
  bool _ok = false;

  static String _mask(String email) {
    final at = email.indexOf('@');
    if (at < 2) return email;
    return '${email.substring(0, 2)}***${email.substring(at)}';
  }

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _result = null;
    });
    try {
      final data = await NotificationDispatchService()
          .sendTestEmailNotification();
      final status = data['status']?.toString() ?? 'unknown';
      final to = _mask(data['toEmail']?.toString() ?? '');
      setState(() {
        _ok = status == 'sent';
        _result = switch (status) {
          'sent' =>
            'Gönderildi: $to. Gelen kutusunu ve spam klasörünü kontrol edin.',
          'config_missing' =>
            'E-posta ayarı eksik (EMAIL_PROVIDER "smtp" olmalı ve SMTP bilgileri tanımlı olmalı).',
          'failed' =>
            'Gönderilemedi. SMTP sunucusu reddetti: ${data['errorCode'] ?? data['message'] ?? 'bilinmeyen hata'}.',
          _ => 'Beklenmeyen sonuç: $status',
        };
      });
    } catch (e) {
      setState(() {
        _ok = false;
        _result = 'İstek başarısız: $e';
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'E-posta testi',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Hesabınızdaki e-posta adresine bir test mesajı gönderir. E-posta '
            'bildirimlerinin gerçekten gidip gitmediğini gösterir.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _busy ? null : _send,
            icon: _busy
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.mail_outline, size: 18),
            label: const Text('Test e-postası gönder'),
          ),
          if (_result != null) ...[
            const SizedBox(height: 10),
            Text(
              _result!,
              style: TextStyle(
                color: _ok ? Colors.greenAccent : Colors.orangeAccent,
                fontSize: 13,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
