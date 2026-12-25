import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../screens/product_detail_screen.dart';
import 'product_ui.dart';

/// Müşteri ana sayfasının en üstündeki "Avize ve aydınlatma" şeridi: yayındaki
/// ürünlerden birkaçı yatay kartlarla. Ürün yoksa hiç görünmez. Tam liste ve sepet
/// "Ürünler" sekmesinde (ProductCatalogScreen) kalır.
class HomeProductsStrip extends ConsumerStatefulWidget {
  const HomeProductsStrip({super.key, required this.onSeeAll});

  /// "Tümünü gör" — ana sayfa bunu Ürünler sekmesine geçişe bağlar.
  final VoidCallback onSeeAll;

  static const int maxItems = 6;

  /// 30 gün avize odağı (18 Ara 2026): şerit ana sayfanın en üstünde durur
  /// ve avize türündeki ürünler diğer kategorilerin önüne geçer.
  static const String focusType = 'avize';

  /// Ana sayfada gösterilecek ürünler: stokta olanlar önce, sonra avizeler,
  /// sonra çok satan / iyi puanlı olanlar; en fazla [maxItems].
  static List<ProductListing> pick(List<ProductListing> all) {
    final items = [...all]
      ..sort((a, b) {
        if (a.inStock != b.inStock) return a.inStock ? -1 : 1;
        final aFocus = a.productType == focusType;
        final bFocus = b.productType == focusType;
        if (aFocus != bFocus) return aFocus ? -1 : 1;
        final bySales = b.salesCount.compareTo(a.salesCount);
        if (bySales != 0) return bySales;
        return b.ratingCount.compareTo(a.ratingCount);
      });
    return items.take(maxItems).toList();
  }

  @override
  ConsumerState<HomeProductsStrip> createState() => _HomeProductsStripState();
}

class _HomeProductsStripState extends ConsumerState<HomeProductsStrip> {
  Stream<List<ProductListing>>? _stream;
  bool? _forTest;

  @override
  Widget build(BuildContext context) {
    final isTest =
        ref.watch(currentUserModelProvider).valueOrNull?.isTestAccount == true;
    if (_stream == null || _forTest != isTest) {
      _forTest = isTest;
      _stream = ref
          .read(productMarketplaceServiceProvider)
          .watchActiveListings(testAccount: isTest);
    }
    return StreamBuilder<List<ProductListing>>(
      stream: _stream,
      builder: (context, snap) {
        final items = HomeProductsStrip.pick(snap.data ?? const []);
        if (items.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Avize ve aydınlatma',
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.textCream,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: widget.onSeeAll,
                    child: Text(
                      'Tümünü gör',
                      style: TextStyle(color: AppTheme.accentMustard),
                    ),
                  ),
                ],
              ),
              Text(
                'Ürünü seçin, usta getirip taksın — montaj dahil.',
                style: TextStyle(
                  fontSize: 13,
                  color: AppTheme.textCream.withValues(alpha: 0.72),
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                height: 214,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                  itemBuilder: (context, i) => _HomeProductCard(listing: items[i]),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _HomeProductCard extends StatelessWidget {
  const _HomeProductCard({required this.listing});
  final ProductListing listing;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 160,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => ProductDetailScreen(listingId: listing.id),
          ),
        ),
        child: SectionCard(
          padding: const EdgeInsets.all(8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ProductImage(
                url: listing.images.isEmpty ? null : listing.images.first,
                height: 110,
                radius: 10,
              ),
              const SizedBox(height: 8),
              Text(
                listing.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
              const Spacer(),
              Text(
                listing.inStock
                    ? '${formatTry(listing.customerBasePrice)} + montaj'
                    : 'Stokta yok',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: listing.inStock
                      ? AppTheme.accentMustard
                      : AppTheme.secondaryGrey,
                  fontWeight: FontWeight.w700,
                  fontSize: 12,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
