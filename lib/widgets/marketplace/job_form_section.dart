import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Shared section wrapper for job create / emergency create forms.
class JobFormSection extends StatelessWidget {
  const JobFormSection({
    super.key,
    required this.title,
    required this.child,
    this.helperText,
    this.trailing,
  });

  final String title;
  final String? helperText;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Text(
                title,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w600,
                  fontSize: 15,
                ),
              ),
            ),
            if (trailing != null) trailing!,
          ],
        ),
        if (helperText != null) ...[
          const SizedBox(height: 4),
          Text(
            helperText!,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.72),
              fontSize: 12,
              height: 1.35,
            ),
          ),
        ],
        const SizedBox(height: 8),
        child,
      ],
    );
  }
}
