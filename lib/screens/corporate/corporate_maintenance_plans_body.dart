import 'package:flutter/material.dart';

import '../../core/corporate/recurrence_schedule.dart';
import '../../core/services/periodic_maintenance_catalog.dart';
import '../../models/corporate_maintenance_plan.dart';
import '../../services/corporate_recurring_service.dart';
import '../../core/errors/safe_user_error.dart';
import 'corporate_category_thumb.dart';

/// Plan types are facility kinds (ev/ofis/otel/depo), not service-catalog
/// trades, so there's no CategoryImageAssets photo for them — a plain icon
/// per facility type instead.
IconData _planTypeIcon(String planTypeId) {
  switch (planTypeId) {
    case 'home_maintenance':
      return Icons.home_outlined;
    case 'seasonal_maintenance':
      return Icons.wb_sunny_outlined;
    case 'apartment_site_maintenance':
      return Icons.apartment_outlined;
    case 'office_branch_maintenance':
      return Icons.store_mall_directory_outlined;
    case 'hospitality_business_maintenance':
      return Icons.hotel_outlined;
    case 'warehouse_facility_maintenance':
      return Icons.warehouse_outlined;
    case 'technical_system_maintenance':
      return Icons.precision_manufacturing_outlined;
    default:
      return Icons.event_repeat_outlined;
  }
}

/// Corporate maintenance plans — create, pause/cancel, generate occurrence.
class CorporateMaintenancePlansBody extends StatefulWidget {
  const CorporateMaintenancePlansBody({
    super.key,
    this.organizationName,
    this.organizationId,
    this.serviceLocationId,
  });

  final String? organizationName;
  final String? organizationId;
  final String? serviceLocationId;

  @override
  State<CorporateMaintenancePlansBody> createState() =>
      _CorporateMaintenancePlansBodyState();
}

