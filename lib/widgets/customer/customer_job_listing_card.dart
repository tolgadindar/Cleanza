import 'package:flutter/material.dart';

import '../../core/jobs/job_display_formatter.dart';
import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/marketplace/customer_job_matcher.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../provider/job_media_thumbnail.dart';

class CustomerJobListingCard extends StatelessWidget {
  const CustomerJobListingCard({
    super.key,
    required this.job,
    required this.onOpenDetail,
    this.onTrack,
    this.compact = false,
  });

  final JobCard job;
  final VoidCallback onOpenDetail;
  final VoidCallback? onTrack;
  final bool compact;

  static const double thumbWidth = 112;
  static const double thumbHeight = 84;

  @override
  Widget build(BuildContext context) {
    final status = _statusInfo(job);
    final canTrack = job.paymentStatus == PaymentStatus.odemeAlindi &&
        (job.status == JobStatus.active || job.status == JobStatus.inProgress);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onOpenDetail,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: thumbWidth,
                height: thumbHeight,
                child: _JobThumbnail(job: job),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            job.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w700,
                              fontSize: 15,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        _StatusChip(label: status.label, color: status.color),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      JobDisplayFormatter.formatServiceLine(job),
                      style: TextStyle(
                        color: AppTheme.accentMustard.withValues(alpha: 0.95),
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Icon(Icons.location_on_outlined, size: 14, color: AppTheme.textCream.withValues(alpha: 0.6)),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            JobDisplayFormatter.formatLocationSummary(job),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.72),
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      CustomerJobMatcher.formatTimeAgo(job.createdAt),
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.55),
                        fontSize: 11,
                      ),
                    ),
                    if (!compact && onTrack != null) ...[
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          OutlinedButton(
                            onPressed: onOpenDetail,
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppTheme.accentMustard,
                              side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
                              visualDensity: VisualDensity.compact,
                            ),
                            child: const Text('Detay'),
                          ),
                          const SizedBox(width: 8),
                          if (canTrack)
                            ElevatedButton(
                              onPressed: onTrack,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppTheme.accentMustard,
                                foregroundColor: AppTheme.backgroundOlive,
                                visualDensity: VisualDensity.compact,
                              ),
                              child: const Text('Takip'),
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  _StatusView _statusInfo(JobCard job) {
    switch (job.status) {
      case JobStatus.pending:
        return _StatusView('Teklif Bekliyor', AppTheme.accentMustard);
      case JobStatus.active:
        return _StatusView('Devam Ediyor', AppTheme.accentMustard);
      case JobStatus.inProgress:
        return _StatusView('İş Yapılıyor', AppTheme.accentMustard);
      case JobStatus.completed:
        return _StatusView('Tamamlandı', AppTheme.accentMustard);
      case JobStatus.cancelled:
        return _StatusView('İptal', AppTheme.secondaryGrey);
    }
  }
}

class _StatusView {
  const _StatusView(this.label, this.color);
  final String label;
  final Color color;
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(color: color, fontSize: 10, fontWeight: FontWeight.w700),
      ),
    );
  }
}

class _JobThumbnail extends StatelessWidget {
  const _JobThumbnail({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<JobMediaDisplayItem>>(
      future: JobMediaResolver.resolve(job),
      builder: (context, snapshot) {
        final items = snapshot.data ?? const <JobMediaDisplayItem>[];
        final firstImage = items.where((item) => item.isImage).firstOrNull;
        final firstVisual = firstImage ?? items.firstOrNull;

        if (snapshot.connectionState == ConnectionState.waiting && items.isEmpty) {
          return _placeholder(
            child: const SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2, color: AppTheme.accentMustard),
            ),
          );
        }

        if (firstVisual == null) {
          return _placeholder(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.photo_outlined, color: AppTheme.textCream.withValues(alpha: 0.35), size: 22),
                const SizedBox(height: 4),
                Text(
                  'Fotoğraf yok',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.35), fontSize: 10),
                ),
              ],
            ),
          );
        }

        return ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: JobMediaThumbnail(
            item: firstVisual,
            width: CustomerJobListingCard.thumbWidth,
            height: CustomerJobListingCard.thumbHeight,
            compact: true,
            jobId: job.id,
          ),
        );
      },
    );
  }

  Widget _placeholder({required Widget child}) {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.3)),
      ),
      child: Center(child: child),
    );
  }
}
