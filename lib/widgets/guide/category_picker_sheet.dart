import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../features/job_create/job_intake_config.dart';

/// Manual category picker for low-confidence Cleanza Rehber routing.
class CategoryPickerSheet extends StatelessWidget {
  const CategoryPickerSheet({super.key});

  static Future<String?> show(BuildContext context) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (_) => const CategoryPickerSheet(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Hizmet kategorisi seçin',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
                fontSize: 18,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Talebiniz için doğru kategoriyi seçerek devam edin.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            const SizedBox(height: 12),
            Flexible(
              child: ListView(
                shrinkWrap: true,
                children: [
                  for (final label in JobIntakeConfig.mainCategoryLabels)
                    ListTile(
                      title: Text(
                        label,
                        style: const TextStyle(color: AppTheme.textCream),
                      ),
                      trailing: const Icon(
                        Icons.chevron_right,
                        color: AppTheme.accentMustard,
                      ),
                      onTap: () => Navigator.pop(context, label),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
