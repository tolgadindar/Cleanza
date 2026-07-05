import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

class EmergencyBadge extends StatelessWidget {
  const EmergencyBadge({
    super.key,
    this.compact = false,
    this.showSla = false,
  });

  final bool compact;
  final bool showSla;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        _chip('Acil İş', compact: compact),
        if (showSla) _chip('1-3 saat içinde müdahale bekleniyor', compact: compact),
      ],
    );
  }

  Widget _chip(String label, {required bool compact}) {
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 4 : 5,
      ),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.4)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: AppTheme.accentMustard,
          fontSize: compact ? 10 : 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
