import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/theme/app_theme.dart';
import '../core/theme/theme_mode_controller.dart';
import '../core/theme/theme_preference.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

/// Görünüm (Appearance) — lets the customer pick Gündüz (day) / Gece
/// (night) / Otomatik (auto, follows real daylight hours). See
/// ThemeModeController for the exact hours and rationale.
class AppearanceSettingsScreen extends StatefulWidget {
  const AppearanceSettingsScreen({super.key});

  @override
  State<AppearanceSettingsScreen> createState() =>
      _AppearanceSettingsScreenState();
}

class _AppearanceSettingsScreenState extends State<AppearanceSettingsScreen> {
  @override
  void initState() {
    super.initState();
    ThemeModeController.instance.addListener(_onChanged);
  }

  @override
  void dispose() {
    ThemeModeController.instance.removeListener(_onChanged);
    super.dispose();
  }

  void _onChanged() {
    if (mounted) setState(() {});
  }

  static const _options = <(CleanzaThemePreference, String, String, IconData)>[
    (
      CleanzaThemePreference.day,
      'Gündüz',
      'Açık, krem renkli görünüm',
      Icons.light_mode_outlined,
    ),
    (
      CleanzaThemePreference.night,
      'Gece',
      'Koyu, zeytin yeşili görünüm',
      Icons.dark_mode_outlined,
    ),
    (
      CleanzaThemePreference.auto,
      'Otomatik',
      '07:00–19:00 arası gündüz, gerisi gece',
      Icons.brightness_auto_outlined,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final current = ThemeModeController.instance.preference;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Görünüm'),
      body: ListView(
        padding: EdgeInsets.all(20.w),
        children: [
          Text(
            'Uygulamanın hangi görünümde açılacağını seç.',
            style: TextStyle(
              color: AppTheme.textCream.withOpacity(0.7),
              fontSize: 13,
            ),
          ),
          SizedBox(height: 16.h),
          for (final option in _options) ...[
            _ThemeOptionTile(
              selected: current == option.$1,
              icon: option.$4,
              title: option.$2,
              subtitle: option.$3,
              onTap: () => ThemeModeController.instance.setPreference(option.$1),
            ),
            SizedBox(height: 12.h),
          ],
        ],
      ),
    );
  }
}

class _ThemeOptionTile extends StatelessWidget {
  const _ThemeOptionTile({
    required this.selected,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final bool selected;
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: selected
                ? AppTheme.accentMustard
                : AppTheme.textCream.withOpacity(0.12),
            width: selected ? 1.6 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              padding: EdgeInsets.all(10.w),
              decoration: BoxDecoration(
                color: AppTheme.accentMustard.withOpacity(0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, color: AppTheme.accentMustard, size: 22),
            ),
            SizedBox(width: 16.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 15,
                    ),
                  ),
                  SizedBox(height: 2.h),
                  Text(
                    subtitle,
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.6),
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              selected
                  ? Icons.radio_button_checked
                  : Icons.radio_button_unchecked,
              color: selected
                  ? AppTheme.accentMustard
                  : AppTheme.textCream.withOpacity(0.4),
            ),
          ],
        ),
      ),
    );
  }
}
