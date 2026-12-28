import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/job_status_mapper.dart';
import '../../core/pricing/cleanza_pricing.dart';
import '../../core/pricing/tl_amount.dart';
import '../../core/theme/app_theme.dart';
import '../../core/users/public_display_name.dart';
import '../../core/time/turkish_relative_time.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import 'crm_dashboard_data.dart';
import 'crm_job_detail_screen.dart';
import 'crm_section.dart';
import '../../features/cleanza_quotes/cleanza_quote.dart';
import '../../features/cleanza_quotes/crm_cleanza_quotes_dialog.dart';
import 'widgets/crm_cleanza_invite.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmJobsScreen extends ConsumerStatefulWidget {
  const CrmJobsScreen({super.key, this.initialTab = CrmJobsTabPreset.all});

  final CrmJobsTabPreset initialTab;

  @override
  ConsumerState<CrmJobsScreen> createState() => _CrmJobsScreenState();
}

class _CrmJobsScreenState extends ConsumerState<CrmJobsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  CrmDashboardFilters _filters = const CrmDashboardFilters();
  final _searchController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: CrmJobsTabPreset.values.length,
      vsync: this,
      initialIndex: widget.initialTab.index,
    );
  }

  @override
  void dispose() {
    _tabController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _refresh() => ref.invalidate(adminLiveJobsProvider);

  @override
  Widget build(BuildContext context) {
    final jobsAsync = ref.watch(adminLiveJobsProvider);
    final allJobs = jobsAsync.valueOrNull ?? const <JobCard>[];

    final cities = collectCities(jobs: allJobs, providers: const []);
    final districts = collectDistricts(
      jobs: allJobs,
      providers: const [],
      cityFilter: _filters.city,
    );
    final categories = collectCategories(jobs: allJobs, providers: const []);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildFilterBar(cities, districts, categories),
        Material(
          color: AppTheme.surfaceOlive,
          child: TabBar(
            controller: _tabController,
            isScrollable: true,
            indicatorColor: AppTheme.accentMustard,
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: AppTheme.secondaryGrey,
            tabs: [
              for (final tab in CrmJobsTabPreset.values)
                Tab(text: tab.label, height: 44),
            ],
          ),
        ),
        Expanded(
          child: jobsAsync.when(
            loading: () => Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
            error: (error, _) => Center(
              child: CrmQueryErrorCard(
                queryName: 'İşler',
                error: error,
                onRetry: _refresh,
              ),
            ),
            data: (_) => TabBarView(
              controller: _tabController,
              children: [
                for (final tab in CrmJobsTabPreset.values)
                  _buildJobList(allJobs, tab),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildFilterBar(
    List<String> cities,
    List<String> districts,
    List<String> categories,
  ) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          SizedBox(
            width: 200,
            child: TextField(
              controller: _searchController,
              style: TextStyle(color: AppTheme.textCream, fontSize: 13),
              decoration: InputDecoration(
                hintText: 'Ara…',
                hintStyle: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.45),
                ),
                isDense: true,
                filled: true,
                fillColor: AppTheme.backgroundOlive,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
              onChanged: (v) =>
                  setState(() => _filters = _filters.copyWith(search: v)),
            ),
          ),
          _dropdown('İl', _filters.city, cities, (v) {
            setState(
              () => _filters = _filters.copyWith(city: v ?? '', district: ''),
            );
          }),
          _dropdown('İlçe', _filters.district, districts, (v) {
            setState(() => _filters = _filters.copyWith(district: v ?? ''));
          }),
          _dropdown('Kategori', _filters.category, categories, (v) {
            setState(() => _filters = _filters.copyWith(category: v ?? ''));
          }),
          FilterChip(
            label: const Text('Test verileri', style: TextStyle(fontSize: 12)),
            selected: _filters.showTestData,
            onSelected: (v) =>
                setState(() => _filters = _filters.copyWith(showTestData: v)),
            selectedColor: AppTheme.accentMustard.withValues(alpha: 0.35),
            checkmarkColor: AppTheme.backgroundOlive,
          ),
          if (_filters.hasActiveFilters)
            TextButton(
              onPressed: () {
                _searchController.clear();
                setState(() => _filters = const CrmDashboardFilters());
              },
              child: Text(
                'Temizle',
                style: TextStyle(color: AppTheme.accentMustard),
              ),
            ),
        ],
      ),
    );
  }

  Widget _dropdown(
    String label,
    String value,
    List<String> items,
    ValueChanged<String?> onChanged,
  ) {
    return SizedBox(
      width: 140,
      child: DropdownButtonFormField<String>(
        key: ValueKey('$label-$value'),
        initialValue: value.isEmpty ? null : value,
        isExpanded: true,
        dropdownColor: AppTheme.surfaceOlive,
        style: TextStyle(color: AppTheme.textCream, fontSize: 12),
        decoration: InputDecoration(
          labelText: label,
          labelStyle: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          isDense: true,
          filled: true,
          fillColor: AppTheme.backgroundOlive,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
        ),
        items: [
          const DropdownMenuItem(value: null, child: Text('Tümü')),
          ...items.map(
            (i) => DropdownMenuItem(
              value: i,
              child: Text(i, overflow: TextOverflow.ellipsis),
            ),
          ),
        ],
        onChanged: onChanged,
      ),
    );
  }

  Widget _buildJobList(List<JobCard> allJobs, CrmJobsTabPreset tab) {
    final filtered = filterJobs(allJobs, _filters);
    final tabJobs = sortJobsForAdminList(jobsForTab(filtered, tab), tab: tab);

    if (tabJobs.isEmpty) {
      return const Center(child: CrmEmptyState(message: 'Henüz kayıt yok.'));
    }

    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () async => _refresh(),
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: tabJobs.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (context, index) => _JobRow(
          job: tabJobs[index],
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => CrmJobDetailScreen(jobId: tabJobs[index].id),
              ),
            );
          },
          onDispatchToInternalTeam: () =>
              _dispatchToInternalTeam(tabJobs[index]),
          onUpdateInternalTeamPrice: () =>
              _updateInternalTeamPrice(tabJobs[index]),
          onReassignInternalTeam: () => _reassignInternalTeam(tabJobs[index]),
          onInviteProvider: () => _inviteProvider(tabJobs[index]),
          onCollectQuotes: () => _collectQuotes(tabJobs[index]),
        ),
      ),
    );
  }

  /// Cleanza's own "Halletsin" booking: pick the one usta who may see it and
  /// bid (functions/src/marketplace/cleanza_job_invite.ts).
  Future<void> _inviteProvider(JobCard job) async {
    List<CrmInviteCandidate> candidates;
    try {
      candidates = await loadCrmInviteCandidates();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Ustalar yüklenemedi: $e')));
      return;
    }

    if (!mounted) return;
    final picked = await showDialog<List<String>>(
      context: context,
      builder: (_) =>
          CrmInviteProviderDialog(job: job, candidates: candidates),
    );
    if (picked == null) return;
    final providerId = picked.single;

    try {
      final result = await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('inviteProviderToCleanzaJob')
          .call(<String, dynamic>{'jobId': job.id, 'providerId': providerId});
      if (!mounted) return;
      final notified = (result.data as Map?)?['notified'] == true;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            notified
                ? 'Usta davet edildi ve bilgilendirildi.'
                : 'Usta davet edildi ancak bildirim gönderilemedi — arayın.',
          ),
        ),
      );
      _refresh();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Usta davet edilemedi.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Usta davet edilemedi: $e')));
    }
  }

  /// Fiyat isteme, gelen fiyatlar ve müşteriye sunma (cleanza_quote_requests.ts).
  Future<void> _collectQuotes(JobCard job) async {
    final presented = await showDialog<bool>(
      context: context,
      builder: (_) => CrmCleanzaQuotesDialog(job: job),
    );
    if (presented == true && mounted) _refresh();
  }

  /// Cleanza Ekibi'ne (bkz. crm_internal_team_screen.dart) manuel fiyatla
  /// doğrudan yönlendirme — normal teklif/pazarlık sürecini atlar
  /// (functions/src/admin/internal_team_dispatch.ts: dispatchJobToInternalTeam).
  Future<void> _dispatchToInternalTeam(JobCard job) async {
    List<Map<String, dynamic>> members;
    try {
      final snap = await FirebaseFirestore.instance
          .collection('users')
          .where('isCleanzaInternalTeam', isEqualTo: true)
          .get();
      members = snap.docs
          .where((d) => canReceiveTeamJob(d.data()))
          .map(
            (d) => {
              'id': d.id,
              'name': PublicDisplayName.fullLegalNameFromMap(
                d.data(),
                fallback: d.id,
              ),
              'province': d.data()['internalTeamProvince']?.toString(),
            },
          )
          .toList();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Ekip yüklenemedi: $e')));
      return;
    }

    if (members.isEmpty) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Henüz Cleanza Ekibi üyesi yok — önce "Cleanza Ekibi" ekranından ekleyin.',
          ),
        ),
      );
      return;
    }

    // İşin ili ile eşleşen üyeleri öne çıkar, diğerlerini de listede tut.
    members.sort((a, b) {
      final aMatch = a['province'] == job.city ? 0 : 1;
      final bMatch = b['province'] == job.city ? 0 : 1;
      return aMatch.compareTo(bMatch);
    });

    if (!mounted) return;
    String? selectedId = members.first['id'] as String;
    final priceController = TextEditingController();

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Cleanza Ekibine Yönlendir'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('${job.title} — ${job.customerName ?? job.id}'),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: selectedId,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Ekip Üyesi'),
                items: [
                  for (final m in members)
                    DropdownMenuItem(
                      value: m['id'] as String,
                      child: Text(
                        '${m['name']}${m['province'] != null ? ' (${m['province']})' : ''}',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: (v) => setDialogState(() => selectedId = v),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: priceController,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Usta Net Tutarı (TL)',
                  hintText: 'Müşteriye komisyon + KDV eklenerek gösterilir',
                ),
                // Live customer-total preview so staff never quotes this
                // net amount to the customer by mistake (see incident:
                // 2500 TL usta net → customer payment screen showed 2950 TL
                // because the entered number was the provider's net take,
                // not the customer-facing total).
                onChanged: (_) => setDialogState(() {}),
              ),
              const SizedBox(height: 8),
              Builder(
                builder: (context) {
                  final parsed = parseTlAmount(priceController.text);
                  if (parsed == null || parsed <= 0) {
                    return Text(
                      'Müşteri toplam tutarı burada görünecek.',
                      style: TextStyle(
                        color: AppTheme.secondaryGrey,
                        fontSize: 12,
                      ),
                    );
                  }
                  final customerTotal = CleanzaPricing.calculate(
                    parsed,
                  ).customerTotal;
                  return Text(
                    'Müşteri toplam tutarı: ${customerTotal.toStringAsFixed(2)} TL',
                    style: TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w700,
                    ),
                  );
                },
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('İptal'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Yönlendir'),
            ),
          ],
        ),
      ),
    );

    if (confirmed != true || selectedId == null) return;
    final price = parseTlAmount(priceController.text);
    if (price == null || price <= 0) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Geçerli bir fiyat girmelisiniz.')),
      );
      return;
    }

    try {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('dispatchJobToInternalTeam').call(<String, dynamic>{
        'jobId': job.id,
        'providerId': selectedId,
        'manualPrice': price,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('İş Cleanza Ekibine yönlendirildi.')),
      );
      _refresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Yönlendirilemedi: $e')));
    }
  }

  /// Moves a payment-pending Cleanza Ekibi job to another team account (e.g. the
  /// first assignee has no iyzico payout account, so the customer cannot pay).
  /// The server only accepts an approved team account that can actually be paid
  /// (functions/src/admin/internal_team_dispatch.ts: reassignInternalTeamJob).
  Future<void> _reassignInternalTeam(JobCard job) async {
    List<Map<String, dynamic>> members;
    try {
      final snap = await FirebaseFirestore.instance
          .collection('users')
          .where('isCleanzaInternalTeam', isEqualTo: true)
          .get();
      members = [
        for (final d in snap.docs)
          if (d.id != job.providerId && canReceiveTeamJob(d.data()))
            {
              'id': d.id,
              'name': PublicDisplayName.fullLegalNameFromMap(
                d.data(),
                fallback: d.id,
              ),
              'province': d.data()['internalTeamProvince']?.toString(),
            },
      ];
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Ekip yüklenemedi: $e')));
      return;
    }
    if (members.isEmpty) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Başka Cleanza Ekibi hesabı yok — önce "Cleanza Ekibi" ekranından ekleyin.',
          ),
        ),
      );
      return;
    }

    if (!mounted) return;
    String? selectedId = members.first['id'] as String;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Cleanza Ekibini Değiştir'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('${job.title} — ${job.customerName ?? job.id}'),
              const SizedBox(height: 8),
              Text(
                'Fiyat değişmez. Yalnızca ödeme henüz başlamadıysa ve seçilen '
                'hesabın ödeme (iyzico) hesabı hazırsa taşınır.',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: selectedId,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Yeni hesap'),
                items: [
                  for (final m in members)
                    DropdownMenuItem(
                      value: m['id'] as String,
                      child: Text(
                        '${m['name']}${m['province'] != null ? ' (${m['province']})' : ''}',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: (v) => setDialogState(() => selectedId = v),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Taşı'),
            ),
          ],
        ),
      ),
    );
    if (confirmed != true || selectedId == null) return;

    try {
      await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('reassignInternalTeamJob')
          .call(<String, dynamic>{'jobId': job.id, 'providerId': selectedId});
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('İş yeni Cleanza Ekibi hesabına taşındı.'),
        ),
      );
      _refresh();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message ?? 'İş taşınamadı.')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İş taşınamadı: $e')));
    }
  }

  /// Repricing after a Cleanza Ekibi dispatch — e.g. the customer negotiated
  /// once they saw the payment screen's real total. Only allowed while
  /// payment hasn't started yet (see updateInternalTeamOfferPrice.ts).
  Future<void> _updateInternalTeamPrice(JobCard job) async {
    if (!mounted) return;
    final priceController = TextEditingController(
      text: job.agreedPrice == null ? '' : tlInputText(job.agreedPrice!),
    );

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Cleanza Ekibi Fiyatını Güncelle'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('${job.title} — ${job.customerName ?? job.id}'),
              const SizedBox(height: 12),
              TextField(
                controller: priceController,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Usta Net Tutarı (TL)',
                  hintText: 'Müşteriye komisyon + KDV eklenerek gösterilir',
                ),
                onChanged: (_) => setDialogState(() {}),
              ),
              const SizedBox(height: 8),
              Builder(
                builder: (context) {
                  final parsed = parseTlAmount(priceController.text);
                  if (parsed == null || parsed <= 0) {
                    return Text(
                      'Müşteri toplam tutarı burada görünecek.',
                      style: TextStyle(
                        color: AppTheme.secondaryGrey,
                        fontSize: 12,
                      ),
                    );
                  }
                  final customerTotal = CleanzaPricing.calculate(
                    parsed,
                  ).customerTotal;
                  return Text(
                    'Müşteri toplam tutarı: ${customerTotal.toStringAsFixed(2)} TL',
                    style: TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w700,
                    ),
                  );
                },
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Güncelle'),
            ),
          ],
        ),
      ),
    );

    if (confirmed != true) return;
    final price = parseTlAmount(priceController.text);
    if (price == null || price <= 0) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Geçerli bir fiyat girmelisiniz.')),
      );
      return;
    }

    try {
      await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('updateInternalTeamOfferPrice')
          .call(<String, dynamic>{'jobId': job.id, 'manualPrice': price});
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Fiyat güncellendi.')));
      _refresh();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Fiyat güncellenemedi.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Fiyat güncellenemedi: $e')));
    }
  }
}

