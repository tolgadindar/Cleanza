import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../features/products/crm_product_tracking.dart';
import '../../features/products/product_marketplace_models.dart';
import '../../features/products/product_marketplace_service.dart';
import '../../features/products/screens/seller_products_screen.dart';
import '../../features/products/widgets/crm_product_listing_review_card.dart';
import '../../features/products/widgets/product_ui.dart';
import '../../models/staff_model.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import 'crm_provider_360_screen.dart';

/// CRM "Ürünler": kim hangi ürünü ekledi, hangi durumda, nerede takıldı.
///
/// İki görünüm: İlanlar (ilan bazında, süzgeçli) ve Satıcılar (usta bazında
/// özet). Hesaplar `crm_product_tracking.dart`'ta; onay/red yine
/// `reviewProductListing` callable'ı (providers.approve) ile.
class CrmProductsScreen extends StatefulWidget {
  const CrmProductsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmProductsScreen> createState() => _CrmProductsScreenState();
}

class _CrmProductsScreenState extends State<CrmProductsScreen>
    with SingleTickerProviderStateMixin {
  final _service = ProductMarketplaceService.instance;
  late final Stream<List<ProductListing>> _listings = _service.watchAllListingsForCrm();
  late final Stream<Set<String>> _zones = _service.watchSellersWithInstallZones();
  late final Stream<List<ProductOrderView>> _orders = _service.watchProductOrdersForStaff();
  late final TabController _tabs = TabController(length: 2, vsync: this);
  final _search = TextEditingController();
  CrmProductFilter _filter = const CrmProductFilter();

  @override
  void dispose() {
    _tabs.dispose();
    _search.dispose();
    super.dispose();
  }

  void _set(CrmProductFilter f) => setState(() => _filter = f);

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<Set<String>>(
      stream: _zones,
      builder: (context, zoneSnap) => StreamBuilder<List<ProductListing>>(
        stream: _listings,
        builder: (context, snap) {
          if (snap.hasError) {
            return _message('Ürünler okunamadı: ${snap.error}');
          }
          if (!snap.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final listings = snap.data!;
          final board = CrmProductBoard(
            listings: listings,
            sellersWithZones: zoneSnap.data ?? const <String>{},
            now: DateTime.now(),
          );
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SummaryStrip(
                summary: board.summary(includeTest: _filter.includeTest),
                filter: _filter,
                onFilter: (f) {
                  _set(f);
                  _tabs.animateTo(0);
                },
              ),
              if (listings.length >= ProductMarketplaceService.crmListingLimit)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Text(
                    'Liste ${ProductMarketplaceService.crmListingLimit} ilanla sınırlı; '
                    'sayılar eksik olabilir.',
                    style: TextStyle(color: CleanzaColors.error, fontSize: 12),
                  ),
                ),
              StreamBuilder<List<ProductOrderView>>(
                stream: _orders,
                builder: (_, orders) => InvoiceMissingNotice(
                  orders: (orders.data ?? const <ProductOrderView>[])
                      .where((o) => o.invoiceMissing && (_filter.includeTest || !o.isTestData))
                      .toList(),
                  sellerNames: {for (final l in listings) l.providerId: l.providerName},
                ),
              ),
              TabBar(
                controller: _tabs,
                labelColor: AppTheme.accentMustard,
                unselectedLabelColor: AppTheme.secondaryGrey,
                indicatorColor: AppTheme.accentMustard,
                tabs: const [Tab(text: 'İlanlar'), Tab(text: 'Satıcılar')],
              ),
              Expanded(
                child: TabBarView(
                  controller: _tabs,
                  children: [
                    _listingsTab(board),
                    _sellersTab(board),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _listingsTab(CrmProductBoard board) {
    final items = board.filtered(_filter);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _FilterBar(
          filter: _filter,
          search: _search,
          onChanged: _set,
          sellerName: _filter.providerId == null
              ? null
              : board
                    .scope(includeTest: true)
                    .where((l) => l.providerId == _filter.providerId)
                    .map((l) => l.providerName)
                    .firstOrNull,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: Text(
            '${items.length} ilan',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
        ),
        Expanded(
          child: items.isEmpty
              ? _message('Bu süzgece uyan ilan yok.')
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, i) => _ListingTile(
                    listing: items[i],
                    flags: board.flagsOf(items[i]),
                    now: board.now,
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => CrmProductDetailScreen(
                          staff: widget.staff,
                          listingId: items[i].id,
                        ),
                      ),
                    ),
                  ),
                ),
        ),
      ],
    );
  }

  Widget _sellersTab(CrmProductBoard board) {
    final rows = board.sellers(includeTest: _filter.includeTest);
    if (rows.isEmpty) return _message('Henüz ürün ekleyen usta yok.');
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      itemCount: rows.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (_, i) => _SellerTile(
        row: rows[i],
        now: board.now,
        onTap: () {
          _set(CrmProductFilter(
            providerId: rows[i].providerId,
            includeTest: _filter.includeTest,
          ));
          _tabs.animateTo(0);
        },
      ),
    );
  }

  Widget _message(String text) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Text(text, textAlign: TextAlign.center, style: TextStyle(color: AppTheme.secondaryGrey)),
    ),
  );
}

