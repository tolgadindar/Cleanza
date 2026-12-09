import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import 'product_ui.dart';

/// Red nedeni sorar (satıcıya gösterilir, zorunlu). Vazgeçilirse null.
/// CRM Ürünler takibi de aynı diyaloğu kullanır.
Future<String?> askProductRejectReason(BuildContext context) {
  final controller = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Ürünü reddet'),
      content: TextField(
        controller: controller,
        maxLines: 3,
        decoration: const InputDecoration(hintText: 'Satıcıya gösterilecek neden (zorunlu)'),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Vazgeç')),
        FilledButton(
          onPressed: () {
            final v = controller.text.trim();
            if (v.isNotEmpty) Navigator.pop(ctx, v);
          },
          child: const Text('Reddet'),
        ),
      ],
    ),
  );
}

/// CRM: onay bekleyen takılı ürünler (Usta Belge Onayı ekranının üstünde).
/// Onay/red sunucuda `reviewProductListing` (providers.approve yetkisi).
class CrmProductListingReviewCard extends StatelessWidget {
  const CrmProductListingReviewCard({super.key});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<ProductListing>>(
      stream: ProductMarketplaceService.instance.watchPendingReview(),
      builder: (context, snap) {
        final items = snap.data ?? const <ProductListing>[];
        if (items.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(bottom: 20),
          child: SectionCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                titleText('Onay bekleyen montaj dahil ürünler (${items.length})'),
                const SizedBox(height: 8),
                ...items.map((l) => _PendingListingTile(listing: l)),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _PendingListingTile extends StatefulWidget {
  const _PendingListingTile({required this.listing});
  final ProductListing listing;

  @override
  State<_PendingListingTile> createState() => _PendingListingTileState();
}

class _PendingListingTileState extends State<_PendingListingTile> {
  bool _busy = false;

  Future<void> _decide(bool approve) async {
    String? reason;
    if (!approve) {
      reason = await askProductRejectReason(context);
      if (reason == null) return;
    }
    setState(() => _busy = true);
    try {
      await ProductMarketplaceService.instance.reviewListing(widget.listing.id, approve: approve, reason: reason);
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
    final l = widget.listing;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: 90,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: l.images.length,
              separatorBuilder: (_, __) => const SizedBox(width: 6),
              itemBuilder: (_, i) => SizedBox(width: 90, child: ProductImage(url: l.images[i], height: 90, radius: 8)),
            ),
          ),
          const SizedBox(height: 6),
          Text('${l.title}${l.isTestData ? ' · TEST' : ''}',
              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
          Text(
            '${l.providerName} · ${l.typeLabel} · ${l.subTypeLabel}'
            '${l.dimensions.isEmpty ? '' : ' · ${l.dimensions}'} · '
            'müşteri fiyatı (montajsız) ${formatTry(l.customerBasePrice)}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (l.description.isNotEmpty)
            Text(l.description, maxLines: 3, overflow: TextOverflow.ellipsis, style: TextStyle(color: AppTheme.textCream)),
          if (l.isUsed) ...[
            const SizedBox(height: 4),
            UsedBadge(warrantyMonths: l.usedDetails?.warrantyMonths),
            if (l.usedDetails case final d?)
              Text(
                'Kullanım: ${UsedProductDetails.formatMonths(d.usageMonths)} · Kusur: ${d.defects}',
                style: TextStyle(color: AppTheme.textCream, fontSize: 12),
              ),
            Text(
              'Kontrol: görseller ürünün gerçek fotoğrafı mı, kusur beyanı fotoğrafla tutarlı mı, '
              '"yenilenmiş" ifadesi geçiyor mu?',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
          ],
          if (ProductMarketplace.typeInfo(l.productType).regulatedNote case final note?)
            Text(
              '$note Onaylamadan önce satıcının ilgili belge onayını kontrol edin.',
              style: TextStyle(color: AppTheme.accentMustard, fontSize: 11),
            ),
          Row(
            children: [
              FilledButton(onPressed: _busy ? null : () => _decide(true), child: const Text('Onayla')),
              const SizedBox(width: 8),
              TextButton(
                onPressed: _busy ? null : () => _decide(false),
                child: Text('Reddet', style: TextStyle(color: CleanzaColors.error)),
              ),
            ],
          ),
          const Divider(),
        ],
      ),
    );
  }
}
