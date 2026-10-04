import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Short, factual reassurance shown wherever an usta is asked for sensitive
/// documents (belgeler, IBAN/vergi). Every sentence mirrors what the backend
/// actually enforces - do not add claims that the rules do not back:
/// - verification documents: storage.rules lets only the owner and active
///   Cleanza staff read them;
/// - payment details live in providerFinancePrivate (firestore.rules:
///   no client read/write at all) and the app only ever shows the IBAN
///   masked to its last 4 digits.
class PrivacyAssuranceCard extends StatelessWidget {
  const PrivacyAssuranceCard({super.key, this.paymentDetails = false});

  /// True on the IBAN / tax screen, false on the documents screen.
  final bool paymentDetails;

  @override
  Widget build(BuildContext context) {
    final lines = paymentDetails
        ? const [
            'IBAN, kimlik ve vergi bilgileriniz yalnızca ödemenizi yapmak ve '
                'yasal muhasebe için kullanılır.',
            'Müşteriler ve diğer ustalar bu bilgileri asla göremez.',
            'Bilgiler istemci tarafından okunamayan özel bir alanda saklanır; '
                'ekranlarda IBAN\'ınız yalnızca son 4 haneyle görünür.',
          ]
        : const [
            'Yüklediğiniz belgeleri yalnızca siz ve yetkili Cleanza ekibi '
                'görebilir.',
            'Müşteriler ve diğer ustalar belgelerinizi asla göremez.',
            'Belgeler yalnızca hesabınızı doğrulamak için incelenir.',
          ];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.4),
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.lock_outline, color: AppTheme.accentMustard, size: 22),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Bilgileriniz gizli kalır',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 6),
                for (final line in lines)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      line,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                        fontSize: 12.5,
                        height: 1.4,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
