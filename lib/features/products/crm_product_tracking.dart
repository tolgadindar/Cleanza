import 'product_marketplace_models.dart';

/// CRM "Ürünler" takibinin saf mantığı (ekran: `screens/crm_products_screen.dart`).
///
/// Kaynak: `productListings` (personel hepsini okur) + `providerInstallZones`
/// (herkese açık). Burada hiçbir şey yazılmaz; onay/red yine sunucuda
/// `reviewProductListing` ile yapılır.
class CrmProductStatus {
  CrmProductStatus._();

  static const pending = 'pending_review';
  static const active = 'active';
  static const paused = 'paused';
  static const rejected = 'rejected';

  static const ordered = [pending, active, paused, rejected];

  static String label(String status) => switch (status) {
    pending => 'Onay bekliyor',
    active => 'Yayında',
    paused => 'Durduruldu',
    rejected => 'Reddedildi',
    _ => status.isEmpty ? 'Durum yok' : status,
  };
}

/// Bir ilanın neden ilgi beklediği. Sıra = önem sırası.
enum CrmProductFlag {
  pendingTooLong('Onay 24 saatten uzun bekliyor'),
  noInstallZones('Montaj ilçesi tanımlı değil, müşteri sipariş veremez'),
  outOfStock('Stokta yok'),
  rejectedNotFixed('Reddedildi, usta henüz düzeltmedi');

  const CrmProductFlag(this.label);
  final String label;
}

/// Onay bekleme eşiği: bundan uzun bekleyen ilan "dikkat" listesine düşer.
const Duration kCrmProductPendingLimit = Duration(hours: 24);

List<CrmProductFlag> crmProductFlags(
  ProductListing l, {
  required bool sellerHasZones,
  required DateTime now,
}) {
  final flags = <CrmProductFlag>[];
  if (l.status == CrmProductStatus.pending) {
    final since = l.submittedAt ?? l.createdAt;
    if (since != null && now.difference(since) > kCrmProductPendingLimit) {
      flags.add(CrmProductFlag.pendingTooLong);
    }
  }
  if (l.status == CrmProductStatus.active && !sellerHasZones) {
    flags.add(CrmProductFlag.noInstallZones);
  }
  if (l.status == CrmProductStatus.active && !l.inStock) {
    flags.add(CrmProductFlag.outOfStock);
  }
  if (l.status == CrmProductStatus.rejected) {
    final reviewed = l.reviewedAt;
    final updated = l.updatedAt;
    if (reviewed == null || updated == null || !updated.isAfter(reviewed)) {
      flags.add(CrmProductFlag.rejectedNotFixed);
    }
  }
  return flags;
}

/// "3 sa", "2 gün" gibi kısa süre etiketi.
String crmWaitLabel(Duration d) {
  if (d.isNegative) return 'şimdi';
  if (d.inMinutes < 60) return '${d.inMinutes} dk';
  if (d.inHours < 24) return '${d.inHours} sa';
  return '${d.inDays} gün';
}

class CrmProductFilter {
  const CrmProductFilter({
    this.status,
    this.onlyAttention = false,
    this.productType,
    this.condition,
    this.query = '',
    this.includeTest = false,
    this.providerId,
  });

  /// null = tüm durumlar.
  final String? status;
  final bool onlyAttention;
  final String? productType;

  /// null | 'new' | 'used'.
  final String? condition;
  final String query;
  final bool includeTest;
  final String? providerId;

  CrmProductFilter copyWith({
    String? Function()? status,
    bool? onlyAttention,
    String? Function()? productType,
    String? Function()? condition,
    String? query,
    bool? includeTest,
    String? Function()? providerId,
  }) => CrmProductFilter(
    status: status != null ? status() : this.status,
    onlyAttention: onlyAttention ?? this.onlyAttention,
    productType: productType != null ? productType() : this.productType,
    condition: condition != null ? condition() : this.condition,
    query: query ?? this.query,
    includeTest: includeTest ?? this.includeTest,
    providerId: providerId != null ? providerId() : this.providerId,
  );
}

/// Türkçe büyük/küçük harf ve noktalı/noktasız i farkını yok sayan arama anahtarı.
String crmSearchFold(String s) => s
    .replaceAll('İ', 'i')
    .replaceAll('I', 'ı')
    .toLowerCase()
    .replaceAll('ı', 'i')
    .replaceAll('ş', 's')
    .replaceAll('ğ', 'g')
    .replaceAll('ü', 'u')
    .replaceAll('ö', 'o')
    .replaceAll('ç', 'c');

/// Takip ekranının tek veri modeli: ilanlar + satıcı montaj ilçeleri.
class CrmProductBoard {
  CrmProductBoard({
    required List<ProductListing> listings,
    required Set<String> sellersWithZones,
    required this.now,
  }) : _listings = listings,
       _zones = sellersWithZones;

  final List<ProductListing> _listings;
  final Set<String> _zones;
  final DateTime now;

  bool sellerHasZones(String providerId) => _zones.contains(providerId);

  List<CrmProductFlag> flagsOf(ProductListing l) =>
      crmProductFlags(l, sellerHasZones: sellerHasZones(l.providerId), now: now);

  /// Test verisi varsayılan olarak sayılmaz (gerçek tablo bozulmasın).
  List<ProductListing> scope({required bool includeTest}) => includeTest
      ? _listings
      : _listings.where((l) => !l.isTestData).toList();

