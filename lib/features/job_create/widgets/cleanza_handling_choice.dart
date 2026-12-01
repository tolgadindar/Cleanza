import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';

/// Last question before submit, shown as a bottom sheet: wait for provider
/// offers, or let Cleanza collect the price ("Cleanza Halletsin").
///
/// [show] resolves to the chosen value, or `null` when the sheet is dismissed
/// (the submit is then abandoned and no job is created).
class CleanzaHandlingSheet extends StatefulWidget {
  const CleanzaHandlingSheet({super.key, required this.preselectManaged});

  final bool preselectManaged;

  static Future<bool?> show(
    BuildContext context, {
    required bool preselectManaged,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (_) => CleanzaHandlingSheet(preselectManaged: preselectManaged),
    );
  }

  @override
  State<CleanzaHandlingSheet> createState() => _CleanzaHandlingSheetState();
}

class _CleanzaHandlingSheetState extends State<CleanzaHandlingSheet> {
  late bool _managed = widget.preselectManaged;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CleanzaHandlingChoice(
              cleanzaManaged: _managed,
              onChanged: (v) => setState(() => _managed = v),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              key: const Key('cleanza_handling_confirm'),
              onPressed: () => Navigator.of(context).pop(_managed),
              child: const Text('Talebi gönder'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Offers-vs-"Cleanza Halletsin" radio pair (used inside [CleanzaHandlingSheet]).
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
