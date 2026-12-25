import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Müşterinin "İşlerim" sekmesi: üstte "Aktif iş | Proje" seçici, altında
/// seçilen ekran.
class CustomerJobsTab extends StatelessWidget {
  const CustomerJobsTab({
    super.key,
    required this.showProject,
    required this.onChanged,
    required this.activeJob,
    required this.project,
    this.hideSelector = false,
  });

  final bool showProject;
  final ValueChanged<bool> onChanged;
  final Widget activeJob;
  final Widget project;

  /// A screen pushed inside [activeJob] has its own header; the selector stays
  /// out of its way.
  final bool hideSelector;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // Hidden, not removed: removing it would rebuild the Navigator below.
        Visibility(
          visible: !hideSelector,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
            child: SizedBox(
              width: double.infinity,
              child: SegmentedButton<bool>(
                showSelectedIcon: false,
                segments: const [
                  ButtonSegment(value: false, label: Text('Aktif iş')),
                  ButtonSegment(value: true, label: Text('Proje')),
                ],
                selected: {showProject},
                onSelectionChanged: (s) => onChanged(s.first),
                style: ButtonStyle(
                  backgroundColor: WidgetStateProperty.resolveWith(
                    (states) => states.contains(WidgetState.selected)
                        ? AppTheme.accentMustard.withValues(alpha: 0.28)
                        : AppTheme.surfaceOlive,
                  ),
                  foregroundColor: WidgetStateProperty.all(AppTheme.textCream),
                ),
              ),
            ),
          ),
        ),
        Expanded(child: showProject ? project : activeJob),
      ],
    );
  }
}
