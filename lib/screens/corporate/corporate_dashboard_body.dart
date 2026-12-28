import 'package:flutter/material.dart';

import '../../core/corporate/corporate_dashboard_snapshot.dart';
import '../../core/corporate/corporate_request_types.dart';
import '../../core/conduct/contextual_conduct_warning_banner.dart';
import '../../core/conduct/contextual_warning_catalog.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/orchestration/corporate_current_action.dart';
import '../../core/pricing/tl_amount.dart';
import '../../core/services/master_category_catalog.dart';
import '../../core/services/periodic_maintenance_catalog.dart';
import '../../services/corporate_recurring_service.dart';
import '../../core/errors/safe_user_error.dart';
import 'corporate_category_thumb.dart';

/// Corporate home dashboard: open / approval / projects / maintenance / reports.
class CorporateDashboardBody extends StatelessWidget {
  const CorporateDashboardBody({
    super.key,
    required this.snapshot,
    this.organizationName,
    this.onCreateRequest,
    this.onOpenMaintenance,
  });

  final CorporateDashboardSnapshot snapshot;
  final String? organizationName;
  final VoidCallback? onCreateRequest;
  final VoidCallback? onOpenMaintenance;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          organizationName ?? 'Kurumsal panel',
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Talepler, onaylar, aktif projeler ve bakım planları',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (onCreateRequest != null)
              FilledButton.icon(
                onPressed: onCreateRequest,
                icon: const Icon(Icons.add),
                label: const Text('Yeni talep'),
              ),
            if (onOpenMaintenance != null)
              OutlinedButton.icon(
                onPressed: onOpenMaintenance,
                icon: const Icon(Icons.event_repeat),
                label: const Text('Bakım planları'),
              ),
          ],
        ),
        const SizedBox(height: 20),
        _MetricRow(
          items: [
            _Metric('Açık talepler', snapshot.openRequests.length),
            _Metric('Onay bekleyen', snapshot.approvalWaiting.length),
            _Metric('Aktif projeler', snapshot.activeProjects.length),
          ],
        ),
        const SizedBox(height: 12),
        _MetricRow(
          items: [
            _Metric('Yaklaşan bakım', snapshot.upcomingMaintenance.length),
            _Metric('Geciken bakım', snapshot.overdueMaintenance.length),
            _Metric('Tamamlanan ziyaret', snapshot.completedVisits.length),
          ],
        ),
        const SizedBox(height: 24),
        _Section(
          title: 'Onay bekleyen',
          items: snapshot.approvalWaiting,
          empty: 'Onay bekleyen talep yok',
        ),
        _Section(
          title: 'Açık talepler',
          items: snapshot.openRequests,
          empty: 'Açık talep yok',
        ),
        _Section(
          title: 'Aktif projeler',
          items: snapshot.activeProjects,
          empty: 'Aktif proje yok',
        ),
        _Section(
          title: 'Geciken bakım',
          items: snapshot.overdueMaintenance,
          empty: 'Geciken bakım yok',
        ),
        _Section(
          title: 'Yaklaşan bakım',
          items: snapshot.upcomingMaintenance,
          empty: 'Yaklaşan bakım yok',
        ),
        Text('Raporlar', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        if (snapshot.reports.isEmpty)
          Text(
            'Henüz uygulama/bakım raporu yok',
            style: theme.textTheme.bodySmall,
          )
        else
          ...snapshot.reports
              .take(8)
              .map(
                (r) => ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: r.categoryId.isEmpty
                      ? null
                      : CorporateCategoryThumb(
                          categoryId: r.categoryId,
                          size: 44,
                          fallbackIcon: Icons.description_outlined,
                        ),
                  title: Text(
                    '${_reportKindLabel(r.kind)} · ${_categoryLabel(r.categoryId)}',
                  ),
                  subtitle: Text(
                    [
                      if (r.serviceLocationId != null) 'Kayıtlı hizmet noktası',
                      'Tamamlandı: ${r.completedAt.toIso8601String().substring(0, 10)}',
                      if (r.nextScheduledUtc != null)
                        'Sonraki: ${r.nextScheduledUtc!.toIso8601String().substring(0, 10)}',
                    ].join(' · '),
                  ),
                ),
              ),
      ],
    );
  }
}

class _Metric {
  const _Metric(this.label, this.value);
  final String label;
  final int value;
}

