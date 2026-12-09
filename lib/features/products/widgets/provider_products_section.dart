import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../screens/product_catalog_screen.dart';
import 'product_ui.dart';

/// Usta profilindeki "Ürünler" bölümü — yalnız yayında ürünü varsa görünür.
class ProviderProductsSection extends ConsumerStatefulWidget {
  const ProviderProductsSection({super.key, required this.providerId});
  final String providerId;

  @override
  ConsumerState<ProviderProductsSection> createState() => _ProviderProductsSectionState();
}

class _ProviderProductsSectionState extends ConsumerState<ProviderProductsSection> {
  Stream<List<ProductListing>>? _stream;
  bool? _forTest;

  @override
  Widget build(BuildContext context) {
    final isTest = ref.watch(currentUserModelProvider).valueOrNull?.isTestAccount == true;
    if (_stream == null || _forTest != isTest) {
      _forTest = isTest;
      _stream = ref
          .read(productMarketplaceServiceProvider)
          .watchActiveListings(testAccount: isTest, providerId: widget.providerId);
    }
    return StreamBuilder<List<ProductListing>>(
      stream: _stream,
      builder: (context, snap) {
        final items = snap.data ?? const <ProductListing>[];
        if (items.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
              builder: (_) => ProductCatalogScreen(providerId: widget.providerId),
            )),
            child: SectionCard(
              child: Row(
                children: [
                  SizedBox(width: 56, child: ProductImage(url: items.first.images.firstOrNull, height: 56, radius: 8)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        titleText('Ürünler (${items.length})'),
                        mutedText('Montaj dahil satın alın — usta getirip takar'),
                      ],
                    ),
                  ),
                  Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
