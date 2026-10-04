import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/theme/app_theme.dart';

class ProviderEmptyStateCard extends StatelessWidget {
  const ProviderEmptyStateCard({
    super.key,
    required this.message,
    this.devHints = const [],
  });

  final String message;
  final List<String> devHints;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(20.w),
      decoration: BoxDecoration(
        color: const Color(0xFF3D4F3C),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Column(
        children: [
          Icon(Icons.work_off_outlined, size: 42.sp, color: AppTheme.textCream.withValues(alpha: 0.38)),
          SizedBox(height: 12.h),
          Text(
            message,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              fontSize: 14.sp,
              fontWeight: FontWeight.w600,
              height: 1.4,
            ),
          ),
          if (kDebugMode && devHints.isNotEmpty) ...[
            SizedBox(height: 12.h),
            ...devHints.map(
              (hint) => Padding(
                padding: EdgeInsets.only(top: 4.h),
                child: Text(
                  '• $hint',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.accentMustard.withValues(alpha: 0.85),
                    fontSize: 11.sp,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
