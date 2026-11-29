import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/jobs/job_display_formatter.dart';
import '../core/marketplace/provider_job_history_policy.dart';
import '../core/shell/workspace_destinations.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'provider_job_detail_screen.dart';

class ProviderJobHistoryScreen extends ConsumerWidget {
  const ProviderJobHistoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = FirebaseAuth.instance.currentUser?.uid ?? '';
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'İş Geçmişim',
      ),
      body: uid.isEmpty
          ? const _HistoryMessage(
              icon: Icons.lock_outline,
              title: 'Giriş yapmalısınız',
              message:
                  'İş geçmişinizi görmek için usta hesabınıza giriş yapın.',
            )
          : ref
                .watch(providerJobsProvider(uid))
                .when(
                  data: (jobs) {
                    final completed = ProviderJobHistoryPolicy.completedOnly(
                      jobs,
                    );
                    if (completed.isEmpty) {
                      return const _HistoryMessage(
                        icon: Icons.history_rounded,
                        title: 'Henüz tamamlanan iş yok',
                        message:
                            'Tamamladığınız işler, iş kanıtları ve müşteri puanları burada görünecek.',
                      );
                    }
                    return ListView.separated(
                      padding: EdgeInsets.all(16.w),
                      itemCount: completed.length,
                      separatorBuilder: (_, __) => SizedBox(height: 12.h),
                      itemBuilder: (context, index) =>
                          _CompletedJobCard(job: completed[index]),
                    );
                  },
                  loading: () =>
                      const Center(child: CircularProgressIndicator()),
                  error: (_, __) => const _HistoryMessage(
                    icon: Icons.error_outline,
                    title: 'İş geçmişi yüklenemedi',
                    message: 'Lütfen bağlantınızı kontrol edip tekrar deneyin.',
                  ),
                ),
    );
  }
}

class _CompletedJobCard extends StatelessWidget {
  const _CompletedJobCard({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    final completedAt = job.completedDate ?? job.updatedAt ?? job.createdAt;
    final date =
        '${completedAt.day.toString().padLeft(2, '0')}.${completedAt.month.toString().padLeft(2, '0')}.${completedAt.year}';
    return InkWell(
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => ProviderJobDetailScreen(jobId: job.id),
        ),
      ),
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.check_circle, color: AppTheme.accentMustard),
                SizedBox(width: 10.w),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        job.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w700,
                          fontSize: 15.sp,
                        ),
                      ),
                      Text(
                        JobDisplayFormatter.formatServiceLine(job),
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.72),
                          fontSize: 12.sp,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(
                  Icons.chevron_right,
                  color: AppTheme.textCream.withValues(alpha: 0.6),
                ),
              ],
            ),
            SizedBox(height: 12.h),
            Wrap(
              spacing: 8.w,
              runSpacing: 8.h,
              children: [
                _HistoryTag(icon: Icons.event_outlined, label: date),
                _HistoryTag(
                  icon: Icons.photo_library_outlined,
                  label: job.resolvedMediaCount > 0
                      ? '${job.resolvedMediaCount} iş görseli'
                      : 'İş kanıtlarını gör',
                ),
                if (job.rating != null)
                  _HistoryTag(
                    icon: Icons.star_rounded,
                    label: '${job.rating!.toStringAsFixed(1)} puan',
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _HistoryTag extends StatelessWidget {
  const _HistoryTag({required this.icon, required this.label});
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 6.h),
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive.withValues(alpha: 0.65),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: AppTheme.accentMustard),
          SizedBox(width: 5.w),
          Text(
            label,
            style: TextStyle(color: AppTheme.textCream, fontSize: 11.sp),
          ),
        ],
      ),
    );
  }
}

class _HistoryMessage extends StatelessWidget {
  const _HistoryMessage({
    required this.icon,
    required this.title,
    required this.message,
  });
  final IconData icon;
  final String title;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(28.w),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 58, color: AppTheme.accentMustard),
            SizedBox(height: 16.h),
            Text(
              title,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 18.sp,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                height: 1.4,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
