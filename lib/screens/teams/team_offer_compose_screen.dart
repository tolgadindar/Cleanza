import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/pricing/cleanza_pricing.dart';
import '../../core/services/service_catalog_id_resolver.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/teams/team_constants.dart';
import '../../core/teams/team_offer_breakdown_builder.dart';
import '../../core/theme/app_theme.dart';
import '../../models/team_member_model.dart';
import '../../models/team_project_package_model.dart';
import '../../services/team_service.dart';

/// Yapılandırılmış ekip teklifi — satırlar kanonik iş paketlerinden üretilir.
class TeamOfferComposeScreen extends ConsumerStatefulWidget {
  const TeamOfferComposeScreen({
    super.key,
    required this.teamId,
    required this.package,
    this.embedded = false,
    this.onDirtyChanged,
  });

  final String teamId;
  final TeamProjectPackageModel package;
  final bool embedded;
  final ValueChanged<bool>? onDirtyChanged;

  @override
  ConsumerState<TeamOfferComposeScreen> createState() =>
      _TeamOfferComposeScreenState();
}

class _TeamOfferComposeScreenState
    extends ConsumerState<TeamOfferComposeScreen> {
  late final TeamOfferBreakdownBuildResult _built;
  late final List<_OfferRowState> _rows;
  final _durationCtrl = TextEditingController();
  final _guaranteeCtrl = TextEditingController(text: '12');
  final _noteCtrl = TextEditingController();
  bool _materialIncluded = false;
  bool _busy = false;
  bool _showTech = false;
  DateTime _start = DateTime.now().add(const Duration(days: 3));

  @override
  void initState() {
    super.initState();
    _built = TeamOfferBreakdownBuilder.build(widget.package);
    _rows = _built.rows
        .map(
          (r) => _OfferRowState(
            meta: r,
            priceCtrl: TextEditingController(),
            daysCtrl: TextEditingController(
              text: '${r.estimatedDurationHint ?? 1}',
            ),
            notesCtrl: TextEditingController(),
            material: r.materialResponsibility,
          ),
        )
        .toList();
    final suggested = TeamOfferBreakdownBuilder.estimateParallelAwareDuration(
      _built.rows,
    );
    _durationCtrl.text = '${suggested > 0 ? suggested : 14}';
  }

  @override
  void dispose() {
    for (final r in _rows) {
      r.dispose();
    }
    _durationCtrl.dispose();
    _guaranteeCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  double get _sum => _rows.fold<double>(0, (a, r) => a + r.price);

  Future<void> _submit(List<TeamMemberModel> members) async {
    if (_rows.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Kanonik iş paketi bulunamadı. Aktif paket yeterliliğini onarın.',
          ),
        ),
      );
      return;
    }

    final seen = <String>{};
    final breakdown = <Map<String, dynamic>>[];
    final roster = <Map<String, dynamic>>[];

    for (final row in _rows) {
      final wpId = row.meta.workPackageId;
      if (wpId.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Eksik workPackageId satırı var')),
        );
        return;
      }
      if (!seen.add(wpId)) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Yinelenen iş paketi: ${row.meta.titleTr}')),
        );
        return;
      }

      final price = row.price;
      final includedElsewhere = row.includedInAnother;
      if (price <= 0 && !includedElsewhere) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${row.meta.titleTr} için işçilik bedeli girin'),
          ),
        );
        return;
      }
      if (includedElsewhere &&
          (row.includedInId == null || row.includedInId!.isEmpty)) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              '${row.meta.titleTr}: ücretsiz satır için bağlı paket gerekli',
            ),
          ),
        );
        return;
      }

      final days = int.tryParse(row.daysCtrl.text.trim()) ?? 0;
      if (days <= 0) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('${row.meta.titleTr}: süre pozitif olmalı')),
        );
        return;
      }

      if (row.selectedMemberIds.isEmpty && !includedElsewhere) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${row.meta.titleTr}: sorumlu ekip üyesi seçin'),
          ),
        );
        return;
      }

      breakdown.add({
        'workPackageId': wpId,
        'phaseId': row.meta.phaseId,
        'categoryId': row.meta.categoryId,
        'serviceId': row.meta.serviceId,
        'title': row.meta.titleTr,
        'titleSnapshot': row.meta.titleTr,
        'scopeSummarySnapshot': row.meta.scopeSummary,
        'providerPrice': includedElsewhere ? 0.0 : price,
        'estimatedDays': days,
        'assignedQualifiedMemberIds': row.selectedMemberIds.toList(),
        'materialIncluded':
            row.material == WorkPackageMaterialResponsibility.teamProvides,
        'materialResponsibility': row.material.storageValue,
        if (includedElsewhere)
          'includedInAnotherWorkPackageId': row.includedInId,
        if (row.notesCtrl.text.trim().isNotEmpty)
          'notes': row.notesCtrl.text.trim(),
      });

      for (final mid in row.selectedMemberIds) {
        roster.add({
          'userId': mid,
          'workPackageId': wpId,
          'serviceId': row.meta.serviceId,
          'categoryId': row.meta.categoryId,
          'role': 'candidate',
        });
      }
    }

    final duration = int.tryParse(_durationCtrl.text) ?? 0;
    if (duration <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Tahmini proje süresi pozitif olmalı')),
      );
      return;
    }

    final minSequential =
        TeamOfferBreakdownBuilder.estimateParallelAwareDuration(
          _rows.map((r) {
            final d = int.tryParse(r.daysCtrl.text) ?? 1;
            return TeamOfferWorkPackageRow(
              workPackageId: r.meta.workPackageId,
              titleTr: r.meta.titleTr,
              categoryId: r.meta.categoryId,
              serviceId: r.meta.serviceId,
              phaseIndex: r.meta.phaseIndex,
              sequenceIndex: r.meta.sequenceIndex,
              canStartInParallel: r.meta.canStartInParallel,
              estimatedDurationHint: d,
            );
          }).toList(),
        );
    if (duration < minSequential) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Toplam süre en az $minSequential gün olmalı (sıralı/paralel plan).',
          ),
        ),
      );
      return;
    }

    if (_start.isBefore(DateTime.now().subtract(const Duration(days: 1)))) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Başlangıç tarihi geçersiz')),
      );
      return;
    }

    setState(() => _busy = true);
    try {
      await ref
          .read(teamServiceProvider)
          .submitTeamProjectOffer(
            packageId: widget.package.packageId,
            teamId: widget.teamId,
            providerProjectPrice: _sum,
            tradeBreakdown: breakdown,
            workPackageBreakdown: breakdown,
            estimatedDurationDays: duration,
            proposedStartDate: _start,
            materialIncluded: _materialIncluded,
            guaranteeDays: int.tryParse(_guaranteeCtrl.text) ?? 0,
            generalNote: _noteCtrl.text.trim().isEmpty
                ? null
                : _noteCtrl.text.trim(),
            candidateRoster: roster,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Ekip teklifi gönderildi.')));
      Navigator.pop(context);
    } catch (e) {
      if (!mounted) return;
      final msg = e.toString();
      final friendly =
          RegExp(r'message:\s*([^,\]]+)').firstMatch(msg)?.group(1)?.trim() ??
          msg.replaceFirst('Exception: ', '');
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(friendly)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  List<TeamMemberModel> _candidatesFor(
    TeamOfferWorkPackageRow meta,
    List<TeamMemberModel> members,
  ) {
    final sid = meta.serviceId;
    final pkg = widget.package;
    final superTestBoundary =
        pkg.isTestData &&
        (pkg.testRunId?.isNotEmpty ?? false) &&
        pkg.testRunId == SuperTestSession.activeSuperTestRunId;

    return members.where((m) {
      if (m.membershipStatus != TeamMembershipStatus.active) return false;
      if (superTestBoundary) return true;
      if (sid.isEmpty || sid == 'unknown') return true;
      final caps = <String>{
        ...m.specialtyCategoryIds,
        ...m.specialtyServiceIds,
      };
      final canonical = ServiceCatalogIdResolver.normalizeRequirementList(caps);
      return canonical.contains(sid) ||
          caps.any(
            (c) =>
                ServiceCatalogIdResolver.resolveServiceId(c) == sid || c == sid,
          );
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final pricing = _sum > 0 ? CleanzaPricing.calculate(_sum) : null;
    final isLocal = kDebugMode || kIsWeb;

    final content = StreamBuilder<List<TeamMemberModel>>(
      stream: ref.read(teamServiceProvider).watchMembers(widget.teamId),
      builder: (context, memSnap) {
        final members = memSnap.data ?? const <TeamMemberModel>[];
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (!widget.embedded)
              Text(
                widget.package.projectTitle ?? 'Proje',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 18,
                ),
              )
            else
              Text(
                widget.package.projectTitle ?? 'Proje',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 18,
                ),
              ),
            const SizedBox(height: 8),
            Text(
              '${widget.package.district ?? '-'} · ${_rows.length} iş paketi',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
              ),
            ),
            if (_rows.isEmpty) ...[
              const SizedBox(height: 16),
              Text(
                'Bu paket için kanonik iş paketi satırı üretilemedi. '
                'requiredTrades ile teklif oluşturulmaz. '
                'Test Merkezi → Aktif Paket Yeterliliğini Onar.',
                style: TextStyle(
                  color: AppTheme.accentMustard.withValues(alpha: 0.95),
                  height: 1.4,
                ),
              ),
            ],
            const SizedBox(height: 16),
            ..._rows.map((row) {
              final cands = _candidatesFor(row.meta, members);
              return _WorkPackageOfferCard(
                row: row,
                candidates: cands,
                otherPackages: _rows
                    .where(
                      (r) => r.meta.workPackageId != row.meta.workPackageId,
                    )
                    .map((r) => r.meta)
                    .toList(),
                onChanged: () {
                  widget.onDirtyChanged?.call(true);
                  setState(() {});
                },
              );
            }),
            const SizedBox(height: 8),
            Text(
              'İşçilik Toplamı: ${_sum.toStringAsFixed(0)} TL',
              style: const TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w700,
                fontSize: 16,
              ),
            ),
            if (pricing != null) ...[
              const SizedBox(height: 6),
              Text(
                'Beklenen Ekip Hakedişi: ${pricing.providerAmount.toStringAsFixed(0)} TL',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                ),
              ),
              Text(
                'Müşteri toplamı (bilgi): ${pricing.customerTotal.toStringAsFixed(0)} TL',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.65),
                  fontSize: 12,
                ),
              ),
            ],
            const SizedBox(height: 12),
            TextField(
              controller: _durationCtrl,
              keyboardType: TextInputType.number,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Tahmini Proje Süresi (gün)',
              ),
              onChanged: (_) => widget.onDirtyChanged?.call(true),
            ),
            const SizedBox(height: 8),
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'Önerilen başlangıç',
                style: TextStyle(color: AppTheme.textCream),
              ),
              subtitle: Text(
                DateFormat('dd.MM.yyyy').format(_start),
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                ),
              ),
              trailing: IconButton(
                icon: const Icon(
                  Icons.calendar_today,
                  color: AppTheme.accentMustard,
                ),
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: context,
                    initialDate: _start,
                    firstDate: DateTime.now(),
                    lastDate: DateTime.now().add(const Duration(days: 365)),
                  );
                  if (picked != null) {
                    widget.onDirtyChanged?.call(true);
                    setState(() => _start = picked);
                  }
                },
              ),
            ),
            SwitchListTile(
              value: _materialIncluded,
              onChanged: (v) {
                widget.onDirtyChanged?.call(true);
                setState(() => _materialIncluded = v);
              },
              title: const Text(
                'Genel malzeme notu: proje geneli malzeme dahil',
                style: TextStyle(color: AppTheme.textCream, fontSize: 13),
              ),
              activeThumbColor: AppTheme.accentMustard,
            ),
            TextField(
              controller: _guaranteeCtrl,
              keyboardType: TextInputType.number,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'Garanti (ay)'),
              onChanged: (_) => widget.onDirtyChanged?.call(true),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _noteCtrl,
              maxLines: 3,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'Genel not'),
              onChanged: (_) => widget.onDirtyChanged?.call(true),
            ),
            if (isLocal) ...[
              const SizedBox(height: 12),
              TextButton(
                onPressed: () => setState(() => _showTech = !_showTech),
                child: Text(
                  _showTech
                      ? 'Teknik Ayrıntıları Gizle'
                      : 'Teknik Ayrıntıları Göster',
                ),
              ),
              if (_showTech)
                SelectableText(
                  {
                    ..._built.diagnostics,
                    'activeSuperTestRunId':
                        SuperTestSession.activeSuperTestRunId,
                    'testRunIdMatch':
                        widget.package.testRunId ==
                        SuperTestSession.activeSuperTestRunId,
                    'rowCount': _rows.length,
                  }.entries.map((e) => '${e.key}: ${e.value}').join('\n'),
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.55),
                    fontSize: 11,
                    height: 1.35,
                  ),
                ),
            ],
            const SizedBox(height: 20),
            FilledButton(
              onPressed: _busy || _rows.isEmpty ? null : () => _submit(members),
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
                minimumSize: const Size.fromHeight(48),
              ),
              child: _busy
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Teklifi Gönder'),
            ),
          ],
        );
      },
    );

    if (widget.embedded) {
      return ColoredBox(color: AppTheme.backgroundOlive, child: content);
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.teamLeader,
        title: 'Ekip Teklifi Hazırla',
      ),
      body: content,
    );
  }
}

