import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/fixed_prices/fixed_price_models.dart';
import '../../features/fixed_prices/fixed_price_service.dart';
import '../../features/products/product_install_areas.dart';
import '../../features/products/product_marketplace_models.dart' show formatTry;
import '../../features/products/widgets/product_ui.dart' show SectionCard, mutedText, titleText;
import '../../models/staff_model.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import 'crm_provider_360_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

final fixedPriceEntriesProvider = FutureProvider.autoDispose<FixedPriceStaffList>(
  (ref) => ref.watch(fixedPriceServiceProvider).listForStaff(),
);

/// CRM "Sabit fiyat girişleri": which approved ustas have entered their fixed
/// prices, whom to talk to today and why. The team calls by hand; nothing here
/// sends a message. Opening an usta leads to Usta 360.
class CrmFixedPricesScreen extends ConsumerStatefulWidget {
  const CrmFixedPricesScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<CrmFixedPricesScreen> createState() => _CrmFixedPricesScreenState();
}

class _CrmFixedPricesScreenState extends ConsumerState<CrmFixedPricesScreen> {
  static const _allCities = 'Tüm iller';
  static const _noCity = 'İli yazılmamış';

  String _city = _allCities;

  /// Only the ustas to talk to today.
  bool _callList = false;
  FixedPriceStatus? _status;

  @override
  Widget build(BuildContext context) {
    final entries = ref.watch(fixedPriceEntriesProvider);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Sabit fiyat girişleri'),
      body: entries.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Padding(
          padding: const EdgeInsets.all(16),
          child: CrmQueryErrorCard(
            queryName: 'Sabit fiyat girişleri',
            error: error,
            onRetry: () => ref.invalidate(fixedPriceEntriesProvider),
          ),
        ),
        data: _list,
      ),
    );
  }

  Widget _list(FixedPriceStaffList list) {
    final all = list.ustas;
    final named = {for (final e in all) if (e.city.isNotEmpty) e.city}.toList()
      ..sort(ProductInstallAreas.compareTurkish);
    final cities = [_allCities, ...named, if (all.any((e) => e.city.isEmpty)) _noCity];
    final city = cities.contains(_city) ? _city : _allCities;
    final inCity = [
      for (final e in all)
        if (city == _allCities || e.city == (city == _noCity ? '' : city)) e,
    ];
    final toCall = [
      for (final reason in FixedPriceCallReason.values)
        for (final e in inCity)
          if (e.callReason == reason) e,
    ];
    final visible = _callList
        ? toCall
        : [
            for (final e in inCity)
              if (_status == null || e.status == _status) e,
          ];
    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () => ref.refresh(fixedPriceEntriesProvider.future),
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: visible.isEmpty ? 2 : visible.length + 1,
        itemBuilder: (context, i) {
          if (i == 0) return _filters(cities, city, inCity, toCall.length, list.gaps);
          if (visible.isEmpty) return const CrmEmptyState(message: 'Bu seçimde usta yok.');
          return _EntryTile(
            key: ValueKey('fixed-price-${visible[i - 1].providerId}'),
            entry: visible[i - 1],
            staff: widget.staff,
            onContacted: _callList ? () => _markContacted(visible[i - 1]) : null,
          );
        },
      ),
    );
  }

  Future<void> _markContacted(FixedPriceEntry entry) async {
    try {
      await ref.read(fixedPriceServiceProvider).markContacted(entry.providerId);
      ref.invalidate(fixedPriceEntriesProvider);
    } catch (e) {
      if (mounted) showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
    }
  }

  Widget _gaps(List<FixedPriceGap> gaps) => SectionCard(
        key: const ValueKey('fixed-price-gaps'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            titleText('Müşteri aradı, fiyat yazan usta yoktu'),
            const SizedBox(height: 8),
            for (final gap in gaps.take(5)) mutedText('${gap.title}, ${gap.district} (${gap.city}): ${gap.count} arama'),
          ],
        ),
      );

  Widget _chip(String label, FixedPriceStatus? status, int count) => ChoiceChip(
        label: Text('$label ($count)'),
        labelStyle: Theme.of(context).textTheme.bodyMedium!.copyWith(color: AppTheme.textCream),
        selected: !_callList && _status == status,
        onSelected: (_) => setState(() {
          _callList = false;
          _status = status;
        }),
      );

  Widget _filters(
    List<String> cities,
    String city,
    List<FixedPriceEntry> inCity,
    int callCount,
    List<FixedPriceGap> allGaps,
  ) {
    final gaps = [for (final gap in allGaps) if (city == _allCities || gap.city == city) gap];
    return Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Onaylı olup listedeki işlerden en az birini yapan ustalar. '
              '"Fiyat girdi" için en az bir iş fiyatı ve bir ilçe servis ücreti gerekir.',
              style: TextStyle(color: AppTheme.secondaryGrey),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              key: ValueKey('fixed-price-city-$city'),
              initialValue: city,
              isExpanded: true,
              dropdownColor: AppTheme.surfaceOlive,
              style: Theme.of(context).textTheme.bodyLarge!.copyWith(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'İl', border: OutlineInputBorder()),
              items: [for (final c in cities) DropdownMenuItem(value: c, child: Text(c))],
              onChanged: (c) => setState(() => _city = c ?? city),
            ),
            const SizedBox(height: 12),
            SectionCard(
              key: const ValueKey('fixed-price-reminder-counts'),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  titleText('Ana ekrandaki hatırlatma kartı'),
                  const SizedBox(height: 8),
                  mutedText('Kartı gören usta: ${inCity.where((e) => e.sawReminder).length}'),
                  mutedText('Butona basan usta: ${inCity.where((e) => e.openedFromReminder).length}'),
                  mutedText('Kartı gördükten sonra fiyat girişini tamamlayan usta: '
                      '${inCity.where((e) => e.completedAfterReminder).length}'),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ChoiceChip(
                  label: Text('Bugün aranacaklar ($callCount)'),
                  labelStyle: Theme.of(context).textTheme.bodyMedium!.copyWith(color: AppTheme.textCream),
                  selected: _callList,
                  onSelected: (_) => setState(() => _callList = true),
                ),
                _chip('Hepsi', null, inCity.length),
                for (final status in FixedPriceStatus.values)
                  _chip(status.label, status, inCity.where((e) => e.status == status).length),
              ],
            ),
            if (gaps.isNotEmpty) ...[const SizedBox(height: 12), _gaps(gaps)],
          ],
        ),
      );
  }
}

