import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/jobs/job_display_formatter.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../utils/string_utils.dart';
import 'media_preview_strip.dart';

class JobListingCard extends StatelessWidget {
  const JobListingCard({
    super.key,
    required this.job,
    required this.timeAgo,
    required this.onOpenDetail,
    required this.onOfferTap,
  });

  final JobCard job;
  final String timeAgo;
  final VoidCallback onOpenDetail;
  final VoidCallback onOfferTap;

  @override
  Widget build(BuildContext context) {
    final urgencyLabel = job.isUrgent || job.urgency == JobUrgency.hemen
        ? 'Acil'
        : job.urgency == JobUrgency.planli
            ? 'Planlı'
            : 'Normal';
    final location = JobDisplayFormatter.formatLocationSummary(job);
    final serviceLine = JobDisplayFormatter.formatServiceLine(job);
    final dateLabel = job.preferredDateType != null
        ? JobDisplayFormatter.formatDatePreference(job.preferredDateType)
        : null;
    final timeLabel = job.preferredTimeRange != null
        ? JobDisplayFormatter.formatTimePreference(job.preferredTimeRange)
        : null;

    return Container(
      margin: EdgeInsets.only(bottom: 10.h),
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: const Color(0xFF2A3440),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  serviceLine,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 14.sp,
                  ),
                ),
              ),
              _pill(urgencyLabel, urgent: job.isUrgent),
            ],
          ),
          SizedBox(height: 6.h),
          Row(
            children: [
              Icon(Icons.location_on_outlined, size: 14.sp, color: AppTheme.accentMustard),
              SizedBox(width: 4.w),
              Expanded(
                child: Text(
                  location,
                  style: TextStyle(color: Colors.white70, fontSize: 12.sp),
                ),
              ),
              Text(timeAgo, style: TextStyle(color: Colors.white38, fontSize: 11.sp)),
            ],
          ),
          if (dateLabel != null || timeLabel != null) ...[
            SizedBox(height: 6.h),
            Wrap(
              spacing: 6.w,
              runSpacing: 4.h,
              children: [
                if (dateLabel != null) _pill(dateLabel),
                if (timeLabel != null) _pill(timeLabel),
                _pill(JobDisplayFormatter.formatOfferStatus(job.offerStatus)),
              ],
            ),
          ],
          SizedBox(height: 8.h),
          Text(
            cleanDescription(job.description),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: Colors.white.withValues(alpha: 0.82), fontSize: 12.sp, height: 1.35),
          ),
          if (job.hasResolvedMedia) ...[
            SizedBox(height: 8.h),
            Row(
              children: [
                Icon(Icons.photo_library_outlined, size: 14.sp, color: Colors.white54),
                SizedBox(width: 4.w),
                Text(
                  '${job.resolvedMediaCount} foto/video',
                  style: TextStyle(color: Colors.white54, fontSize: 11.sp),
                ),
              ],
            ),
            SizedBox(height: 8.h),
            MediaPreviewStrip(job: job),
          ],
          SizedBox(height: 8.h),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Bütçe', style: TextStyle(color: Colors.white38, fontSize: 10.sp)),
                    Text(
                      job.budgetText,
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontWeight: FontWeight.w700,
                        fontSize: 13.sp,
                      ),
                    ),
                  ],
                ),
              ),
              TextButton(onPressed: onOpenDetail, child: const Text('Detayı Gör')),
              SizedBox(width: 4.w),
              ElevatedButton(
                onPressed: onOfferTap,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: const Color(0xFF1A1F16),
                  padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                child: const Text('Teklif Gönder'),
              ),
            ],
          ),
          SizedBox(height: 4.h),
          Text(
            'Tam adres teklif/kabul sonrası',
            style: TextStyle(color: Colors.white38, fontSize: 10.sp),
          ),
        ],
      ),
    );
  }

  Widget _pill(String label, {bool urgent = false}) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 3.h),
      decoration: BoxDecoration(
        color: urgent ? Colors.red.withValues(alpha: 0.18) : Colors.white.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: urgent ? Colors.redAccent : Colors.white70,
          fontSize: 10.sp,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
