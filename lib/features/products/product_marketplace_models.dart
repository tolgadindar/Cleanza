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
  /// Shown to an usta whose account is still waiting for approval.
  static const pendingSellerNote =
      'Hesabınız onaylanınca ürününüzü montajıyla birlikte satabilirsiniz.';

  /// Shown after a product is saved while no install district has a fee.
  static const installZonesNeededNote =
      'Son adım: montaj yaptığınız ilçeleri ve ücretinizi girin. '
      'Girmezseniz ürününüz satın alınamaz.';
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
    'demir_dograma': 'Demir Doğrama',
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
    // Mobilya + ev eşyası (12 Ara): sıfır + 2. el, teslim + kurulum.
    'mobilya': ProductTypeInfo('Mobilya', {
      'koltuk_takimi': 'Koltuk takımı',
      'kose_koltuk': 'Köşe koltuk',
      'yemek_masasi': 'Yemek masası',
      'sandalye': 'Sandalye',
      'sehpa': 'Sehpa',
      'tv_unitesi': 'TV ünitesi',
      'calisma_masasi': 'Çalışma masası',
      'baza_karyola': 'Baza & karyola',
      'cocuk_genc_odasi': 'Çocuk & genç odası',
      'diger': 'Diğer',
    }, service: 'montaj', allowsUsed: true),
    'ev_esyasi': ProductTypeInfo('Ev Eşyası', {
      'televizyon': 'Televizyon',
      'kucuk_ev_aleti': 'Küçük ev aleti',
      'ayna': 'Ayna',
      'dekorasyon': 'Dekorasyon',
      'diger': 'Diğer',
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
    // --- Demir Doğrama (ısmarlama üretim: yalnız sıfır) ---
    'demir_kapi': ProductTypeInfo('Demir Kapı', {
      'bina_giris_kapisi': 'Bina giriş kapısı',
      'bahce_kapisi': 'Bahçe kapısı',
      'garaj_kapisi': 'Garaj kapısı',
      'diger': 'Diğer',
    }, service: 'demir_dograma'),
    'demir_korkuluk': ProductTypeInfo('Korkuluk & Ferforje', {
      'balkon_korkulugu': 'Balkon korkuluğu',
      'merdiven_korkulugu': 'Merdiven korkuluğu',
      'pencere_demiri': 'Pencere demiri',
      'ferforje': 'Ferforje',
      'diger': 'Diğer',
    }, service: 'demir_dograma'),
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
    this.city = ProductMarketplace.pilotCity,
    required this.customerBasePrice,
    required this.salesCount,
    required this.ratingSum,
    required this.ratingCount,
    required this.isTestData,
    this.condition = 'new',
    this.featured = false,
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

  /// The province it is sold in: its seller's. İzmir for pilot records.
  final String city;

  /// Montajsız müşteri fiyatı (komisyon + KDV dahil). Usta ekranında gösterilmez.
  final double customerBasePrice;
  final int salesCount;
  final double ratingSum;
  final int ratingCount;
  final bool isTestData;

  /// Ekibin vitrinde öne çıkardığı ürün (yalnız sunucu yazar).
  final bool featured;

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
      city: '${d['city'] ?? ''}'.isEmpty
          ? ProductMarketplace.pilotCity
          : '${d['city']}',
      status: '${d['status'] ?? ''}',
      customerBasePrice: _num(d['customerBasePrice']),
      salesCount: _num(d['salesCount']).toInt(),
      ratingSum: _num(d['ratingSum']),
      ratingCount: _num(d['ratingCount']).toInt(),
      isTestData: d['isTestData'] == true,
      featured: d['featured'] == true,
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

DateTime _istanbulDayAfter(DateTime at, int days) {
  final istanbul = at.toUtc().add(const Duration(hours: 3));
  return DateTime(istanbul.year, istanbul.month, istanbul.day + days);
}

/// The last day an order can be installed: 30 days after it was placed,
/// Istanbul time (the server's `latestInstallMs`).
DateTime lastInstallDay(DateTime orderedAt) => _istanbulDayAfter(orderedAt, 30);

/// Cayma: teslim (montaj) gününden sonraki 14. gün dahil (sunucu `checkWithdrawal`).
DateTime lastWithdrawalDay(DateTime deliveredAt) => _istanbulDayAfter(deliveredAt, 14);

/// Satıcının ürünü geri alacağı son gün: bildirimden sonraki 14. gün.
DateTime takeBackDay(DateTime noticeAt) => _istanbulDayAfter(noticeAt, 14);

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
    this.withdrawalNoticeAt,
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

  /// "Cayma bildir" zamanı (yalnız sunucu yazar).
  final DateTime? withdrawalNoticeAt;
  final String? preferredDate;

  /// Montajdan sonra, 14 gün içinde ve daha bildirilmemişse.
  bool canDeclareWithdrawal(DateTime now) {
    final delivered = installedAt;
    if (delivered == null || withdrawalNoticeAt != null) return false;
    if (stage != ProductOrderStage.installed && stage != ProductOrderStage.completed) return false;
    final last = lastWithdrawalDay(delivered);
    final today = _istanbulDayAfter(now, 0);
    return !today.isAfter(last);
  }
  final String? cancelReason;

  int get itemCount => items.fold(0, (s, i) => s + i.quantity);

  /// The install window the buyer picked on the product page, if any.
  /// Window ids look like "09-12"; hours are Istanbul time.
  ({String label, DateTime startAt})? get requestedSlot {
    final slot = (raw['productOrder'] as Map?)?['requestedSlot'];
    if (slot is! Map) return null;
    final hour = '${slot['slotId']}'.split('-').first;
    final start = DateTime.tryParse('${slot['date']}T$hour:00:00+03:00');
    if (start == null) return null;
    return (label: '${slot['label']}', startAt: start.toLocal());
  }

  /// How the installation was sold (server: `installationMode`): 'separate',
  /// 'none' (the buyer collects the product) or 'included' in one price.
  String get installationMode {
    final installation = (raw['productOrder'] as Map?)?['installation'];
    final mode = installation is Map ? installation['mode'] : null;
    return mode == 'separate' || mode == 'none' ? '$mode' : 'included';
  }

  bool get isPickup => installationMode == 'none';

  /// Storage path of the invoice PDF the seller uploaded, if any.
  String? get invoicePath {
    final invoice = (raw['productOrder'] as Map?)?['invoice'];
    final path = invoice is Map ? '${invoice['path'] ?? ''}' : '';
    return path.isEmpty ? null : path;
  }

  bool get invoiceMissing => stage == ProductOrderStage.completed && invoicePath == null;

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
      withdrawalNoticeAt: ts((order['withdrawal'] as Map?)?['noticeAt']),
      preferredDate: order['preferredDate']?.toString(),
      cancelReason: d['cancelReason']?.toString(),
    );
  }
}

