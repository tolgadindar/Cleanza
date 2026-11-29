import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../features/job_create/job_intake_config.dart';

/// Manual category picker for low-confidence Cleanza Rehber routing — also
/// the primary guest-entry category screen reached from
/// GuestJobStartScreen's "Hemen Talep Oluştur" CTA (2026-10-28: was a plain
/// text ListTile list with no visual cues, flagged as a likely drop-off
/// point for first-time ad traffic that never saw the landing page's own
/// category cards).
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

  static const Map<String, IconData> _icons = {
    'Temizlik': Icons.cleaning_services_outlined,
    'Su Tesisatı': Icons.plumbing_outlined,
    'Elektrik': Icons.bolt_outlined,
    'Boya/Badana': Icons.format_paint_outlined,
    'Montaj': Icons.handyman_outlined,
    'Tadilat': Icons.construction_outlined,
    'Beyaz Eşya': Icons.kitchen_outlined,
    'Kombi ve Klima': Icons.ac_unit_outlined,
    'Peyzaj': Icons.yard_outlined,
    'Kapı/Pencere': Icons.door_front_door_outlined,
    'İlaçlama / Haşere': Icons.pest_control_outlined,
    'Periyodik Bakım': Icons.event_repeat_outlined,
    'Çilingir': Icons.key_outlined,
    'Su Arıtma': Icons.water_drop_outlined,
    'Demir Doğrama': Icons.fence_outlined,
  };

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Hangi hizmete ihtiyacın var?',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
                fontSize: 20,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Bir kategori seç, hemen devam edelim.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
            ),
            const SizedBox(height: 16),
            Flexible(
              child: GridView.builder(
                shrinkWrap: true,
                itemCount: JobIntakeConfig.mainCategoryLabels.length,
                gridDelegate:
                    const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 3,
                      mainAxisSpacing: 10,
                      crossAxisSpacing: 10,
                      childAspectRatio: 0.92,
                    ),
                itemBuilder: (context, index) {
                  final label = JobIntakeConfig.mainCategoryLabels[index];
                  return Material(
                    color: AppTheme.backgroundOlive,
                    borderRadius: BorderRadius.circular(16),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(16),
                      onTap: () => Navigator.pop(context, label),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 10,
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              _icons[label] ?? Icons.handyman_outlined,
                              color: AppTheme.accentMustard,
                              size: 28,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              label,
                              textAlign: TextAlign.center,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: AppTheme.textCream,
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
