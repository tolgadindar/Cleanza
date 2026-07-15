import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import '../../screens/legal/public_legal_documents_screen.dart';
import '../theme/app_theme.dart';
import 'legal_document_types.dart';

/// Compact public policy links for login / register (no fake acceptance).
class LegalPublicPolicyLinks extends StatelessWidget {
  const LegalPublicPolicyLinks({super.key});

  void _open(BuildContext context, String documentType) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            PublicLegalDocumentsScreen(initialDocumentType: documentType),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    TextSpan link(String label, String type) {
      return TextSpan(
        text: label,
        style: const TextStyle(
          color: AppTheme.accentMustard,
          decoration: TextDecoration.underline,
          fontWeight: FontWeight.w600,
        ),
        recognizer: TapGestureRecognizer()..onTap = () => _open(context, type),
      );
    }

    return Text.rich(
      TextSpan(
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.85),
          fontSize: 12,
          height: 1.4,
        ),
        children: [
          const TextSpan(text: 'Devam ederek '),
          link('Kullanım Koşulları', LegalDocumentType.termsOfUse),
          const TextSpan(text: ', '),
          link('Gizlilik', LegalDocumentType.privacyPolicy),
          const TextSpan(text: ', '),
          link('Çerez', LegalDocumentType.cookiePolicy),
          const TextSpan(text: ' ve '),
          link(
            'Şikâyet Politikası',
            LegalDocumentType.complaintAndAppealPolicy,
          ),
          const TextSpan(text: ' metinlerine erişebilirsiniz.'),
        ],
      ),
      textAlign: TextAlign.center,
    );
  }
}
