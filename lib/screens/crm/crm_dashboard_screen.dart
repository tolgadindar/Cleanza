import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_session_service.dart';
import '../../core/routing/app_routes.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../admin_provider_review_screen.dart';
import '../job_detail_screen.dart';
import 'crm_access_gate.dart';
import 'crm_dashboard_data.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmDashboardScreen extends ConsumerWidget {
  const CrmDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return CrmAccessGate(
      builder: (context, staff) => _CrmDashboardBody(staff: staff),
    );
  }
}

class _CrmDashboardBody extends ConsumerStatefulWidget {
  const _CrmDashboardBody({required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<_CrmDashboardBody> createState() => _CrmDashboardBodyState();
}

class _CrmDashboardBodyState extends ConsumerState<_CrmDashboardBody> {
  CrmDashboardFilters _filters = const CrmDashboardFilters();
  final _searchController = TextEditingController();

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _refreshDashboard() {
    ref.invalidate(pendingProviderApplicationsProvider);
    ref.invalidate(pendingJobsProvider);
    ref.invalidate(urgentJobsProvider);
    ref.invalidate(allProvidersProvider);
  }

  void _clearFilters() {
    setState(() {
      _filters = const CrmDashboardFilters();
      _searchController.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final pendingAsync = ref.watch(pendingProviderApplicationsProvider);
    final jobsAsync = ref.watch(pendingJobsProvider);
    final urgentAsync = ref.watch(urgentJobsProvider);
    final activeProvidersAsync = ref.watch(allProvidersProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: pendingAsync.when(
          loading: () => const Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          ),
          error: (error, _) => _buildScrollable(
            context,
            pendingProviders: const [],
            openJobs: const [],
            urgentJobs: const [],
            activeProviders: const [],
            pendingError: error,
            jobsError: null,
            urgentError: null,
            providersError: null,
          ),
          data: (pendingProviders) => jobsAsync.when(
            loading: () => const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
            error: (error, _) => _buildScrollable(
              context,
              pendingProviders: pendingProviders,
              openJobs: const [],
              urgentJobs: const [],
              activeProviders: const [],
              pendingError: null,
              jobsError: error,
              urgentError: null,
              providersError: null,
            ),
            data: (openJobs) => urgentAsync.when(
              loading: () => const Center(
                child: CircularProgressIndicator(color: AppTheme.accentMustard),
              ),
              error: (error, _) => _buildScrollable(
                context,
                pendingProviders: pendingProviders,
                openJobs: openJobs,
                urgentJobs: const [],
                activeProviders: const [],
                pendingError: null,
                jobsError: null,
                urgentError: error,
                providersError: null,
              ),
              data: (urgentJobs) => activeProvidersAsync.when(
                loading: () => const Center(
                  child: CircularProgressIndicator(color: AppTheme.accentMustard),
                ),
                error: (error, _) => _buildScrollable(
                  context,
                  pendingProviders: pendingProviders,
                  openJobs: openJobs,
                  urgentJobs: urgentJobs,
                  activeProviders: const [],
                  pendingError: null,
                  jobsError: null,
                  urgentError: null,
                  providersError: error,
                ),
                data: (activeProviders) => _buildScrollable(
                  context,
                  pendingProviders: pendingProviders,
                  openJobs: openJobs,
                  urgentJobs: urgentJobs,
                  activeProviders: activeProviders,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildScrollable(
    BuildContext context, {
    required List<UserModel> pendingProviders,
    required List<JobCard> openJobs,
    required List<JobCard> urgentJobs,
    required List<UserModel> activeProviders,
    Object? pendingError,
    Object? jobsError,
    Object? urgentError,
    Object? providersError,
  }) {
    final allProvidersForFilters = [...pendingProviders, ...activeProviders];
    final filteredProviders = filterProviders(pendingProviders, _filters);
    final filteredJobs = filterJobs(openJobs, _filters);
    final waitingOfferJobs = jobsWaitingForOffer(filteredJobs);
    final agentTasks = buildAgentTasks(
      pendingProviders: filteredProviders,
      urgentJobs: filterJobs(urgentJobs, _filters),
      jobsWithoutOffer: waitingOfferJobs,
    );
    final providerSummary = summarizeProviderStatuses(
      pendingProviders: pendingProviders,
      activeProviders: activeProviders,
      allLoadedProviders: allProvidersForFilters,
    );
    final citySummary = summarizeJobsByDistrict(filteredJobs);
    final categorySummary = summarizeJobsByCategory(filteredJobs);
    final cities = collectCities(jobs: openJobs, providers: allProvidersForFilters);
    final districts = collectDistricts(
      jobs: openJobs,
      providers: allProvidersForFilters,
      cityFilter: _filters.city,
    );
    final categories = collectCategories(jobs: openJobs, providers: allProvidersForFilters);

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 980;

        return RefreshIndicator(
          color: AppTheme.accentMustard,
          onRefresh: () async => _refreshDashboard(),
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _buildHeader(),
                const SizedBox(height: 16),
                _buildFilters(
                  cities: cities,
                  districts: districts,
                  categories: categories,
                ),
                const SizedBox(height: 16),
                _buildKpiRow(
                  pendingCount: filteredProviders.length,
                  openJobsCount: filteredJobs.length,
                  waitingOfferCount: waitingOfferJobs.length,
                  activeProvidersCount: activeProviders.length,
                  urgentTodayCount: countUrgentToday(filterJobs(urgentJobs, _filters)),
                ),
                const SizedBox(height: 20),
                if (isWide)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(child: _buildLeftColumn(
                        pendingError: pendingError,
                        jobsError: jobsError,
                        filteredProviders: filteredProviders,
                        filteredJobs: filteredJobs,
                        waitingOfferJobs: waitingOfferJobs,
                      )),
                      const SizedBox(width: 16),
                      Expanded(child: _buildRightColumn(
                        agentTasks: agentTasks,
                        providerSummary: providerSummary,
                        providersError: providersError,
                      )),
                    ],
                  )
                else ...[
                  _buildLeftColumn(
                    pendingError: pendingError,
                    jobsError: jobsError,
                    filteredProviders: filteredProviders,
                    filteredJobs: filteredJobs,
                    waitingOfferJobs: waitingOfferJobs,
                  ),
                  const SizedBox(height: 16),
                  _buildRightColumn(
                    agentTasks: agentTasks,
                    providerSummary: providerSummary,
                    providersError: providersError,
                  ),
                ],
                const SizedBox(height: 16),
                _buildLowerSummaries(citySummary, categorySummary, jobsError),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildHeader() {
    final authEmail = FirebaseAuth.instance.currentUser?.email ?? widget.staff.email;
    final displayName = widget.staff.displayName ?? authEmail;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Cleanza CRM',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 22,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  displayName,
                  style: const TextStyle(color: AppTheme.textCream, fontSize: 14),
                ),
                Text(
                  authEmail,
                  style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                ),
              ],
            ),
          ),
          crmRoleBadge(widget.staff.role),
          const SizedBox(width: 10),
          IconButton(
            tooltip: 'Yenile',
            onPressed: _refreshDashboard,
            icon: const Icon(Icons.refresh, color: AppTheme.accentMustard),
          ),
          IconButton(
            tooltip: 'Çıkış Yap',
            onPressed: () => AuthSessionService.confirmSignOut(
              context: context,
              ref: ref,
            ),
            icon: const Icon(Icons.logout, color: AppTheme.textCream),
          ),
        ],
      ),
    );
  }

  Widget _buildFilters({
    required List<String> cities,
    required List<String> districts,
    required List<String> categories,
  }) {
    return CrmSectionCard(
      title: 'Filtreler',
      subtitle: 'Operasyon panelini daraltın',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _searchController,
            style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
            decoration: InputDecoration(
              hintText: 'Müşteri / usta adı, telefon, e-posta ara',
              hintStyle: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
              prefixIcon: const Icon(Icons.search, color: AppTheme.secondaryGrey, size: 18),
              filled: true,
              fillColor: AppTheme.backgroundOlive,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
              ),
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            ),
            onChanged: (value) => setState(() => _filters = _filters.copyWith(search: value)),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              _filterDropdown(
                label: 'Şehir',
                value: _filters.city,
                items: cities,
                onChanged: (value) => setState(
                  () => _filters = _filters.copyWith(city: value ?? '', district: ''),
                ),
              ),
              _filterDropdown(
                label: 'İlçe',
                value: _filters.district,
                items: districts,
                onChanged: (value) => setState(
                  () => _filters = _filters.copyWith(district: value ?? ''),
                ),
              ),
              _filterDropdown(
                label: 'Kategori',
                value: _filters.category,
                items: categories,
                onChanged: (value) => setState(
                  () => _filters = _filters.copyWith(category: value ?? ''),
                ),
              ),
              _filterDropdown(
                label: 'Durum',
                value: _filters.status,
                items: const ['pending', 'active', 'inProgress', 'completed', 'cancelled'],
                onChanged: (value) => setState(
                  () => _filters = _filters.copyWith(status: value ?? ''),
                ),
              ),
              if (_filters.hasActiveFilters)
                TextButton.icon(
                  onPressed: _clearFilters,
                  icon: const Icon(Icons.clear, size: 16, color: AppTheme.accentMustard),
                  label: const Text('Filtreleri temizle', style: TextStyle(fontSize: 12)),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _filterDropdown({
    required String label,
    required String value,
    required List<String> items,
    required ValueChanged<String?> onChanged,
  }) {
    return SizedBox(
      width: 170,
      child: DropdownButtonFormField<String>(
        value: value.isEmpty ? null : value,
        dropdownColor: AppTheme.surfaceOlive,
        style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
        decoration: InputDecoration(
          labelText: label,
          labelStyle: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          filled: true,
          fillColor: AppTheme.backgroundOlive,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        ),
        items: [
          DropdownMenuItem<String>(
            value: null,
            child: Text('Tümü', style: TextStyle(color: AppTheme.secondaryGrey)),
          ),
          ...items.map(
            (item) => DropdownMenuItem<String>(value: item, child: Text(item)),
          ),
        ],
        onChanged: (value) => onChanged(value ?? ''),
      ),
    );
  }

  Widget _buildKpiRow({
    required int pendingCount,
    required int openJobsCount,
    required int waitingOfferCount,
    required int activeProvidersCount,
    required int urgentTodayCount,
  }) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 1100
            ? 5
            : constraints.maxWidth >= 760
                ? 3
                : 2;
        final cards = [
          CrmKpiCard(
            label: 'Bekleyen usta başvurusu',
            value: '$pendingCount',
            icon: Icons.fact_check_outlined,
          ),
          CrmKpiCard(
            label: 'Açık iş',
            value: '$openJobsCount',
            icon: Icons.work_outline,
          ),
          CrmKpiCard(
            label: 'Teklif bekleyen iş',
            value: '$waitingOfferCount',
            icon: Icons.hourglass_top_outlined,
          ),
          CrmKpiCard(
            label: 'Aktif usta',
            value: '$activeProvidersCount',
            icon: Icons.groups_outlined,
          ),
          CrmKpiCard(
            label: 'Bugünkü acil iş',
            value: '$urgentTodayCount',
            icon: Icons.warning_amber_outlined,
            accentColor: Colors.orange.shade300,
          ),
        ];

        return GridView.count(
          crossAxisCount: columns,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: constraints.maxWidth >= 1100 ? 2.4 : 2.1,
          children: cards,
        );
      },
    );
  }

  Widget _buildLeftColumn({
    required Object? pendingError,
    required Object? jobsError,
    required List<UserModel> filteredProviders,
    required List<JobCard> filteredJobs,
    required List<JobCard> waitingOfferJobs,
  }) {
    return Column(
      children: [
        _buildPendingApplicationsSection(pendingError, filteredProviders),
        const SizedBox(height: 16),
        _buildJobsSection(
          title: 'Yeni / Açık İşler',
          subtitle: 'jobs • status=pending',
          jobs: filteredJobs,
          error: jobsError,
          emptyMessage: 'Açık iş yok',
        ),
        const SizedBox(height: 16),
        _buildJobsSection(
          title: 'Teklif Bekleyen İşler',
          subtitle: 'providerId boş olan pending işler',
          jobs: waitingOfferJobs,
          error: jobsError,
          emptyMessage: 'Teklif bekleyen iş yok',
        ),
      ],
    );
  }

  Widget _buildRightColumn({
    required List<CrmAgentTask> agentTasks,
    required CrmProviderStatusSummary providerSummary,
    required Object? providersError,
  }) {
    return Column(
      children: [
        _buildAgentTaskQueue(agentTasks),
        const SizedBox(height: 16),
        _buildProviderStatusSummary(providerSummary, providersError),
      ],
    );
  }

  Widget _buildPendingApplicationsSection(Object? error, List<UserModel> providers) {
    return CrmSectionCard(
      title: 'Bekleyen Usta Başvuruları',
      subtitle: 'users • providerStatus=pending_review',
      trailing: TextButton(
        onPressed: () => _openProviderReview(context),
        child: const Text('Tümünü gör', style: TextStyle(fontSize: 12)),
      ),
      child: error != null
          ? CrmQueryErrorCard(
              queryName: 'users.where(providerStatus == pending_review)',
              error: error,
            )
          : providers.isEmpty
              ? const CrmEmptyState(message: 'Bekleyen usta başvurusu yok')
              : Column(
                  children: [
                    for (final provider in providers.take(6))
                      _ProviderApplicationRow(
                        provider: provider,
                        onReview: () => _openProviderReview(context),
                      ),
                  ],
                ),
    );
  }

  Widget _buildJobsSection({
    required String title,
    required String subtitle,
    required List<JobCard> jobs,
    required Object? error,
    required String emptyMessage,
  }) {
    return CrmSectionCard(
      title: title,
      subtitle: subtitle,
      child: error != null
          ? CrmQueryErrorCard(
              queryName: 'jobs.where(status == pending)',
              error: error,
            )
          : jobs.isEmpty
              ? CrmEmptyState(message: emptyMessage)
              : Column(
                  children: [
                    for (final job in jobs.take(6))
                      _JobListRow(
                        job: job,
                        onOpenDetail: () {
                          Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => JobDetailScreen(jobId: job.id),
                            ),
                          );
                        },
                      ),
                  ],
                ),
    );
  }

