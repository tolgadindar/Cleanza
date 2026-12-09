import 'package:cloud_firestore/cloud_firestore.dart';

/// Ürün + Montaj pazaryeri (Faz A) — istemci modelleri.
///
/// Fiyat kuralı: müşteri ekranları yalnız müşteri fiyatını (komisyon + KDV
/// dahil) gösterir; usta ekranları yalnız ustanın kendi tutarını (ürün +
/// montaj). Kesin fiyatı her zaman sunucu hesaplar (`quoteProductOrder`,
/// `createProductOrder`) — buradaki sayılar yalnız gösterimdir.
class ProductMarketplace {
  static const jobKind = 'product_install';
  static const sellerCapability = 'product_seller';
  static const pilotCity = 'İzmir';
  static const minImages = 3;
  static const maxImages = 10;
  static const maxQuantity = 20;

  /// Alanı olmayan (eski) ilan = avize.
  static const defaultType = 'avize';

  /// 2. el üründe ustanın vereceği en az garanti (ay). Sunucu aynası:
  /// `MIN_USED_WARRANTY_MONTHS`.
  static const minUsedWarrantyMonths = 3;
  static const maxUsedWarrantyMonths = 60;

  /// Ürün satılabilen hizmetler (gösterim sırası). Sunucu aynası:
  /// `PRODUCT_SERVICES` (`product_order_core.ts`).
  static const services = <String, String>{
    'elektrik': 'Elektrik',
    'klima': 'Klima & Kombi',
    'beyaz_esya': 'Beyaz Eşya',
    'su_aritma': 'Su Arıtma',
    'su_tesisati': 'Su Tesisatı',
    'cilingir': 'Kilit',
    'montaj': 'Montaj',
    'marangoz_dolap': 'Kapı & Dolap',
  };

  static const _elektrikDoc =
      'Belgeli iş: Bu kategorinin montajı elektrik mesleki yeterlilik '
      'belgesi gerektirir.';