/// Mirrors the server rule `canInvoiceBuyer`: selling products needs a company
/// finance profile that accounting approved for invoicing.
enum TaxPlateState {
  ok,
  inReview,
  missing;

  static TaxPlateState of({
    required String? legalStatus,
    required String reviewStatus,
    required bool paymentEligible,
  }) {
    if (paymentEligible && reviewStatus == 'approved_for_invoice') return ok;
    final company = legalStatus != null && legalStatus != 'PERSONAL_NON_TAXPAYER';
    return company && reviewStatus.startsWith('pending_') ? inReview : missing;
  }
}

class ProductInvoiceLine {
  const ProductInvoiceLine({required this.title, required this.quantity, required this.amount});
  final String title;
  final int quantity;
  final double amount;
}

/// What the seller types into their e-Archive invoice (callable `getProductInvoiceInfo`).
class ProductInvoiceInfo {
  const ProductInvoiceInfo({
    required this.customerName,
    required this.identityNumber,
    required this.address,
    required this.lines,
    required this.total,
  });
  final String customerName;
  final String identityNumber;
  final String address;
  final List<ProductInvoiceLine> lines;
  final double total;

  factory ProductInvoiceInfo.fromMap(Map<String, dynamic> m) => ProductInvoiceInfo(
        customerName: '${m['customerName'] ?? ''}',
        identityNumber: '${m['identityNumber'] ?? ''}',
        address: '${m['address'] ?? ''}',
        lines: ((m['lines'] as List?) ?? const [])
            .whereType<Map>()
            .map((l) => ProductInvoiceLine(
                  title: '${l['title'] ?? ''}',
                  quantity: _num(l['quantity']).toInt(),
                  amount: _num(l['amount']),
                ))
            .toList(),
        total: _num(m['total']),
      );