/// Completed product orders whose seller has not uploaded the buyer's invoice.
/// A reminder only: the payout does not depend on it.
class InvoiceMissingNotice extends StatelessWidget {
  const InvoiceMissingNotice({super.key, required this.orders, required this.sellerNames});

  final List<ProductOrderView> orders;
  final Map<String, String> sellerNames;

  @override
  Widget build(BuildContext context) {
    if (orders.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: ExpansionTile(
        tilePadding: EdgeInsets.zero,
        leading: Icon(Icons.receipt_long_outlined, color: CleanzaColors.error),
        title: Text(
          'Faturası yüklenmemiş sipariş: ${orders.length}',
          style: TextStyle(color: CleanzaColors.error, fontSize: 14),
        ),
        children: [
          for (final o in orders.take(10))
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  '${sellerNames[o.sellerId] ?? 'Usta'} · ${o.title} · ${formatDateTimeTr(o.createdAt)}',
                  style: TextStyle(color: AppTheme.textCream, fontSize: 13),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _SummaryStrip extends StatelessWidget {
  const _SummaryStrip({required this.summary, required this.filter, required this.onFilter});

  final CrmProductSummary summary;
  final CrmProductFilter filter;
  final ValueChanged<CrmProductFilter> onFilter;

  @override
  Widget build(BuildContext context) {
    final base = CrmProductFilter(includeTest: filter.includeTest);
    final oldest = summary.oldestPendingWait;
    Widget stat(String label, String value, CrmProductFilter target, {bool warn = false, String? hint}) {
      final selected = filter.status == target.status &&
          filter.onlyAttention == target.onlyAttention &&
          filter.providerId == null;
      return _StatTile(
        label: label,
        value: value,
        hint: hint,
        warn: warn,
        selected: selected,
        onTap: () => onFilter(target),
      );
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          stat('Toplam ilan', '${summary.total}', base, hint: '${summary.sellers} usta'),
          stat(
            'Onay bekliyor',
            '${summary.count(CrmProductStatus.pending)}',
            base.copyWith(status: () => CrmProductStatus.pending),
            warn: summary.count(CrmProductStatus.pending) > 0,
            hint: oldest == null ? null : 'en eski ${crmWaitLabel(oldest)}',
          ),
          stat('Yayında', '${summary.count(CrmProductStatus.active)}',
              base.copyWith(status: () => CrmProductStatus.active),
              hint: summary.outOfStock > 0 ? '${summary.outOfStock} stokta yok' : null),
          stat('Durduruldu', '${summary.count(CrmProductStatus.paused)}',
              base.copyWith(status: () => CrmProductStatus.paused)),
          stat('Reddedildi', '${summary.count(CrmProductStatus.rejected)}',
              base.copyWith(status: () => CrmProductStatus.rejected)),
          stat('Dikkat', '${summary.attention}', base.copyWith(onlyAttention: true),
              warn: summary.attention > 0, hint: 'takılan ilanlar'),
          _StatTile(
            label: 'Satış',
            value: '${summary.totalSales}',
            hint: '${summary.used} ikinci el · ${summary.staffAdded} ekip ekledi',
          ),
        ],
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.label,
    required this.value,
    this.hint,
    this.warn = false,
    this.selected = false,
    this.onTap,
  });

  final String label;
  final String value;
  final String? hint;
  final bool warn;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final accent = warn ? CleanzaColors.error : AppTheme.accentMustard;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 150,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: selected ? accent.withValues(alpha: 0.16) : AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: accent.withValues(alpha: selected ? 0.9 : 0.3)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12)),
            const SizedBox(height: 4),
            Text(value, style: TextStyle(color: accent, fontSize: 22, fontWeight: FontWeight.w800)),
            if (hint != null)
              Text(hint!, style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7), fontSize: 11)),
          ],
        ),
      ),
    );
  }
}