  /// Ürün kategorisi → hizmet + alt türler. Sunucu aynası: `PRODUCT_TYPES`
  /// (`functions/src/marketplace/product_order_core.ts`) — birlikte değişir.
  static const types = <String, ProductTypeInfo>{
    // --- Elektrik ---
    'avize': ProductTypeInfo('Avize', {
      'sarkit': 'Sarkıt',
      'plafonyer': 'Plafonyer',
      'aplik': 'Aplik',
      'led': 'LED',
      'kristal': 'Kristal',
      'modern': 'Modern',
      'klasik': 'Klasik',
      'diger': 'Diğer',
    }, service: 'elektrik', allowsUsed: true),
    'aydinlatma': ProductTypeInfo('Aydınlatma & LED', {
      'spot': 'Spot',
      'led_panel': 'LED panel',
      'serit_led': 'Şerit LED',
      'ray_spot': 'Ray spot',
      'dis_mekan': 'Dış mekân',
      'diger': 'Diğer',
    }, service: 'elektrik', allowsUsed: true),
    'priz_anahtar': ProductTypeInfo('Priz & Anahtar', {
      'priz': 'Priz',
      'anahtar': 'Anahtar',
      'dimmer': 'Dimmer',
      'usb_priz': 'USB priz',
      'diger': 'Diğer',
    }, service: 'elektrik'),
    'sigorta': ProductTypeInfo(
      'Sigorta & Kaçak Akım',
      {
        'otomatik_sigorta': 'Otomatik sigorta',
        'kacak_akim': 'Kaçak akım rölesi',
        'parafudr': 'Parafudr',
        'sigorta_kutusu': 'Sigorta kutusu',
        'diger': 'Diğer',
      },
      service: 'elektrik',
      regulatedNote: _elektrikDoc,
    ),
    'su_isitici': ProductTypeInfo('Elektrikli Şofben & Termosifon', {
      'ani_su_isitici': 'Elektrikli şofben',
      'termosifon': 'Termosifon',
    }, service: 'elektrik'),
    'aspirator': ProductTypeInfo('Aspiratör & Davlumbaz', {
      'davlumbaz': 'Davlumbaz',
      'banyo_fani': 'Banyo fanı',
      'pencere_tipi': 'Pencere tipi aspiratör',
    }, service: 'elektrik'),
    'vantilator': ProductTypeInfo('Tavan Vantilatörü', {
      'isikli': 'Işıklı',
      'isiksiz': 'Işıksız',
    }, service: 'elektrik', allowsUsed: true),
    'akilli_ev': ProductTypeInfo('Akıllı Ev', {
      'akilli_priz_anahtar': 'Akıllı priz / anahtar',
      'akilli_aydinlatma': 'Akıllı aydınlatma',
      'kapi_zili_kamera': 'Kapı zili / kamera',
      'sensor_hub': 'Sensör / hub',
    }, service: 'elektrik'),
    // --- Klima / Kombi ---
    'klima': ProductTypeInfo(
      'Klima',
      {
        'split_inverter': 'Split inverter',
        'split_on_off': 'Split on/off',
        'salon_tipi': 'Salon tipi',
        'multi_split': 'Multi split',
      },
      service: 'klima',
      allowsUsed: true,
      regulatedNote:
          'Belgeli iş: Klima montajı F-gaz mesleki yeterlilik belgesi '
          'gerektirir (Klima Satış + Montaj uzmanlığı).',
    ),
    'kombi': ProductTypeInfo(
      'Kombi',
      {'yogusmali': 'Yoğuşmalı', 'diger': 'Diğer'},
      service: 'klima',
      regulatedNote:
          'Belgeli iş: Kombi montajı doğalgaz teknik servis yeterlilik '
          'belgesi gerektirir; proje ve gaz şirketi onayı ustanın '
          'sorumluluğundadır. Yalnız sıfır kombi satılabilir.',
    ),
    // --- Beyaz eşya (gazlı ocak yok) ---
    'camasir_kurutma': ProductTypeInfo('Çamaşır & Kurutma Makinesi', {
      'camasir_makinesi': 'Çamaşır makinesi',
      'kurutmali_camasir': 'Kurutmalı çamaşır makinesi',
      'kurutma_makinesi': 'Kurutma makinesi',
    }, service: 'beyaz_esya', allowsUsed: true),
    'bulasik_makinesi': ProductTypeInfo('Bulaşık Makinesi', {
      'solo': 'Solo',
      'ankastre': 'Ankastre',
    }, service: 'beyaz_esya', allowsUsed: true),
    'buzdolabi': ProductTypeInfo('Buzdolabı', {
      'no_frost': 'No-frost',
      'statik': 'Statik',
      'ankastre': 'Ankastre',
      'mini': 'Mini / büro tipi',
    }, service: 'beyaz_esya', allowsUsed: true),
    'ankastre_pisirme': ProductTypeInfo('Ankastre Fırın & Elektrikli Ocak', {
      'ankastre_firin': 'Ankastre fırın',
      'elektrikli_ocak': 'Elektrikli / indüksiyon ocak',
      'ankastre_mikrodalga': 'Ankastre mikrodalga',
    }, service: 'beyaz_esya', allowsUsed: true),
    // --- Su arıtma / Su tesisatı (yalnız sıfır) ---
    'su_aritma': ProductTypeInfo('Su Arıtma', {
      'tezgah_alti': 'Tezgah altı cihaz',
      'tezgah_ustu': 'Tezgah üstü cihaz',
      'filtre_seti': 'Filtre seti',
    }, service: 'su_aritma'),
    'batarya': ProductTypeInfo('Batarya & Duş Seti', {
      'lavabo_bataryasi': 'Lavabo bataryası',
      'eviye_bataryasi': 'Eviye bataryası',
      'banyo_bataryasi': 'Banyo bataryası',
      'dus_seti': 'Duş seti',
      'termostatik': 'Termostatik',
    }, service: 'su_tesisati'),
    'vitrifiye': ProductTypeInfo('Klozet, Rezervuar & Lavabo', {
      'klozet': 'Klozet',
      'gomme_rezervuar': 'Gömme rezervuar',
      'lavabo': 'Lavabo',
      'dus_teknesi': 'Duş teknesi',
    }, service: 'su_tesisati'),
    // --- Kilit (yalnız sıfır) ---
    'kilit': ProductTypeInfo('Kilit & Kapı Güvenliği', {
      'barel': 'Barel',
      'celik_kapi_kilidi': 'Çelik kapı kilidi',
      'akilli_kilit': 'Akıllı kilit',
      'kapi_durbunu': 'Kapı dürbünü',
      'kapi_kolu': 'Kapı kolu',
    }, service: 'cilingir'),
    // --- Montaj ---
    'tv_aski': ProductTypeInfo('TV Askı Aparatı', {
      'sabit': 'Sabit',
      'hareketli': 'Hareketli',
      'tavan': 'Tavan tipi',
    }, service: 'montaj', allowsUsed: true),
    'perde_kornis': ProductTypeInfo('Korniş & Stor Perde', {
      'kornis': 'Korniş',
      'perde_rayi': 'Perde rayı',
      'stor': 'Stor perde',
      'zebra': 'Zebra perde',
      'jaluzi': 'Jaluzi',
    }, service: 'montaj'),
    'raf': ProductTypeInfo('Raf', {
      'duvar_rafi': 'Duvar rafı',
      'kitaplik': 'Kitaplık',
      'banyo_rafi': 'Banyo rafı',
    }, service: 'montaj', allowsUsed: true),
    // --- Kapı & Dolap ---
    'ic_kapi': ProductTypeInfo('İç Kapı', {
      'amerikan_panel': 'Amerikan panel',
      'lake': 'Lake',
      'ahsap': 'Ahşap',
    }, service: 'marangoz_dolap', allowsUsed: true),
    'dolap': ProductTypeInfo('Dolap', {
      'gardirop': 'Gardırop',
      'mutfak_dolabi': 'Mutfak dolabı',
      'banyo_dolabi': 'Banyo dolabı',
      'vestiyer': 'Vestiyer',
      'ayakkabilik': 'Ayakkabılık',
    }, service: 'marangoz_dolap', allowsUsed: true),
  };