class _JobRow extends StatelessWidget {
  const _JobRow({
    required this.job,
    required this.onTap,
    required this.onDispatchToInternalTeam,
    required this.onUpdateInternalTeamPrice,
    required this.onReassignInternalTeam,
    required this.onInviteProvider,
    required this.onCollectQuotes,
  });

  final JobCard job;
  final VoidCallback onTap;
  final VoidCallback onDispatchToInternalTeam;
  final VoidCallback onUpdateInternalTeamPrice;
  final VoidCallback onReassignInternalTeam;
  final VoidCallback onInviteProvider;
  final VoidCallback onCollectQuotes;

  @override
  Widget build(BuildContext context) {
    final location = [
      job.city,
      job.district,
      job.neighborhood,
    ].whereType<String>().where((s) => s.trim().isNotEmpty).join(' / ');

    return Material(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Müşteri kim + ne işi — karta bakınca ilk göz atışta anlaşılsın.
              // Kısa iş ID'si destek/arama referansı için ikinci sırada kalır.
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (job.customerName?.trim().isNotEmpty ?? false)
                              ? job.customerName!.trim()
                              : 'Müşteri adı yok',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.w700,
                            fontSize: 14,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          job.title,
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.8),
                            fontSize: 12,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  if (job.isUrgent)
                    const CrmStatusChip(label: 'Acil', color: Colors.orange),
                  if (isTestJob(job))
                    CrmStatusChip(label: 'Test', color: AppTheme.secondaryGrey),
                ],
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    '#${shortJobId(job.id)}',
                    style: TextStyle(
                      color: AppTheme.accentMustard.withValues(alpha: 0.8),
                      fontWeight: FontWeight.w600,
                      fontSize: 11,
                    ),
                  ),
                  if ((job.customerPhone?.trim().isNotEmpty ?? false))
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.phone_outlined,
                          size: 12,
                          color: AppTheme.secondaryGrey,
                        ),
                        const SizedBox(width: 2),
                        Text(
                          job.customerPhone!.trim(),
                          style: TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  Text(
                    TurkishRelativeTime.format(job.createdAt),
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                  Text(
                    job.category,
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                  if (location.isNotEmpty)
                    Text(
                      location,
                      style: TextStyle(
                        color: AppTheme.secondaryGrey,
                        fontSize: 11,
                      ),
                    ),
                  CrmStatusChip(
                    label: JobStatusMapper.turkishLabel(
                      job.firestoreStatus,
                      job: job,
                    ),
                  ),
                  Text(
                    '${job.offerCount} teklif',
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                  Text(
                    job.paymentStatus.name,
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                ],
              ),
              if (job.cleanzaManaged && !job.dispatchedToInternalTeam) ...[
                const SizedBox(height: 6),
                Text(
                  !job.cleanzaOperationalJob
                      ? 'CLEANZA HALLETSİN — ustalardan fiyat toplayıp müşteriye sunun'
                      : job.invitedProviderId == null
                      ? 'CLEANZA İŞİ — henüz usta davet edilmedi'
                      : 'CLEANZA İŞİ — usta davet edildi',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
              if (canInviteProviderToJob(job)) ...[
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: onInviteProvider,
                    icon: const Icon(Icons.person_add_alt, size: 16),
                    label: Text(
                      job.invitedProviderId == null
                          ? 'Ustayı Davet Et'
                          : 'Davetli Ustayı Değiştir',
                    ),
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ),
              ],
              if (canCollectQuotesForJob(job)) ...[
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: onCollectQuotes,
                    icon: const Icon(Icons.request_quote_outlined, size: 16),
                    label: const Text('Ustalardan Fiyat Topla'),
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ),
              ],
              if (JobStatusMapper.isOpenForOffers(job.firestoreStatus) ||
                  (job.cleanzaManaged &&
                      job.firestoreStatus == 'discovery_request_open')) ...[
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: onDispatchToInternalTeam,
                    icon: const Icon(Icons.shield_outlined, size: 16),
                    label: const Text('Cleanza Ekibine Yönlendir'),
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ),
              ],
              // Müşteri pazarlık ettiğinde fiyatı düzeltme imkanı — sadece
              // ödeme başlamadan önce (backend aynı koşulu tekrar kontrol
              // eder, bu sadece UI'da doğru anda gösterme).
              if (job.dispatchedToInternalTeam &&
                  job.paymentStatus == PaymentStatus.pending) ...[
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: onUpdateInternalTeamPrice,
                    icon: const Icon(Icons.price_change_outlined, size: 16),
                    label: const Text('Fiyatı Güncelle'),
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: onReassignInternalTeam,
                    icon: const Icon(Icons.swap_horiz, size: 16),
                    label: const Text('Ekip Hesabını Değiştir'),
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