  Widget _buildAgentTaskQueue(List<CrmAgentTask> tasks) {
    return CrmSectionCard(
      title: 'Ajan Görev Kuyruğu',
      subtitle: 'Başvuru ve acil iş takibi',
      child: tasks.isEmpty
          ? const CrmEmptyState(
              message: 'Ajan görevi yok',
              icon: Icons.assignment_outlined,
            )
          : Column(
              children: [
                for (final task in tasks)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      task.kind == 'urgent_job'
                          ? Icons.priority_high
                          : task.kind == 'provider_review'
                              ? Icons.fact_check_outlined
                              : Icons.hourglass_top_outlined,
                      color: AppTheme.accentMustard,
                      size: 18,
                    ),
                    title: Text(
                      task.title,
                      style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
                    ),
                    subtitle: Text(
                      task.subtitle,
                      style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                    ),
                    trailing: CrmStatusChip(
                      label: task.priority,
                      color: task.priority == 'acil'
                          ? Colors.orange.shade300
                          : AppTheme.accentMustard,
                    ),
                    onTap: () {
                      if (task.kind == 'provider_review') {
                        _openProviderReview(context);
                      } else if (task.relatedId != null) {
                        Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) => JobDetailScreen(jobId: task.relatedId!),
                          ),
                        );
                      }
                    },
                  ),
              ],
            ),
    );
  }

  Widget _buildProviderStatusSummary(
    CrmProviderStatusSummary summary,
    Object? error,
  ) {
    return CrmSectionCard(
      title: 'Usta Durum Özeti',
      subtitle: 'users • providerStatus',
      child: error != null
          ? CrmQueryErrorCard(
              queryName: 'users.where(providerStatus == approved)',
              error: error,
            )
          : Column(
              children: [
                _summaryRow('İnceleme bekleyen', summary.pendingReview),
                _summaryRow('Aktif onaylı', summary.approved),
                _summaryRow('Red / askı', summary.rejectedOrSuspended),
              ],
            ),
    );
  }

  Widget _summaryRow(String label, int value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(
            child: Text(label, style: const TextStyle(color: AppTheme.textCream, fontSize: 13)),
          ),
          Text(
            '$value',
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLowerSummaries(
    Map<String, int> citySummary,
    Map<String, int> categorySummary,
    Object? jobsError,
  ) {
    final cityItems = citySummary.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final categoryItems = categorySummary.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 760;
        final cityCard = CrmSectionCard(
          title: 'İl / İlçe İş Özeti',
          subtitle: 'Filtrelenmiş açık işler',
          child: jobsError != null
              ? CrmQueryErrorCard(queryName: 'jobs (filtered open jobs)', error: jobsError)
              : CrmSummaryBar(items: cityItems),
        );
        final categoryCard = CrmSectionCard(
          title: 'Kategori Bazlı İş Özeti',
          subtitle: 'Filtrelenmiş açık işler',
          child: jobsError != null
              ? CrmQueryErrorCard(queryName: 'jobs (filtered open jobs)', error: jobsError)
              : CrmSummaryBar(items: categoryItems),
        );

        if (isWide) {
          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: cityCard),
              const SizedBox(width: 16),
              Expanded(child: categoryCard),
            ],
          );
        }
        return Column(
          children: [cityCard, const SizedBox(height: 16), categoryCard],
        );
      },
    );
  }

  void _openProviderReview(BuildContext context) {
    Navigator.push(
      context,
      MaterialPageRoute<void>(
        settings: const RouteSettings(name: AppRoutes.crmProviderReviewRoute),
        builder: (_) => const AdminProviderReviewScreen(),
      ),
    );
  }
}

