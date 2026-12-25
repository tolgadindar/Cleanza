import 'package:flutter/material.dart';

import '../../config/legal_company_config.dart';
import '../../core/theme/app_theme.dart';

/// Who runs Cleanza: the registered company, with the numbers anyone can
/// check for themselves (trade registry, MERSİS, tax office, ETBİS). Every
/// value comes from [LegalCompanyConfig], the same source as the legal texts.
///
/// Shown at the bottom of both home pages — under the job list for ustas and
/// at the end of the customer storefront (owner's choice, 14 Dec 2026: the
/// company details go last, the listings stay in the middle).
///
/// Folded by default into one quiet row, "Şirket bilgileri" (owner's choice,
/// 19 Dec 2026: no visual clutter on the home pages). A tap opens the details
/// in place; nothing is remembered, so every visit starts folded.
class CompanyFactsCard extends StatefulWidget {
  const CompanyFactsCard({super.key});

  /// The only text of the folded row.
  static const String toggleLabel = 'Şirket bilgileri';

  @override
  State<CompanyFactsCard> createState() => _CompanyFactsCardState();
}

class _CompanyFactsCardState extends State<CompanyFactsCard> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final muted = AppTheme.textCream.withValues(alpha: 0.62);
    return Column(
      key: const Key('company_facts_card'),
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          button: true,
          expanded: _open,
          child: InkWell(
            key: const Key('company_facts_toggle'),
            borderRadius: BorderRadius.circular(8),
            onTap: () => setState(() => _open = !_open),
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44),
              child: Row(
                children: [
                  Flexible(
                    child: Text(
                      CompanyFactsCard.toggleLabel,
                      style: TextStyle(color: muted, fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                  const SizedBox(width: 2),
                  Icon(_open ? Icons.expand_less : Icons.chevron_right, color: muted, size: 18),
                ],
              ),
            ),
          ),
        ),
        AnimatedSize(
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
          alignment: Alignment.topLeft,
          child: _open ? const _CompanyFactsDetails() : const SizedBox(width: double.infinity),
        ),
      ],
    );
  }
}

class _CompanyFactsDetails extends StatelessWidget {
  const _CompanyFactsDetails();

  @override
  Widget build(BuildContext context) {
    final etbis = LegalCompanyConfig.etbisReference;
    final rows = <(String, String)>[
      ('Ticaret sicili', '${LegalCompanyConfig.tradeRegistryOffice} — Sicil No: ${LegalCompanyConfig.tradeRegistryNumber}'),
      ('MERSİS', LegalCompanyConfig.mersisNumber),
      ('Vergi dairesi', '${LegalCompanyConfig.taxOffice} — Vergi No: ${LegalCompanyConfig.taxNumber}'),
      if (LegalCompanyConfig.etbisConfirmed && etbis != null) ('ETBİS kaydı', etbis),
      ('Adres', LegalCompanyConfig.registeredAddress),
      ('Telefon', LegalCompanyConfig.supportPhoneDisplay),
      ('E-posta', LegalCompanyConfig.legalEmail),
    ];
    return SizedBox(
      key: const Key('company_facts_details'),
      width: double.infinity,
      child: Padding(
        padding: const EdgeInsets.only(top: 2, bottom: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              LegalCompanyConfig.legalEntityTitle,
              style: TextStyle(color: AppTheme.textCream, fontSize: 13.5, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            for (final row in rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 5),
                child: Text.rich(
                  TextSpan(
                    style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.78), fontSize: 12.5, height: 1.35),
                    children: [
                      TextSpan(
                        text: '${row.$1}: ',
                        style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
                      ),
                      TextSpan(text: row.$2),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
