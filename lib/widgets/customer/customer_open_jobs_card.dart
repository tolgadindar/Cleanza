import 'package:flutter/material.dart';

import '../../core/jobs/job_display_formatter.dart';
import '../../core/marketplace/customer_open_jobs.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';

/// Open jobs: what each one is, where it stands and one button to continue.
/// First thing on the customer home and the content of the İşlerim tab. Hidden
/// without an open job.
class CustomerOpenJobsCard extends StatelessWidget {
  const CustomerOpenJobsCard({
    super.key,
    required this.jobs,
    required this.onOpen,
    this.onSeeAll,
  });

  static const int maxShown = 2;

  final List<CustomerOpenJob> jobs;
  final ValueChanged<JobCard> onOpen;

  /// Set on the home page: shows [maxShown] jobs and a link to the İşlerim
  /// tab. Without it every job is listed.
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    if (jobs.isEmpty) return const SizedBox.shrink();
    final shown = onSeeAll == null ? jobs : jobs.take(maxShown).toList();
    return Container(
      key: const Key('home_open_jobs_card'),
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppTheme.accentMustard, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            jobs.length == 1 ? 'Açık işiniz' : 'Açık işleriniz (${jobs.length})',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          for (var i = 0; i < shown.length; i++) ...[
            if (i == 0)
              const SizedBox(height: 10)
            else
              Divider(
                height: 28,
                color: AppTheme.textCream.withValues(alpha: 0.2),
              ),
            _OpenJobRow(item: shown[i], onOpen: onOpen),
          ],
          if (jobs.length > shown.length)
            Align(
              alignment: Alignment.center,
              child: TextButton(
                onPressed: onSeeAll,
                style: TextButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                ),
                child: const Text('Tüm açık işlerimi gör'),
              ),
            ),
        ],
      ),
    );
  }
}

class _OpenJobRow extends StatelessWidget {
  const _OpenJobRow({required this.item, required this.onOpen});

  final CustomerOpenJob item;
  final ValueChanged<JobCard> onOpen;

  @override
  Widget build(BuildContext context) {
    final job = item.job;
    final title = job.title.trim().isNotEmpty
        ? job.title.trim()
        : JobDisplayFormatter.formatServiceLine(job);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 15,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          item.statusLine,
          style: TextStyle(
            color: item.needsAction
                ? AppTheme.accentMustard
                : AppTheme.textCream.withValues(alpha: 0.78),
            fontSize: 14,
            fontWeight: item.needsAction ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
        const SizedBox(height: 10),
        SizedBox(
          width: double.infinity,
          child: item.needsAction
              ? FilledButton(
                  onPressed: () => onOpen(job),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: CleanzaColors.background,
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: Text(item.buttonLabel, textAlign: TextAlign.center),
                )
              : OutlinedButton(
                  onPressed: () => onOpen(job),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: Text(item.buttonLabel, textAlign: TextAlign.center),
                ),
        ),
      ],
    );
  }
}
