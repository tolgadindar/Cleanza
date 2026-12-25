import 'dart:io';

import 'package:cleanza/features/products/pending_payment_target.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _pending(String id, {String? jobKind}) => JobCard(
      id: id,
      customerId: 'c1',
      title: 'İş',
      description: 'Açıklama',
      category: 'Elektrik',
      location: 'İzmir',
      city: 'İzmir',
      createdAt: DateTime(2026, 12, 13),
      firestoreStatus: 'payment_pending',
      paymentStatus: PaymentStatus.pending,
      jobKind: jobKind,
    );

String _src(String path) => File(path).readAsStringSync().replaceAll('\r\n', '\n');

void main() {
  group('Ödeme bekleyen iş şeridi müşteriyi boş ekrana götürmez', () {
    test('hepsi ürün siparişiyse sipariş listesine gider', () {
      expect(
        pendingPaymentTargetFor([_pending('a', jobKind: 'product_install')]),
        PendingPaymentTarget.productOrders,
      );
      expect(
        pendingPaymentTargetFor([
          _pending('a', jobKind: 'product_install'),
          _pending('b', jobKind: 'product_install'),
        ]),
        PendingPaymentTarget.productOrders,
      );
    });

    test('normal iş varsa (ya da liste boşsa) İşlerim sekmesi korunur', () {
      expect(pendingPaymentTargetFor([_pending('a')]), PendingPaymentTarget.jobsTab);
      expect(
        pendingPaymentTargetFor([
          _pending('a', jobKind: 'product_install'),
          _pending('b'),
        ]),
        PendingPaymentTarget.jobsTab,
      );
      expect(pendingPaymentTargetFor(const []), PendingPaymentTarget.jobsTab);
    });

    test('ana sayfa şeridi bu kararı kullanır', () {
      final home = _src('lib/screens/home_screen.dart');
      expect(home, contains("key: const Key('home_pending_payment_banner')"));
      expect(home, contains('PendingPaymentTarget.productOrders'));
      expect(home, contains("pushNamed('/my_product_orders')"));
      expect(home, contains('_onItemTapped(1); // İşlerim sekmesine git'));
      expect(_src('lib/main.dart'), contains("case '/my_product_orders':"));
    });
  });

  group('İptal olmuş siparişte ustaya "size ödenecek" yazılmaz', () {
    final screen = _src('lib/features/products/screens/seller_product_orders_screen.dart');

    test('liste kartı ve sipariş detayı iptalde ödeme sözü vermez', () {
      expect(
        screen,
        contains("if (o.stage == ProductOrderStage.cancelled)\n"
            "                                    mutedText('İptal edildi — ödeme yapılmaz')"),
      );
      expect(screen, contains("Key('seller_order_cancelled_no_payout')"));
      expect(screen, contains('Sipariş iptal edildi. Bu sipariş için size ödeme yapılmaz.'));
      final detail = screen.substring(screen.indexOf("Key('seller_order_cancelled_no_payout')"));
      expect(
        detail.indexOf('else ...['),
        lessThan(detail.indexOf("'Size ödenecek toplam: ")),
      );
    });
  });
}
