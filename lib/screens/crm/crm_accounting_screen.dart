import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_accounting_data.dart';
import '../../core/crm/crm_job_timeline.dart';
import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import 'crm_dashboard_data.dart';
import 'crm_job_detail_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmAccountingScreen extends ConsumerStatefulWidget {
  const CrmAccountingScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<CrmAccountingScreen> createState() => _CrmAccountingScreenState();
}

class _CrmAccountingScreenState extends ConsumerState<CrmAccountingScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabs;
  CrmAccountingFilters _filters = const CrmAccountingFilters();

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 9, vsync: this);
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewAccounting(widget.staff)) {
      return const Center(
        child: CrmEmptyState(
          message: 'Bu işlem için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }

    final jobsAsync = ref.watch(adminLiveJobsProvider);
    final offersAsync = ref.watch(adminLiveOffersProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildFilters(),
        Material(
          color: AppTheme.surfaceOlive,
          child: TabBar(
            controller: _tabs,
            isScrollable: true,
            indicatorColor: AppTheme.accentMustard,
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: AppTheme.secondaryGrey,
            tabs: const [
              Tab(text: 'Özet'),
              Tab(text: 'Tahsilatlar'),
              Tab(text: 'Komisyonlar'),
              Tab(text: 'KDV'),
              Tab(text: 'İyzico'),
              Tab(text: 'Hakedişler'),
              Tab(text: 'Tamamlanan'),
              Tab(text: 'Test'),
              Tab(text: 'Dışa Aktarım'),
            ],
          ),
        ),
        Expanded(
          child: jobsAsync.when(
            loading: () => const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
            error: (e, _) => Center(
              child: CrmQueryErrorCard(
                queryName: 'Muhasebe',
                error: e,
                onRetry: () => ref.invalidate(adminLiveJobsProvider),
              ),
            ),
            data: (jobs) => offersAsync.when(
              loading: () => const Center(
                child: CircularProgressIndicator(color: AppTheme.accentMustard),
              ),
              error: (e, _) => Center(
                child: CrmQueryErrorCard(
                  queryName: 'Teklifler',
                  error: e,
                  onRetry: () => ref.invalidate(adminLiveOffersProvider),
                ),
              ),
              data: (offers) {
                final report = buildAccountingReport(
                  jobs: jobs,
                  offers: offers,
                  filters: _filters,
                );
                return TabBarView(
                  controller: _tabs,
                  children: [
                    _summaryTab(report),
                    _metricTab('Tahsilatlar', report.totalCustomerCollection),
                    _metricTab('Cleanza net komisyon', report.totalPlatformFeeNet),
                    _metricTab('Komisyon KDV', report.totalPlatformFeeVat),
                    _metricTab('İyzico kesintisi', report.totalIyzicoFee),
                    _payoutTab(report),
                    _completedTable(report.completedRows, includeTest: false),
                    _completedTable(report.testRows, includeTest: true),
                    _exportTab(report),
                  ],
                );
              },
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildFilters() {
    return Container(
      padding: const EdgeInsets.all(12),
      color: AppTheme.surfaceOlive.withValues(alpha: 0.5),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          for (final preset in CrmAccountingDatePreset.values)
            FilterChip(
              label: Text(preset.label, style: const TextStyle(fontSize: 11)),
              selected: _filters.datePreset == preset,
              onSelected: (_) => setState(
                () => _filters = _filters.copyWith(datePreset: preset),
              ),
              selectedColor: AppTheme.accentMustard.withValues(alpha: 0.35),
            ),
          FilterChip(
            label: const Text('Test verilerini dahil et', style: TextStyle(fontSize: 11)),
            selected: _filters.showTestData,
            onSelected: (v) => setState(() => _filters = _filters.copyWith(showTestData: v)),
            selectedColor: Colors.orange.withValues(alpha: 0.35),
          ),
        ],
      ),
    );
  }

  Widget _summaryTab(CrmAccountingReport report) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _kpiGrid(report),
        const SizedBox(height: 16),
        Text(
          'Tamamlanan iş: ${report.completedCount} • İptal/sorun riski: ${report.cancelRiskCount}',
          style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
      ],
    );
  }

  Widget _kpiGrid(CrmAccountingReport report) {
    final items = [
      ('Toplam müşteri tahsilatı', report.totalCustomerCollection),
      ('Cleanza net komisyon', report.totalPlatformFeeNet),
      ('Komisyon KDV', report.totalPlatformFeeVat),
      ('İyzico kesintisi', report.totalIyzicoFee),
      ('Usta hakedişi', report.totalProviderPayout),
      ('Tahmini net gelir', report.estimatedNetRevenue),
      ('Bekleyen tahsilat', report.pendingCollection),
      ('Bekleyen usta ödemesi', report.pendingProviderPayout),
    ];
    return Wrap(
      spacing: 10,
      runSpacing: 10,
      children: [
        for (final (label, value) in items)
          SizedBox(
            width: 180,
            child: CrmKpiCard(
              label: label,
              value: formatMoneyTry(value),
              icon: Icons.payments_outlined,
            ),
          ),
      ],
    );
  }

  Widget _metricTab(String title, double amount) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(title, style: const TextStyle(color: AppTheme.textCream, fontSize: 16)),
          const SizedBox(height: 8),
          Text(
            formatMoneyTry(amount),
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontSize: 28,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  Widget _payoutTab(CrmAccountingReport report) {
    if (report.payoutPendingRows.isEmpty) {
      return const CrmEmptyState(message: 'Henüz kayıt yok.');
    }
    return _completedTable(report.payoutPendingRows, includeTest: false);
  }

  Widget _completedTable(List<CrmCompletedJobRow> rows, {required bool includeTest}) {
    if (rows.isEmpty) {
      return const CrmEmptyState(message: 'Henüz kayıt yok.');
    }
    return ListView.separated(
      padding: const EdgeInsets.all(12),
      itemCount: rows.length,
      separatorBuilder: (_, __) => const Divider(height: 1, color: AppTheme.secondaryGrey),
      itemBuilder: (context, i) {
        final row = rows[i];
        final job = row.job;
        final snap = row.snapshot;
        return ListTile(
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => CrmJobDetailScreen(jobId: job.id),
            ),
          ),
          title: Text(
            '${shortJobId(job.id)} • ${job.category}',
            style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
          ),
          subtitle: Text(
            '${formatDateTime(row.completedAt)} • ${row.customerName} / ${row.providerName}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          trailing: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                formatMoneyTry(snap.customerTotal),
                style: const TextStyle(color: AppTheme.accentMustard, fontSize: 12),
              ),
              if (row.isTest || includeTest)
                const CrmStatusChip(label: 'Test Ödemesi', color: Colors.orange),
            ],
          ),
        );
      },
    );
  }

  Widget _exportTab(CrmAccountingReport report) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text(
          'Filtrelere uygun CSV dışa aktarımı panoya kopyalanır.',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
        const SizedBox(height: 16),
        _exportButton('CSV dışa aktar', () => _exportCsv(report.completedRows)),
        _exportButton('Muhasebe özeti dışa aktar', () {
          final summary = [
            'Metrik,Değer',
            'Toplam müşteri tahsilatı,${report.totalCustomerCollection}',
            'Cleanza net komisyon,${report.totalPlatformFeeNet}',
            'Komisyon KDV,${report.totalPlatformFeeVat}',
            'İyzico kesintisi,${report.totalIyzicoFee}',
            'Usta hakedişi,${report.totalProviderPayout}',
            'Tahmini net gelir,${report.estimatedNetRevenue}',
          ].join('\n');
          CrmCsvExport.copyToClipboard(summary);
        }),
        _exportButton('Tamamlanan işler dışa aktar', () => _exportCsv(report.completedRows)),
        _exportButton('Usta hakedişleri dışa aktar', () => _exportCsv(report.payoutPendingRows)),
      ],
    );
  }

  Widget _exportButton(String label, VoidCallback onTap) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: OutlinedButton.icon(
        onPressed: onTap,
        icon: const Icon(Icons.download_outlined),
        label: Text(label),
        style: OutlinedButton.styleFrom(foregroundColor: AppTheme.accentMustard),
      ),
    );
  }

  void _exportCsv(List<CrmCompletedJobRow> rows) {
    final data = rows
        .map(
          (r) => {
            'Tamamlanma': formatDateTime(r.completedAt),
            'İş ID': r.job.id,
            'Müşteri': r.customerName,
            'Usta': r.providerName,
            'Kategori': r.job.category,
            'İl': r.job.city ?? '',
            'İlçe': r.job.district ?? '',
            'Usta Tutarı': r.snapshot.providerAmount.toStringAsFixed(2),
            'Müşteri Toplam': r.snapshot.customerTotal.toStringAsFixed(2),
            'Cleanza Net Komisyon': r.snapshot.platformFeeNet.toStringAsFixed(2),
            'Komisyon KDV': r.snapshot.platformFeeVat.toStringAsFixed(2),
            'İyzico Kesintisi': r.snapshot.iyzicoFeeGross.toStringAsFixed(2),
            'Usta Hakedişi': r.snapshot.providerPayoutAmount.toStringAsFixed(2),
            'Ödeme Durumu': r.job.paymentStatus.name,
            'Hakediş Durumu': r.job.payoutStatus ?? '',
            'Test Verisi': r.isTest ? 'Evet' : 'Hayır',
          },
        )
        .toList();
    final csv = CrmCsvExport.buildCompletedJobsCsv(data);
    CrmCsvExport.copyToClipboard(csv);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('CSV panoya kopyalandı.')),
    );
  }
}