  static ProductTypeInfo typeInfo(String type) =>
      types[type] ?? types[defaultType]!;

  static String typeLabel(String type) => types[type]?.label ?? 'Ürün';

  static String subTypeLabel(String type, String subType) =>
      types[type]?.subTypes[subType] ?? subType;

  /// Ekibin açıkça verdiği satıcı engeli. Sunucu aynası:
  /// `BLOCKING_SELLER_CAPABILITY_STATUSES`.
  static const blockingSellerStatuses = {'rejected', 'suspended', 'revoked'};

  /// Açık pazaryeri (8 Ara): onaylı her usta satıcıdır; ekip engeli geçerli,
  /// eski onaylı satıcı kaydı da yeterli. Sunucu aynası: `productSellerAllowed`.
  static SellerAccess sellerAccess({
    required bool isApprovedProvider,
    required String? capabilityStatus,
  }) {
    final status = capabilityStatus?.trim() ?? '';
    if (blockingSellerStatuses.contains(status)) return SellerAccess.blocked;
    if (status == 'approved' || isApprovedProvider) return SellerAccess.allowed;
    return SellerAccess.notApproved;
  }

  /// Bir hizmetin ürün kategorileri (katalog sırasıyla).
  static List<String> typesForService(String service) => [
        for (final e in types.entries)
          if (e.value.service == service) e.key,
      ];
}

enum SellerAccess { allowed, notApproved, blocked }

class ProductTypeInfo {
  const ProductTypeInfo(
    this.label,
    this.subTypes, {
    required this.service,
    this.allowsUsed = false,
    this.regulatedNote,
  });
  final String label;
  final Map<String, String> subTypes;

  /// Montajı yapan hizmet (`ProductMarketplace.services` anahtarı).
  final String service;