class _CorporateMaintenancePlansBodyState
    extends State<CorporateMaintenancePlansBody> {
  final _service = CorporateRecurringService();
  String? _planTypeId;
  PeriodicMaintenanceKind _kind = PeriodicMaintenanceKind.preventiveMaintenance;
  RecurrenceInterval _interval = RecurrenceInterval.monthly;
  PeriodicMaintenancePlanConfig? _preview;
  bool _busy = false;
  String? _message;
  String? _lastOccurrenceId;

  void _rebuildPreview() {
    final id = _planTypeId;
    if (id == null) {
      setState(() => _preview = null);
      return;
    }
    setState(() {
      _preview = PeriodicMaintenancePlanConfig.fromPlanType(
        planTypeId: id,
        kind: _kind,
        organizationId: widget.organizationId,
        serviceLocationId: widget.serviceLocationId,
      );
    });
  }

  Future<void> _createPlan() async {
    final orgId = widget.organizationId;
    final loc = widget.serviceLocationId;
    final planType = _planTypeId;
    if (orgId == null || orgId.isEmpty) {
      setState(() => _message = 'Kurum gerekli');
      return;
    }
    if (loc == null || loc.isEmpty) {
      setState(() => _message = 'Hizmet lokasyonu gerekli');
      return;
    }
    if (planType == null) {
      setState(() => _message = 'Plan tipi seçin');
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final planId = await _service.createPlan(
        organizationId: orgId,
        serviceLocationIds: [loc],
        planTypeId: planType,
        kind: _kind,
        interval: _interval,
        coveredCategoryIds: _preview?.workPackages
            .map((w) => w.categoryId)
            .toList(),
        displayName: PeriodicMaintenanceCatalog.planById(
          planType,
        )?.displayNameTr,
      );
      setState(() => _message = 'Plan oluşturuldu: $planId');
    } catch (e) {
      setState(() => _message = SafeUserError.messageFor(e));
    } finally {
      setState(() => _busy = false);
    }
  }

  Future<void> _generateForPlan(String planId) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final result = await _service.generateOccurrence(
        planId: planId,
        force: true,
      );
      final occId = result['occurrenceId']?.toString();
      final already = result['alreadyExisted'] == true;
      setState(() {
        _lastOccurrenceId = occId;
        _message = already
            ? 'Mevcut kayıt (idempotent): $occId'
            : 'Ziyaret oluşturuldu: $occId · proje=${result['projectId']}';
      });
    } catch (e) {
      setState(() => _message = SafeUserError.messageFor(e));
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final orgId = widget.organizationId;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          'Bakım Planları',
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          widget.organizationName == null
              ? 'Kurum seçildikten sonra plan yapılandırması yapılabilir.'
              : '${widget.organizationName} — periyodik bakım / ilaçlama planı',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 20),
        Text('Plan tipi', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: PeriodicMaintenanceCatalog.planTypes.map((p) {
            final selected = _planTypeId == p.planTypeId;
            return ChoiceChip(
              avatar: CorporateIconThumb(
                icon: _planTypeIcon(p.planTypeId),
                size: 24,
              ),
              label: Text(p.displayNameTr),
              selected: selected,
              onSelected: (_) {
                setState(() => _planTypeId = p.planTypeId);
                _rebuildPreview();
              },
            );
          }).toList(),
        ),
        const SizedBox(height: 20),
        Text('Bakım türü', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        SegmentedButton<PeriodicMaintenanceKind>(
          segments: [
            ButtonSegment(
              value: PeriodicMaintenanceKind.preventiveMaintenance,
              label: Text(
                PeriodicMaintenanceKind.preventiveMaintenance.labelTr,
              ),
            ),
            ButtonSegment(
              value: PeriodicMaintenanceKind.authorizedPeriodicInspection,
              label: Text(
                PeriodicMaintenanceKind.authorizedPeriodicInspection.labelTr,
              ),
            ),
          ],
          selected: {_kind},
          onSelectionChanged: (s) {
            setState(() => _kind = s.first);
            _rebuildPreview();
          },
        ),
        const SizedBox(height: 16),
        Text('Tekrar aralığı', style: theme.textTheme.titleMedium),
        Wrap(
          spacing: 8,
          children: RecurrenceInterval.values.map((i) {
            return ChoiceChip(
              label: Text(i.labelTr),
              selected: _interval == i,
              onSelected: (_) => setState(() => _interval = i),
            );
          }).toList(),
        ),
        if (_kind.requiresSpecialistAuthorization) ...[
          const SizedBox(height: 12),
          Text(
            'Resmi kontrol paketleri yalnızca yetkili uzmanlara açılır.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.error,
            ),
          ),
        ],
        if (_preview != null) ...[
          const SizedBox(height: 24),
          Text('İş paketleri (önizleme)', style: theme.textTheme.titleMedium),
          const SizedBox(height: 8),
          ..._preview!.workPackages.map(
            (wp) => ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(
                wp.kind.requiresSpecialistAuthorization
                    ? Icons.verified_user_outlined
                    : Icons.build_outlined,
              ),
              title: Text(wp.displayNameTr),
              subtitle: Text(
                'Kategori: ${wp.categoryId}'
                '${wp.requiredSpecialistCapability != null ? ' · uzman yetkisi gerekir' : ''}',
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : _createPlan,
          child: Text(_busy ? 'Kaydediliyor…' : 'Planı kaydet'),
        ),
        if (orgId != null) ...[
          const SizedBox(height: 24),
          Text('Kayıtlı planlar', style: theme.textTheme.titleMedium),
          StreamBuilder<List<CorporateMaintenancePlan>>(
            stream: _service.watchPlans(orgId),
            builder: (context, snap) {
              final plans = snap.data ?? const [];
              if (plans.isEmpty) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8),
                  child: Text('Henüz bakım planı bulunmuyor'),
                );
              }
              return Column(
                children: plans.map((p) {
                  return Card(
                    child: ListTile(
                      leading: CorporateIconThumb(
                        icon: _planTypeIcon(p.planTypeId),
                        size: 40,
                      ),
                      title: Text(p.displayName ?? p.planTypeId),
                      subtitle: Text(
                        '${p.status.labelTr} · sonraki: ${p.nextOccurrenceUtc.toIso8601String().substring(0, 10)} · ${p.schedule.interval.labelTr}',
                      ),
                      trailing: Wrap(
                        spacing: 4,
                        children: [
                          IconButton(
                            tooltip: 'Occurrence üret',
                            onPressed: _busy
                                ? null
                                : () => _generateForPlan(p.planId),
                            icon: const Icon(Icons.play_arrow),
                          ),
                          IconButton(
                            tooltip: 'Duraklat',
                            onPressed: _busy
                                ? null
                                : () => _service.setPlanStatus(
                                    planId: p.planId,
                                    status: MaintenancePlanStatus.paused,
                                  ),
                            icon: const Icon(Icons.pause),
                          ),
                          IconButton(
                            tooltip: 'İptal',
                            onPressed: _busy
                                ? null
                                : () => _service.setPlanStatus(
                                    planId: p.planId,
                                    status: MaintenancePlanStatus.cancelled,
                                  ),
                            icon: const Icon(Icons.cancel_outlined),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
        if (_message != null) ...[const SizedBox(height: 12), Text(_message!)],
        if (_lastOccurrenceId != null)
          Text(
            'Son ziyaret: $_lastOccurrenceId',
            style: theme.textTheme.bodySmall,
          ),
        const SizedBox(height: 8),
        Text(
          'Otomatik usta ataması kapalı. Mock ödeme yalnızca test ortamında.',
          style: theme.textTheme.bodySmall,
        ),
      ],
    );
  }
}
