import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/marketplace/job_lifecycle.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';

class CustomerJobTimeline extends StatelessWidget {
  const CustomerJobTimeline({super.key, required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    final activeIndex = JobLifecycle.timelineIndexForJob(job);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'İş Durumu',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 14.sp,
            ),
          ),
          SizedBox(height: 12.h),
          ...List.generate(JobLifecycle.customerTimelineSteps.length, (index) {
            final step = JobLifecycle.customerTimelineSteps[index];
            final isActive = index == activeIndex;
            final isCompleted = index < activeIndex;
            final color = isActive
                ? AppTheme.accentMustard
                : isCompleted
                    ? AppTheme.textCream.withValues(alpha: 0.75)
                    : AppTheme.textCream.withValues(alpha: 0.45);

            return Padding(
              padding: EdgeInsets.only(bottom: index == JobLifecycle.customerTimelineSteps.length - 1 ? 0 : 10.h),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: isActive
                          ? AppTheme.accentMustard.withValues(alpha: 0.18)
                          : AppTheme.backgroundOlive,
                      border: Border.all(color: color, width: isActive ? 2 : 1),
                    ),
                    child: Icon(
                      isCompleted ? Icons.check : Icons.circle,
                      size: isCompleted ? 14 : 8,
                      color: color,
                    ),
                  ),
                  SizedBox(width: 10.w),
                  Expanded(
                    child: Text(
                      JobLifecycle.customerTimelineLabel(step),
                      style: TextStyle(
                        color: color,
                        fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
                        fontSize: 13.sp,
                      ),
                    ),
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }
}
