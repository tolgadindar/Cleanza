import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../core/time/turkish_relative_time.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../features/products/product_marketplace_models.dart';
import '../../features/products/product_marketplace_service.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import '../../services/provider_finance_service.dart';
import '../../features/provider_area/provider_service_area.dart';
import 'crm_inbox.dart';
import 'crm_provider_360_screen.dart';
import 'crm_section.dart';
import 'widgets/crm_dashboard_widgets.dart';

/// Gelen Kutusu: wires the existing CRM data sources into [CrmInboxList].
/// It adds no backend call of its own: each source is the one its home section
/// already uses, and a source is only read when this staff member may open
/// that section.
class CrmInboxScreen extends ConsumerStatefulWidget {
  const CrmInboxScreen({
    super.key,
    required this.staff,
    required this.onOpenSection,
  });

  final StaffModel staff;
  final ValueChanged<CrmSection> onOpenSection;

  @override
  ConsumerState<CrmInboxScreen> createState() => _CrmInboxScreenState();
}

class _CrmInboxScreenState extends ConsumerState<CrmInboxScreen> {
  final _workspace = CrmWorkspaceService();
  Stream<List<ProductOrderView>>? _orders;
  Future<List<Map<String, dynamic>>>? _cases;
  Future<List<Map<String, dynamic>>>? _finance;
  AsyncValue<List<ServiceAreaRequestRow>>? _areas;

  bool _can(CrmSection section) =>
      CrmPermissionGuard.sectionAllowed(widget.staff, section.name);

  @override
  void initState() {
    super.initState();
    if (_can(CrmSection.products)) {
      _orders = ProductMarketplaceService.instance.watchProductOrdersForStaff();
    }
    _loadCases();
    _loadFinance();
    _loadAreas();
  }

  Future<void> _loadAreas() async {
    if (!CrmPermissionGuard.canReviewProviderCapabilities(widget.staff)) return;
    _areas = const AsyncValue.loading();
    final rows = await AsyncValue.guard(
      ref.read(providerServiceAreaServiceProvider).openRequests,
    );
    if (mounted) setState(() => _areas = rows);
  }

  void _loadFinance() {
    // The review screen needs both: its menu entry and its list.
    if (!CrmPermissionGuard.canReviewProviderFinance(widget.staff)) return;
    _finance = ProviderFinanceService().listPendingReviews();
  }

  Future<void> _open(CrmInboxItem item) async {
    if (item.kind != CrmInboxKind.providerArea) {
      return widget.onOpenSection(item.kind.section);
    }
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => CrmProvider360Screen(
          staff: widget.staff,
          providerId: item.id,
          initialName: item.title,
        ),
      ),
    );
    // A decided request leaves the list.
    if (mounted) await _loadAreas();
  }

  void _loadCases() {
    if (!_can(CrmSection.supportCases)) return;
    _cases = _workspace.listCases(
      environment: widget.staff.environment,
      testRunId: widget.staff.testRunId,
      limit: 200,
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = <CrmInboxItem>[];
    final failed = <String>[];
    var loading = false;

    void take<T>(
      AsyncValue<T> value,
      String name,
      Iterable<CrmInboxItem> Function(T data) build,
    ) {
      value.when(
        data: (data) => items.addAll(build(data)),
        loading: () => loading = true,
        error: (_, _) => failed.add(name),
      );
    }

    if (_can(CrmSection.customers)) {
      take(
        ref.watch(customerQuickLeadsProvider),
        'Müşteri talepleri',
        crmInboxCustomerLeads,
      );
    }
    if (_can(CrmSection.providers)) {
      take(
        ref.watch(providerQuickLeadsProvider),
        'Usta başvuruları',
        crmInboxProviderLeads,
      );
      take(
        ref.watch(pendingProviderApplicationsProvider),
        'Onay bekleyen ustalar',
        crmInboxProviderApplications,
      );
      take(
        ref.watch(unfinishedProviderSignupsProvider),
        'Kaydını bitirmeyen ustalar',
        crmInboxUnfinishedProviders,
      );
    }
    if (CrmPermissionGuard.canReviewProviderCapabilities(widget.staff)) {
      take(
        ref.watch(pendingProviderDocumentsProvider),
        'Usta belgeleri',
        crmInboxProviderDocuments,
      );
    }
    if (_areas case final areas?) {
      take(areas, 'İl değişikliği talepleri', crmInboxAreaRequests);
    }
    if (_can(CrmSection.jobs)) {
      take(ref.watch(adminLiveJobsProvider), 'İş talepleri', crmInboxJobs);
    }

    return StreamBuilder<List<ProductOrderView>>(
      stream: _orders,
      builder: (context, orders) => FutureBuilder<List<Map<String, dynamic>>>(
        future: _finance,
        builder: (context, finance) =>
            FutureBuilder<List<Map<String, dynamic>>>(
              future: _cases,
              builder: (context, cases) {
                final all = [...items];
                final failedNow = [...failed];
                var loadingNow = loading;
                if (_orders != null) {
                  if (orders.hasError) {
                    failedNow.add('Ürün siparişleri');
                  } else if (orders.hasData) {
                    all.addAll(crmInboxProductOrders(orders.data!));
                  } else {
                    loadingNow = true;
                  }
                }
                if (_cases != null) {
                  if (cases.hasError) {
                    failedNow.add('Destek kayıtları');
                  } else if (cases.connectionState == ConnectionState.done) {
                    all.addAll(crmInboxCases(cases.data ?? const []));
                  } else {
                    loadingNow = true;
                  }
                }
                if (_finance != null) {
                  if (finance.hasError) {
                    failedNow.add('Usta ödeme bilgileri');
                  } else if (finance.connectionState == ConnectionState.done) {
                    all.addAll(
                      crmInboxProviderFinance(finance.data ?? const []),
                    );
                  } else {
                    loadingNow = true;
                  }
                }
                return CrmInboxList(
                  items: crmInboxSorted(all),
                  loading: loadingNow,
                  failedSources: failedNow,
                  onOpen: _open,
                  onRefresh: () => setState(() {
                    _loadCases();
                    _loadFinance();
                    _loadAreas();
                  }),
                );
              },
            ),
      ),
    );
  }
}

