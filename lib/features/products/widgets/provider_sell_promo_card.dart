import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import 'product_ui.dart';

/// Yalnız bu şart sağlanınca kart görünür: ustanın satıcı olmasına engel yok
/// ve hiç ilanı yok (yayında, onayda, reddedilmiş — hangi durumda olursa olsun
/// bir ilan varsa usta zaten Ürünlerim'i biliyordur). Liste henüz yüklenmediyse
/// (`null`) gizli kalır; kart yanıp sönmez.
bool shouldShowSellPromo({
  required SellerAccess access,
  required List<ProductListing>? listings,
}) =>
    access == SellerAccess.allowed && listings != null && listings.isEmpty;

/// Usta ana ekranı (İlanlar sekmesi): henüz ürün eklememiş onaylı ustaya
/// "Ürünlerim"i gösteren davet kartı. Mevcut servisi ve `/provider_products`
/// rotasını kullanır; satıcı kapısı (onaylı usta) sunucuda ve
/// `ProductMarketplace.sellerAccess` içinde olduğu gibi kalır.
class ProviderSellPromoCard extends StatefulWidget {
  const ProviderSellPromoCard({
    super.key,
    required this.uid,
    required this.isApprovedProvider,
    this.service,
  });

  final String uid;
  final bool isApprovedProvider;

  /// Testler için; boşsa canlı servis.
  final ProductMarketplaceService? service;

  static const message =
      'Ürününü montaj dahil sat — fiyatı sen belirlersin, ustadan komisyon alınmaz';
  static const buttonLabel = 'Ürün ekle';
  static const route = '/provider_products';

  @override
  State<ProviderSellPromoCard> createState() => _ProviderSellPromoCardState();
}

class _ProviderSellPromoCardState extends State<ProviderSellPromoCard> {
  late Stream<String?> _capability;
  late Stream<List<ProductListing>> _listings;

  @override
  void initState() {
    super.initState();
    _subscribe();
  }

  @override
  void didUpdateWidget(ProviderSellPromoCard old) {
    super.didUpdateWidget(old);
    if (old.uid != widget.uid || old.service != widget.service) _subscribe();
  }

  void _subscribe() {
    final service = widget.service ?? ProductMarketplaceService.instance;
    _capability = service.watchSellerCapabilityStatus(widget.uid);
    _listings = service.watchSellerListings(widget.uid);
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<String?>(
      stream: _capability,
      builder: (context, cap) {
        // Ürünlerim ekranıyla aynı kural: izin kaydı okunamazsa onaylı usta
        // olması yeter (sunucu aynası: productSellerAllowed).
        final access = ProductMarketplace.sellerAccess(
          isApprovedProvider: widget.isApprovedProvider,
          capabilityStatus: cap.hasError ? null : cap.data,
        );
        if (access != SellerAccess.allowed) return const SizedBox.shrink();
        return StreamBuilder<List<ProductListing>>(
          stream: _listings,
          builder: (context, snap) {
            if (!shouldShowSellPromo(access: access, listings: snap.data)) {
              return const SizedBox.shrink();
            }
            return Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.storefront_outlined, color: AppTheme.accentMustard, size: 26),
                        const SizedBox(width: 12),
                        Expanded(child: titleText(ProviderSellPromoCard.message)),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Align(
                      alignment: Alignment.centerRight,
                      child: FilledButton.icon(
                        onPressed: () => Navigator.of(context).pushNamed(ProviderSellPromoCard.route),
                        icon: const Icon(Icons.add),
                        label: const Text(ProviderSellPromoCard.buttonLabel),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }
}
