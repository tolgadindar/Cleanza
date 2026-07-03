import 'package:flutter/material.dart';

import '../../../core/layout/customer_flow_layout.dart';
import '../../../core/theme/app_theme.dart';

/// Compact selectable option row for discovery single/multiple choice.
class DiscoveryOptionTile extends StatelessWidget {
  const DiscoveryOptionTile({
    super.key,
    required this.label,
    required this.isSelected,
    required this.onTap,
    required this.leadingIcon,
    this.systemWarning,
  });

  final String label;
  final bool isSelected;
  final VoidCallback onTap;
  final IconData leadingIcon;
  final String? systemWarning;

  @override
  Widget build(BuildContext context) {
    final vPad = CustomerFlowLayout.optionVerticalPadding(context);
    final hPad = CustomerFlowLayout.optionHorizontalPadding(context);
    final fontSize = CustomerFlowLayout.bodyFontSize(context);
    final iconSize = CustomerFlowLayout.optionIconSize(context);
    final subtitleSize = CustomerFlowLayout.subtitleFontSize(context);

    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: EdgeInsets.only(bottom: CustomerFlowLayout.isWide(context) ? 8 : 8),
        constraints: BoxConstraints(
          minHeight: CustomerFlowLayout.isWide(context) ? 56 : 52,
        ),
        padding: EdgeInsets.symmetric(horizontal: hPad, vertical: vPad),
        decoration: BoxDecoration(
          color: isSelected
              ? AppTheme.accentMustard.withValues(alpha: 0.15)
              : AppTheme.surfaceOlive,
          border: Border.all(
            color: isSelected
                ? AppTheme.accentMustard
                : AppTheme.secondaryGrey.withValues(alpha: 0.5),
            width: isSelected ? 1.5 : 1,
          ),
          borderRadius: BorderRadius.circular(
            CustomerFlowLayout.isWide(context) ? 10 : 12,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Row(
              children: [
                Icon(
                  leadingIcon,
                  color: isSelected
                      ? AppTheme.accentMustard
                      : AppTheme.textCream.withValues(alpha: 0.55),
                  size: iconSize,
                ),
                SizedBox(width: CustomerFlowLayout.isWide(context) ? 12 : 10),
                Expanded(
                  child: Text(
                    label,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: fontSize,
                      height: 1.25,
                      color: isSelected ? AppTheme.accentMustard : AppTheme.textCream,
                      fontWeight: isSelected ? FontWeight.w600 : FontWeight.w400,
                    ),
                  ),
                ),
              ],
            ),
            if (isSelected && systemWarning != null)
              Padding(
                padding: EdgeInsets.only(top: 8, left: iconSize + 12),
                child: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: AppTheme.accentMustard.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: AppTheme.accentMustard.withValues(alpha: 0.3),
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        Icons.info_outline,
                        color: AppTheme.accentMustard,
                        size: subtitleSize + 2,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          systemWarning!,
                          style: TextStyle(
                            fontSize: subtitleSize,
                            height: 1.3,
                            color: AppTheme.textCream.withValues(alpha: 0.9),
                          ),
                        ),
                      ),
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
