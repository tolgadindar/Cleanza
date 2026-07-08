import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Clean, responsive payment success feedback — web and mobile safe.
class PaymentSuccessDialog extends StatelessWidget {
  const PaymentSuccessDialog({
    super.key,
    this.title = 'Ödeme Başarıyla Alındı',
    this.subtitle = 'İşleminiz onaylandı. Usta bilgilendirildi.',
    this.primaryLabel = 'İşi Görüntüle',
    this.secondaryLabel = 'Tamam',
  });

  final String title;
  final String subtitle;
  final String primaryLabel;
  final String secondaryLabel;

  static Future<bool?> show(
    BuildContext context, {
    String title = 'Ödeme Başarıyla Alındı',
    String subtitle = 'İşleminiz onaylandı. Usta bilgilendirildi.',
    String primaryLabel = 'İşi Görüntüle',
    String secondaryLabel = 'Tamam',
  }) {
    return showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => PaymentSuccessDialog(
        title: title,
        subtitle: subtitle,
        primaryLabel: primaryLabel,
        secondaryLabel: secondaryLabel,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final dialogWidth = width < 420 ? width * 0.92 : 400.0;

    return Dialog(
      backgroundColor: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: dialogWidth, minWidth: 280),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  color: AppTheme.accentMustard.withValues(alpha: 0.18),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.check_circle_outline,
                  color: AppTheme.accentMustard,
                  size: 40,
                ),
              ),
              const SizedBox(height: 18),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                  height: 1.25,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.82),
                  fontSize: 14,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.of(context).pop(true),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  child: Text(
                    primaryLabel,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: TextButton(
                  onPressed: () => Navigator.of(context).pop(false),
                  child: Text(
                    secondaryLabel,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
