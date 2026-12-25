import 'dart:io';

import 'package:cleanza/core/pricing/cleanza_pricing.dart';
import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/widgets/home_products_strip.dart';
import 'package:flutter_test/flutter_test.dart';

ProductListing _listing({double base = 1180}) => ProductListing(
      id: 'l1',
      providerId: 'p1',
      providerName: 'Satıcı',
      title: 'Avize',
      description: '',
      productType: 'avize',
      subType: 'sarkit',
      dimensions: '',
      images: const [],
      inStock: true,
      status: 'active',
      customerBasePrice: base,
      salesCount: 0,
      ratingSum: 0,
      ratingCount: 0,
      isTestData: false,
    );

void main() {
  group('Ürün + montaj fiyat aynası (sunucu: cleanza_pricing.ts)', () {
    test('adet kademesi: 1 → %15, 2 → %12, 3+ → %10', () {
      expect(CleanzaPricing.resolveQuantityCommissionRate(1), 0.15);
      expect(CleanzaPricing.resolveQuantityCommissionRate(2), 0.12);
      expect(CleanzaPricing.resolveQuantityCommissionRate(3), 0.10);
      expect(CleanzaPricing.resolveQuantityCommissionRate(7), 0.10);
    });

    test('belge örneği: 1.000 avize + 1.000 montaj → müşteri 2.360, usta 2.000', () {
      final p = CleanzaPricing.calculate(2000, itemCount: 1);
      expect(p.customerTotal, 2360);
      expect(p.providerPayoutAmount, 2000);
    });

    test('2 ürün %12 komisyon', () {
      final p = CleanzaPricing.calculate(4000, itemCount: 2);
      expect(p.platformCommissionRate, 0.12);
      expect(p.customerTotal, 4576);
    });

    test('100.000 TL üstünde %8 kademe adet kademesinden düşükse geçerli', () {
      final p = CleanzaPricing.calculate(150000, itemCount: 3);
      expect(p.platformCommissionRate, 0.08);
    });

    test('itemCount verilmezse mevcut tutar kademesi aynen kalır', () {
      expect(CleanzaPricing.calculate(2000).platformCommissionRate, 0.15);
    });
  });

  group('İlçe bazlı gösterim fiyatı', () {
    final zones = InstallZones(providerId: 'p1', customerFees: {'Bornova': 1180, 'Karşıyaka': 0});

    test('ilçe seçilmeden fiyat yok', () {
      expect(displayInstalledPrice(_listing(), zones, null), isNull);
    });

    test('montaj yapılmayan ilçede fiyat yok', () {
      expect(displayInstalledPrice(_listing(), zones, 'Karşıyaka'), isNull);
      expect(displayInstalledPrice(_listing(), zones, 'Buca'), isNull);
    });

    test('montaj yapılan ilçede ürün + montaj', () {
      expect(displayInstalledPrice(_listing(), zones, 'Bornova'), 2360);
    });

    test('formatTry binlik ayırıcı', () {
      expect(formatTry(2360), '2.360 TL');
      expect(formatTry(1234567.5), '1.234.567,50 TL');
    });
  });

  group('Montaj tarihi sınırı (Mesafeli Sözleşmeler Yönetmeliği md. 16/1)', () {
    test('siparişten sonraki 30. İstanbul günü', () {
      expect(lastInstallDay(DateTime.parse('2026-12-14T12:00:00+03:00')), DateTime(2027, 1, 13));
      expect(lastInstallDay(DateTime.parse('2026-12-15T00:30:00+03:00')), DateTime(2027, 1, 14));
    });
  });

  group('Cayma bildir (teslimden sonra 14 gün)', () {
    ProductOrderView order(ProductOrderStage stage, {DateTime? noticeAt}) => ProductOrderView(
          jobId: 'o1',
          title: 'Avize',
          customerId: 'buyer',
          sellerId: 'seller',
          district: 'Konak',
          stage: stage,
          status: 'completed',
          items: const [],
          providerAmount: 0,
          isTestData: false,
          isPaid: true,
          installedAt: DateTime.parse('2026-12-01T10:00:00+03:00'),
          withdrawalNoticeAt: noticeAt, raw: const {},
        );
    final lastMoment = DateTime.parse('2026-12-15T23:00:00+03:00');

    test('14. gün açık, 15. gün kapalı', () {
      expect(order(ProductOrderStage.completed).canDeclareWithdrawal(lastMoment), isTrue);
      expect(
        order(ProductOrderStage.completed).canDeclareWithdrawal(DateTime.parse('2026-12-16T00:30:00+03:00')),
        isFalse,
      );
    });

    test('montajdan önce ya da bildirildikten sonra düğme yok', () {
      expect(order(ProductOrderStage.accepted).canDeclareWithdrawal(lastMoment), isFalse);
      expect(order(ProductOrderStage.installed, noticeAt: lastMoment).canDeclareWithdrawal(lastMoment), isFalse);
    });
  });

  group('Aşama eşlemesi', () {
    test('müşteri yalnız montajdan önce iptal edebilir', () {
      expect(ProductOrderStage.parse('awaiting_payment').customerCanCancel, isTrue);
      expect(ProductOrderStage.parse('awaiting_seller').customerCanCancel, isTrue);
      expect(ProductOrderStage.parse('accepted').customerCanCancel, isTrue);
      expect(ProductOrderStage.parse('installed').customerCanCancel, isFalse);
      expect(ProductOrderStage.parse('completed').customerCanCancel, isFalse);
      expect(ProductOrderStage.parse('bogus'), ProductOrderStage.unknown);
    });
  });

  group('Fiyat görünürlüğü (kaynak denetimi)', () {
    String src(String path) => File(path).readAsStringSync();

    test('usta ekranları müşteri fiyatı / komisyon göstermez', () {
      for (final path in [
        'lib/features/products/screens/seller_products_screen.dart',
        'lib/features/products/screens/seller_product_orders_screen.dart',
      ]) {
        final s = src(path);
        expect(s.contains('customerBasePrice'), isFalse, reason: path);
        expect(s.contains('customerTotal'), isFalse, reason: path);
        expect(s.contains('displayInstalledPrice'), isFalse, reason: path);
        expect(s.contains('productOrderPrivate'), isFalse, reason: path);
        expect(s.toLowerCase().contains('komisyon'), isFalse, reason: path);
      }
    });

    test('müşteri sipariş ekranı usta tutarını göstermez', () {
      final s = src('lib/features/products/screens/customer_product_orders_screen.dart');
      expect(s.contains('providerAmount'), isFalse);
      expect(s.contains('lineProviderAmount'), isFalse);
      expect(s.contains('agreedPrice'), isFalse);
    });

    test('ödeme ekranı ürün siparişinde usta tutarına (agreedPrice) düşmez', () {
      final s = src('lib/screens/payment_pending_screen.dart');
      expect(s.contains('job.isProductInstallOrder'), isTrue);
      expect(s.contains('_productOrderTotal ?? widget.customerTotal ?? 0'), isTrue);
    });
  });

  group('Değerlendir düğmesi (canlı test bulgusu)', () {
    test('yorum varlığı reviews/{jobId} belgesinden okunur, olmayan customerReviewed alanından değil', () {
      final screen = File('lib/features/products/screens/customer_product_orders_screen.dart').readAsStringSync();
      final service = File('lib/features/products/product_marketplace_service.dart').readAsStringSync();
      expect(screen.contains("customerReviewed"), isFalse);
      expect(screen.contains('hasReview('), isTrue);
      expect(service.contains("collection('reviews').doc(jobId)"), isTrue);
    });
  });

  group('Teslim onayı (canlı test bulgusu)', () {
    String src(String path) => File(path).readAsStringSync();
    test('müşteri ekranı customer_final_delivery kabulünü alır', () {
      final s = src('lib/features/products/screens/customer_product_orders_screen.dart');
      expect(s.contains('LegalProtectedAction.customerFinalDelivery'), isTrue);
      expect(s.contains('Teslimatı onayla'), isTrue);
    });
    test('usta ekranı eksik kabul hatasını anlaşılır gösterir', () {
      final s = src('lib/features/products/screens/seller_product_orders_screen.dart');
      expect(s.contains('LEGAL_ACCEPTANCE_REQUIRED'), isTrue);
    });
  });

  group('Uçtan uca test bulguları (7 Ara)', () {
    String read(String p) => File(p).readAsStringSync();

    test('alt menüde müşteri "Ürünler", usta "Ürünlerim" sekmesi var', () {
      final dest = read('lib/core/shell/workspace_destinations.dart');
      expect(dest.contains("id: 'products'"), isTrue);
      expect(read('lib/screens/home_screen.dart').contains("case 'products':"), isTrue);
      final provider = read('lib/screens/provider_home_screen.dart');
      expect(provider.contains('const [0, 1, 2, 3, 4, 7, 5]'), isTrue);
      expect(provider.contains('SellerProductsScreen(embedded: true)'), isTrue);
    });

    test('müşteri toplamı komisyonsuz özetten okunur', () {
      expect(read('lib/features/products/product_marketplace_service.dart')
          .contains("collection('customer')"), isTrue);
    });

    test('ödeme ekranı ham usta uid göstermez', () {
      final s = read('lib/screens/payment_pending_screen.dart');
      expect(s.contains("providerLabel: providerId ?? '—'"), isFalse);
      expect(s.contains("_infoTile('Seçilen usta', providerId"), isFalse);
    });

    test('ödenmeden iptal edilen sipariş satıcı listesinde yok, montaj fotoğrafı müşteriye görünür', () {
      expect(read('lib/features/products/product_marketplace_service.dart').contains('.map(sellerVisibleOrders)'), isTrue);
      expect(read('lib/features/products/screens/customer_product_orders_screen.dart').contains("'installed_product'"), isTrue);
    });
  });

  group('Ana sayfa ürün şeridi (8 Ara)', () {
    String read(String p) => File(p).readAsStringSync();
    ProductListing l(String id, {bool stock = true, int sales = 0, int ratings = 0}) => ProductListing(
          id: id,
          providerId: 'p1',
          providerName: 'Satıcı',
          title: id,
          description: '',
          productType: 'avize',
          subType: 'sarkit',
          dimensions: '',
          images: const [],
          inStock: stock,
          status: 'active',
          customerBasePrice: 1000,
          salesCount: sales,
          ratingSum: 0,
          ratingCount: ratings,
          isTestData: false,
        );

    test('en fazla 6 ürün, stokta olan ve çok satan önce', () {
      final picked = HomeProductsStrip.pick([
        l('stoksuz', stock: false, sales: 99),
        l('az', sales: 1),
        l('cok', sales: 5),
        for (var i = 0; i < 8; i++) l('d$i'),
      ]);
      expect(picked.length, HomeProductsStrip.maxItems);
      expect(picked.first.id, 'cok');
      expect(picked[1].id, 'az');
      expect(picked.any((x) => x.id == 'stoksuz'), isFalse);
    });

    test('avize türü diğer kategorilerin önünde, stoksuz avize yine sonda (18 Ara)', () {
      ProductListing other(String id, {int sales = 0}) => ProductListing(
            id: id,
            providerId: 'p1',
            providerName: 'Satıcı',
            title: id,
            description: '',
            productType: 'klima',
            subType: '',
            dimensions: '',
            images: const [],
            inStock: true,
            status: 'active',
            customerBasePrice: 1000,
            salesCount: sales,
            ratingSum: 0,
            ratingCount: 0,
            isTestData: false,
          );
      final picked = HomeProductsStrip.pick([
        other('klima-cok', sales: 50),
        l('avize-az', sales: 1),
        l('avize-stoksuz', stock: false, sales: 99),
      ]);
      expect(picked.map((x) => x.id).toList(),
          ['avize-az', 'klima-cok', 'avize-stoksuz']);
    });

    test('ürün yoksa boş liste (şerit gizlenir)', () {
      expect(HomeProductsStrip.pick(const []), isEmpty);
    });

    test('müşteri ana sayfası şeridi gösterir, Tümünü gör Ürünler sekmesine gider', () {
      final s = read('lib/screens/home_screen.dart');
      expect(s.contains('HomeProductsStrip(onSeeAll: _openProductsTab)'), isTrue);
      expect(s.contains("indexWhere((d) => d.id == 'products')"), isTrue);
    });

    test('avize şeridi ana sayfanın en üstünde, başlık bloğundan önce (18 Ara)', () {
      final s = read('lib/screens/home_screen.dart');
      final strip = s.indexOf('HomeProductsStrip(onSeeAll: _openProductsTab)');
      final hero = s.indexOf('// --- BAŞLIK BLOĞU');
      expect(strip, greaterThan(0));
      expect(strip, lessThan(hero));
      expect(s.indexOf('HomeProductsStrip(', strip + 1), -1);
    });

    test('deploy betiği ikon fontu adını her derlemede sürümler (eski önbellek kırıcı)', () {
      final s = read('tools/deploy_web.ps1');
      final build = s.indexOf('flutter build web');
      final deploy = s.indexOf('firebase deploy --only');
      final step = s.indexOf('FontManifest.json');
      expect(step, greaterThan(build));
      expect(step, lessThan(deploy));
    });

    test('web assets immutable önbelleğe alınmaz (ağaçlanmış ikon fontu her derlemede değişir)', () {
      final f = read('firebase.json');
      final i = f.indexOf('"source": "/assets/**"');
      expect(i, greaterThan(0));
      expect(f.substring(i, i + 200).contains('immutable'), isFalse);
    });
  });

  group('Çoklu ürün kategorisi (8 Ara)', () {
    test('istemci kategori/alt tür listesi sunucu PRODUCT_TYPES ile aynı', () {
      final src = File('functions/src/marketplace/product_order_core.ts').readAsStringSync();
      final block = src.substring(
        src.indexOf('export const PRODUCT_TYPES'),
        src.indexOf('export function listingProductType'),
      );
      final avize = RegExp(r"AVIZE_SUBTYPES = \[([^\]]*)\]").firstMatch(src)!.group(1)!;
      List<String> ids(String raw) =>
          RegExp(r"'([a-z_]+)'").allMatches(raw).map((m) => m.group(1)!).toList();
      expect(ids(avize), ProductMarketplace.types['avize']!.subTypes.keys.toList());
      for (final entry in ProductMarketplace.types.entries.where((e) => e.key != 'avize')) {
        final m = RegExp('\\b${entry.key}' r': \{([^}]*)\}').firstMatch(block);
        expect(m, isNotNull, reason: entry.key);
        final body = m!.group(1)!;
        final subs = RegExp(r'subTypes: \[([^\]]*)\]').firstMatch(body)!.group(1)!;
        expect(ids(subs), entry.value.subTypes.keys.toList(), reason: entry.key);
        expect(body.contains('regulatedIndicator'), entry.value.regulated, reason: entry.key);
        expect(body.contains("serviceId: '${entry.value.service}'"), isTrue, reason: entry.key);
        expect(body.contains('allowsUsed: ${entry.value.allowsUsed}'), isTrue, reason: entry.key);
      }
      final avizeLine = RegExp(r'^  avize: \{.*$', multiLine: true).firstMatch(block)!.group(0)!;
      expect(avizeLine.contains("serviceId: 'elektrik'"), isTrue);
      expect(avizeLine.contains('allowsUsed: true'), isTrue);
      expect(ProductMarketplace.types['avize']!.allowsUsed, isTrue);
      final services = src.substring(
        src.indexOf('export const PRODUCT_SERVICES'),
        src.indexOf('export type ProductServiceId'),
      );
      expect(
        RegExp(r'^  ([a-z_]+): ', multiLine: true).allMatches(services).map((m) => m.group(1)).toList(),
        ProductMarketplace.services.keys.toList(),
      );
      expect(
        src.contains('MIN_USED_WARRANTY_MONTHS = ${ProductMarketplace.minUsedWarrantyMonths};'),
        isTrue,
      );
      final serverTypes = RegExp(r'^  ([a-z_]+): \{', multiLine: true)
          .allMatches(block)
          .map((m) => m.group(1))
          .toList();
      expect(serverTypes, ProductMarketplace.types.keys.toList());
      expect(src.contains('MAX_LINE_QUANTITY = ${ProductMarketplace.maxQuantity};'), isTrue);
    });

    test('kategorisi olmayan eski ilan avize sayılır; etiketler', () {
      expect(ProductMarketplace.typeLabel('priz_anahtar'), 'Priz & Anahtar');
      expect(ProductMarketplace.subTypeLabel('sigorta', 'kacak_akim'), 'Kaçak akım rölesi');
      expect(ProductMarketplace.typeInfo('bilinmeyen').label, 'Avize');
      expect(ProductMarketplace.types['sigorta']!.regulated, isTrue);
      expect(
        [for (final e in ProductMarketplace.types.entries) if (e.value.regulated) e.key],
        ['sigorta', 'klima', 'kombi'],
      );
    });
  });

  group('Yeni hizmetler + 2. el (Faz B, 8 Ara)', () {
    test('her hizmetin en az bir ürün kategorisi var; tür hizmeti bilinen bir hizmet', () {
      for (final service in ProductMarketplace.services.keys) {
        expect(ProductMarketplace.typesForService(service), isNotEmpty, reason: service);
      }
      for (final e in ProductMarketplace.types.entries) {
        expect(ProductMarketplace.services.containsKey(e.value.service), isTrue, reason: e.key);
      }
      expect(ProductMarketplace.typesForService('beyaz_esya'),
          ['camasir_kurutma', 'bulasik_makinesi', 'buzdolabi', 'ankastre_pisirme']);
    });

    test('hijyen/güvenlik/gaz türlerinde 2. el kapalı', () {
      for (final t in ['su_aritma', 'batarya', 'vitrifiye', 'kilit', 'kombi', 'sigorta', 'priz_anahtar']) {
        expect(ProductMarketplace.types[t]!.allowsUsed, isFalse, reason: t);
      }
      for (final t in ['klima', 'buzdolabi', 'avize', 'dolap']) {
        expect(ProductMarketplace.types[t]!.allowsUsed, isTrue, reason: t);
      }
    });

    test('açık pazaryeri: onaylı usta satar, ekip engeli kalır (sunucu aynası)', () {
      SellerAccess a(bool approved, String? cap) =>
          ProductMarketplace.sellerAccess(isApprovedProvider: approved, capabilityStatus: cap);
      expect(a(true, null), SellerAccess.allowed);
      expect(a(true, 'pending'), SellerAccess.allowed);
      expect(a(false, null), SellerAccess.notApproved);
      expect(a(false, 'approved'), SellerAccess.allowed);
      for (final s in ['rejected', 'suspended', 'revoked']) {
        expect(a(true, s), SellerAccess.blocked, reason: s);
      }
      final src = File('functions/src/marketplace/product_order_core.ts').readAsStringSync();
      final server = RegExp(r"BLOCKING_SELLER_CAPABILITY_STATUSES = \[([^\]]*)\]").firstMatch(src)!.group(1)!;
      expect(
        RegExp(r"'([a-z_]+)'").allMatches(server).map((m) => m.group(1)).toSet(),
        ProductMarketplace.blockingSellerStatuses,
      );
    });

    test('2. el ilan ve sipariş kalemi okunur; eski kayıt sıfır sayılır', () {
      final used = UsedProductDetails.fromMap({'usageMonths': 27, 'defects': 'Kusur yok', 'warrantyMonths': 3})!;
      expect(used.warrantyMonths, 3);
      expect(UsedProductDetails.formatMonths(27), '2 yıl 3 ay');
      expect(UsedProductDetails.formatMonths(12), '1 yıl');
      expect(UsedProductDetails.formatMonths(0), '1 aydan az');
      expect(UsedProductDetails.fromMap(null), isNull);
    });

    test('müşterinin seçtiği montaj aralığı okunur (İstanbul saati)', () {
      ProductOrderView order(Map<String, dynamic> productOrder) => ProductOrderView(
            jobId: 'j1',
            title: 'Avize',
            customerId: 'c1',
            sellerId: 'p1',
            district: 'Konak',
            stage: ProductOrderStage.awaitingSeller,
            status: 'payment_received',
            items: const [],
            providerAmount: 0,
            isTestData: false,
            isPaid: true,
            raw: {'productOrder': productOrder},
          );
      final slot = order({
        'requestedSlot': {'date': '2026-12-12', 'slotId': '09-12', 'label': '12 Aralık Cumartesi, 09:00–12:00'},
      }).requestedSlot!;
      expect(slot.startAt.toUtc(), DateTime.utc(2026, 12, 12, 6));
      expect(slot.label, '12 Aralık Cumartesi, 09:00–12:00');
      expect(order({}).requestedSlot, isNull);
    });
  });
}
