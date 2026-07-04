import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';

class JobMediaThumbnail extends StatelessWidget {
  const JobMediaThumbnail({
    super.key,
    required this.item,
    this.width = 92,
    this.height = 92,
    this.onTap,
    this.compact = false,
  });

  final JobMediaDisplayItem item;
  final double width;
  final double height;
  final VoidCallback? onTap;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(compact ? 10 : 12),
      child: Container(
        width: width,
        height: height,
        decoration: BoxDecoration(
          color: AppTheme.primaryOlive.withValues(alpha: 0.7),
          borderRadius: BorderRadius.circular(compact ? 10 : 12),
          border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(compact ? 9 : 11),
          child: _buildContent(context),
        ),
      ),
    );
  }

  Widget _buildContent(BuildContext context) {
    switch (item.renderType) {
      case JobMediaRenderType.video:
        return _labeledTile(
          icon: Icons.play_circle_outline,
          label: 'Video',
          color: AppTheme.accentMustard,
        );
      case JobMediaRenderType.file:
        return _labeledTile(
          icon: Icons.insert_drive_file_outlined,
          label: 'Dosya',
          color: Colors.white70,
        );
      case JobMediaRenderType.image:
        return Image.network(
          item.url,
          fit: BoxFit.cover,
          width: width,
          height: height,
          loadingBuilder: (context, child, progress) {
            if (progress == null) return child;
            return Center(
              child: SizedBox(
                width: compact ? 14 : 18,
                height: compact ? 14 : 18,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppTheme.accentMustard.withValues(alpha: 0.8),
                ),
              ),
            );
          },
          errorBuilder: (context, error, stackTrace) {
            if (kDebugMode) {
              debugPrint('[JobMediaResolver] failed url=${item.url}');
              debugPrint('[JobMediaResolver] contentType=${item.contentType ?? 'null'}');
              debugPrint('[JobMediaResolver] renderType=image');
              debugPrint('[JobMediaResolver] error=$error');
            }
            return _labeledTile(
              icon: Icons.broken_image_outlined,
              label: compact ? 'Yüklenemedi' : 'Görsel yüklenemedi',
              color: Colors.white54,
            );
          },
        );
    }
  }

  Widget _labeledTile({
    required IconData icon,
    required String label,
    required Color color,
  }) {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(compact ? 4.w : 6.w),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: color, size: compact ? 22.sp : 28.sp),
            SizedBox(height: compact ? 2.h : 4.h),
            Text(
              label,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: color,
                fontSize: compact ? 8.sp : 10.sp,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class JobMediaGallery extends StatelessWidget {
  const JobMediaGallery({
    super.key,
    required this.items,
    this.thumbnailSize = 92,
  });

  final List<JobMediaDisplayItem> items;
  final double thumbnailSize;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return Text(
        'Fotoğraf/video yok',
        style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 13),
      );
    }

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) SizedBox(width: 10.w),
            JobMediaThumbnail(
              item: items[i],
              width: thumbnailSize,
              height: thumbnailSize,
              onTap: () => _openPreview(context, items[i]),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _openPreview(BuildContext context, JobMediaDisplayItem item) async {
    if (item.url.isEmpty) return;

    if (item.isVideo || item.isFile) {
      final uri = Uri.tryParse(item.url);
      if (uri != null && await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      }
      return;
    }

    if (!context.mounted) return;
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: AppTheme.primaryOlive,
        insetPadding: const EdgeInsets.all(16),
        child: Stack(
          children: [
            InteractiveViewer(
              child: Image.network(
                item.url,
                fit: BoxFit.contain,
                errorBuilder: (_, __, ___) => const Center(
                  child: Text(
                    'Görsel yüklenemedi',
                    style: TextStyle(color: Colors.white70),
                  ),
                ),
              ),
            ),
            Positioned(
              top: 8,
              right: 8,
              child: IconButton(
                onPressed: () => Navigator.pop(ctx),
                icon: const Icon(Icons.close, color: AppTheme.textCream),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class JobResolvedMediaGallery extends StatelessWidget {
  const JobResolvedMediaGallery({
    super.key,
    required this.job,
    this.thumbnailSize = 92,
  });

  final JobCard job;
  final double thumbnailSize;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<JobMediaDisplayItem>>(
      future: JobMediaResolver.resolve(job),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return SizedBox(
            height: thumbnailSize,
            child: Center(
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppTheme.accentMustard.withValues(alpha: 0.8),
              ),
            ),
          );
        }

        final items = snapshot.data ?? const <JobMediaDisplayItem>[];
        return JobMediaGallery(items: items, thumbnailSize: thumbnailSize);
      },
    );
  }
}
