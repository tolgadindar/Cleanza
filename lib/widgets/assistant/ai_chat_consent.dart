import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/legal_company_config.dart';
import '../../core/theme/app_theme.dart';

/// Remembers, on this device, that the visitor agreed to their Rehber
/// messages being answered by an outside AI service (Anthropic, called from
/// functions/src/ai/llm_chat_shared.ts). App Store guideline 5.1.2(i) asks
/// for this before the first message leaves the app. Raise the key's version
/// when the provider or the data sent to it changes, so people are asked again.
class AiChatConsent {
  AiChatConsent._();

  static const storageKey = 'cleanza_ai_chat_consent_v1';

  static Future<bool> isGranted() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getBool(storageKey) ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<void> grant() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(storageKey, true);
    } catch (_) {
      // Not saved: the chat still opens now, and asks again next time.
    }
  }
}

/// Stands where the message box would be until the visitor agrees.
class AiChatConsentCard extends StatelessWidget {
  const AiChatConsentCard({super.key, required this.onAccept});

  final VoidCallback onAccept;

  static const title = 'Yanıtları yapay zekâ yazıyor';
  static const body =
      'Mesajın, yanıt hazırlansın diye yurt dışındaki Anthropic şirketinin '
      'yapay zekâ hizmetine (Claude) gönderilir. Adını ve telefonunu biz '
      'eklemeyiz. Kart bilgisi, şifre ya da kimlik numarası yazma.';
  static const acceptLabel = 'Kabul et ve yaz';

  Future<void> _openPrivacy() async {
    try {
      await launchUrl(
        Uri.parse('${LegalCompanyConfig.website}/gizlilik'),
        mode: LaunchMode.externalApplication,
      );
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
        decoration: BoxDecoration(
          color: AppTheme.backgroundOlive,
          border: Border(
            top: BorderSide(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.18),
            ),
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              title,
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 15,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              body,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                fontSize: 13.5,
                height: 1.4,
              ),
            ),
            const SizedBox(height: 12),
            ElevatedButton(
              onPressed: onAccept,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
                padding: const EdgeInsets.symmetric(vertical: 13),
              ),
              child: const Text(
                acceptLabel,
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
            TextButton(
              onPressed: _openPrivacy,
              child: Text(
                'Gizlilik metnini oku',
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 13),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