  /// Sıralama: önce onay bekleyenler (en eski en üstte), sonra son
  /// değişikliğe göre yeniden eskiye.
  List<ProductListing> filtered(CrmProductFilter f) {
    final q = crmSearchFold(f.query.trim());
    final out = scope(includeTest: f.includeTest).where((l) {
      if (f.status != null && l.status != f.status) return false;
      if (f.productType != null && l.productType != f.productType) return false;
      if (f.condition != null && l.condition != f.condition) return false;
      if (f.providerId != null && l.providerId != f.providerId) return false;
      if (f.onlyAttention && flagsOf(l).isEmpty) return false;
      if (q.isNotEmpty) {
        final hay = crmSearchFold(
          '${l.title} ${l.providerName} ${l.typeLabel} ${l.subTypeLabel} ${l.id}',
        );
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();
    out.sort(_compare);
    return out;
  }

  static int _compare(ProductListing a, ProductListing b) {
    final ap = a.status == CrmProductStatus.pending;
    final bp = b.status == CrmProductStatus.pending;
    if (ap != bp) return ap ? -1 : 1;
    DateTime key(ProductListing l) =>
        (ap ? (l.submittedAt ?? l.createdAt) : (l.updatedAt ?? l.createdAt)) ??
        DateTime.fromMillisecondsSinceEpoch(0);
    return ap ? key(a).compareTo(key(b)) : key(b).compareTo(key(a));
  }

  CrmProductSummary summary({required bool includeTest}) {
    final items = scope(includeTest: includeTest);
    final byStatus = <String, int>{};
    var attention = 0;
    var outOfStock = 0;
    var sales = 0;
    var used = 0;
    var staffAdded = 0;
    Duration? oldestPending;
    for (final l in items) {
      byStatus[l.status] = (byStatus[l.status] ?? 0) + 1;
      if (flagsOf(l).isNotEmpty) attention++;
      if (l.status == CrmProductStatus.active && !l.inStock) outOfStock++;
      if (l.isUsed) used++;
      if (l.createdByStaffUid != null) staffAdded++;
      sales += l.salesCount;
      if (l.status == CrmProductStatus.pending) {
        final since = l.submittedAt ?? l.createdAt;
        if (since != null) {
          final wait = now.difference(since);
          if (oldestPending == null || wait > oldestPending) oldestPending = wait;
        }
      }
    }
    return CrmProductSummary(
      total: items.length,
      byStatus: byStatus,
      sellers: items.map((l) => l.providerId).toSet().length,
      attention: attention,
      outOfStock: outOfStock,
      totalSales: sales,
      used: used,
      staffAdded: staffAdded,
      oldestPendingWait: oldestPending,
    );
  }

  /// Usta başına özet; ilgi bekleyen ve en son hareketli satıcı en üstte.
  List<CrmProductSellerRow> sellers({required bool includeTest}) {
    final groups = <String, List<ProductListing>>{};
    for (final l in scope(includeTest: includeTest)) {
      groups.putIfAbsent(l.providerId, () => []).add(l);
    }
    final rows = groups.entries.map((e) {
      final ls = e.value;
      final byStatus = <String, int>{};
      DateTime? firstAdded;
      DateTime? lastActivity;
      var sales = 0;
      var attention = 0;
      for (final l in ls) {
        byStatus[l.status] = (byStatus[l.status] ?? 0) + 1;
        sales += l.salesCount;
        if (flagsOf(l).isNotEmpty) attention++;
        final c = l.createdAt;
        if (c != null && (firstAdded == null || c.isBefore(firstAdded))) firstAdded = c;
        final u = l.updatedAt ?? l.createdAt;
        if (u != null && (lastActivity == null || u.isAfter(lastActivity))) lastActivity = u;
      }
      return CrmProductSellerRow(
        providerId: e.key,
        providerName: ls.first.providerName,
        listingCount: ls.length,
        byStatus: byStatus,
        totalSales: sales,
        attention: attention,
        hasZones: sellerHasZones(e.key),
        firstAddedAt: firstAdded,
        lastActivityAt: lastActivity,
      );
    }).toList();
    rows.sort((a, b) {
      if ((a.attention > 0) != (b.attention > 0)) return a.attention > 0 ? -1 : 1;
      final at = a.lastActivityAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      final bt = b.lastActivityAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      return bt.compareTo(at);
    });
    return rows;
  }
}

class CrmProductSummary {
  const CrmProductSummary({
    required this.total,
    required this.byStatus,
    required this.sellers,
    required this.attention,
    required this.outOfStock,
    required this.totalSales,
    required this.used,
    required this.staffAdded,
    required this.oldestPendingWait,
  });

  final int total;
  final Map<String, int> byStatus;
  final int sellers;
  final int attention;
  final int outOfStock;
  final int totalSales;
  final int used;
  final int staffAdded;
  final Duration? oldestPendingWait;

  int count(String status) => byStatus[status] ?? 0;
}

class CrmProductSellerRow {
  const CrmProductSellerRow({
    required this.providerId,
    required this.providerName,
    required this.listingCount,
    required this.byStatus,
    required this.totalSales,
    required this.attention,
    required this.hasZones,
    required this.firstAddedAt,
    required this.lastActivityAt,
  });

  final String providerId;
  final String providerName;
  final int listingCount;
  final Map<String, int> byStatus;
  final int totalSales;
  final int attention;
  final bool hasZones;
  final DateTime? firstAddedAt;
  final DateTime? lastActivityAt;

  int count(String status) => byStatus[status] ?? 0;
}
