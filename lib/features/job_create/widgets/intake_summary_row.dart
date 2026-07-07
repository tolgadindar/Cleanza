import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';

class IntakeSummaryItem {
  const IntakeSummaryItem({required this.label, required this.value});

  final String label;
  final String value;
}

class IntakeSummaryList extends StatelessWidget {
  const IntakeSummaryList({super.key, required this.items});

  final List<IntakeSummaryItem> items;

  static bool _loggedLayout = false;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        if (kDebugMode && !_loggedLayout) {
          _loggedLayout = true;
          debugPrint(
            'REVIEW_LAYOUT_RENDERED width=${constraints.maxWidth.toStringAsFixed(0)} '
            'itemCount=${items.length}',
          );
        }

        final wide = constraints.maxWidth >= 520;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < items.length; i++) ...[
              if (i > 0) const SizedBox(height: 12),
              IntakeSummaryRow(
                label: items[i].label,
                value: items[i].value,
                wide: wide,
                maxWidth: constraints.maxWidth,
              ),
            ],
          ],
        );
      },
    );
  }
}

class IntakeSummaryRow extends StatelessWidget {
  const IntakeSummaryRow({
    super.key,
    required this.label,
    required this.value,
    required this.wide,
    required this.maxWidth,
  });

  final String label;
  final String value;
  final bool wide;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    final labelStyle = TextStyle(
      color: AppTheme.textCream.withValues(alpha: 0.72),
      fontSize: 14,
      height: 1.35,
    );
    final valueStyle = const TextStyle(
      color: AppTheme.textCream,
      fontSize: 14,
      height: 1.4,
      fontWeight: FontWeight.w500,
    );

    if (wide) {
      return Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: (maxWidth * 0.38).clamp(160, 320),
            child: Text(
              label,
              style: labelStyle,
              softWrap: true,
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Text(
              value,
              style: valueStyle,
              softWrap: true,
            ),
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: labelStyle, softWrap: true),
        const SizedBox(height: 4),
        Text(value, style: valueStyle, softWrap: true),
      ],
    );
  }
}