class _FilterBar extends StatelessWidget {
  const _FilterBar({
    required this.filter,
    required this.search,
    required this.onChanged,
    required this.sellerName,
  });

  final CrmProductFilter filter;
  final TextEditingController search;
  final ValueChanged<CrmProductFilter> onChanged;
  final String? sellerName;

  @override
  Widget build(BuildContext context) {
    final cream = TextStyle(color: AppTheme.textCream);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          SizedBox(
            width: 260,
            child: TextField(
              controller: search,
              style: cream,
              onChanged: (v) => onChanged(filter.copyWith(query: v)),
              decoration: InputDecoration(
                isDense: true,
                hintText: 'Ürün, usta ya da ilan no',
                hintStyle: TextStyle(color: AppTheme.secondaryGrey),
                prefixIcon: Icon(Icons.search, color: AppTheme.accentMustard),
                border: const OutlineInputBorder(),
              ),
            ),
          ),
          _drop<String>(
            value: filter.status,
            hint: 'Tüm durumlar',
            items: {for (final s in CrmProductStatus.ordered) s: CrmProductStatus.label(s)},
            onChanged: (v) => onChanged(filter.copyWith(status: () => v)),
          ),
          _drop<String>(
            value: filter.productType,
            hint: 'Tüm kategoriler',
            items: {for (final t in ProductMarketplace.types.keys) t: ProductMarketplace.typeLabel(t)},
            onChanged: (v) => onChanged(filter.copyWith(productType: () => v)),
          ),
          _drop<String>(
            value: filter.condition,
            hint: 'Sıfır + 2. el',
            items: const {'new': 'Sıfır', 'used': '2. el'},
            onChanged: (v) => onChanged(filter.copyWith(condition: () => v)),
          ),
          FilterChip(
            label: const Text('Yalnız dikkat isteyenler'),
            selected: filter.onlyAttention,
            onSelected: (v) => onChanged(filter.copyWith(onlyAttention: v)),
          ),
          FilterChip(
            label: const Text('Test verisini göster'),
            selected: filter.includeTest,
            onSelected: (v) => onChanged(filter.copyWith(includeTest: v)),
          ),
          if (sellerName != null)
            InputChip(
              label: Text('Usta: $sellerName'),
              onDeleted: () => onChanged(filter.copyWith(providerId: () => null)),
            ),
        ],
      ),
    );
  }

  Widget _drop<T>({
    required T? value,
    required String hint,
    required Map<T, String> items,
    required ValueChanged<T?> onChanged,
  }) {
    return DropdownButton<T?>(
      value: value,
      dropdownColor: AppTheme.surfaceOlive,
      style: TextStyle(color: AppTheme.textCream),
      hint: Text(hint, style: TextStyle(color: AppTheme.textCream)),
      items: [
        DropdownMenuItem<T?>(value: null, child: Text(hint)),
        ...items.entries.map((e) => DropdownMenuItem<T?>(value: e.key, child: Text(e.value))),
      ],
      onChanged: onChanged,
    );
  }
}

Color _statusColor(String status) => switch (status) {
  CrmProductStatus.active => CleanzaColors.success,
  CrmProductStatus.pending => AppTheme.accentMustard,
  CrmProductStatus.rejected => CleanzaColors.error,
  _ => AppTheme.secondaryGrey,
};

class _Pill extends StatelessWidget {
  const _Pill(this.text, this.color);
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
    decoration: BoxDecoration(
      color: color.withValues(alpha: 0.16),
      borderRadius: BorderRadius.circular(8),
      border: Border.all(color: color.withValues(alpha: 0.6)),
    ),
    child: Text(text, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w700)),
  );
}

class _ListingTile extends StatelessWidget {
  const _ListingTile({required this.listing, required this.flags, required this.now, required this.onTap});

