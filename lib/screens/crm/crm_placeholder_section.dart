import 'package:flutter/material.dart';

import 'widgets/crm_dashboard_widgets.dart';

/// Placeholder for CRM sections not yet built in this phase.
class CrmPlaceholderSection extends StatelessWidget {
  const CrmPlaceholderSection({
    super.key,
    required this.title,
    this.subtitle = 'Bu bölüm yakında.',
  });

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: CrmSectionCard(
          title: title,
          subtitle: subtitle,
          child: const CrmEmptyState(
            message: 'Henüz kayıt yok.',
            icon: Icons.construction_outlined,
          ),
        ),
      ),
    );
  }
}
