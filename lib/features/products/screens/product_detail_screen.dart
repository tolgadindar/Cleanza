import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../../utils/feedback_utils.dart';
import '../../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../widgets/product_ui.dart';
import 'product_cart_screen.dart';

/// Müşteri: ürün detayı — galeri, açıklama, montaj dahil fiyat, satıcı kartı.
/// "Takılı olarak satın al" seçilen ilçeye montaj yoksa kapalı.
class ProductDetailScreen extends ConsumerStatefulWidget {
  const ProductDetailScreen({super.key, required this.listingId});
  final String listingId;

  @override
  ConsumerState<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends ConsumerState<ProductDetailScreen> {
  late final Stream<ProductListing?> _stream =
      ref.read(productMarketplaceServiceProvider).watchListing(widget.listingId);
  int _imageIndex = 0;

  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(productCartProvider);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Ürün Detayı'),
      body: StreamBuilder<ProductListing?>(
        stream: _stream,
        builder: (context, snap) {
          if (snap.hasError) return Center(child: mutedText('Ürün açılamadı.'));
          if (!snap.hasData) {
            return snap.connectionState == ConnectionState.waiting
                ? const Center(child: CircularProgressIndicator())
                : Center(child: mutedText('Ürün artık satışta değil.'));
          }
          final listing = snap.data!;
          final zones = ref.watch(installZonesProvider(listing.providerId)).valueOrNull;
          final district = cart.district;
          final price = displayInstalledPrice(listing, zones, district);
          final canBuy = price != null && listing.inStock && listing.status == 'active';
          final images = listing.images;
          final rating = listing.ratingAvg;

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              ProductImage(url: images.isEmpty ? null : images[_imageIndex.clamp(0, images.length - 1)], height: 280),
              if (images.length > 1) ...[
                const SizedBox(height: 8),
                SizedBox(
                  height: 64,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: images.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 8),
                    itemBuilder: (_, i) => GestureDetector(
                      onTap: () => setState(() => _imageIndex = i),
                      child: Opacity(
                        opacity: i == _imageIndex ? 1 : 0.55,
                        child: SizedBox(width: 64, child: ProductImage(url: images[i], height: 64, radius: 8)),
                      ),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 16),
              titleText(listing.title),
              const SizedBox(height: 4),
              Text(
                [
                  '${listing.typeLabel} · ${listing.subTypeLabel}',
                  if (listing.dimensions.isNotEmpty) listing.dimensions,
                  if (rating != null) '★ ${rating.toStringAsFixed(1)} (${listing.ratingCount})',
                  if (listing.salesCount > 0) '${listing.salesCount} satış',
                ].join(' · '),
                style: TextStyle(color: AppTheme.secondaryGrey),
              ),
              if (listing.isUsed) ...[
                const SizedBox(height: 12),
                _UsedDetailsCard(details: listing.usedDetails),
              ],
              const SizedBox(height: 12),
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    DistrictPicker(
                      value: district,
                      onChanged: (v) => ref.read(productCartProvider).setDistrict(v),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      price != null
                          ? formatTry(price)
                          : district == null
                              ? 'Montaj dahil fiyat için ilçenizi seçin'
                              : 'Satıcı $district ilçesine montaj yapmıyor',
                      style: TextStyle(
                        color: price != null ? AppTheme.accentMustard : AppTheme.secondaryGrey,
                        fontSize: price != null ? 24 : 14,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    if (price != null)
                      mutedText('Ürün + montaj + hizmet bedeli dahil. Aynı satıcıdan 2 üründe '
                          'hizmet bedeli düşer, 3 ve üzerinde daha da düşer.'),
                    if (!listing.inStock)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('Stokta yok', style: TextStyle(color: CleanzaColors.error)),
                      ),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      onPressed: canBuy ? () => _addToCart(listing) : null,
                      icon: const Icon(Icons.shopping_cart_checkout),
                      label: const Text('Montaj dahil satın al'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              titleText('Açıklama'),
              const SizedBox(height: 6),
              mutedText(listing.description),
              const SizedBox(height: 16),
              SectionCard(
                child: Row(
                  children: [
                    Icon(Icons.storefront_outlined, color: AppTheme.accentMustard),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(listing.providerName,
                              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                          mutedText('Cleanza onaylı satıcı · ürünü kendisi takar'),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              titleText('Satıcı yorumları'),
              const SizedBox(height: 6),
              _Reviews(providerId: listing.providerId),
            ],
          );
        },
      ),
    );
  }

  Future<void> _addToCart(ProductListing listing) async {
    final cart = ref.read(productCartProvider);
    if (cart.conflictsWith(listing)) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Sepette başka satıcı var'),
          content: Text('Sepetinizde ${cart.sellerName ?? 'başka bir satıcının'} ürünleri var. '
              'Şimdilik tek siparişte tek satıcı desteklenir. Sepeti boşaltıp bu ürünü ekleyelim mi?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Sepeti boşalt')),
          ],
        ),
      );
      if (ok != true) return;
    }
    cart.add(listing);
    if (!mounted) return;
    showThemedSnackBar(context, 'Sepete eklendi', type: FeedbackType.success);
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ProductCartScreen()));
  }
}

class _Reviews extends ConsumerWidget {
  const _Reviews({required this.providerId});
  final String providerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return StreamBuilder<List<Map<String, dynamic>>>(
      stream: ref.read(productMarketplaceServiceProvider).watchListingReviews(providerId),
      builder: (context, snap) {
        final reviews = (snap.data ?? const [])
            .where((r) => '${r['comment'] ?? ''}'.trim().isNotEmpty)
            .take(5)
            .toList();
        if (reviews.isEmpty) return mutedText('Henüz yorum yok.');
        return Column(
          children: reviews
              .map((r) => ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Text('★ ${r['rating'] ?? '-'}', style: TextStyle(color: AppTheme.accentMustard)),
                    title: Text('${r['comment']}', style: TextStyle(color: AppTheme.textCream)),
                    subtitle: Text('${r['customerName'] ?? 'Müşteri'}',
                        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12)),
                  ))
              .toList(),
        );
      },
    );
  }
}

/// 2. el beyanı: satıcının yazdığı kullanım süresi, kusurlar ve garanti.
class _UsedDetailsCard extends StatelessWidget {
  const _UsedDetailsCard({required this.details});
  final UsedProductDetails? details;

  @override
  Widget build(BuildContext context) {
    final d = details;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          UsedBadge(warrantyMonths: d?.warrantyMonths),
          const SizedBox(height: 8),
          if (d != null) ...[
            mutedText('Kullanım süresi: ${UsedProductDetails.formatMonths(d.usageMonths)}'),
            const SizedBox(height: 4),
            mutedText('Kusur beyanı: ${d.defects}'),
            const SizedBox(height: 4),
            mutedText('Satıcı garantisi: ${d.warrantyMonths} ay (arızada ücretsiz onarım satıcıda).'),
            const SizedBox(height: 4),
          ],
          mutedText('Görseller ürünün kendi fotoğraflarıdır. Montaj fiyata dahildir.'),
        ],
      ),
    );
  }
}