class _MetricRow extends StatelessWidget {
  const _MetricRow({required this.items});
  final List<_Metric> items;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: items
          .map(
            (m) => Expanded(
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    children: [
                      Text(
                        '${m.value}',
                        style: Theme.of(context).textTheme.headlineSmall,
                      ),
                      Text(
                        m.label,
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          )
          .toList(),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.items,
    required this.empty,
  });

  final String title;
  final List<CorporateDashboardItem> items;
  final String empty;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        if (items.isEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Text(empty, style: Theme.of(context).textTheme.bodySmall),
          )
        else
          ...items.map(
            (i) => ListTile(
              contentPadding: EdgeInsets.zero,
              leading: i.categoryId != null
                  ? CorporateCategoryThumb(categoryId: i.categoryId!, size: 44)
                  : null,
              title: Text(i.title),
              subtitle: Text(
                [
                  JobStatusMapper.turkishLabel(i.status),
                  if (i.categoryId != null) _categoryLabel(i.categoryId!),
                  if (i.serviceLocationId != null) 'Kayıtlı hizmet noktası',
                ].join(' · '),
              ),
            ),
          ),
        const SizedBox(height: 12),
      ],
    );
  }
}

String _categoryLabel(String raw) =>
    MasterCategoryCatalog.byId(raw)?.displayNameTr ?? 'Hizmet';

String _reportKindLabel(String raw) {
  switch (raw.trim().toLowerCase()) {
    case 'pest_control':
      return 'İlaçlama raporu';
    case 'maintenance':
    case 'periodic_maintenance':
      return 'Bakım raporu';
    default:
      return 'Hizmet raporu';
  }
}

/// Corporate requests list + create form (stage: config + CF create).
class CorporateRequestsBody extends StatefulWidget {
  const CorporateRequestsBody({
    super.key,
    required this.organizationId,
    this.organizationName,
    this.serviceLocationId,
  });

  final String organizationId;
  final String? organizationName;
  final String? serviceLocationId;

  @override
  State<CorporateRequestsBody> createState() => _CorporateRequestsBodyState();
}

class _CorporateRequestsBodyState extends State<CorporateRequestsBody> {
  final _service = CorporateRecurringService();
  String _requestType = CorporateRequestTypes.directService;
  String _categoryId = 'elektrik';
  final _titleCtrl = TextEditingController();
  final _amountCtrl = TextEditingController();
  bool _busy = false;
  String? _message;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _amountCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final loc = widget.serviceLocationId;
    if (loc == null || loc.isEmpty) {
      setState(() => _message = 'Önce bir hizmet lokasyonu seçin/oluşturun.');
      return;
    }
    final amount = parseTlAmount(_amountCtrl.text);
    if (amount == null && _amountCtrl.text.trim().isNotEmpty) {
      setState(() => _message = 'Geçerli bir tutar girin.');
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      // No actorKey/actingRole override: the server resolves the caller's
      // REAL organizationMembers role for this org (see resolveOrgMembership
      // in organization_membership.ts). A hardcoded override here would
      // misattribute the action once an org has more than one real member
      // (see inviteOrganizationMember).
      final jobId = await _service.createCorporateRequest(
        organizationId: widget.organizationId,
        serviceLocationId: loc,
        categoryId: _categoryId,
        requestType: _requestType,
        title: _titleCtrl.text.trim().isEmpty ? null : _titleCtrl.text.trim(),
        estimatedAmount: amount,
      );
      setState(() => _message = 'Talep oluşturuldu: $jobId');
    } catch (e) {
      setState(() => _message = SafeUserError.messageFor(e));
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          'Talepler',
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          widget.organizationName == null
              ? 'Kurum seçildikten sonra talep oluşturabilirsiniz.'
              : '${widget.organizationName} — kurumsal talep akışı',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 16),
        Text('Talep tipi', style: theme.textTheme.titleMedium),
        Wrap(
          spacing: 8,
          children: CorporateRequestTypes.all.map((t) {
            return ChoiceChip(
              label: Text(CorporateRequestTypes.labelTr(t)),
              selected: _requestType == t,
              onSelected: (_) => setState(() => _requestType = t),
            );
          }).toList(),
        ),
        const SizedBox(height: 12),
        Text('Kategori', style: theme.textTheme.titleMedium),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children:
              const {
                'elektrik': 'Elektrik',
                'tesisat': 'Su Tesisatı',
                'temizlik': 'Temizlik',
                'pest_control': 'Haşere Kontrolü',
                'periodic_maintenance': 'Periyodik Bakım',
              }.entries.map((e) {
                return ChoiceChip(
                  avatar: CorporateCategoryThumb(categoryId: e.key, size: 24),
                  label: Text(e.value),
                  selected: _categoryId == e.key,
                  onSelected: (_) => setState(() => _categoryId = e.key),
                );
              }).toList(),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _titleCtrl,
          decoration: const InputDecoration(labelText: 'Başlık'),
        ),
        TextField(
          controller: _amountCtrl,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            labelText: 'Tahmini tutar (onay/bütçe)',
          ),
        ),
        const SizedBox(height: 12),
        const ContextualConductWarningBanner(
          placement: ConductWarningPlacement.corporateApproval,
          dense: true,
        ),
        FilledButton(
          onPressed: _busy ? null : _submit,
          child: Text(
            _busy
                ? 'Gönderiliyor…'
                : CorporateCurrentAction.createRequestDirective(
                    actorKey: 'supertest:corporate_requester',
                  ).labelTr,
          ),
        ),
        if (_message != null) ...[const SizedBox(height: 12), Text(_message!)],
        const SizedBox(height: 24),
        Text(
          'Akış: ${CorporateRequestFlow.steps.join(' → ')}',
          style: theme.textTheme.bodySmall,
        ),
      ],
    );
  }
}

