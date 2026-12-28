import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

String _src(String path) => File(path).readAsStringSync().replaceAll('\r\n', '\n');

void main() {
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