  final ProductListing listing;
  final List<CrmProductFlag> flags;
  final DateTime now;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = listing;
    final pending = l.status == CrmProductStatus.pending;
    final since = pending ? (l.submittedAt ?? l.createdAt) : (l.updatedAt ?? l.createdAt);
    final timeText = since == null
        ? ''
        : pending
        ? '${crmWaitLabel(now.difference(since))} bekliyor'
        : 'son değişiklik ${formatDateTimeTr(since)}';
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: SectionCard(
        padding: const EdgeInsets.all(10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 64,
              height: 64,
              child: l.images.isEmpty
                  ? Icon(Icons.image_not_supported_outlined, color: AppTheme.secondaryGrey)
                  : ProductImage(url: l.images.first, height: 64, radius: 8),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.title.isEmpty ? '(başlıksız)' : l.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
                  ),
                  Text(
                    '${l.providerName} · ${l.typeLabel}'
                    '${l.subTypeLabel.isEmpty ? '' : ' · ${l.subTypeLabel}'}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                  ),
                  const SizedBox(height: 4),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: [
                      _Pill(CrmProductStatus.label(l.status), _statusColor(l.status)),
                      if (l.isUsed) _Pill('2. el', CleanzaColors.info),
                      if (l.createdByStaffUid != null) _Pill('Ekip ekledi', CleanzaColors.info),
                      if (l.isTestData) _Pill('TEST', AppTheme.secondaryGrey),
                      for (final f in flags) _Pill(f.label, CleanzaColors.error),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  formatTry(l.customerBasePrice),
                  style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800),
                ),
                Text('${l.salesCount} satış', style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12)),
                if (timeText.isNotEmpty)
                  Text(timeText, style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _SellerTile extends StatelessWidget {
  const _SellerTile({required this.row, required this.now, required this.onTap});

  final CrmProductSellerRow row;
  final DateTime now;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final parts = [
      for (final s in CrmProductStatus.ordered)
        if (row.count(s) > 0) '${row.count(s)} ${CrmProductStatus.label(s).toLowerCase()}',
    ];
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: SectionCard(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(row.providerName, style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                  Text(
                    '${row.listingCount} ilan · ${parts.join(' · ')} · ${row.totalSales} satış',
                    style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                  ),
                  Text(
                    'İlk ürün ${formatDateTimeTr(row.firstAddedAt)} · son hareket '
                    '${formatDateTimeTr(row.lastActivityAt)}',
                    style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
                  ),
                  const SizedBox(height: 4),
                  Wrap(
                    spacing: 6,
                    children: [
                      if (!row.hasZones) _Pill('Montaj ilçesi yok', CleanzaColors.error),
                      if (row.attention > 0) _Pill('${row.attention} ilan dikkat istiyor', CleanzaColors.error),
                    ],
                  ),
                ],
              ),
            ),
            Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
          ],
        ),
      ),
    );
  }
}

/// Tek ilanın bütün ayrıntısı: görseller, fiyat kırılımı, zaman çizelgesi,
/// satıcı durumu, bu ilandan verilen siparişler ve (yetki varsa) onay/red.
class CrmProductDetailScreen extends StatelessWidget {
  const CrmProductDetailScreen({super.key, required this.staff, required this.listingId});

  final StaffModel staff;
  final String listingId;

