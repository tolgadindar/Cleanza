import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/marketplace/customer_job_matcher.dart';
import '../core/marketplace/emergency_job_ux.dart';
import '../core/payment/mock_payment_policy.dart';
import 'emergency_job_waiting_screen.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../widgets/customer/customer_job_listing_card.dart';
import 'job_detail_screen.dart';
import 'job_tracking_screen.dart';
import 'payment_pending_screen.dart';

class MyJobsScreen extends ConsumerStatefulWidget {
  const MyJobsScreen({super.key});

  @override
  ConsumerState<MyJobsScreen> createState() => _MyJobsScreenState();
}

class _MyJobsScreenState extends ConsumerState<MyJobsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'İşlerim',
        bottom: TabBar(
          controller: _tabController,
          labelColor: AppTheme.accentMustard,
          unselectedLabelColor: AppTheme.textCream.withValues(alpha: 0.65),
          indicatorColor: AppTheme.accentMustard,
          indicatorWeight: 3,
          tabs: const [
            Tab(text: 'Aktif İşler'),
            Tab(text: 'Geçmiş'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [_JobsTab(expired: false), _JobsTab(expired: true)],
      ),
    );
  }
}

class _JobsTab extends ConsumerWidget {
  const _JobsTab({required this.expired});

  final bool expired;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final authUser = ref.watch(currentUserProvider).value;

    return currentUserAsync.when(
      data: (user) {
        if (user == null) {
          if (authUser != null) {
            return const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            );
          }
          return Center(
            child: Text(
              'Giriş yapmalısınız',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
              ),
            ),
          );
        }

        final jobsAsync = ref.watch(customerJobsProvider(user.uid));
        return jobsAsync.when(
          data: (jobs) {
            final filtered = expired
                ? CustomerJobMatcher.filterExpiredJobs(jobs)
                : CustomerJobMatcher.filterActiveJobs(jobs);

            if (filtered.isEmpty) {
              return _EmptyJobsState(expired: expired);
            }

            return ListView.separated(
              padding: EdgeInsets.all(16.w),
              itemCount: filtered.length,
              separatorBuilder: (_, __) => SizedBox(height: 12.h),
              itemBuilder: (context, index) {
                final job = filtered[index];
                return CustomerJobListingCard(
                  job: job,
                  onOpenDetail: () {
                    final Widget destination;
                    if (MockPaymentPolicy.isAwaitingPayment(job)) {
                      destination = PaymentPendingScreen(jobId: job.id);
                    } else if (EmergencyJobUx.isActiveEmergencyJob(job)) {
                      destination = EmergencyJobWaitingScreen(jobId: job.id);
                    } else {
                      destination = JobDetailScreen(jobId: job.id);
                    }
                    Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => destination),
                    );
                  },
                  onTrack: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => JobTrackingScreen(jobId: job.id),
                      ),
                    );
                  },
                );
              },
            );
          },
          loading: () => const Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          ),
          error: (err, _) => Center(
            child: Padding(
              padding: EdgeInsets.all(24.w),
              child: Text(
                'İşler yüklenemedi: $err',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.8),
                ),
              ),
            ),
          ),
        );
      },
      loading: () => const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (err, _) => Center(
        child: Text(
          'Hata: $err',
          style: const TextStyle(color: AppTheme.textCream),
        ),
      ),
    );
  }
}

class _EmptyJobsState extends StatelessWidget {
  const _EmptyJobsState({required this.expired});

  final bool expired;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              expired ? Icons.history : Icons.work_outline,
              size: 56,
              color: AppTheme.accentMustard.withValues(alpha: 0.8),
            ),
            const SizedBox(height: 16),
            Text(
              expired
                  ? 'Geçmiş iş bulunmuyor'
                  : 'Son 7 günde aktif iş bulunmuyor',
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: AppTheme.textCream,
                fontSize: 16,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              expired
                  ? 'Tamamlanan, iptal edilen ve süresi dolmuş işler burada listelenir.'
                  : 'Yeni işleriniz burada görünür.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 13,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
