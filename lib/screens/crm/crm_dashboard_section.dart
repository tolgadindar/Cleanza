import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/job_status_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../admin_provider_review_screen.dart';
import 'crm_dashboard_data.dart';
import 'crm_job_detail_screen.dart';
import 'crm_section.dart';
import '../../widgets/design_system/cleanza_states.dart';
import 'widgets/crm_dashboard_widgets.dart';

typedef CrmJobsNavigate = void Function(CrmJobsTabPreset tab);

/// Dashboard overview — KPI cards + urgent queues (not full job lists).
class CrmDashboardSection extends ConsumerStatefulWidget {
  const CrmDashboardSection({
    super.key,
    required this.staff,
    required this.onNavigateToJobs,
    required this.onNavigateToProviders,
  });

  final StaffModel staff;
  final CrmJobsNavigate onNavigateToJobs;
  final VoidCallback onNavigateToProviders;

  @override
  ConsumerState<CrmDashboardSection> createState() =>
      _CrmDashboardSectionState();
}

class _CrmDashboardSectionState extends ConsumerState<CrmDashboardSection> {
  void _refresh() {
    ref.invalidate(pendingProviderApplicationsProvider);
    ref.invalidate(adminLiveJobsProvider);
    ref.invalidate(adminLiveOffersProvider);
    ref.invalidate(adminLiveUrgentJobsProvider);
    ref.invalidate(adminLiveProvidersProvider);
  }

