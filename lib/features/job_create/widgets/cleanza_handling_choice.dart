import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';

/// Summary-step choice: wait for provider offers, or let Cleanza collect the
/// price ("Cleanza Halletsin").
class CleanzaHandlingChoice extends StatelessWidget {
  const CleanzaHandlingChoice({
    super.key,
    required this.cleanzaManaged,
    required this.onChanged,
  });

  final bool cleanzaManaged;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Nasıl ilerleyelim?',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        _option(
          selected: !cleanzaManaged,
          title: 'Ustalardan teklif al',
          subtitle: 'Teklifler sana gelir, ustayı sen seçersin.',
          onTap: () => onChanged(false),
        ),
        const SizedBox(height: 8),
        _option(
          selected: cleanzaManaged,
          title: 'Cleanza Halletsin',
          subtitle: 'Ustaları biz arar, fiyatı sana biz sunarız.',
          onTap: () => onChanged(true),
        ),
      ],
    );
  }

  Widget _option({
    required bool selected,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return ListTile(
      tileColor: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(
          color: selected
              ? AppTheme.accentMustard
              : AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      leading: Icon(
        selected ? Icons.radio_button_checked : Icons.radio_button_off,
        color: selected ? AppTheme.accentMustard : AppTheme.secondaryGrey,
      ),
      title: Text(title, style: TextStyle(color: AppTheme.textCream)),
      subtitle: Text(
        subtitle,
        style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75)),
      ),
      onTap: onTap,
    );
  }
}
