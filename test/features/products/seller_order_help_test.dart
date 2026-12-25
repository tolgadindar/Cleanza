import 'dart:io';

import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:flutter_test/flutter_test.dart';

ProductOrderView _order(String id, ProductOrderStage stage) => ProductOrderView(
      jobId: id,
      title: 'Avize',
      customerId: 'c1',
      sellerId: 's1',
      district: 'Konak',
      stage: stage,
      status: 'open',
      items: const [],
      providerAmount: 1200,
      isTestData: false,
      isPaid: true,
      raw: const {},
    );

String _src(String path) => File(path).readAsStringSync();

void main() {
  group('Usta gözünden: sipariş düşünce usta yarı yolda kalmasın', () {
    test('onay bekleyen siparişler sayılır ve listede en üste gelir', () {
      final orders = [
        _order('a', ProductOrderStage.completed),
        _order('b', ProductOrderStage.awaitingSeller),
        _order('c', ProductOrderStage.accepted),
        _order('d', ProductOrderStage.awaitingSeller),
      ];
      expect(ProductMarketplaceService.pendingSellerOrderCount(orders), 2);
      expect(ProductMarketplaceService.pendingFirst(orders).map((o) => o.jobId).toList(), ['b', 'd', 'a', 'c']);
      expect(ProductMarketplaceService.pendingSellerOrderCount(const []), 0);
    });

    test('sipariş ekranı: müşteriyi arama yalnız onaydan sonra, Cleanza araması, adres için tekrar dene', () {
      final src = _src('lib/features/products/screens/seller_product_orders_screen.dart');
      // Address and phone are asked for only once the seller has taken the order.
      expect(
        RegExp(r"final showAddress = o\.isPaid &&\s*\(o\.stage == ProductOrderStage\.accepted \|\| o\.stage == ProductOrderStage\.installed\);")
            .hasMatch(src),
        isTrue,
      );
      expect(src, contains("'Tam adres ve müşteri telefonu, siparişi onaylayınca açılır.'"));
      expect(src, contains("key: const Key('seller_order_call_buyer')"));
      expect(src, contains("key: const Key('seller_order_call_support')"));
      expect(src, contains("key: const Key('seller_order_address_retry')"));
      // A failed read is not kept: the retry clears the cached future.
      expect(src, contains('onPressed: () => setState(() => _contact = null)'));
      // No silent dead ends: a short code and a refused camera both say why.
      expect(src, contains("'Onay kodunu eksiksiz girin.'"));
      expect(src, contains("'Kamera açılamadı. Kamera iznini verip tekrar deneyin.'"));
      // The list card carries the deadline, not only the detail screen.
      expect(src, contains(r"Key('seller_order_deadline_${o.jobId}')"));
    });

    test('onaydan sonra usta tarihi değiştirebilir ya da siparişi bırakabilir', () {
      final src = _src('lib/features/products/screens/seller_product_orders_screen.dart');
      expect(src, contains("key: const Key('seller_order_reschedule')"));
      expect(src, contains("key: const Key('seller_order_withdraw')"));
      // Stepping back needs a reason, and says what it costs before it happens.
      expect(src, contains('müşteriye tam iade yapılır ve bu sipariş için size ödeme yapılmaz'));
      expect(src, contains('if (reason.length < 5) {'));
      final service = _src('lib/features/products/product_marketplace_service.dart');
      expect(service, contains("'decision': 'reschedule',"));
      expect(service, contains("'decision': 'withdraw',"));
    });

    test('bekleyen sipariş Ürünlerim sekmesinde ve ürün ekranının üstünde görünür', () {
      expect(_src('lib/screens/provider_home_screen.dart'),
          contains('SellerPendingOrdersBadge(child: Icon(Icons.storefront_outlined))'));
      final hub = _src('lib/features/products/screens/seller_products_screen.dart');
      expect(hub, contains('if (onBehalfOfUid == null) SellerPendingOrdersBanner(uid: uid),'));
      // A seller whose sales were stopped still reaches the orders already paid.
      expect(RegExp(r"if \(access == SellerAccess\.blocked\) \.\.\.\[[\s\S]{0,400}SellerProductOrdersScreen\(\)").hasMatch(hub),
          isTrue);
    });

    test('bildirime dokunan usta kendi ekranına gider', () {
      final detail = _src('lib/screens/job_detail_screen.dart');
      expect(
        RegExp(r"viewerUid == job\.acceptedProviderId\) \{\s*return SellerProductOrderDetailScreen\(jobId: job\.id\);")
            .hasMatch(detail),
        isTrue,
      );
      final main = _src('lib/main.dart');
      expect(main, contains("case '/provider_job_detail':"));
      expect(main, contains('ProviderJobDetailScreen(jobId: providerJobId)'));
      final list = _src('lib/screens/notifications_list_screen.dart');
      expect(
        RegExp(r"route\.startsWith\('/provider_job_detail'\) && notification\.relatedJobId != null")
            .hasMatch(list),
        isTrue,
      );
    });

    test('fatura kartı, fatura toplamı ile ustaya ödenen tutarın neden farklı olduğunu söyler', () {
      expect(_src('lib/features/products/widgets/seller_invoice_card.dart'),
          contains('bu toplamdan Cleanza hizmet bedeli düşüldükten sonra kalan tutardır.'));
    });
  });
}
