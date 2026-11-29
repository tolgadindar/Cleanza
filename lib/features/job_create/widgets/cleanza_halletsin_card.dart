import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../widgets/guide/category_picker_sheet.dart';
import '../job_intake_wizard_screen.dart';

/// Entry point for "Cleanza Halletsin" outside the wizard: pick a category and
/// open the canonical intake wizard with the option already selected.
class CleanzaHalletsinCard extends StatelessWidget {
  const CleanzaHalletsinCard({super.key});

  static Future<void> start(BuildContext context) async {
    final category = await CategoryPickerSheet.show(context);
    if (category == null || !context.mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => JobIntakeWizardScreen(
          categoryName: category,
          startCleanzaManaged: true,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(16),
      child: ListTile(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: AppTheme.accentMustard),
        ),
        leading: Icon(Icons.handshake_outlined, color: AppTheme.accentMustard),
        title: Text(
          'Cleanza Halletsin',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w800,
          ),
        ),
        subtitle: Text(
          'Teklif bekleme: ustaları biz arayalım, fiyatı sana biz sunalım.',
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75)),
        ),
        trailing: Icon(Icons.chevron_right, color: AppTheme.accentMustard),
        onTap: () => start(context),
      ),
    );
  }
}