  @override
  Widget build(BuildContext context) {
    final service = ProductMarketplaceService.instance;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Ürün ayrıntısı'),
      body: StreamBuilder<ProductListing?>(
        stream: service.watchListing(listingId),
        builder: (context, snap) {
          if (snap.hasError) {
            return Center(child: Text('Okunamadı: ${snap.error}', style: TextStyle(color: AppTheme.textCream)));
          }
          if (!snap.hasData) return const Center(child: CircularProgressIndicator());
          final l = snap.data;
          if (l == null) {
            return Center(child: Text('İlan bulunamadı (silinmiş olabilir).', style: TextStyle(color: AppTheme.textCream)));
          }
          return StreamBuilder<Set<String>>(
            stream: service.watchSellersWithInstallZones(),
            builder: (context, zoneSnap) {
              final hasZones = zoneSnap.data?.contains(l.providerId) ?? true;
              final flags = crmProductFlags(l, sellerHasZones: hasZones, now: DateTime.now());
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _header(l, flags),
                  const SizedBox(height: 12),
                  if (l.status == CrmProductStatus.pending &&
                      CrmPermissionGuard.canReviewProviderCapabilities(staff)) ...[
                    _ReviewActions(listingId: l.id),
                    const SizedBox(height: 12),
                  ],
                  if (l.status == CrmProductStatus.active &&
                      CrmPermissionGuard.canReviewProviderCapabilities(staff)) ...[
                    ShowcaseFeatureAction(listing: l),
                    const SizedBox(height: 12),
                  ],
                  _ProductInfo(listing: l),
                  const SizedBox(height: 12),
                  _PriceInfo(listing: l),
                  const SizedBox(height: 12),
                  _Timeline(listing: l, staff: staff),
                  const SizedBox(height: 12),
                  _SellerInfo(staff: staff, listing: l, hasZones: hasZones),
                  const SizedBox(height: 12),
                  _ListingOrders(listing: l),
                ],
              );
            },
          );
        },
      ),
    );
  }

  Widget _header(ProductListing l, List<CrmProductFlag> flags) => SectionCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (l.images.isNotEmpty)
          SizedBox(
            height: 140,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: l.images.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, i) => SizedBox(width: 140, child: ProductImage(url: l.images[i], height: 140, radius: 10)),
            ),
          ),
        const SizedBox(height: 10),
        titleText(l.title.isEmpty ? '(başlıksız)' : l.title),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          runSpacing: 4,
          children: [
            _Pill(CrmProductStatus.label(l.status), _statusColor(l.status)),
            _Pill(l.inStock ? 'Stokta' : 'Stokta yok', l.inStock ? CleanzaColors.success : CleanzaColors.error),
            if (l.isUsed) _Pill('2. el', CleanzaColors.info),
            if (l.featured) _Pill('Öne çıkan', CleanzaColors.info),
            if (l.isTestData) _Pill('TEST', AppTheme.secondaryGrey),
            for (final f in flags) _Pill(f.label, CleanzaColors.error),
          ],
        ),
        if (l.status == CrmProductStatus.rejected && (l.rejectionReason ?? '').isNotEmpty) ...[
          const SizedBox(height: 6),
          Text('Red nedeni: ${l.rejectionReason}', style: TextStyle(color: CleanzaColors.error)),
        ],
        const SizedBox(height: 4),
        SelectableText('İlan no: ${l.id}', style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11)),
      ],
    ),
  );
}

Widget _row(String label, String value, {Widget? suffix}) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 3),
  child: Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(width: 190, child: Text(label, style: TextStyle(color: AppTheme.secondaryGrey))),
      Expanded(
        child: suffix == null
            ? SelectableText(value, style: TextStyle(color: AppTheme.textCream))
            : Wrap(children: [Text(value, style: TextStyle(color: AppTheme.textCream)), suffix]),
      ),
    ],
  ),
);

class _ProductInfo extends StatelessWidget {
  const _ProductInfo({required this.listing});
  final ProductListing listing;

  @override
  Widget build(BuildContext context) {
    final l = listing;
    final regulated = ProductMarketplace.typeInfo(l.productType).regulatedNote;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('Ürün'),
          const SizedBox(height: 6),
          _row('Kategori', l.typeLabel),
          _row('Alt tür', l.subTypeLabel.isEmpty ? '—' : l.subTypeLabel),
          _row('Ölçü', l.dimensions.isEmpty ? '—' : l.dimensions),
          _row('Durum', l.isUsed ? 'İkinci el' : 'Sıfır'),
          if (l.usedDetails case final d?) ...[
            _row('Kullanım süresi', UsedProductDetails.formatMonths(d.usageMonths)),
            _row('Kusur beyanı', d.defects),
            _row('Usta garantisi', '${d.warrantyMonths} ay'),
          ],
          _row('Görsel', '${l.images.length} adet'),
          _row('Değerlendirme', l.ratingAvg == null ? 'yok' : '${l.ratingAvg!.toStringAsFixed(1)} (${l.ratingCount})'),
          if (regulated != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(regulated, style: TextStyle(color: AppTheme.accentMustard, fontSize: 12)),
            ),
          if (l.description.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(l.description, style: TextStyle(color: AppTheme.textCream)),
          ],
        ],
      ),
    );
  }
}