  @override
  Widget build(BuildContext context) {
    final pendingAsync = ref.watch(pendingProviderApplicationsProvider);
    final jobsAsync = ref.watch(adminLiveJobsProvider);
    final offersAsync = ref.watch(adminLiveOffersProvider);
    final urgentAsync = ref.watch(adminLiveUrgentJobsProvider);
    final providersAsync = ref.watch(adminLiveProvidersProvider);

    if (pendingAsync.isLoading &&
        jobsAsync.isLoading &&
        offersAsync.isLoading) {
      return const CleanzaLoadingState(message: 'Kontrol paneli yükleniyor…');
    }

    final allJobs = jobsAsync.valueOrNull ?? const <JobCard>[];
    final offers = offersAsync.valueOrNull ?? const <Map<String, dynamic>>[];
    final pending = pendingAsync.valueOrNull ?? const <UserModel>[];
    final urgent = urgentAsync.valueOrNull ?? const <JobCard>[];
    final activeProviders = providersAsync.valueOrNull ?? const <UserModel>[];

    const filters = CrmDashboardFilters(showTestData: false);
    final jobs = filterJobs(allJobs, filters);
    final accounting = computeAccountingSnapshot(
      jobs: allJobs,
      offers: offers,
      includeTestData: false,
    );

    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () async => _refresh(),
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (jobsAsync.hasError)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: CrmQueryErrorCard(
                  queryName: 'İşler',
                  error: jobsAsync.error!,
                  onRetry: _refresh,
                ),
              ),
            _buildKpiGrid(
              jobs: jobs,
              allJobs: allJobs,
              pendingCount: pending.length,
              activeProvidersCount: activeProviders.length,
              accounting: accounting,
              jobsLoading: jobsAsync.isLoading,
            ),
            const SizedBox(height: 20),
            _buildAgentQueue(
              pending: pending,
              urgent: urgent,
              jobs: allJobs,
              offers: offers,
              pendingError: pendingAsync.hasError ? pendingAsync.error : null,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildKpiGrid({
    required List<JobCard> jobs,
    required List<JobCard> allJobs,
    required int pendingCount,
    required int activeProvidersCount,
    required CrmAccountingSnapshot accounting,
    required bool jobsLoading,
  }) {
    String v(int? n) => jobsLoading && n == null ? '…' : '${n ?? 0}';
    String money(double n) => formatMoneyTry(n);

    final cards = <Widget>[
      CrmKpiCard(
        label: 'Bugünkü yeni işler',
        value: v(countNewJobsToday(jobs)),
        icon: Icons.fiber_new_outlined,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.newOpen),
      ),
      CrmKpiCard(
        label: 'Açık işler',
        value: v(adminOpenJobs(jobs).length),
        icon: Icons.work_outline,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.newOpen),
      ),
      CrmKpiCard(
        label: 'Teklif bekleyen işler',
        value: v(jobsWaitingForOffer(adminOpenJobs(jobs)).length),
        icon: Icons.hourglass_top_outlined,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.waitingOffer),
      ),
      CrmKpiCard(
        label: 'Teklif almış işler',
        value: v(jobsWithOffersReceived(jobs).length),
        icon: Icons.local_offer_outlined,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.hasOffers),
      ),
      CrmKpiCard(
        label: 'Ödeme bekleyen işler',
        value: v(countPaymentPending(jobs)),
        icon: Icons.payments_outlined,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.paymentPending),
      ),
      CrmKpiCard(
        label: 'Aktif devam eden işler',
        value: v(countActiveWorkflowJobs(jobs)),
        icon: Icons.sync_alt_outlined,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.active),
      ),
      CrmKpiCard(
        label: 'OTP bekleyen işler',
        value: v(countOtpPending(jobs)),
        icon: Icons.pin_outlined,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.otpPending),
      ),
      CrmKpiCard(
        label: 'Tamamlanan işler',
        value: v(countCompletedJobs(jobs)),
        icon: Icons.check_circle_outline,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.completed),
      ),
      CrmKpiCard(
        label: 'Sorunlu / itirazlı işler',
        value: v(countProblematicJobs(allJobs)),
        icon: Icons.report_problem_outlined,
        accentColor: Colors.red.shade300,
        onTap: () => widget.onNavigateToJobs(CrmJobsTabPreset.cancelledProblem),
      ),
      CrmKpiCard(
        label: 'Bekleyen usta başvuruları',
        value: '$pendingCount',
        icon: Icons.fact_check_outlined,
        onTap: widget.onNavigateToProviders,
      ),
      CrmKpiCard(
        label: 'Aktif ustalar',
        value: '$activeProvidersCount',
        icon: Icons.groups_outlined,
        onTap: widget.onNavigateToProviders,
      ),
      CrmKpiCard(
        label: 'Bugünkü tahsilat',
        value: money(accounting.todayCustomerTotal),
        icon: Icons.account_balance_wallet_outlined,
      ),
      CrmKpiCard(
        label: 'Bugünkü Cleanza komisyonu',
        value: money(accounting.todayPlatformFeeNet),
        icon: Icons.trending_up,
      ),
      CrmKpiCard(
        label: 'Bekleyen usta hakedişi',
        value: money(accounting.todayProviderPayoutPending),
        icon: Icons.savings_outlined,
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final cols = constraints.maxWidth >= 1100
            ? 4
            : constraints.maxWidth >= 760
            ? 3
            : 2;
        return GridView.count(
          crossAxisCount: cols,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: constraints.maxWidth >= 1100 ? 2.4 : 2.0,
          children: cards,
        );
      },
    );
  }

  Widget _buildAgentQueue({
    required List<UserModel> pending,
    required List<JobCard> urgent,
    required List<JobCard> jobs,
    required List<Map<String, dynamic>> offers,
    Object? pendingError,
  }) {
    final jobsById = {for (final j in jobs) j.id: j};
    final tasks = buildAgentTasks(
      pendingProviders: pending,
      urgentJobs: urgent,
      jobsWithoutOffer: jobsWaitingForOffer(adminOpenJobs(jobs)),
      discoveryJobs: discoveryRequiredJobs(jobs),
      problematicJobs: jobs.where((j) {
        final s = JobStatusMapper.normalize(j.firestoreStatus);
        return s == JobStatusValue.disputed || j.riskTags.isNotEmpty;
      }).toList(),
      recentOffers: offers,
      jobsById: jobsById,
    );

    return CrmSectionCard(
      title: 'Görev Kuyruğu',
      subtitle: 'Acil takip gereken işler',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (pendingError != null)
            CrmQueryErrorCard(
              queryName: 'Başvurular',
              error: pendingError,
              onRetry: _refresh,
            )
          else if (tasks.isEmpty)
            const CrmEmptyState(message: 'Henüz kayıt yok.')
          else
            ...tasks.map((task) => _taskTile(task)),
        ],
      ),
    );
  }

  Widget _taskTile(CrmAgentTask task) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(
        task.title,
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
          fontSize: 13,
        ),
      ),
      subtitle: Text(
        task.subtitle,
        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
      ),
      trailing: CrmStatusChip(label: task.priority),
      onTap: () {
        if (task.kind == 'provider_review') {
          Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => const AdminProviderReviewScreen(),
            ),
          );
          return;
        }
        final id = task.relatedId;
        if (id == null || id.isEmpty) return;
        // Every other task kind (urgent_job, discovery_required,
        // problematic_job, offer_submitted, job_offer — see buildAgentTasks
        // in crm_dashboard_data.dart) carries a job id as relatedId and
        // belongs on the job detail screen. This used to only match
        // 'offer_submitted' or a kind literally starting with 'job', which
        // silently no-op'd on tap for urgent_job/discovery_required/
        // problematic_job — three of the six task kinds this queue can show.
        Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => CrmJobDetailScreen(jobId: id)),
        );
      },
    );
  }
}
