import 'dart:async';

import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:cleanza/features/products/widgets/provider_sell_promo_card.dart';
import 'package:cleanza/screens/crm/crm_broadcast_messaging_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

ProductListing _listing(String status) => ProductListing(
      id: 'l1',
      providerId: 'p1',
      providerName: 'Usta',
      title: 'Avize',
      description: '',
      productType: 'avize',
      subType: 'sarkit',
      dimensions: '',
      images: const [],
      inStock: true,
      status: status,
      customerBasePrice: 1000,
      salesCount: 0,
      ratingSum: 0,
      ratingCount: 0,
      isTestData: false,
    );

class _FakeService implements ProductMarketplaceService {
  _FakeService({this.capability, this.listings = const []});
  final String? capability;
  final List<ProductListing>? listings;

  @override
  Stream<String?> watchSellerCapabilityStatus(String uid) => Stream.value(capability);

  @override
  Stream<List<ProductListing>> watchSellerListings(String uid) =>
      listings == null ? const Stream.empty() : Stream.value(listings!);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<List<String>> _pump(
  WidgetTester tester, {
  required _FakeService service,
  bool approved = true,
}) async {
  final routes = <String>[];
  await tester.pumpWidget(
    MaterialApp(
      onGenerateRoute: (settings) {
        if (settings.name == '/') {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => Scaffold(
              body: ProviderSellPromoCard(uid: 'p1', isApprovedProvider: approved, service: service),
            ),
          );
        }
        routes.add(settings.name ?? '');
        return MaterialPageRoute<void>(settings: settings, builder: (_) => const Scaffold(body: Text('rota')));
      },
    ),
  );
  await tester.pump();
  await tester.pump();
  return routes;
}

void main() {
  group('Usta ana ekranı: Ürünlerim daveti', () {
    testWidgets('ilanı olmayan onaylı ustaya metin ve "Ürün ekle" düğmesi görünür; düğme /provider_products açar',
        (tester) async {
      final routes = await _pump(tester, service: _FakeService());
      expect(
        find.text('Ürününü montaj dahil sat — fiyatı sen belirlersin, ustadan komisyon alınmaz'),
        findsOneWidget,
      );
      expect(find.text('Ürün ekle'), findsOneWidget);
      await tester.tap(find.text('Ürün ekle'));
      await tester.pumpAndSettle();
      expect(routes, ['/provider_products']);
    });

    testWidgets('onaylı usta olmasa da ekip engeli yoksa izin kaydı okunamazsa görünmez; engelli satıcıya hiç görünmez',
        (tester) async {
      await _pump(tester, service: _FakeService(), approved: false);
      expect(find.text('Ürün ekle'), findsNothing);
      await _pump(tester, service: _FakeService(capability: 'suspended'));
      expect(find.text('Ürün ekle'), findsNothing);
    });

    testWidgets('herhangi bir durumda ilanı olan ustaya görünmez', (tester) async {
      for (final status in ['active', 'pending_review', 'paused', 'rejected']) {
        await _pump(tester, service: _FakeService(listings: [_listing(status)]));
        expect(find.text('Ürün ekle'), findsNothing, reason: status);
      }
    });

    testWidgets('ilan listesi gelmeden kart yanıp sönmez', (tester) async {
      await _pump(tester, service: _FakeService(listings: null));
      expect(find.text('Ürün ekle'), findsNothing);
    });

    test('shouldShowSellPromo yalnız izinli + boş listede true', () {
      expect(shouldShowSellPromo(access: SellerAccess.allowed, listings: const []), isTrue);
      expect(shouldShowSellPromo(access: SellerAccess.allowed, listings: null), isFalse);
      expect(shouldShowSellPromo(access: SellerAccess.allowed, listings: [_listing('active')]), isFalse);
      expect(shouldShowSellPromo(access: SellerAccess.notApproved, listings: const []), isFalse);
      expect(shouldShowSellPromo(access: SellerAccess.blocked, listings: const []), isFalse);
    });
  });

  group('CRM yayın ekranı: push kırılımı', () {
    test('push sayıları okunur özet olur; push yoksa ya da hepsi sıfırsa boş', () {
      expect(
        broadcastPushSummary({'sent': 3, 'noToken': 40, 'failed': 2}),
        'Push: 3 iletildi, 40 cihaz kaydı yok, 2 hata',
      );
      expect(broadcastPushSummary(null), '');
      expect(broadcastPushSummary({'sent': 0, 'noToken': 0, 'failed': 0}), '');
      // Eski kampanya kayıtlarında `push` alanı yok.
      expect(broadcastPushSummary(<String, dynamic>{}), '');
    });
  });
}