  /// 2. el ilan açılabilir mi (hijyen/güvenlik/gaz türlerinde kapalı).
  final bool allowsUsed;

  /// Belgeli iş uyarısı (satıcı formunda); null = belgesiz basit montaj.
  final String? regulatedNote;

  bool get regulated => regulatedNote != null;
}

/// 2. el beyanı (ilan + sipariş kaydında aynen saklanır, müşteriye gösterilir).
class UsedProductDetails {
  const UsedProductDetails({
    required this.usageMonths,
    required this.defects,
    required this.warrantyMonths,
  });
  final int usageMonths;
  final String defects;
  final int warrantyMonths;

  static UsedProductDetails? fromMap(dynamic raw) {
    if (raw is! Map) return null;
    return UsedProductDetails(
      usageMonths: _num(raw['usageMonths']).toInt(),
      defects: '${raw['defects'] ?? ''}',
      warrantyMonths: _num(raw['warrantyMonths']).toInt(),
    );
  }

  Map<String, dynamic> toMap() => {
        'usageMonths': usageMonths,
        'defects': defects,
        'warrantyMonths': warrantyMonths,
      };

  /// "2 yıl 3 ay" / "8 ay" / "1 aydan az".
  static String formatMonths(int months) {
    if (months <= 0) return '1 aydan az';
    final y = months ~/ 12;
    final m = months % 12;
    return [if (y > 0) '$y yıl', if (m > 0) '$m ay'].join(' ');
  }
}

String formatTry(num value) {
  final fixed = value.toStringAsFixed(value % 1 == 0 ? 0 : 2);
  final parts = fixed.split('.');
  final buffer = StringBuffer();
  final digits = parts[0];
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buffer.write('.');
    buffer.write(digits[i]);
  }
  return parts.length > 1 ? '$buffer,${parts[1]} TL' : '$buffer TL';
}

double _num(dynamic v) => v is num ? v.toDouble() : double.tryParse('$v') ?? 0;

/// `productListings/{id}` — herkese açık alanlar (müşteri fiyatı dahil).
class ProductListing {
  ProductListing({
    required this.id,
    required this.providerId,
    required this.providerName,
    required this.title,
    required this.description,
    required this.productType,
    required this.subType,
    required this.dimensions,
    required this.images,
    required this.inStock,
    required this.status,
    required this.customerBasePrice,
    required this.salesCount,
    required this.ratingSum,
    required this.ratingCount,
    required this.isTestData,
    this.condition = 'new',
    this.usedDetails,
    this.rejectionReason,
    this.approvedAt,
    this.createdAt,
    this.submittedAt,
    this.updatedAt,
    this.reviewedAt,
    this.reviewedBy,
    this.createdByStaffUid,
    this.lastEditedByStaffUid,
  });

  final String id;
  final String providerId;
  final String providerName;
  final String title;
  final String description;
  final String productType;
  final String subType;
  final String dimensions;
  final List<String> images;
  final bool inStock;
  final String status;

  /// Montajsız müşteri fiyatı (komisyon + KDV dahil). Usta ekranında gösterilmez.
  final double customerBasePrice;
  final int salesCount;
  final double ratingSum;
  final int ratingCount;
  final bool isTestData;

  /// 'new' | 'used' (alanı olmayan eski ilan = sıfır).
  final String condition;
  final UsedProductDetails? usedDetails;
  final String? rejectionReason;
  final DateTime? approvedAt;

  /// Zaman çizelgesi (CRM Ürünler takibi): ilk ekleme, son onaya gönderim,
  /// son değişiklik, son onay/red ve kararı veren personel.
  final DateTime? createdAt;
  final DateTime? submittedAt;
  final DateTime? updatedAt;
  final DateTime? reviewedAt;
  final String? reviewedBy;

  /// Ürünü ekip "usta adına" eklediyse / son düzenlediyse personel uid'i.
  final String? createdByStaffUid;
  final String? lastEditedByStaffUid;

  bool get isUsed => condition == 'used';

