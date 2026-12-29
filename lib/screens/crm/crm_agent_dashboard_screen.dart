import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'crm_inbox.dart';
import 'crm_section.dart';
import 'widgets/crm_dashboard_widgets.dart';
import 'widgets/live_visitors_card.dart';

class CrmAgentDashboardScreen extends StatefulWidget {
  const CrmAgentDashboardScreen({
    super.key,
    required this.staff,
    this.onOpenSection,
  });

  final StaffModel staff;

  /// Opens another CRM section (the shell's navigation); null hides the taps.
  final void Function(CrmSection section)? onOpenSection;

  @override
  State<CrmAgentDashboardScreen> createState() => _CrmAgentDashboardScreenState();
}

class _CrmAgentDashboardScreenState extends State<CrmAgentDashboardScreen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    setState(() {
      _future = _service.getAgentDashboard(
        environment: widget.staff.environment,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
        }
        if (snapshot.hasError) {
          return CrmQueryErrorCard(
            queryName: 'Kontrol Paneli',
            error: snapshot.error!,
            onRetry: _load,
          );
        }
        final data = snapshot.data ?? {};
        return RefreshIndicator(
          color: AppTheme.accentMustard,
          onRefresh: () async => _load(),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              CrmNewLeadsRow(
                onOpenSection: widget.onOpenSection,
                staff: widget.staff,
                pendingFinance: switch (data[CrmSectionX
                    .providerFinancePendingKey]) {
                  final num n => n.toInt(),
                  _ => null,
                },
              ),
              const SizedBox(height: 16),
              const LiveVisitorsCard(),
              const SizedBox(height: 16),
              Text(
                'Operasyon özeti',
                style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold, fontSize: 16),
              ),
              const SizedBox(height: 12),
              CrmDashboardKpiGrid(
                data: data,
                staff: widget.staff,
                onOpenSection: widget.onOpenSection,
              ),
            ],
          ),
        );
      },
    );
  }
}

/// One "Operasyon özeti" card: its label, the `getAgentDashboard` field it
/// shows, and the CRM section that holds the records behind the number.
/// Owner report 2026-12-13: the cards showed counts (e.g. "Geciken görevler
/// 23") but tapping them did nothing, so the work behind a number was one
/// menu hunt away.
typedef CrmDashboardKpi = ({String label, String dataKey, CrmSection section});

const List<CrmDashboardKpi> crmDashboardKpis = [
  (label: 'Atanan kayıtlar', dataKey: 'assignedCases', section: CrmSection.myQueue),
  (label: 'Acil kayıtlar', dataKey: 'urgentCases', section: CrmSection.supportCases),
  (label: 'Geciken görevler', dataKey: 'overdueTasks', section: CrmSection.tasks),
  (label: 'Müşteri bekliyor', dataKey: 'waitingForCustomer', section: CrmSection.supportCases),
  (label: 'Usta bekliyor', dataKey: 'waitingForProvider', section: CrmSection.supportCases),
  (label: 'Ekip bekliyor', dataKey: 'waitingForInternalTeam', section: CrmSection.supportCases),
  (label: 'Açık şikayetler', dataKey: 'unresolvedComplaints', section: CrmSection.supportCases),
  (label: 'Acil vakalar', dataKey: 'emergencyCases', section: CrmSection.supportCases),
  (label: 'Bugün çözülen', dataKey: 'resolvedToday', section: CrmSection.supportCases),
  (label: 'Bugün kayıt olan müşteri', dataKey: 'newCustomersToday', section: CrmSection.customers),
  (label: 'Bugün kayıt olan usta', dataKey: 'newProvidersToday', section: CrmSection.providers),
];

/// The "Operasyon özeti" cards. A card opens its section only when this staff
/// member may open it: the shell's `_go` refuses the others without a word, so
/// such a card is drawn as a plain number, not as a tap that does nothing.
class CrmDashboardKpiGrid extends StatelessWidget {
  const CrmDashboardKpiGrid({
    super.key,
    required this.data,
    required this.staff,
    this.onOpenSection,
  });

  final Map<String, dynamic> data;
  final StaffModel staff;
  final void Function(CrmSection section)? onOpenSection;

