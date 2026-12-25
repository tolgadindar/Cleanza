import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';

import '../../core/theme/app_theme.dart';

/// Usta ekranlarındaki "gösterilecek bir şey yok" kartı.
///
/// Ölçüler sabittir: `.sp/.w/.h` ekran genişliğiyle çarpıldığı için geniş
/// tarayıcıda yazı ve simge ~5 kat büyüyordu. Renkler temadan gelir: sabit
/// koyu zemin, gündüz temasında koyu yazıyla birleşip okunmuyordu.
class ProviderEmptyStateCard extends StatelessWidget {
  const ProviderEmptyStateCard({
    super.key,
    required this.message,
    this.devHints = const [],
  });

  final String message;
  final List<String> devHints;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.25)),
      ),
      child: Column(
        children: [
          Icon(Icons.work_off_outlined, size: 42, color: AppTheme.textCream.withValues(alpha: 0.38)),
          const SizedBox(height: 12),
          Text(
            message,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              fontSize: 14,
              fontWeight: FontWeight.w600,
              height: 1.4,
            ),
          ),
          if (kDebugMode && devHints.isNotEmpty) ...[
            const SizedBox(height: 12),
            ...devHints.map(
              (hint) => Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  '• $hint',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.accentMustard.withValues(alpha: 0.85),
                    fontSize: 11,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