  String asText() => [
        'Ad soyad: $customerName',
        'TC Kimlik No / VKN: $identityNumber',
        'Adres: $address',
        ...lines.map((l) => '${l.quantity} x ${l.title}: ${l.amount.toStringAsFixed(2)} TL'),
        'Toplam (KDV dahil): ${total.toStringAsFixed(2)} TL',
      ].join('\n');
}

String formatDateTimeTr(DateTime? value) {
  if (value == null) return '—';
  final l = value.toLocal();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(l.day)}.${two(l.month)}.${l.year} ${two(l.hour)}:${two(l.minute)}';
}

/// An amount typed the Turkish way: "1500", "1.500", "1.500,00", "1500,5".
/// One dot followed by one or two digits is read as decimals ("1500.5").
/// Null when the text is not clearly one amount.
double? parseTlAmount(String raw) {
  var s = raw.replaceAll(RegExp(r'\s|₺|TL', caseSensitive: false), '');
  if (RegExp(r'^\d{1,3}(\.\d{3})+(,\d{1,2})?$').hasMatch(s)) {
    s = s.replaceAll('.', '');
  } else if (!RegExp(r'^\d+([.,]\d{1,2})?$').hasMatch(s)) {
    return null;
  }
  return double.tryParse(s.replaceAll(',', '.'));
}

/// A stored amount back into an input field.
String tlInputText(num value) =>
    value % 1 == 0 ? value.toInt().toString() : value.toString().replaceAll('.', ',');

/// First problem with the product form, in the order the fields appear on
/// screen; null when the server will accept it. Mirrors
/// normalizeProductListingInput (product_order_core.ts).
String? productFormError({
  required String title,
  required String description,
  required String price,
  required String extraFee,
  required int imageCount,
}) {
  final name = title.trim().length;
  if (name < 5 || name > 80) return 'Ürün adı 5–80 karakter olmalı.';
  final text = description.trim().length;
  if (text < 20 || text > 2000) return 'Açıklama 20–2000 karakter olmalı.';
  final amount = parseTlAmount(price);
  if (amount == null || amount <= 0) return 'Ürün fiyatını yazın (ör. 1500 ya da 1.500,50).';
  if (extraFee.trim().isNotEmpty && parseTlAmount(extraFee) == null) {
    return 'Ek montaj ücretini yazın (ör. 250). Yoksa boş bırakın.';
  }
  if (imageCount < ProductMarketplace.minImages || imageCount > ProductMarketplace.maxImages) {
    return '${ProductMarketplace.minImages}–${ProductMarketplace.maxImages} fotoğraf ekleyin.';
  }
  return null;
}

/// Satıcı şartları: metin ve sürüm sunucudan gelir (`productSellerTerms`).
class SellerTerms {
  const SellerTerms({required this.version, required this.title, required this.items, required this.accepted});
  final String version;
  final String title;
  final List<String> items;
  final bool accepted;

  factory SellerTerms.fromMap(Map<String, dynamic> m) => SellerTerms(
        version: '${m['version'] ?? ''}',
        title: '${m['title'] ?? ''}',
        items: [for (final i in (m['items'] as List?) ?? const []) '$i'],
        accepted: m['accepted'] == true,
      );
}
