import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../models/job_workflow.dart';

/// Read-only before/after workflow media for customer and admin job detail.
class JobWorkflowMediaGallery extends StatelessWidget {
  const JobWorkflowMediaGallery({super.key, required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    final workflow = job.workflow;
    if (workflow == null) return const SizedBox.shrink();

    final before = workflow.beforeMedia;
    final after = workflow.afterMedia;
    if (before.isEmpty && after.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (before.isNotEmpty) ...[
          _sectionTitle('İş öncesi kanıt'),
          const SizedBox(height: 8),
          _mediaRow(before),
          const SizedBox(height: 16),
        ],
        if (after.isNotEmpty) ...[
          _sectionTitle('İş sonrası kanıt'),
          const SizedBox(height: 8),
          _mediaRow(after),
        ],
      ],
    );
  }

  Widget _sectionTitle(String title) {
    return Text(
      title,
      style: const TextStyle(
        color: AppTheme.textCream,
        fontWeight: FontWeight.w700,
        fontSize: 14,
      ),
    );
  }

  Widget _mediaRow(List<JobWorkflowMediaEntry> entries) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: entries.map(_thumb).toList(),
    );
  }

  Widget _thumb(JobWorkflowMediaEntry entry) {
    final isVideo = entry.type == 'video';
    final isMock = entry.isMockMedia;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 88,
          height: 88,
          decoration: BoxDecoration(
            color: AppTheme.primaryOlive,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
            image: !isVideo && entry.url.isNotEmpty && !entry.url.startsWith('mock://')
                ? DecorationImage(
                    image: NetworkImage(entry.url),
                    fit: BoxFit.cover,
                  )
                : null,
          ),
          child: isVideo
              ? const Icon(Icons.videocam, color: AppTheme.textCream)
              : (isMock ? const Icon(Icons.science_outlined, color: AppTheme.textCream) : null),
        ),
        if (entry.fileName != null && entry.fileName!.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: SizedBox(
              width: 88,
              child: Text(
                entry.fileName!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                  fontSize: 10,
                ),
              ),
            ),
          ),
      ],
    );
  }
}