class _ProviderApplicationRow extends StatelessWidget {
  const _ProviderApplicationRow({
    required this.provider,
    required this.onReview,
  });

  final UserModel provider;
  final VoidCallback onReview;

  @override
  Widget build(BuildContext context) {
    final districts = provider.serviceDistricts?.join(', ') ?? '—';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive.withValues(alpha: 0.45),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.2)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  provider.displayName ?? provider.email,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
              ),
              CrmStatusChip(
                label: provider.providerStatus ?? 'pending_review',
                color: Colors.orange.shade300,
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            '${provider.phoneNumber ?? '—'} • ${provider.email}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          Text(
            '${provider.primaryCategory ?? provider.profession ?? 'Kategori yok'} • ${provider.serviceCity ?? '—'} / $districts',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          Text(
            'Onay: ${provider.isProviderApproved == true ? 'evet' : 'hayır'} • Güncelleme: ${formatDateTime(provider.updatedAt ?? provider.createdAt)}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: OutlinedButton(
              onPressed: onReview,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.accentMustard,
                side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              ),
              child: const Text('İncele', style: TextStyle(fontSize: 12)),
            ),
          ),
        ],
      ),
    );
  }
}

class _JobListRow extends ConsumerWidget {
  const _JobListRow({
    required this.job,
    required this.onOpenDetail,
  });