class _PriceInfo extends StatelessWidget {
  const _PriceInfo({required this.listing});
  final ProductListing listing;

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      child: FutureBuilder<Map<String, dynamic>>(
        future: ProductMarketplaceService.instance.sellerPrices(listing.id),
        builder: (context, snap) {
          final p = snap.data ?? const <String, dynamic>{};
          String money(dynamic v) => v is num ? formatTry(v) : '—';
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              titleText('Fiyat'),
              const SizedBox(height: 6),
              _row('Ustanın ürün fiyatı', snap.hasError ? 'okunamadı' : money(p['productPrice'])),
              _row('Ek montaj ücreti', snap.hasError ? 'okunamadı' : money(p['extraInstallFee'])),
              _row('Müşteri fiyatı (montajsız)', formatTry(listing.customerBasePrice)),
              Text(
                'Müşteri fiyatına komisyon ve KDV dahil; ilçe montaj ücreti ayrıca eklenir.',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Timeline extends StatelessWidget {
  const _Timeline({required this.listing, required this.staff});
  final ProductListing listing;
  final StaffModel staff;

  @override
  Widget build(BuildContext context) {
    final l = listing;
    final reviewLabel = l.status == CrmProductStatus.rejected ? 'Reddedildi' : 'Son karar';
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('Zaman çizelgesi'),
          const SizedBox(height: 6),
          _row(
            'İlk eklenme',
            formatDateTimeTr(l.createdAt),
            suffix: l.createdByStaffUid == null
                ? Text(' · usta', style: TextStyle(color: AppTheme.textCream))
                : _StaffName(uid: l.createdByStaffUid!, me: staff, prefix: ' · ekip ekledi: '),
          ),
          _row('Son onaya gönderim', formatDateTimeTr(l.submittedAt)),
          _row('Onaylandı (yayına ilk çıkış)', formatDateTimeTr(l.approvedAt)),
          _row(
            reviewLabel,
            formatDateTimeTr(l.reviewedAt),
            suffix: l.reviewedBy == null ? null : _StaffName(uid: l.reviewedBy!, me: staff, prefix: ' · '),
          ),
          _row(
            'Son değişiklik',
            formatDateTimeTr(l.updatedAt),
            suffix: l.lastEditedByStaffUid == null
                ? null
                : _StaffName(uid: l.lastEditedByStaffUid!, me: staff, prefix: ' · ekip: '),
          ),
        ],
      ),
    );
  }
}

/// Personel uid'ini ada çevirir; okunamazsa kısa kimlik gösterir.
class _StaffName extends StatelessWidget {
  const _StaffName({required this.uid, required this.me, required this.prefix});
  final String uid;
  final StaffModel me;
  final String prefix;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(color: AppTheme.textCream);
    if (uid == me.uid) {
      final own = (me.displayName ?? '').trim().isNotEmpty ? me.displayName!.trim() : me.email;
      return Text('$prefix$own (siz)', style: style);
    }
    final short = 'personel ${uid.length > 8 ? uid.substring(0, 8) : uid}';
    return FutureBuilder<String?>(
      future: ProductMarketplaceService.instance.staffDisplayName(uid),
      builder: (_, snap) => Text('$prefix${snap.data ?? short}', style: style),
    );
  }
}

class _SellerInfo extends StatelessWidget {
  const _SellerInfo({required this.staff, required this.listing, required this.hasZones});
  final StaffModel staff;
  final ProductListing listing;
  final bool hasZones;