  String get typeLabel => ProductMarketplace.typeLabel(productType);
  String get subTypeLabel =>
      ProductMarketplace.subTypeLabel(productType, subType);

  double? get ratingAvg => ratingCount > 0 ? ratingSum / ratingCount : null;

  factory ProductListing.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    return ProductListing(
      id: doc.id,
      providerId: '${d['providerId'] ?? ''}',
      providerName: '${d['providerName'] ?? 'Cleanza Satıcısı'}',
      title: '${d['title'] ?? ''}',
      description: '${d['description'] ?? ''}',
      productType: '${d['productType'] ?? ''}'.isEmpty
          ? ProductMarketplace.defaultType
          : '${d['productType']}',
      subType: '${d['subType'] ?? ''}',
      dimensions: '${d['dimensions'] ?? ''}',
      images: (d['images'] as List?)?.map((e) => '$e').toList() ?? const [],
      inStock: d['inStock'] != false,
      status: '${d['status'] ?? ''}',
      customerBasePrice: _num(d['customerBasePrice']),
      salesCount: _num(d['salesCount']).toInt(),
      ratingSum: _num(d['ratingSum']),
      ratingCount: _num(d['ratingCount']).toInt(),
      isTestData: d['isTestData'] == true,
      condition: d['condition'] == 'used' ? 'used' : 'new',
      usedDetails: UsedProductDetails.fromMap(d['usedDetails']),
      rejectionReason: d['rejectionReason']?.toString(),
      approvedAt: _ts(d['approvedAt']),
      createdAt: _ts(d['createdAt']),
      submittedAt: _ts(d['submittedAt']),
      updatedAt: _ts(d['updatedAt']),
      reviewedAt: _ts(d['reviewedAt']),
      reviewedBy: _nonEmpty(d['reviewedBy']),
      createdByStaffUid: _nonEmpty(d['createdByStaffUid']),
      lastEditedByStaffUid: _nonEmpty(d['lastEditedByStaffUid']),
    );
  }

  static DateTime? _ts(dynamic v) => v is Timestamp ? v.toDate() : null;
  static String? _nonEmpty(dynamic v) {
    final t = v?.toString().trim() ?? '';
    return t.isEmpty ? null : t;
  }
}

/// `providerInstallZones/{uid}` — ilçe → müşteri montaj fiyatı.
class InstallZones {
  InstallZones({required this.providerId, required this.customerFees});
  final String providerId;
  final Map<String, double> customerFees;

  bool serves(String? district) =>
      district != null && (customerFees[district] ?? 0) > 0;

  factory InstallZones.fromMap(String providerId, Map<String, dynamic>? d) {
    final raw = (d?['customerFees'] as Map?) ?? const {};
    return InstallZones(
      providerId: providerId,
      customerFees: raw.map((k, v) => MapEntry('$k', _num(v))),
    );
  }
}

/// Müşteri tek-adet gösterim fiyatı = ürün (dahil) + ilçe montajı (dahil).
/// Çoklu üründe indirim ve kesin toplam sunucudan gelir.
double? displayInstalledPrice(ProductListing listing, InstallZones? zones, String? district) {
  if (zones == null || !zones.serves(district)) return null;
  return listing.customerBasePrice + zones.customerFees[district]!;
}

enum ProductOrderStage {
  awaitingPayment('awaiting_payment', 'Ödeme bekleniyor'),
  awaitingSeller('awaiting_seller', 'Satıcı onayı bekleniyor'),
  accepted('accepted', 'Montaj planlandı'),
  installed('installed', 'Montaj tamamlandı — onayınız bekleniyor'),
  completed('completed', 'Tamamlandı'),
  cancelled('cancelled', 'İptal edildi'),
  unknown('', 'Durum bilinmiyor');

  const ProductOrderStage(this.id, this.customerLabel);
  final String id;
  final String customerLabel;

  static ProductOrderStage parse(String? raw) => ProductOrderStage.values
      .firstWhere((s) => s.id == raw && s != unknown, orElse: () => unknown);

