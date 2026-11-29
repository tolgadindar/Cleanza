import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/legal_company_config.dart';
import '../../core/theme/app_theme.dart';

/// "Bizi arayın: 0850 303 12 35" — one tappable call row shared by the home
/// page, the Kategoriler tab and the usta application screen, so the phone line
/// (answered by the voice assistant) is reachable from every entry surface.
class SupportCallChip extends StatelessWidget {
  const SupportCallChip({super.key, this.label = 'Bizi arayın'});

  final String label;

  Future<void> _call() async {
    final uri = Uri(
      scheme: 'tel',
      path: LegalCompanyConfig.supportPhoneNormalized,
    );
    await launchUrl(uri);
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: OutlinedButton.icon(
        onPressed: _call,
        icon: Icon(Icons.call_outlined, color: AppTheme.accentMustard, size: 18),
        label: Text(
          '$label: ${LegalCompanyConfig.supportPhoneDisplay}',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        style: OutlinedButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24),
          ),
        ),
      ),
    );
  }
}