  @override
  Widget build(BuildContext context) {
    final l = listing;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('Satıcı'),
          const SizedBox(height: 6),
          _row('Usta', l.providerName),
          _row('Montaj ilçeleri', hasZones ? 'tanımlı' : 'TANIMLI DEĞİL — müşteri sipariş veremez'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                icon: const Icon(Icons.person_search_outlined),
                label: const Text('Usta 360'),
                onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                  builder: (_) => CrmProvider360Screen(
                    staff: staff,
                    providerId: l.providerId,
                    initialName: l.providerName,
                  ),
                )),
              ),
              if (CrmPermissionGuard.canReviewProviderCapabilities(staff))
                OutlinedButton.icon(
                  icon: const Icon(Icons.inventory_2_outlined),
                  label: const Text('Usta adına ürün / ilçe düzenle'),
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => StaffSellerProductsScreen(
                      providerId: l.providerId,
                      providerName: l.providerName,
                    ),
                  )),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ListingOrders extends StatelessWidget {
  const _ListingOrders({required this.listing});
  final ProductListing listing;

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      child: StreamBuilder<List<ProductOrderView>>(
        stream: ProductMarketplaceService.instance.watchSellerOrdersForStaff(listing.providerId),
        builder: (context, snap) {
          final orders = (snap.data ?? const <ProductOrderView>[])
              .where((o) => o.items.any((i) => i.listingId == listing.id))
              .toList();
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              titleText('Bu üründen siparişler (${orders.length})'),
              const SizedBox(height: 6),
              if (snap.hasError)
                Text('Siparişler okunamadı.', style: TextStyle(color: CleanzaColors.error))
              else if (!snap.hasData)
                const LinearProgressIndicator()
              else if (orders.isEmpty)
                mutedText('Henüz sipariş yok.')
              else
                for (final o in orders)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${formatDateTimeTr(o.createdAt)} · ${o.district} · '
                            '${o.items.where((i) => i.listingId == listing.id).fold<int>(0, (s, i) => s + i.quantity)} adet',
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                        ),
                        if (o.invoiceMissing) ...[
                          Text('Fatura yüklenmedi', style: TextStyle(color: CleanzaColors.error, fontSize: 12)),
                          const SizedBox(width: 8),
                        ],
                        StageChip(label: o.stage.customerLabel, stage: o.stage),
                      ],
                    ),
                  ),
            ],
          );
        },
      ),
    );
  }
}

/// Yayındaki ürünü müşteri vitrininde (ürün sayfalarının altı ve tüm ürünler
/// sayfası) en başa alır. Satış verisi azken sıralamayı ekip belirler.
class ShowcaseFeatureAction extends StatefulWidget {
  const ShowcaseFeatureAction({super.key, required this.listing, this.onChange});

  final ProductListing listing;

  /// Test için: verilmezse sunucu ucu çağrılır.
  final Future<void> Function(String listingId, bool featured)? onChange;

  @override
  State<ShowcaseFeatureAction> createState() => _ShowcaseFeatureActionState();
}

class _ShowcaseFeatureActionState extends State<ShowcaseFeatureAction> {
  bool _busy = false;

  Future<void> _toggle() async {
    final next = !widget.listing.featured;
    setState(() => _busy = true);
    try {
      final change = widget.onChange ??
          (String id, bool featured) =>
              ProductMarketplaceService.instance.setListingFeatured(id, featured: featured);
      await change(widget.listing.id, next);
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message ?? 'İşlem yapılamadı.')));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final featured = widget.listing.featured;
    return SectionCard(
      child: Row(
        children: [
          Expanded(
            child: mutedText(
              featured
                  ? 'Bu ürün müşteri vitrininde öne çıkan olarak en başta gösteriliyor.'
                  : 'Öne çıkarırsanız müşteri vitrininde (ürün sayfalarının altı ve tüm ürünler sayfası) en başta görünür.',
            ),
          ),
          const SizedBox(width: 8),
          featured
              ? TextButton(
                  key: const Key('showcase_unfeature'),
                  onPressed: _busy ? null : _toggle,
                  child: const Text('Öne çıkarmayı kaldır'),
                )
              : FilledButton(
                  key: const Key('showcase_feature'),
                  onPressed: _busy ? null : _toggle,
                  child: const Text('Öne çıkar'),
                ),
        ],
      ),
    );
  }
}

class _ReviewActions extends StatefulWidget {
  const _ReviewActions({required this.listingId});
  final String listingId;

  @override
  State<_ReviewActions> createState() => _ReviewActionsState();
}

class _ReviewActionsState extends State<_ReviewActions> {
  bool _busy = false;

  Future<void> _decide(bool approve) async {
    String? reason;
    if (!approve) {
      reason = await askProductRejectReason(context);
      if (reason == null) return;
    }
    setState(() => _busy = true);
    try {
      await ProductMarketplaceService.instance.reviewListing(widget.listingId, approve: approve, reason: reason);
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message ?? 'İşlem yapılamadı.')));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SectionCard(
    child: Row(
      children: [
        Expanded(child: mutedText('Bu ilan onay bekliyor. Görselleri, fiyatı ve 2. el beyanını kontrol edin.')),
        FilledButton(onPressed: _busy ? null : () => _decide(true), child: const Text('Onayla')),
        const SizedBox(width: 8),
        TextButton(
          onPressed: _busy ? null : () => _decide(false),
          child: Text('Reddet', style: TextStyle(color: CleanzaColors.error)),
        ),
      ],
    ),
  );
}