  bool get customerCanCancel =>
      this == awaitingPayment || this == awaitingSeller || this == accepted;
}

class ProductOrderItem {
  ProductOrderItem({
    required this.listingId,
    required this.title,
    required this.imageUrl,
    required this.quantity,
    required this.lineProviderAmount,
    this.condition = 'new',
    this.warrantyMonths,
  });
  final String listingId;
  final String title;
  final String imageUrl;
  final int quantity;

  /// Sipariş anındaki ilan durumu + 2. el usta garantisi (ay).
  final String condition;
  final int? warrantyMonths;
  bool get isUsed => condition == 'used';

  /// Ustanın bu kalemden alacağı tutar — yalnız usta ekranında.
  final double lineProviderAmount;
}

/// `jobs/{jobId}` (jobKind 'product_install') — sipariş görünümü.
class ProductOrderView {
  ProductOrderView({
    required this.jobId,
    required this.title,
    required this.customerId,
    required this.sellerId,
    required this.district,
    required this.stage,
    required this.status,
    required this.items,
    required this.providerAmount,
    required this.isTestData,
    required this.isPaid,
    required this.raw,
    this.createdAt,
    this.sellerDeadlineAt,
    this.scheduledAt,
    this.installedAt,
    this.preferredDate,
    this.cancelReason,
  });

  final String jobId;
  final String title;
  final String customerId;
  final String sellerId;
  final String district;
  final ProductOrderStage stage;
  final String status;
  final List<ProductOrderItem> items;

  /// Usta tutarı (ürün + montaj). Müşteri ekranında GÖSTERİLMEZ.
  final double providerAmount;
  final bool isTestData;
  final bool isPaid;
  final Map<String, dynamic> raw;
  final DateTime? createdAt;
  final DateTime? sellerDeadlineAt;
  final DateTime? scheduledAt;
  final DateTime? installedAt;
  final String? preferredDate;
  final String? cancelReason;

  int get itemCount => items.fold(0, (s, i) => s + i.quantity);

  factory ProductOrderView.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final order = (d['productOrder'] as Map?)?.cast<String, dynamic>() ?? const {};
    DateTime? ts(dynamic v) => v is Timestamp ? v.toDate() : null;
    return ProductOrderView(
      jobId: doc.id,
      title: '${d['title'] ?? 'Ürün siparişi'}',
      customerId: '${d['customerId'] ?? ''}',
      sellerId: '${d['acceptedProviderId'] ?? ''}',
      district: '${d['district'] ?? ''}',
      stage: ProductOrderStage.parse(order['stage']?.toString()),
      status: '${d['status'] ?? ''}',
      items: ((d['productItems'] as List?) ?? const [])
          .whereType<Map>()
          .map((m) => ProductOrderItem(
                listingId: '${m['listingId'] ?? ''}',
                title: '${m['title'] ?? ''}',
                imageUrl: '${m['imageUrl'] ?? ''}',
                quantity: _num(m['quantity']).toInt(),
                lineProviderAmount: _num(m['lineProviderAmount']),
                condition: m['condition'] == 'used' ? 'used' : 'new',
                warrantyMonths: m['warrantyMonths'] is num
                    ? (m['warrantyMonths'] as num).toInt()
                    : null,
              ))
          .toList(),
      providerAmount: _num(d['agreedPrice']),
      isTestData: d['isTestData'] == true,
      isPaid: d['isPaid'] == true,
      raw: d,
      createdAt: ts(order['createdAt']) ?? ts(d['createdAt']),
      sellerDeadlineAt: ts(order['sellerDeadlineAt']),
      scheduledAt: ts(order['scheduledAt']),
      installedAt: ts(order['installedAt']),
      preferredDate: order['preferredDate']?.toString(),
      cancelReason: d['cancelReason']?.toString(),
    );
  }
}

String formatDateTimeTr(DateTime? value) {
  if (value == null) return '—';
  final l = value.toLocal();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(l.day)}.${two(l.month)}.${l.year} ${two(l.hour)}:${two(l.minute)}';
}
