import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../crm_section.dart';

/// The CRM drawer menu: the sections a staff member may open, under the
/// [CrmNavGroup] headings. Order and grouping come from
/// [CrmSectionX.groupedMenu]; this widget only draws them.
class CrmGroupedMenu extends StatelessWidget {
  const CrmGroupedMenu({
    super.key,
    required this.sections,
    required this.selected,
    required this.onSelected,
    this.badgeBuilder,
  });

  /// Already permission-filtered by the caller.
  final List<CrmSection> sections;
  final CrmSection selected;
  final ValueChanged<CrmSection> onSelected;
  final Widget Function(CrmSection section)? badgeBuilder;

  @override
  Widget build(BuildContext context) {
    final groups = CrmSectionX.groupedMenu(sections);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final (group, groupSections) in groups)
          ExpansionTile(
            key: ValueKey('crm-menu-group-${group.name}'),
            // A folded group must never hide where the person is, and a
            // menu with a single group has nothing to gain from folding.
            initiallyExpanded:
                !group.collapsedByDefault ||
                groups.length == 1 ||
                groupSections.contains(selected),
            shape: const Border(),
            collapsedShape: const Border(),
            iconColor: AppTheme.secondaryGrey,
            collapsedIconColor: AppTheme.secondaryGrey,
            tilePadding: const EdgeInsets.symmetric(horizontal: 16),
            title: Text(
              group.title,
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: 13,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.4,
              ),
            ),
            children: [
              for (final section in groupSections)
                ListTile(
                  key: ValueKey('crm-menu-${section.name}'),
                  dense: true,
                  selected: section == selected,
                  leading: Icon(
                    section.icon,
                    color: section == selected
                        ? AppTheme.accentMustard
                        : AppTheme.secondaryGrey,
                  ),
                  title: Text(
                    section.title,
                    style: TextStyle(color: AppTheme.textCream, fontSize: 14),
                  ),
                  trailing: badgeBuilder?.call(section),
                  onTap: () => onSelected(section),
                ),
            ],
          ),
      ],
    );
  }
}
