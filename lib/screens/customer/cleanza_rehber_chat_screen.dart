import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/legal_company_config.dart';
import '../../config/support_config.dart';
import '../../core/auth/guest_session_id.dart';
import '../../core/theme/app_theme.dart';
import '../../services/ai_service.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/assistant/llm_chat_view.dart';

/// Canlı Destek — Cleanza Rehber ile serbest sohbet (gerçek LLM yanıtı).
/// İnsan desteğe (WhatsApp/telefon) her an geçilebilir. Thin wrapper around
/// the shared [LlmChatView] — see llm_chat_view.dart for the actual UI.
class CleanzaRehberChatScreen extends StatelessWidget {
  const CleanzaRehberChatScreen({
    super.key,
    this.testRunId,
    this.embedded = false,
  });

  final String? testRunId;
  final bool embedded;

  Future<void> _openWhatsApp(BuildContext context) async {
    const msg = 'Merhaba, Cleanza destek ekibine ulaşmak istiyorum.';
    final url = Uri.parse(
      'https://wa.me/$supportWhatsappPhone?text=${Uri.encodeComponent(msg)}',
    );
    try {
      if (!await launchUrl(url, mode: LaunchMode.externalApplication)) {
        if (context.mounted) {
          showThemedSnackBar(context, 'WhatsApp açılamadı.', type: FeedbackType.error);
        }
      }
    } catch (_) {
      if (context.mounted) {
        showThemedSnackBar(context, 'WhatsApp açılamadı.', type: FeedbackType.error);
      }
    }
  }

  Future<void> _callSupport(BuildContext context) async {
    final url = Uri(scheme: 'tel', path: LegalCompanyConfig.supportPhoneNormalized);
    try {
      if (!await launchUrl(url)) {
        if (context.mounted) {
          showThemedSnackBar(context, 'Arama başlatılamadı.', type: FeedbackType.error);
        }
      }
    } catch (_) {
      if (context.mounted) {
        showThemedSnackBar(context, 'Arama başlatılamadı.', type: FeedbackType.error);
      }
    }
  }

  void _showHumanSupportSheet(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppTheme.backgroundOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'İnsan desteğe geç',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                ),
              ),
              const SizedBox(height: 12),
              ElevatedButton.icon(
                onPressed: () {
                  Navigator.of(ctx).pop();
                  _openWhatsApp(context);
                },
                icon: const Icon(Icons.chat, color: Colors.white),
                label: const Text("WhatsApp'tan Yaz"),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF25D366),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.of(ctx).pop();
                  _callSupport(context);
                },
                icon: const Icon(Icons.call),
                label: Text('Bizi Arayın (${LegalCompanyConfig.supportPhoneDisplay})'),
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  side: BorderSide(color: AppTheme.primaryOlive),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<Map<String, dynamic>> _sendMessage(
    BuildContext context,
    AiService service, {
    required String message,
    String? conversationId,
  }) async {
    // Misafir (giriş yapmamış) ziyaretçiler de Cleanza Rehber'i hiçbir
    // hesap/giriş zorunluluğu olmadan kullanabilsin diye — cihaza özel,
    // kalıcı bir guest session id ile kimliklendirilirler (Firebase Auth'a
    // dokunmadan, bkz. guest_session_id.dart). Gerçek hesapla giriş
    // yapmışsa her zaman onun uid'si kullanılır.
    String? guestSessionId;
    if (FirebaseAuth.instance.currentUser == null) {
      guestSessionId = await GuestSessionId.get();
    }
    return service.sendCleanzaRehberMessage(
      message: message,
      conversationId: conversationId,
      testRunId: testRunId,
      guestSessionId: guestSessionId,
    );
  }

  @override
  Widget build(BuildContext context) {
    final service = AiService();
    return LlmChatView(
      requiresAiConsent: true,
      embedded: embedded,
      title: 'Cleanza Rehber',
      greeting:
          'Merhaba! Ben Cleanza Rehber. Aklına takılan bir şey mi var, yoksa bir işle mi ilgili yardım istiyorsun? Bana yazman yeterli.',
      sendMessage: ({required message, conversationId}) => _sendMessage(
        context,
        service,
        message: message,
        conversationId: conversationId,
      ),
      onHumanSupport: () => _showHumanSupportSheet(context),
    );
  }
}
