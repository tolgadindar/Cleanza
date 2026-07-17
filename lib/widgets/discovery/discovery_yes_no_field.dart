import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Evet / Hayır seçimi — keşif formlarında switch yerine kullanılır.
class DiscoveryYesNoField extends StatelessWidget {
  const DiscoveryYesNoField({
    super.key,
    required this.fieldId,
    required this.onChanged,
    this.value,
    this.errorText,
    this.showSelectionLabel = true,
  });

  final String fieldId;
  final bool? value;
  final ValueChanged<bool> onChanged;
  final String? errorText;
  final bool showSelectionLabel;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(
          builder: (context, constraints) {
            final narrow = constraints.maxWidth < 360;
            final buttons = [
              _optionButton(
                selected: value == true,
                text: 'Evet',
                onTap: () => onChanged(true),
              ),
              _optionButton(
                selected: value == false,
                text: 'Hayır',
                onTap: () => onChanged(false),
              ),
            ];
            if (narrow) {
              return Column(
                children: [
                  buttons[0],
                  const SizedBox(height: 8),
                  buttons[1],
                ],
              );
            }
            return Row(
              children: [
                Expanded(child: buttons[0]),
                const SizedBox(width: 10),
                Expanded(child: buttons[1]),
              ],
            );
          },
        ),
        if (showSelectionLabel && value != null) ...[
          const SizedBox(height: 6),
          Text(
            'Seçim: ${value == true ? 'Evet' : 'Hayır'}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
        if (errorText != null && errorText!.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(
            errorText!,
            style: const TextStyle(color: Colors.orangeAccent, fontSize: 12),
          ),
        ],
      ],
    );
  }

  Widget _optionButton({
    required bool selected,
    required String text,
    required VoidCallback onTap,
  }) {
    return Material(
      color: selected
          ? AppTheme.accentMustard.withValues(alpha: 0.28)
          : AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(vertical: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: selected
                  ? AppTheme.accentMustard
                  : AppTheme.secondaryGrey.withValues(alpha: 0.45),
              width: selected ? 2 : 1,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            text,
            style: TextStyle(
              color: selected ? AppTheme.accentMustard : AppTheme.textCream,
              fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
              fontSize: 15,
            ),
          ),
        ),
      ),
    );
  }
}
