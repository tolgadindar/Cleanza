import 'package:flutter/material.dart';

import '../../config/legal_company_config.dart';
import '../../core/theme/app_theme.dart';

/// Kamuya açık şirket kimlik özeti — tek kanonik kaynaktan.
class LegalCompanyIdentityPanel extends StatelessWidget {
  const LegalCompanyIdentityPanel({super.key, this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) {
    if (compact) {
      return Text(
        '${LegalCompanyConfig.legalEntityTitle}\n'
        '${LegalCompanyConfig.legalEmail} · ${LegalCompanyConfig.supportPhoneDisplay}',
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.75),
          fontSize: 12,
          height: 1.4,
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF3D4F3C),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Text(
        LegalCompanyConfig.companyIdentityBlock,
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.88),
          fontSize: 12.5,
          height: 1.45,
        ),
      ),
    );
  }
}