  @override
  Widget build(BuildContext context) {
    final open = onOpenSection;
    return Wrap(
      spacing: 12,
      runSpacing: 12,
      children: [
        for (final kpi in crmDashboardKpis)
          _KpiCard(
            kpi.label,
            data[kpi.dataKey],
            onTap: open == null || !CrmPermissionGuard.sectionAllowed(staff, kpi.section.name)
                ? null
                : () => open(kpi.section),
          ),
      ],
    );
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard(this.label, this.value, {this.onTap});

  final String label;
  final dynamic value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 160,
      child: Card(
        color: AppTheme.surfaceOlive,
        child: InkWell(
          key: Key('crm_kpi_$label'),
          onTap: onTap,
          borderRadius: BorderRadius.circular(12),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(label, style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12)),
                    ),
                    if (onTap != null)
                      Icon(Icons.chevron_right, size: 16, color: AppTheme.secondaryGrey),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  '${value ?? 0}',
                  style: TextStyle(color: AppTheme.accentMustard, fontSize: 24, fontWeight: FontWeight.bold),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// New, not-yet-called requests from the two SMS-free ad forms. Live from the
/// same providers as the CRM cards (Müşteriler > "Halletsin talepleri",
/// Ustalar > hızlı başvurular); tapping opens that section.
class CrmNewLeadsRow extends ConsumerWidget {
  const CrmNewLeadsRow({
    super.key,
    this.onOpenSection,
    this.staff,
    this.pendingFinance,
  });

  /// Decides whether the two review cards are drawn; null hides them.
  final StaffModel? staff;

  /// Null when the server did not send the counter: no card, never a false 0.
  final int? pendingFinance;

  final void Function(CrmSection section)? onOpenSection;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final halletsin = CrmSectionX.newQuickLeadCount(
      ref.watch(customerQuickLeadsProvider).valueOrNull,
    );
    final usta = CrmSectionX.newQuickLeadCount(
      ref.watch(providerQuickLeadsProvider).valueOrNull,
    );
    final open = onOpenSection;
    final staff = this.staff;
    final finance = pendingFinance;
    return Wrap(
      spacing: 12,
      runSpacing: 12,
      children: [
        _LeadCountCard(
          key: const Key('crm_new_halletsin_leads'),
          label: 'Yeni Halletsin talebi',
          count: halletsin,
          onTap: open == null ? null : () => open(CrmSection.customers),
        ),
        _LeadCountCard(
          key: const Key('crm_new_provider_quick_leads'),
          label: 'Yeni usta başvurusu',
          count: usta,
          onTap: open == null ? null : () => open(CrmSection.providers),
        ),
        if (staff != null &&
            CrmPermissionGuard.canReviewProviderCapabilities(staff))
          _LeadCountCard(
            key: const Key('crm_pending_provider_documents'),
            label: 'Belgesi onay bekleyen usta',
            count: crmInboxProviderDocuments(
              ref.watch(pendingProviderDocumentsProvider).valueOrNull ??
                  const [],
            ).length,
            onTap: open == null
                ? null
                : () => open(CrmSection.providerCapabilityReview),
          ),
        if (staff != null &&
            finance != null &&
            CrmPermissionGuard.canReviewProviderFinance(staff))
          _LeadCountCard(
            key: const Key('crm_pending_provider_finance'),
            label: 'IBAN/vergi onayı bekleyen usta',
            count: finance,
            onTap: open == null
                ? null
                : () => open(CrmSection.expenseVouchers),
          ),
      ],
    );
  }
}

class _LeadCountCard extends StatelessWidget {
  const _LeadCountCard({
    super.key,
    required this.label,
    required this.count,
    this.onTap,
  });

  final String label;
  final int count;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 200,
      child: Card(
        color: count > 0
            ? AppTheme.accentMustard.withValues(alpha: 0.18)
            : AppTheme.surfaceOlive,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(12),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        label,
                        style: TextStyle(
                          color: AppTheme.secondaryGrey,
                          fontSize: 12,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        '$count',
                        style: TextStyle(
                          color: AppTheme.accentMustard,
                          fontSize: 24,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                ),
                if (onTap != null)
                  Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
