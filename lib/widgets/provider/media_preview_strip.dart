import 'package:flutter/material.dart';

import '../../core/jobs/job_media_resolver.dart';
import '../../models/job_card.dart';
import 'job_media_thumbnail.dart';

class MediaPreviewStrip extends StatelessWidget {
  const MediaPreviewStrip({
    super.key,
    required this.job,
    this.maxItems = 4,
  });

  final JobCard job;
  final int maxItems;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder(
      future: JobMediaResolver.resolve(job),
      builder: (context, snapshot) {
        final items = (snapshot.data ?? const []).take(maxItems).toList();
        if (items.isEmpty) return const SizedBox.shrink();

        return SizedBox(
          height: 56,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (context, index) {
              return JobMediaThumbnail(
                item: items[index],
                width: 56,
                height: 56,
                compact: true,
                jobId: job.id,
              );
            },
          ),
        );
      },
    );
  }
}
