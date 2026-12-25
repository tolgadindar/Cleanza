import 'package:flutter/material.dart';

import '../../core/payment/payment_messages.dart';
import '../../core/theme/app_theme.dart';

/// One protection the customer has, as shown on the customer home page.
class CustomerProtectionPoint {
  const CustomerProtectionPoint({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;
}

/// "Ödemeniz ve bilgileriniz nasıl korunur?" — the customer home page's
/// answer to the fear of being cheated: where the money waits, what happens
/// when the work is not as agreed, who may send an offer, and what Cleanza
/// never asks for.
///
/// Every line states something the product already does:
/// * the payment wording follows the offer acceptance dialog
///   (incoming_provider_offer_card.dart) and [PaymentMessages];
/// * only staff-approved ustas can bid (provider_offer_eligibility.ts);
/// * the full address opens after payment (create_customer_job_request.ts,
///   firestore.rules).
///
/// Fixed sizes, like the rest of the customer storefront (home_screen.dart).
class CustomerProtectionCard extends StatelessWidget {
  const CustomerProtectionCard({super.key});

  static const String title = 'Ödemeniz ve bilgileriniz nasıl korunur?';
  static const String subtitle =
      'Ustaya elden ya da havaleyle ön ödeme yapmazsınız; ödemeniz iş bitene kadar Cleanza’da bekler.';

  /// Short form for the chip at the top of the home page.
  static const String chipLabel = 'Ödemeniz iş bitene kadar güvende';

  static const List<CustomerProtectionPoint> points = [
    CustomerProtectionPoint(
      icon: Icons.lock_outline,
      title: 'Ödemeniz güvenli kasada bekler',
      body:
          'Teklifi kabul ettiğinizde ödeme Cleanza güvenli kasasına alınır. İş bittiğinde ödemeyi onaylayıp ustaya aktarırsınız.',
    ),
    CustomerProtectionPoint(
      icon: Icons.report_problem_outlined,
      title: 'İş beklediğiniz gibi değilse itiraz edebilirsiniz',
      body:
          'Ödemeyi onaylamak yerine gerekçeli itiraz açarsınız. İtiraz durumunda fiziki keşif yapılır; gerekirse ödeme kasada blokede kalır.',
    ),
    CustomerProtectionPoint(
      icon: Icons.credit_card_off_outlined,
      title: 'Kart bilgileriniz saklanmaz',
      body: PaymentMessages.secureCheckoutInfo,
    ),
    CustomerProtectionPoint(
      icon: Icons.verified_user_outlined,
      title: 'Teklifler onaylı ustalardan gelir',
      body: 'Yalnızca Cleanza ekibinin onayladığı ustalar teklif verebilir.',
    ),
    CustomerProtectionPoint(
      icon: Icons.location_off_outlined,
      title: 'Açık adresiniz gizli kalır',
      body: 'Açık adresiniz ödeme yapılana kadar ustalarla paylaşılmaz.',
    ),
  ];

  static const String scamWarningTitle = 'Dolandırıcılığa karşı';
  static const String scamWarning =
      'Ödemeyi yalnızca uygulama içinden yapın. Cleanza sizden uygulama dışında ödeme, kart bilgisi, şifre veya giriş kodu istemez.';

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.4),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                Icons.shield_outlined,
                color: AppTheme.accentMustard,
                size: 26,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 5),
          Text(
            subtitle,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 13,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 14),
          for (final point in points) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(point.icon, color: AppTheme.accentMustard, size: 21),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        point.title,
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        point.body,
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.72),
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 11),
          ],
          Container(
            key: const Key('customer_protection_scam_warning'),
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppTheme.accentMustard.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: AppTheme.accentMustard.withValues(alpha: 0.45),
              ),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.gpp_maybe_outlined,
                  color: AppTheme.accentMustard,
                  size: 21,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        scamWarningTitle,
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        scamWarning,
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.8),
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),
                    ],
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
