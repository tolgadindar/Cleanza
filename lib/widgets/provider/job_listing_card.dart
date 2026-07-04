import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/jobs/job_display_formatter.dart';
import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../utils/string_utils.dart';
import 'job_media_thumbnail.dart';

/// Compact provider job row: thumbnail | details | Teklif Ver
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

  static const Color _surface = AppTheme.surfaceOlive;
  static const Color _border = Color(0xFF555C4A);

  @override
  Widget build(BuildContext context) {
    final serviceLine = JobDisplayFormatter.formatServiceLine(job);
    final location = JobDisplayFormatter.formatLocationSummary(job);
    final dateLabel = job.preferredDateType != null
        ? JobDisplayFormatter.formatDatePreference(job.preferredDateType)
        : null;
    final timeLabel = job.preferredTimeRange != null
        ? JobDisplayFormatter.formatTimePreference(job.preferredTimeRange)
        : null;
    final scheduleLine = [
      if (dateLabel != null) dateLabel,
      if (timeLabel != null) timeLabel,
    ].join(' · ');
    final statusLabel = JobDisplayFormatter.formatOfferStatus(job.offerStatus);
    final mediaCount = job.resolvedMediaCount;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onOpenDetail,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          margin: EdgeInsets.only(bottom: 8.h),
          padding: EdgeInsets.all(10.w),
          decoration: BoxDecoration(
            color: _surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: _border.withValues(alpha: 0.55)),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _JobListThumbnail(job: job),
              SizedBox(width: 10.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            serviceLine,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w700,
                              fontSize: 13.sp,
                            ),
                          ),
                        ),
                        Text(
                          timeAgo,
                          style: TextStyle(color: Colors.white38, fontSize: 10.sp),
                        ),
                      ],
                    ),
                    SizedBox(height: 4.h),
                    Text(
                      location,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: Colors.white70, fontSize: 11.sp),
                    ),
                    if (scheduleLine.isNotEmpty) ...[
                      SizedBox(height: 3.h),
                      Text(
                        scheduleLine,
                        style: TextStyle(color: Colors.white54, fontSize: 10.sp),
                      ),
                    ],
                    SizedBox(height: 5.h),
                    Wrap(
                      spacing: 6.w,
                      runSpacing: 4.h,
                      children: [
                        _badge(statusLabel),
                        if (job.isUrgent) _badge('Acil', urgent: true),
                        if (mediaCount > 0) _badge('$mediaCount foto/video'),
                      ],
                    ),
                    SizedBox(height: 5.h),
                    Text(
                      cleanDescription(job.description),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.78),
                        fontSize: 11.sp,
                        height: 1.3,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Row(
                      children: [
                        TextButton(
                          onPressed: onOpenDetail,
                          style: TextButton.styleFrom(
                            padding: EdgeInsets.symmetric(horizontal: 6.w),
                            minimumSize: Size(0, 28.h),
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          child: Text(
                            'Detayı Gör',
                            style: TextStyle(color: AppTheme.accentMustard, fontSize: 11.sp),
                          ),
                        ),
                        const Spacer(),
                        ElevatedButton(
                          onPressed: onOfferTap,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.accentMustard,
                            foregroundColor: AppTheme.primaryOlive,
                            elevation: 0,
                            padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
                            minimumSize: Size(0, 32.h),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(8),
                            ),
                          ),
                          child: Text(
                            'Teklif Ver',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 11.sp),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _badge(String label, {bool urgent = false}) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 7.w, vertical: 2.h),
      decoration: BoxDecoration(
        color: urgent
            ? Colors.orange.withValues(alpha: 0.16)
            : AppTheme.primaryOlive.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: urgent
              ? Colors.orange.withValues(alpha: 0.35)
              : _border.withValues(alpha: 0.45),
        ),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: urgent ? Colors.orange.shade200 : Colors.white70,
          fontSize: 9.sp,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _JobListThumbnail extends StatelessWidget {
  const _JobListThumbnail({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<JobMediaDisplayItem>>(
      future: JobMediaResolver.resolve(job),
      builder: (context, snapshot) {
        final items = snapshot.data ?? const <JobMediaDisplayItem>[];
        final firstImage = items.where((item) => item.isImage).cast<JobMediaDisplayItem?>().firstOrNull;
        final extraCount = items.length > 1 ? items.length - 1 : 0;

        if (snapshot.connectionState == ConnectionState.waiting && items.isEmpty) {
          return _placeholderBox(
            child: SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppTheme.accentMustard.withValues(alpha: 0.7),
              ),
            ),
          );
        }

        if (firstImage == null) {
          return _placeholderBox(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.photo_outlined, color: Colors.white38, size: 22.sp),
                SizedBox(height: 4.h),
                Text(
                  'Fotoğraf yok',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white38, fontSize: 8.sp),
                ),
              ],
            ),
          );
        }

        return Stack(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: JobMediaThumbnail(
                item: firstImage,
                width: 96.w,
                height: 96.w,
                compact: true,
              ),
            ),
            if (extraCount > 0)
              Positioned(
                right: 4,
                bottom: 4,
                child: Container(
                  padding: EdgeInsets.symmetric(horizontal: 6.w, vertical: 2.h),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.72),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    '+$extraCount',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 10.sp,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }

  Widget _placeholderBox({required Widget child}) {
    return Container(
      width: 96.w,
      height: 96.w,
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.65),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFF555C4A).withValues(alpha: 0.5)),
      ),
      child: child,
    );
  }
}

extension _IterableFirstOrNull<E> on Iterable<E> {
  E? get firstOrNull {
    final iterator = this.iterator;
    if (!iterator.moveNext()) return null;
    return iterator.current;
  }
}
