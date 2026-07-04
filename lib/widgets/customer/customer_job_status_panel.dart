import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/marketplace/customer_job_status_banner.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';

class CustomerJobStatusPanel extends StatelessWidget {
  const CustomerJobStatusPanel({super.key, required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    final message = CustomerJobStatusBanner.resolve(job);
    if (message == null) return const SizedBox.shrink();

    final colors = _toneColors(message.tone);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: colors.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(colors.icon, color: colors.iconColor, size: 20),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  message.title,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                  ),
                ),
                SizedBox(height: 6.h),
                Text(
                  message.body,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.82),
                    fontSize: 13,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  _ToneColors _toneColors(CustomerJobStatusTone tone) {
    switch (tone) {
      case CustomerJobStatusTone.success:
        return _ToneColors(
          border: AppTheme.accentMustard.withValues(alpha: 0.45),
          icon: Icons.check_circle_outline,
          iconColor: AppTheme.accentMustard,
        );
      case CustomerJobStatusTone.warning:
        return _ToneColors(
          border: AppTheme.secondaryGrey.withValues(alpha: 0.55),
          icon: Icons.info_outline,
          iconColor: AppTheme.accentMustard,
        );
      case CustomerJobStatusTone.error:
        return _ToneColors(
          border: Colors.red.shade300.withValues(alpha: 0.45),
          icon: Icons.error_outline,
          iconColor: Colors.red.shade300,
        );
      case CustomerJobStatusTone.neutral:
        return _ToneColors(
          border: AppTheme.secondaryGrey.withValues(alpha: 0.4),
          icon: Icons.info_outline,
          iconColor: AppTheme.secondaryGrey,
        );
    }
  }
}

class _ToneColors {
  const _ToneColors({
    required this.border,
    required this.icon,
    required this.iconColor,
  });

  final Color border;
  final IconData icon;
  final Color iconColor;
}