/// The inbox list itself: filter chips with counts, then one row per record,
/// newest first. Pure presentation, so it can be tested without Firebase.
class CrmInboxList extends StatefulWidget {
  const CrmInboxList({
    super.key,
    required this.items,
    required this.onOpen,
    this.loading = false,
    this.failedSources = const [],
    this.onRefresh,
    this.now,
  });

  /// Already sorted ([crmInboxSorted]).
  final List<CrmInboxItem> items;
  final ValueChanged<CrmInboxItem> onOpen;
  final bool loading;

  /// Sources that could not be read; named on screen so an empty list is
  /// never mistaken for "nothing came in".
  final List<String> failedSources;
  final VoidCallback? onRefresh;
  final DateTime? now;

  @override
  State<CrmInboxList> createState() => _CrmInboxListState();
}

class _CrmInboxListState extends State<CrmInboxList> {
  CrmInboxGroup? _filter;

  @override
  Widget build(BuildContext context) {
    final counts = crmInboxGroupCounts(widget.items);
    final shown = _filter == null
        ? widget.items
        : widget.items.where((i) => i.kind.group == _filter).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (widget.loading) const LinearProgressIndicator(minHeight: 2),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 4, 4),
          child: Row(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _chip(null, 'Tümü', widget.items.length),
                      for (final group in CrmInboxGroup.values)
                        _chip(group, group.label, counts[group] ?? 0),
                    ],
                  ),
                ),
              ),
              if (widget.onRefresh != null)
                IconButton(
                  tooltip: 'Yenile',
                  onPressed: widget.onRefresh,
                  icon: Icon(Icons.refresh, color: AppTheme.secondaryGrey),
                ),
            ],
          ),
        ),
        if (widget.failedSources.isNotEmpty)
          Padding(
            key: const ValueKey('crm-inbox-failed'),
            padding: const EdgeInsets.fromLTRB(16, 2, 16, 6),
            child: Text(
              'Yüklenemedi: ${widget.failedSources.join(', ')}. '
              'Bu kayıtlar listede yok; kendi ekranlarından bakın.',
              style: const TextStyle(color: Colors.orangeAccent, fontSize: 12),
            ),
          ),
        Expanded(
          child: shown.isEmpty
              ? Center(
                  child: widget.loading
                      ? const SizedBox.shrink()
                      : const CrmEmptyState(
                          message: 'Bekleyen yeni kayıt yok.',
                        ),
                )
              : ListView.separated(
                  itemCount: shown.length,
                  separatorBuilder: (_, _) => Divider(
                    height: 1,
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.2),
                  ),
                  itemBuilder: (context, index) => _row(shown[index]),
                ),
        ),
      ],
    );
  }

  Widget _chip(CrmInboxGroup? group, String label, int count) => Padding(
    padding: const EdgeInsets.only(right: 8),
    child: ChoiceChip(
      key: ValueKey('crm-inbox-chip-${group?.name ?? 'all'}'),
      label: Text('$label ($count)'),
      selected: _filter == group,
      onSelected: (_) => setState(() => _filter = group),
    ),
  );

  Widget _row(CrmInboxItem item) {
    final color = _kindColor(item.kind);
    return ListTile(
      key: ValueKey('crm-inbox-${item.kind.name}-${item.id}'),
      onTap: () => widget.onOpen(item),
      leading: CircleAvatar(
        radius: 18,
        backgroundColor: color.withValues(alpha: 0.18),
        child: Icon(_kindIcon(item.kind), color: color, size: 20),
      ),
      title: Text(
        item.title,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w700,
        ),
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            [
              item.kind.label,
              if (item.detail.isNotEmpty) item.detail,
            ].join(' · '),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (item.phone.isNotEmpty)
            Text(
              item.phone,
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
        ],
      ),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            TurkishRelativeTime.format(item.createdAt, now: widget.now),
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
        ],
      ),
    );
  }
}

IconData _kindIcon(CrmInboxKind kind) => switch (kind) {
  CrmInboxKind.customerLead => Icons.person_add_alt_1_outlined,
  CrmInboxKind.job => Icons.work_outline,
  CrmInboxKind.productOrder => Icons.shopping_bag_outlined,
  CrmInboxKind.providerLead => Icons.handyman_outlined,
  CrmInboxKind.providerApplication => Icons.verified_user_outlined,
  CrmInboxKind.providerUnfinished => Icons.hourglass_empty_outlined,
  CrmInboxKind.providerDocument => Icons.description_outlined,
  CrmInboxKind.providerFinance => Icons.account_balance_outlined,
  CrmInboxKind.providerArea => Icons.edit_location_alt_outlined,
  CrmInboxKind.phoneCall => Icons.phone_in_talk_outlined,
  CrmInboxKind.supportCase => Icons.support_agent_outlined,
};

Color _kindColor(CrmInboxKind kind) => switch (kind.group) {
  CrmInboxGroup.customer => CleanzaColors.accentOrange,
  CrmInboxGroup.provider => Colors.lightBlueAccent,
  CrmInboxGroup.phone => Colors.greenAccent,
  CrmInboxGroup.support => Colors.amberAccent,
};