class _EntryTile extends StatelessWidget {
  const _EntryTile({super.key, required this.entry, required this.staff, this.onContacted});

  final FixedPriceEntry entry;
  final StaffModel staff;

  /// On the call list: the usta was spoken to.
  final Future<void> Function()? onContacted;

  @override
  Widget build(BuildContext context) {
    final muted = TextStyle(color: AppTheme.secondaryGrey, height: 1.4);
    final saved = entry.confirmedAt;
    String two(int v) => v.toString().padLeft(2, '0');
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ExpansionTile(
        shape: const Border(),
        title: Text(entry.name, style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
        subtitle: Text('${entry.services.join(', ')}${entry.tier.isEmpty ? '' : ' · ${entry.tier}'}\n${onContacted == null ? entry.summary : entry.callText}', style: muted),
        trailing: CrmStatusChip(
          label: entry.status.label,
          color: switch (entry.status) {
            FixedPriceStatus.ready => Colors.green,
            FixedPriceStatus.partial => Colors.orange,
            FixedPriceStatus.none => Colors.redAccent,
          },
        ),
        childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
        expandedAlignment: Alignment.topLeft,
        expandedCrossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (entry.prices.isNotEmpty || entry.fees.isNotEmpty)
            Text('Ustaya ödenecek tutarlar:', style: muted),
          for (final p in entry.prices.entries) Text('${p.key}: ${formatTry(p.value)}', style: muted),
          if (entry.fees.isNotEmpty)
            Text(
              'Servis ücreti: ${[
                for (final f in entry.fees.entries) '${f.key} ${f.value == 0 ? 'ücretsiz' : formatTry(f.value)}',
              ].join(', ')}',
              style: muted,
            ),
          if (saved != null)
            Text('Son kayıt: ${two(saved.day)}.${two(saved.month)}.${saved.year}', style: muted),
          Text('Son 30 gün: ${entry.seen} gösterim, ${entry.orders} sipariş', style: muted),
          if (entry.stale) Text('60 gündür onaylanmadı, müşteri göremiyor', style: muted),
          Text(
            entry.openedFromReminder
                ? 'Hatırlatma kartının butonuna bastı'
                : entry.sawReminder
                    ? 'Hatırlatma kartını gördü, butona basmadı'
                    : 'Hatırlatma kartını henüz görmedi',
            style: muted,
          ),
          if (onContacted != null)
            FilledButton(onPressed: onContacted, child: const Text('Görüşüldü, 7 gün listeden çıkar')),
          TextButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => CrmProvider360Screen(
                  staff: staff,
                  providerId: entry.providerId,
                  initialName: entry.name,
                ),
              ),
            ),
            child: const Text('Ustayı aç'),
          ),
        ],
      ),
    );
  }
}
