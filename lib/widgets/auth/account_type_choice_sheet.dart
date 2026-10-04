import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// One-time "Bireysel / Kurumsal" choice shown right after a brand-new
/// customer's first successful auth (phone OTP or Google) — never before,
/// never again once answered (see UserModel.customerType,
/// firestore_service.dart's setCustomerType). Kept intentionally minimal:
/// the actual corporate data collection happens in the existing
/// CorporateOnboardingScreen, not here (2026-09-28).
class AccountTypeChoiceSheet extends StatelessWidget {
  const AccountTypeChoiceSheet({super.key});

  /// Returns 'individual', 'corporate', or null if dismissed without a
  /// choice (caller should treat null as "ask again next time" — never
  /// silently defaults to individual).
  static Future<String?> show(BuildContext context) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      isDismissible: false,
      enableDrag: false,
      builder: (_) => const AccountTypeChoiceSheet(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              margin: const EdgeInsets.only(bottom: 20),
              decoration: BoxDecoration(
                color: AppTheme.textCream.withValues(alpha: 0.25),
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          Text(
            'Hesap türünüzü seçin',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Bu seçim yalnızca bir kez sorulur.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 20),
          _choiceCard(
            context,
            title: 'Bireysel',
            subtitle: 'Kendi evim veya kişisel ihtiyaçlarım için hizmet alıyorum.',
            icon: Icons.person_outline,
            value: 'individual',
          ),
          const SizedBox(height: 12),
          _choiceCard(
            context,
            title: 'Kurumsal',
            subtitle:
                'Şirketim, mağazam, ofisim, tesisim veya işletmem için hizmet alıyorum.',
            icon: Icons.apartment_outlined,
            value: 'corporate',
          ),
        ],
      ),
    );
  }

  Widget _choiceCard(
    BuildContext context, {
    required String title,
    required String subtitle,
    required IconData icon,
    required String value,
  }) {
    return Material(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: () => Navigator.of(context).pop(value),
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Icon(icon, color: AppTheme.accentMustard, size: 28),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.arrow_forward_ios,
                color: AppTheme.textCream.withValues(alpha: 0.5),
                size: 14,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
