import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../widgets/product_ui.dart';
import 'product_cart_screen.dart';
import 'product_detail_screen.dart';

enum _Sort { recommended, priceAsc, priceDesc, rating, bestSeller }

/// Müşteri: "Takılı Ürünler" — İzmir'deki tüm satıcıların montajlı ürünleri;
/// hizmet (elektrik, klima, beyaz eşya…) → kategori → alt tür çipleriyle ve
/// sıfır / 2. el durumuyla süzülür.
/// İlçe seçilince fiyatlar montaj dahil yeniden hesaplanır (gösterim);
/// kesin fiyatı sepette sunucu verir.
class ProductCatalogScreen extends ConsumerStatefulWidget {
  const ProductCatalogScreen({
    super.key,
    this.providerId,
    this.embedded = false,
  });

  /// Müşteri alt menüsündeki "Ürünler" sekmesi: kabuğun kendi başlığı var,
  /// sepet sağ altta düğme olarak gösterilir.
  final bool embedded;

  /// Verilirse yalnız bu satıcının ürünleri (usta profilindeki "Ürünler").
  final String? providerId;

  @override
  ConsumerState<ProductCatalogScreen> createState() =>
      _ProductCatalogScreenState();
}

class _ProductCatalogScreenState extends ConsumerState<ProductCatalogScreen> {
  _Sort _sort = _Sort.recommended;
  String? _service;
  String? _type;

  /// null = tümü, 'new' = sıfır, 'used' = 2. el.
  String? _condition;
  String? _subType;
  bool _onlyMyDistrict = true;
  Stream<List<ProductListing>>? _stream;
  bool? _streamForTest;

