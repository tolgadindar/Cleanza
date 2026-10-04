import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';

/// Fixed-size media tile shared by provider list + detail.
class JobMediaThumbnail extends StatelessWidget {
  const JobMediaThumbnail({
    super.key,
    required this.item,
    this.width = 128,
    this.height = 96,
    this.onTap,
    this.compact = false,
    this.jobId,
  });

  final JobMediaDisplayItem item;
  final double width;
  final double height;
  final VoidCallback? onTap;
  final bool compact;
  final String? jobId;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(compact ? 10 : 12),
      child: SizedBox(
        width: width,
        height: height,
        child: DecoratedBox(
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
          color: AppTheme.textCream.withValues(alpha: 0.7),
        );
      case JobMediaRenderType.image:
        return Image.network(
          item.url,
          fit: BoxFit.cover,
          width: width,
          height: height,
          gaplessPlayback: true,
          webHtmlElementStrategy:
              kIsWeb ? WebHtmlElementStrategy.prefer : WebHtmlElementStrategy.never,
          loadingBuilder: (context, child, progress) {
            if (progress == null) return child;
            return Center(
              child: SizedBox(
                width: compact ? 16 : 20,
                height: compact ? 16 : 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppTheme.accentMustard.withValues(alpha: 0.85),
                ),
              ),
            );
          },
          errorBuilder: (context, error, stackTrace) {
            if (kDebugMode) {
              debugPrint('[JobMediaThumbnail] image failed jobId=${jobId ?? 'null'}');
              debugPrint('[JobMediaThumbnail] url=${item.url}');
              debugPrint('[JobMediaThumbnail] contentType=${item.contentType ?? 'null'}');
              debugPrint('[JobMediaThumbnail] error=$error');
              debugPrint('[JobMediaThumbnail] stack=$stackTrace');
              debugPrint('[JobMediaThumbnail] openInBrowser=${item.url}');
            }
            return _labeledTile(
              icon: Icons.broken_image_outlined,
              label: compact ? 'Görsel yüklenemedi' : 'Görsel yüklenemedi',
              color: AppTheme.textCream.withValues(alpha: 0.54),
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
        padding: const EdgeInsets.all(6),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: color, size: compact ? 22 : 28),
            const SizedBox(height: 4),
            Text(
              label,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: color,
                fontSize: compact ? 10 : 11,
                fontWeight: FontWeight.w600,
                height: 1.15,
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
    this.thumbnailWidth = 128,
    this.thumbnailHeight = 96,
    this.jobId,
  });

  final List<JobMediaDisplayItem> items;
  final double thumbnailWidth;
  final double thumbnailHeight;
  final String? jobId;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return Text(
        'Fotoğraf/video yok',
        style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7), fontSize: 13),
      );
    }

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const SizedBox(width: 10),
            JobMediaThumbnail(
              item: items[i],
              width: thumbnailWidth,
              height: thumbnailHeight,
              jobId: jobId,
              onTap: () => _openPreview(context, items[i]),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _openPreview(BuildContext context, JobMediaDisplayItem item) async {
    await showJobMediaPreview(context, item);
  }
}

/// Forces a browser "Save As" instead of the default inline display GCS
/// otherwise serves job media with (before/after photos are meant to be
/// downloaded and reused, e.g. in marketing — reused across every media
/// preview surface, see showJobMediaPreview).
String _downloadUrl(JobMediaDisplayItem item) {
  final name = (item.fileName?.trim().isNotEmpty ?? false)
      ? item.fileName!.trim()
      : 'cleanza_media';
  final separator = item.url.contains('?') ? '&' : '?';
  return '${item.url}${separator}response-content-disposition='
      '${Uri.encodeComponent('attachment; filename="$name"')}';
}

/// Zoomable full-screen preview with a download action, shared by every
/// job-media surface (provider gallery, CRM job detail) — see
/// DO_NOT_DUPLICATE: do not re-implement this dialog per screen.
Future<void> showJobMediaPreview(
  BuildContext context,
  JobMediaDisplayItem item,
) async {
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
              webHtmlElementStrategy:
                  kIsWeb ? WebHtmlElementStrategy.prefer : WebHtmlElementStrategy.never,
              errorBuilder: (_, __, ___) => Center(
                child: Text(
                  'Görsel yüklenemedi',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
                ),
              ),
            ),
          ),
          Positioned(
            top: 8,
            right: 8,
            child: Row(
              children: [
                IconButton(
                  tooltip: 'İndir',
                  onPressed: () async {
                    final uri = Uri.tryParse(_downloadUrl(item));
                    if (uri != null && await canLaunchUrl(uri)) {
                      await launchUrl(uri, mode: LaunchMode.externalApplication);
                    }
                  },
                  icon: Icon(Icons.download, color: AppTheme.textCream),
                ),
                IconButton(
                  onPressed: () => Navigator.pop(ctx),
                  icon: Icon(Icons.close, color: AppTheme.textCream),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class JobResolvedMediaGallery extends StatelessWidget {
  const JobResolvedMediaGallery({
    super.key,
    required this.job,
    this.thumbnailWidth = 128,
    this.thumbnailHeight = 96,
  });

  final JobCard job;
  final double thumbnailWidth;
  final double thumbnailHeight;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<JobMediaDisplayItem>>(
      future: JobMediaResolver.resolve(job),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return SizedBox(
            height: thumbnailHeight,
            child: Center(
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppTheme.accentMustard.withValues(alpha: 0.85),
              ),
            ),
          );
        }

        final items = snapshot.data ?? const <JobMediaDisplayItem>[];
        return JobMediaGallery(
          items: items,
          thumbnailWidth: thumbnailWidth,
          thumbnailHeight: thumbnailHeight,
          jobId: job.id,
        );
      },
    );
  }
}
