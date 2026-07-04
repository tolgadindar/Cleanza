import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../models/job_card.dart';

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
    final items = job.mediaItems.take(maxItems).toList();
    if (items.isEmpty) return const SizedBox.shrink();

    return SizedBox(
      height: 56.h,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: items.length,
        separatorBuilder: (_, __) => SizedBox(width: 6.w),
        itemBuilder: (context, index) {
          final item = items[index];
          final url = item['url']?.toString() ?? '';
          final isVideo = item['type']?.toString() == 'video';
          return ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: Stack(
              alignment: Alignment.center,
              children: [
                if (url.isNotEmpty)
                  CachedNetworkImage(
                    width: 56.w,
                    height: 56.h,
                    fit: BoxFit.cover,
                    imageUrl: url,
                    errorWidget: (_, __, ___) => Container(
                      width: 56.w,
                      height: 56.h,
                      color: Colors.white12,
                      child: const Icon(Icons.image_not_supported_outlined, color: Colors.white54),
                    ),
                  )
                else
                  Container(width: 56.w, height: 56.h, color: Colors.white12),
                if (isVideo)
                  Icon(Icons.play_circle_outline, color: Colors.white.withValues(alpha: 0.9), size: 20.sp),
              ],
            ),
          );
        },
      ),
    );
  }
}
