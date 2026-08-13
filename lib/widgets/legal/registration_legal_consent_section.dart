import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import 'cookie_preferences_panel.dart';
import '../../core/legal/release/legal_release_document.dart';
import '../../core/legal/release/legal_release_registry.dart';
import '../../core/routing/app_routes.dart';
import '../../core/theme/app_theme.dart';
import '../../screens/legal/legal_release_document_screen.dart';

/// Kayıt ekranı — zorunlu platform sözleşmesi, bilgilendirici KVKK, isteğe bağlı pazarlama.
class RegistrationLegalConsentSection extends StatefulWidget {
  const RegistrationLegalConsentSection({
    super.key,
    required this.platformTermsAccepted,
    required this.marketingConsent,
    required this.onPlatformTermsChanged,
    required this.onMarketingConsentChanged,
  });

  final bool platformTermsAccepted;
  final bool marketingConsent;
  final ValueChanged<bool> onPlatformTermsChanged;
  final ValueChanged<bool> onMarketingConsentChanged;

  @override
  State<RegistrationLegalConsentSection> createState() =>
      _RegistrationLegalConsentSectionState();
}

class _RegistrationLegalConsentSectionState
    extends State<RegistrationLegalConsentSection> {
  void _openDocument(LegalReleaseDocumentEntry entry) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => LegalReleaseDocumentScreen(entry: entry),
      ),
    );
  }

  void _openLegalRoute(String route) {
    Navigator.of(context).pushNamed(route);
  }

  @override
  Widget build(BuildContext context) {
    final platformTerms = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.platformUserAgreement,
    );
    final kvkk = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.kvkkInformationNotice,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        CheckboxListTile(
          value: widget.platformTermsAccepted,
          onChanged: (v) => widget.onPlatformTermsChanged(v == true),
          activeColor: AppTheme.accentMustard,
          checkColor: AppTheme.backgroundOlive,
          contentPadding: EdgeInsets.zero,
          title: Text.rich(
            TextSpan(
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                fontSize: 13,
                height: 1.35,
              ),
              children: [
                const TextSpan(
                  text: 'Platform Kullanıcı Sözleşmesi’ni okudum ve ',
                ),
                TextSpan(
                  text: 'kabul ediyorum',
                  style: const TextStyle(
                    decoration: TextDecoration.underline,
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w600,
                  ),
                  recognizer: TapGestureRecognizer()
                    ..onTap = () {
                      if (platformTerms != null) _openDocument(platformTerms);
                    },
                ),
                const TextSpan(text: '.'),
              ],
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.only(left: 16, bottom: 8),
          child: Text.rich(
            TextSpan(
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 12,
                height: 1.35,
              ),
              children: [
                const TextSpan(text: 'KVKK Aydınlatma Metni’ni '),
                TextSpan(
                  text: 'inceleyebilirsiniz',
                  style: const TextStyle(
                    decoration: TextDecoration.underline,
                    color: AppTheme.accentMustard,
                  ),
                  recognizer: TapGestureRecognizer()
                    ..onTap = () {
                      if (kvkk != null) {
                        _openDocument(kvkk);
                      } else {
                        _openLegalRoute(AppRoutes.legalKvkkRoute);
                      }
                    },
                ),
                const TextSpan(text: '.'),
              ],
            ),
          ),
        ),
        CheckboxListTile(
          value: widget.marketingConsent,
          onChanged: (v) => widget.onMarketingConsentChanged(v == true),
          activeColor: AppTheme.accentMustard,
          checkColor: AppTheme.backgroundOlive,
          contentPadding: EdgeInsets.zero,
          title: Text(
            'Kampanya ve fırsatlara ilişkin ticari elektronik ileti almak istiyorum.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 13,
              height: 1.35,
            ),
          ),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: () => _openLegalRoute(AppRoutes.legalRoute),
            child: const Text(
              'Tüm hukuki metinler',
              style: TextStyle(color: AppTheme.accentMustard),
            ),
          ),
        ),
        const SizedBox(height: 4),
        CookiePreferencesPanel(compact: true),
      ],
    );
  }
}