class _OfferRowState {
  _OfferRowState({
    required this.meta,
    required this.priceCtrl,
    required this.daysCtrl,
    required this.notesCtrl,
    required this.material,
  });

  final TeamOfferWorkPackageRow meta;
  final TextEditingController priceCtrl;
  final TextEditingController daysCtrl;
  final TextEditingController notesCtrl;
  WorkPackageMaterialResponsibility material;
  final selectedMemberIds = <String>{};
  bool includedInAnother = false;
  String? includedInId;

  double get price => double.tryParse(priceCtrl.text.replaceAll(',', '.')) ?? 0;

  void dispose() {
    priceCtrl.dispose();
    daysCtrl.dispose();
    notesCtrl.dispose();
  }
}

class _WorkPackageOfferCard extends StatelessWidget {
  const _WorkPackageOfferCard({
    required this.row,
    required this.candidates,
    required this.otherPackages,
    required this.onChanged,
  });

  final _OfferRowState row;
  final List<TeamMemberModel> candidates;
  final List<TeamOfferWorkPackageRow> otherPackages;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final meta = row.meta;
    return Card(
      color: AppTheme.surfaceOlive,
      margin: const EdgeInsets.only(bottom: 14),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              meta.phaseHeader,
              style: TextStyle(
                color: AppTheme.accentMustard.withValues(alpha: 0.95),
                fontWeight: FontWeight.w600,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              meta.titleTr,
              style: const TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 16,
              ),
            ),
            if ((meta.scopeSummary ?? '').isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                'Yapılacaklar',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
              Text(
                meta.scopeSummary!,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  height: 1.35,
                ),
              ),
            ],
            if ((meta.locationsDisplay ?? '').isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Konum: ${meta.locationsDisplay}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
            ],
            if ((meta.quantitiesDisplay ?? '').isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Miktar: ${meta.quantitiesDisplay}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
            ],
            if ((meta.dependencyDisplay ?? '').isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Sonraki / bağlı iş: ${meta.dependencyDisplay}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
            ],
            const SizedBox(height: 10),
            Text(
              'Malzeme: ${row.material.labelTr}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
              ),
            ),
            Wrap(
              spacing: 6,
              children: WorkPackageMaterialResponsibility.values.map((v) {
                final selected = row.material == v;
                return ChoiceChip(
                  label: Text(v.labelTr, style: const TextStyle(fontSize: 11)),
                  selected: selected,
                  onSelected: (_) {
                    row.material = v;
                    onChanged();
                  },
                  selectedColor: AppTheme.accentMustard,
                  labelStyle: TextStyle(
                    color: selected ? Colors.black : AppTheme.textCream,
                  ),
                  backgroundColor: Colors.white10,
                );
              }).toList(),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: row.priceCtrl,
              keyboardType: TextInputType.number,
              enabled: !row.includedInAnother,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'İşçilik Bedeli (TL)',
              ),
              onChanged: (_) => onChanged(),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: row.daysCtrl,
              keyboardType: TextInputType.number,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Tahmini Süre (Gün)',
              ),
              onChanged: (_) => onChanged(),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: row.includedInAnother,
              onChanged: (v) {
                row.includedInAnother = v == true;
                if (!row.includedInAnother) row.includedInId = null;
                onChanged();
              },
              title: Text(
                'Ücretsiz / başka pakete dahil',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontSize: 13,
                ),
              ),
              activeColor: AppTheme.accentMustard,
            ),
            if (row.includedInAnother)
              DropdownButtonFormField<String>(
                initialValue: row.includedInId,
                dropdownColor: AppTheme.surfaceOlive,
                decoration: const InputDecoration(
                  labelText: 'Dahil olduğu iş paketi',
                ),
                items: otherPackages
                    .map(
                      (p) => DropdownMenuItem(
                        value: p.workPackageId,
                        child: Text(
                          p.titleTr,
                          style: const TextStyle(color: AppTheme.textCream),
                        ),
                      ),
                    )
                    .toList(),
                onChanged: (v) {
                  row.includedInId = v;
                  onChanged();
                },
              ),
            const SizedBox(height: 8),
            Text(
              'Sorumlu Ekip Üyeleri',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
                fontWeight: FontWeight.w600,
              ),
            ),
            if (candidates.isEmpty)
              Text(
                'Bu paket için uygun onaylı üye yok',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.6),
                ),
              )
            else
              ...candidates.map((m) {
                final selected = row.selectedMemberIds.contains(m.userId);
                return CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  value: selected,
                  onChanged: (v) {
                    if (v == true) {
                      row.selectedMemberIds.add(m.userId);
                    } else {
                      row.selectedMemberIds.remove(m.userId);
                    }
                    onChanged();
                  },
                  title: Text(
                    m.displayName ?? m.userId,
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  activeColor: AppTheme.accentMustard,
                );
              }),
            TextField(
              controller: row.notesCtrl,
              maxLines: 2,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'Not'),
            ),
          ],
        ),
      ),
    );
  }
}