  final JobCard job;
  final VoidCallback onOpenDetail;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final customerAsync = ref.watch(userByIdProvider(job.customerId));
    final offersAsync = ref.watch(jobOffersProvider(job.id));

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive.withValues(alpha: 0.45),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.2)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  job.title,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
              ),
              if (job.isUrgent)
                const CrmStatusChip(label: 'Acil', color: Colors.orange),
              const SizedBox(width: 6),
              CrmStatusChip(label: job.status.name),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            '${job.category} • ${job.city ?? '—'} / ${job.district ?? '—'}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if ((job.fullAddress ?? job.location).trim().isNotEmpty)
            Text(
              job.fullAddress ?? job.location,
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
          customerAsync.when(
            loading: () => const Text(
              'Müşteri yükleniyor...',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            error: (_, __) => Text(
              'Müşteri: users/${job.customerId}',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            data: (customer) => Text(
              'Müşteri: ${customer?.displayName ?? customer?.email ?? job.customerId} • ${job.customerPhone ?? customer?.phoneNumber ?? '—'}',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
          ),
          Text(
            'Oluşturma: ${formatDateTime(job.createdAt)}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          offersAsync.when(
            loading: () => const SizedBox.shrink(),
            error: (_, __) => const Text(
              'Teklif: offers sorgusu başarısız',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
            data: (offers) => Text(
              'Teklif sayısı: ${offers.length}',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
          ),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: OutlinedButton(
              onPressed: onOpenDetail,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.accentMustard,
                side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              ),
              child: const Text('Detay', style: TextStyle(fontSize: 12)),
            ),
          ),
        ],
      ),
    );
  }
}
