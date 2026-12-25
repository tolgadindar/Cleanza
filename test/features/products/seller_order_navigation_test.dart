import 'dart:io';

import 'package:cleanza/core/maps/navigation_route_builder.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:flutter_test/flutter_test.dart';

String _src(String path) => File(path).readAsStringSync().replaceAll('\r\n', '\n');

void main() {
  group('Usta, onayladığı siparişin adresine navigasyonla gider', () {
    String? dest(String? street, String district) =>
        ProductMarketplaceService.navigationDestination(street: street, district: district);

    test('kısa adrese ilçe ve şehir eklenir; müşterinin yazdığı tekrar edilmez', () {
      expect(dest('Deneme Sokak No:1 Daire:2', 'Konak'), 'Deneme Sokak No:1 Daire:2, Konak, İzmir');
      expect(dest('Alsancak Mah. 1453 Sk. No:5 Konak', 'Konak'), 'Alsancak Mah. 1453 Sk. No:5 Konak, İzmir');
      expect(dest('1453 Sk. No:5 KONAK / İZMİR', 'Konak'), '1453 Sk. No:5 KONAK / İZMİR');
      expect(dest('1453 sk no 5 konak izmir', 'Konak'), '1453 sk no 5 konak izmir');
      // "Bucak" is a street name here, not the district "Buca".
      expect(dest('Bucak Sokak No:3', 'Buca'), 'Bucak Sokak No:3, Buca, İzmir');
      expect(dest('  Deneme Sokak No:1  ', ''), 'Deneme Sokak No:1, İzmir');
    });

    test('adres yoksa navigasyon düğmesi de yok', () {
      expect(dest(null, 'Konak'), isNull);
      expect(dest('   ', 'Konak'), isNull);
    });

    test('hedef, iki uygulama için de geçerli bir rota adresi üretir', () {
      final d = dest('Deneme Sokak No:1 Daire:2', 'Konak')!;
      final google = NavigationRouteBuilder.googleMapsDirections(address: d);
      expect(google.host, 'www.google.com');
      expect(google.queryParameters['destination'], d);
      final yandex = NavigationRouteBuilder.yandexMapsRoute(address: d);
      expect(yandex.host, 'yandex.com');
      expect(yandex.queryParameters['text'], d);
    });

    test('ekran: düğmeler adresle birlikte, yalnız onaydan sonra; ortak başlatıcı kullanılır', () {
      final src = _src('lib/features/products/screens/seller_product_orders_screen.dart');
      expect(src, contains("key: const Key('seller_order_nav_google')"));
      expect(src, contains("key: const Key('seller_order_nav_yandex')"));
      expect(src, contains("label: const Text('Google Haritalar')"));
      expect(src, contains("label: const Text('Yandex Navigasyon')"));
      // The shared launcher, not a second one.
      expect(src, contains('NavigationLauncher.openGoogleMaps(address: destination)'));
      expect(src, contains('NavigationLauncher.openYandex(address: destination)'));
      expect(src, isNot(contains('google.com/maps')));
      // Inside the block that is only built when the address is open to the seller.
      final gate = src.indexOf('if (showAddress)');
      final nav = src.indexOf("Key('seller_order_nav_google')");
      final nextCard = src.indexOf("titleText('Kalemler')");
      expect(gate, greaterThan(0));
      expect(nav, greaterThan(gate));
      expect(nav, lessThan(nextCard));
      // The note in brackets is for the eye; the map gets the plain street address.
      expect(src, contains('street: contact.street,'));
      final service = _src('lib/features/products/product_marketplace_service.dart');
      expect(service, contains('street: full.isEmpty ? null : full,'));
    });
  });
}