/// Reports + location history.
class CorporateReportsBody extends StatelessWidget {
  const CorporateReportsBody({
    super.key,
    required this.reports,
    required this.locationHistory,
    this.organizationName,
  });

  final List<CorporateReportRecord> reports;
  final List<CorporateLocationHistoryEntry> locationHistory;
  final String? organizationName;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          'Raporlar',
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          organizationName == null
              ? 'Lokasyon / kategori / tarih bazlı kayıtlar'
              : '$organizationName — bakım ve ilaçlama geçmişi',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 16),
        if (reports.isEmpty)
          const Text('Henüz rapor yok.')
        else
          ...reports.map(
            (r) => Card(
              child: ListTile(
                leading: r.categoryId.isNotEmpty
                    ? CorporateCategoryThumb(
                        categoryId: r.categoryId,
                        size: 44,
                        fallbackIcon: Icons.description_outlined,
                      )
                    : const CorporateIconThumb(
                        icon: Icons.description_outlined,
                        size: 44,
                      ),
                title: Text(
                  '${_reportKindLabel(r.kind)} · ${_categoryLabel(r.categoryId)}',
                ),
                subtitle: Text(
                  [
                    if (r.serviceLocationId != null) 'Kayıtlı hizmet noktası',
                    r.completedAt.toIso8601String().substring(0, 10),
                    if (r.providerId != null) 'Atanmış usta',
                    if (r.teamId != null) 'Atanmış ekip',
                    if (r.nextScheduledUtc != null)
                      'Sonraki: ${r.nextScheduledUtc!.toIso8601String().substring(0, 10)}',
                    if (r.evidenceUrls.isNotEmpty)
                      'Kanıt: ${r.evidenceUrls.length}',
                  ].join(' · '),
                ),
              ),
            ),
          ),
        const SizedBox(height: 24),
        Text('Lokasyon geçmişi', style: theme.textTheme.titleMedium),
        ...locationHistory.map(
          (h) => ExpansionTile(
            title: const Text('Kayıtlı hizmet noktası'),
            children: h.records
                .map((r) => ListTile(title: Text(_categoryLabel(r.categoryId))))
                .toList(),
          ),
        ),
      ],
    );
  }
}

/// Helper to build empty dashboard for loading states.
CorporateDashboardSnapshot emptyCorporateDashboard() =>
    const CorporateDashboardSnapshot(
      openRequests: [],
      approvalWaiting: [],
      activeProjects: [],
      upcomingMaintenance: [],
      overdueMaintenance: [],
      completedVisits: [],
      reports: [],
      locationHistory: [],
    );

/// Expose plan types for maintenance UI.
List<PeriodicMaintenancePlanType> corporatePlanTypes() =>
    PeriodicMaintenanceCatalog.planTypes;