  Stream<List<ProductListing>> _listings(bool testAccount) {
    if (_stream == null || _streamForTest != testAccount) {
      _streamForTest = testAccount;
      _stream = ref
          .read(productMarketplaceServiceProvider)
          .watchActiveListings(
            testAccount: testAccount,
            providerId: widget.providerId,
          );
    }
    return _stream!;
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final cart = ref.watch(productCartProvider);
    final district = cart.district;
    final stream = _listings(user?.isTestAccount == true);

    void openCart() => Navigator.of(
      context,
    ).push(MaterialPageRoute<void>(builder: (_) => const ProductCartScreen()));

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      floatingActionButton: widget.embedded && !cart.isEmpty
          ? FloatingActionButton.extended(
              onPressed: openCart,
              icon: const Icon(Icons.shopping_cart_outlined),
              label: Text('Sepet (${cart.itemCount})'),
            )
          : null,
      appBar: widget.embedded
          ? null
          : CleanzaWorkspaceAppBar(
              title: 'Montaj Dahil Ürünler',
              actions: [
                IconButton(
                  tooltip: 'Sepet',
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const ProductCartScreen(),
                    ),
                  ),
                  icon: Badge(
                    isLabelVisible: !cart.isEmpty,
                    label: Text('${cart.itemCount}'),
                    child: const Icon(Icons.shopping_cart_outlined),
                  ),
                ),
              ],
            ),
      body: StreamBuilder<List<ProductListing>>(
        stream: stream,
        builder: (context, snap) {
          if (snap.hasError) {
            return Center(
              child: mutedText('Ürünler yüklenemedi. Lütfen tekrar deneyin.'),
            );
          }
          if (!snap.hasData)
            return const Center(child: CircularProgressIndicator());
          final all = snap.data!;
          final sellerIds = all.map((l) => l.providerId).toSet();
          final zones = {
            for (final id in sellerIds)
              id: ref.watch(installZonesProvider(id)).valueOrNull,
          };
          var items = all
              .where((l) =>
                  _service == null ||
                  ProductMarketplace.typeInfo(l.productType).service == _service)
              .where((l) => _type == null || l.productType == _type)
              .where((l) => _condition == null || l.condition == _condition)
              .where((l) => _subType == null || l.subType == _subType)
              .toList();
          if (district != null && _onlyMyDistrict) {
            items = items
                .where((l) => zones[l.providerId]?.serves(district) == true)
                .toList();
          }
          double price(ProductListing l) =>
              displayInstalledPrice(l, zones[l.providerId], district) ??
              l.customerBasePrice;
          switch (_sort) {
            case _Sort.priceAsc:
              items.sort((a, b) => price(a).compareTo(price(b)));
            case _Sort.priceDesc:
              items.sort((a, b) => price(b).compareTo(price(a)));
            case _Sort.rating:
              items.sort(
                (a, b) => (b.ratingAvg ?? 0).compareTo(a.ratingAvg ?? 0),
              );
            case _Sort.bestSeller:
              items.sort((a, b) => b.salesCount.compareTo(a.salesCount));
            case _Sort.recommended:
              items.sort((a, b) {
                final stock = (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0);
                if (stock != 0) return stock;
                return (b.salesCount + (b.ratingAvg ?? 0) * 2).compareTo(
                  a.salesCount + (a.ratingAvg ?? 0) * 2,
                );
              });
          }

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    titleText('İzmir\'in her yerinde montajlı ürünler'),
                    const SizedBox(height: 4),
                    mutedText(
                      'Fiyatlara ürün, montaj ve hizmet bedeli dahildir. '
                      'Ödemeniz montaj tamamlanana kadar güvende tutulur.',
                    ),
                    const SizedBox(height: 12),
                    DistrictPicker(
                      value: district,
                      onChanged: (v) =>
                          ref.read(productCartProvider).setDistrict(v),
                    ),
                    if (district != null)
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        value: _onlyMyDistrict,
                        onChanged: (v) => setState(() => _onlyMyDistrict = v),
                        title: Text(
                          'Yalnız ilçeme montaj yapanlar',
                          style: TextStyle(color: AppTheme.textCream),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              _filters(),
              const SizedBox(height: 12),
              if (items.isEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 32),
                  child: Center(
                    child: mutedText(
                      district == null
                          ? 'Henüz ürün yok.'
                          : '$district için montajlı ürün bulunamadı.',
                    ),
                  ),
                ),
              ...items.map(
                (l) => _ListingCard(
                  listing: l,
                  price: displayInstalledPrice(
                    l,
                    zones[l.providerId],
                    district,
                  ),
                  district: district,
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _filters() {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        DropdownButton<_Sort>(
          value: _sort,
          dropdownColor: AppTheme.surfaceOlive,
          style: TextStyle(color: AppTheme.textCream),
          onChanged: (v) => setState(() => _sort = v ?? _Sort.recommended),
          items: const [
            DropdownMenuItem(value: _Sort.recommended, child: Text('Önerilen')),
            DropdownMenuItem(
              value: _Sort.priceAsc,
              child: Text('Fiyat (artan)'),
            ),
            DropdownMenuItem(
              value: _Sort.priceDesc,
              child: Text('Fiyat (azalan)'),
            ),
            DropdownMenuItem(value: _Sort.rating, child: Text('Puan')),
            DropdownMenuItem(value: _Sort.bestSeller, child: Text('Çok satan')),
          ],
        ),
        ChoiceChip(
          label: const Text('Tümü'),
          selected: _service == null,
          onSelected: (_) => setState(() {
            _service = null;
            _type = null;
            _subType = null;
          }),
        ),
        ...ProductMarketplace.services.entries.map(
          (e) => ChoiceChip(
            avatar: Icon(productServiceIcon(e.key), size: 16),
            label: Text(e.value),
            selected: _service == e.key,
            onSelected: (_) => setState(() {
              _service = e.key;
              _type = null;
              _subType = null;
            }),
          ),
        ),
        const SizedBox(width: double.infinity),
        for (final c in const [(null, 'Sıfır + 2. el'), ('new', 'Sıfır'), ('used', '2. el')])
          ChoiceChip(
            label: Text(c.$2),
            selected: _condition == c.$1,
            onSelected: (_) => setState(() => _condition = c.$1),
          ),
        if (_service != null) ...[
          const SizedBox(width: double.infinity),
          ChoiceChip(
            label: const Text('Tüm kategoriler'),
            selected: _type == null,
            onSelected: (_) => setState(() {
              _type = null;
              _subType = null;
            }),
          ),
          ...ProductMarketplace.typesForService(_service!).map(
            (t) => ChoiceChip(
              avatar: Icon(productTypeIcon(t), size: 16),
              label: Text(ProductMarketplace.typeLabel(t)),
              selected: _type == t,
              onSelected: (_) => setState(() {
                _type = t;
                _subType = null;
              }),
            ),
          ),
        ],
        if (_type != null) ...[
          const SizedBox(width: double.infinity),
          ChoiceChip(
            label: const Text('Tüm türler'),
            selected: _subType == null,
            onSelected: (_) => setState(() => _subType = null),
          ),
          ...ProductMarketplace.typeInfo(_type!).subTypes.entries.map(
            (e) => ChoiceChip(
              label: Text(e.value),
              selected: _subType == e.key,
              onSelected: (_) => setState(() => _subType = e.key),
            ),
          ),
        ],
      ],
    );
  }
}

class _ListingCard extends StatelessWidget {
  const _ListingCard({
    required this.listing,
    required this.price,
    required this.district,
  });
  final ProductListing listing;
  final double? price;
  final String? district;

  @override
  Widget build(BuildContext context) {
    final rating = listing.ratingAvg;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => ProductDetailScreen(listingId: listing.id),
          ),
        ),
        child: SectionCard(
          padding: const EdgeInsets.all(10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 110,
                child: ProductImage(
                  url: listing.images.isEmpty ? null : listing.images.first,
                  height: 110,
                  productType: listing.productType,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      listing.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (listing.isUsed) ...[
                      const SizedBox(height: 4),
                      UsedBadge(warrantyMonths: listing.usedDetails?.warrantyMonths),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      '${listing.typeLabel} · ${listing.subTypeLabel} · ${listing.providerName}',
                      style: TextStyle(
                        color: AppTheme.secondaryGrey,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      [
                        if (rating != null)
                          '★ ${rating.toStringAsFixed(1)} (${listing.ratingCount})',
                        if (listing.salesCount > 0)
                          '${listing.salesCount} satış',
                        if (!listing.inStock) 'Stokta yok',
                      ].join(' · '),
                      style: TextStyle(
                        color: AppTheme.secondaryGrey,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      price != null
                          ? '${formatTry(price!)} · ürün + montaj'
                          : district == null
                          ? 'İlçe seçin, ürün ve montaj fiyatını görün'
                          : 'Bu ilçeye montaj yok',
                      style: TextStyle(
                        color: price != null
                            ? AppTheme.accentMustard
                            : AppTheme.secondaryGrey,
                        fontWeight: FontWeight.w800,
                        fontSize: price != null ? 16 : 12,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
