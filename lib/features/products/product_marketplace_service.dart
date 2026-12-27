import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:firebase_storage/firebase_storage.dart';

import 'product_marketplace_models.dart';

/// What the seller may see of the buyer once the order is accepted: `address`
/// is shown (with the directions note), `street` is the same address without
/// the note, for map applications.
typedef SellerOrderContact = ({String? address, String? street, String? phone});

/// Ürün + Montaj pazaryeri istemci servisi. Tüm yazımlar sunucu
/// callable'larıyla (functions/src/marketplace/product_catalog.ts,
/// product_orders.ts); Firestore'dan yalnız okunur.
class ProductMarketplaceService {
  ProductMarketplaceService._();
  static final instance = ProductMarketplaceService._();

  FirebaseFirestore get _db => FirebaseFirestore.instance;

  Future<Map<String, dynamic>> _call(String name, Map<String, dynamic> data) async {
    final result = await FirebaseFunctions.instance.httpsCallable(name).call(data);
    final raw = result.data;
    return raw is Map ? Map<String, dynamic>.from(raw) : <String, dynamic>{};
  }

  // ---- Müşteri: katalog -------------------------------------------------

  /// Yayındaki ürünler. Test hesapları yalnız test ürünlerini görür
  /// (firestore.rules aynı ayrımı uygular). Sıralama istemcide.
  Stream<List<ProductListing>> watchActiveListings({required bool testAccount, String? providerId}) {
    Query<Map<String, dynamic>> q = _db
        .collection('productListings')
        .where('status', isEqualTo: 'active')
        .where('isTestData', isEqualTo: testAccount);
    if (providerId != null) q = q.where('providerId', isEqualTo: providerId);
    // The app's shop window is İzmir until it gets a province picker; a
    // seller's own page lists their products wherever they are.
    return q.limit(200).snapshots().map((s) => s.docs
        .map(ProductListing.fromDoc)
        .where((l) => providerId != null || l.city == ProductMarketplace.pilotCity)
        .toList());
  }

  Stream<ProductListing?> watchListing(String listingId) => _db
      .collection('productListings')
      .doc(listingId)
      .snapshots()
      .map((d) => d.exists ? ProductListing.fromDoc(d) : null);

  Stream<InstallZones> watchZones(String providerId) => _db
      .collection('providerInstallZones')
      .doc(providerId)
      .snapshots()
      .map((d) => InstallZones.fromMap(providerId, d.data()));

  Stream<List<Map<String, dynamic>>> watchListingReviews(String providerId) => _db
      .collection('reviews')
      .where('providerId', isEqualTo: providerId)
      .limit(20)
      .snapshots()
      .map((s) => s.docs.map((d) => d.data()).toList());

  // ---- Müşteri: sipariş -------------------------------------------------

  Future<Map<String, dynamic>> quote({
    required String sellerId,
    required List<Map<String, dynamic>> items,
    required String district,
  }) =>
      _call('quoteProductOrder', {'sellerId': sellerId, 'items': items, 'district': district});

  Future<Map<String, dynamic>> createOrder({
    required String orderId,
    required String sellerId,
    required List<Map<String, dynamic>> items,
    required String district,
    required String addressLine,
    String? addressNote,
    String? preferredDate,
    String? installation,
    String? installationConsent,
    double? expectedTotal,
  }) =>
      _call('createProductOrder', {
        'orderId': orderId,
        'sellerId': sellerId,
        'items': items,
        'district': district,
        'addressLine': addressLine,
        'addressNote': addressNote ?? '',
        'preferredDate': preferredDate ?? '',
        if (installation != null) 'installation': installation,
        if (installationConsent != null) 'installationConsent': installationConsent,
        if (expectedTotal != null) 'expectedTotal': expectedTotal,
      });

  Stream<List<ProductOrderView>> watchCustomerOrders(String uid) => _db
      .collection('jobs')
      .where('jobKind', isEqualTo: ProductMarketplace.jobKind)
      .where('customerId', isEqualTo: uid)
      .limit(100)
      .snapshots()
      .map(_sortedOrders);

  Stream<ProductOrderView?> watchOrder(String jobId) => _db
      .collection('jobs')
      .doc(jobId)
      .snapshots()
      .map((d) => d.exists ? ProductOrderView.fromDoc(d) : null);

  /// Müşteri toplamı — `productOrderPrivate/{jobId}/customer/summary`
  /// (yalnız siparişin müşterisi + staff). Komisyon kırılımı üst belgede,
  /// yalnız staff okur.
  Future<double?> customerTotal(String jobId) async {
    try {
      final snap = await _db
          .collection('productOrderPrivate')
          .doc(jobId)
          .collection('customer')
          .doc('summary')
          .get();
      final v = snap.data()?['customerTotal'];
      return v is num ? v.toDouble() : null;
    } on FirebaseException {
      return null;
    }
  }

  Future<void> cancelOrder(String jobId, String reason) =>
      _call('cancelProductOrder', {'jobId': jobId, 'reason': reason});

  Future<void> resendOtp(String jobId) => _call('resendJobOtp', {'jobId': jobId});

  Future<void> reportIssue(String jobId, String summary) => _call('createJobIncident', {
        'jobId': jobId,
        'summary': summary,
        'blocking': true,
        'idempotencyKey': 'product_issue_${jobId}_${summary.hashCode}',
      });

  Future<void> submitReview(String jobId, int rating, String comment) =>
      _call('submitJobReview', {'jobId': jobId, 'rating': rating, 'comment': comment});

  /// Yorum belgesinin id'si jobId'dir (submitJobReview, sipariş başına tek yorum);
  /// sipariş belgesine ayrıca "yorumlandı" bayrağı yazılmaz.
  Future<bool> hasReview(String jobId) async =>
      (await _db.collection('reviews').doc(jobId).get()).exists;

  // ---- Satıcı -------------------------------------------------------------

  Stream<String?> watchSellerCapabilityStatus(String uid) => _db
      .collection('providerCapabilities')
      .doc('${uid}_${ProductMarketplace.sellerCapability}')
      .snapshots()
      .map((d) {
        if (!d.exists) return null;
        final status = d.data()?['status'];
        return status?.toString();
      });

  Stream<List<ProductListing>> watchSellerListings(String uid) => _db
      .collection('productListings')
      .where('providerId', isEqualTo: uid)
      .limit(100)
      .snapshots()
      .map((s) => s.docs.map(ProductListing.fromDoc).toList());

  /// Ustanın kendi tutarı (ürün + ek montaj) — `private/seller`.
  Future<Map<String, dynamic>> sellerPrices(String listingId) async {
    final snap = await _db
        .collection('productListings')
        .doc(listingId)
        .collection('private')
        .doc('seller')
        .get();
    return snap.data() ?? const {};
  }

  Future<Map<String, double>> sellerZoneFees(String uid) async {
    final snap = await _db
        .collection('providerInstallZones')
        .doc(uid)
        .collection('private')
        .doc('seller')
        .get();
    final raw = (snap.data()?['fees'] as Map?) ?? const {};
    return raw.map((k, v) => MapEntry('$k', v is num ? v.toDouble() : 0.0));
  }

  /// [onBehalfOfUid]: CRM "usta adına ürün ekle" — sunucu `providers.approve`
  /// yetkisini doğrular, ilan ustanın hesabına açılır.
  Future<Map<String, dynamic>> upsertListing(Map<String, dynamic> data, {String? onBehalfOfUid}) =>
      _call('upsertProductListing', {
        ...data,
        if (onBehalfOfUid != null) 'onBehalfOfProviderId': onBehalfOfUid,
      });

  /// Satıcı şartları. [acceptVersion] yalnız satıcının kendi hesabından geçer.
  Future<SellerTerms> sellerTerms({String? onBehalfOfUid, String? acceptVersion}) async =>
      SellerTerms.fromMap(await _call('productSellerTerms', {
        if (onBehalfOfUid != null) 'onBehalfOfProviderId': onBehalfOfUid,
        if (acceptVersion != null) 'acceptVersion': acceptVersion,
      }));

  /// "Cayma bildir": bildirim kaydedilir ve anında teyit döner.
  Future<Map<String, dynamic>> declareWithdrawal(String jobId) =>
      _call('declareProductWithdrawal', {'jobId': jobId});

  Future<void> setAvailability(String listingId, String action) =>
      _call('setProductListingAvailability', {'listingId': listingId, 'action': action});

  /// The province a seller's install zones are in; İzmir until they pick one.
  Future<String> sellerZoneCity(String uid) async {
    final snap = await _db.collection('providerInstallZones').doc(uid).get();
    final city = '${snap.data()?['city'] ?? ''}';
    return city.isEmpty ? ProductMarketplace.pilotCity : city;
  }

  Future<void> setZones(Map<String, double> fees, {required String city, String? onBehalfOfUid}) =>
      _call('setProviderInstallZones', {
        'fees': fees,
        'city': city,
        if (onBehalfOfUid != null) 'onBehalfOfProviderId': onBehalfOfUid,
      });

  /// storage.rules lets a seller upload only if
  /// `providerCapabilities/{uid}_product_seller` is approved. The server writes
  /// it for any approved usta; call this before the first upload. Acts on the
  /// signed-in account, so never for staff working on someone's behalf.
  Future<void> ensureSellerCapability() =>
      _call('submitProviderCapabilityRequest', {'categoryId': ProductMarketplace.sellerCapability});

  /// Ürün görseli: `productListings/{uid}/{listingKey}/{n}.jpg` (storage.rules).
  Future<String> uploadListingImage({
    required String uid,
    required String listingKey,
    required XFile file,
  }) async {
    final bytes = await file.readAsBytes();
    final ref = FirebaseStorage.instance
        .ref()
        .child('productListings/$uid/$listingKey/${DateTime.now().millisecondsSinceEpoch}.jpg');
    final snap = await ref.putData(bytes, SettableMetadata(contentType: 'image/jpeg'));
    return snap.ref.getDownloadURL();
  }

  Stream<List<ProductOrderView>> watchSellerOrders(String uid) => _db
      .collection('jobs')
      .where('jobKind', isEqualTo: ProductMarketplace.jobKind)
      .where('acceptedProviderId', isEqualTo: uid)
      .limit(100)
      .snapshots()
      .map(_sortedOrders)
      .map(sellerVisibleOrders);

  static int pendingSellerOrderCount(List<ProductOrderView> orders) =>
      orders.where((o) => o.stage == ProductOrderStage.awaitingSeller).length;

  /// Orders waiting for the seller's answer first, the rest in their own order.
  static List<ProductOrderView> pendingFirst(List<ProductOrderView> orders) => [
        ...orders.where((o) => o.stage == ProductOrderStage.awaitingSeller),
        ...orders.where((o) => o.stage != ProductOrderStage.awaitingSeller),
      ];

  /// Ödenmeden iptal edilen sipariş satıcıyı ilgilendirmez (hiç işlem yapamaz);
  /// ödenip iptal/iade edilenler kayıt için listede kalır.
  static List<ProductOrderView> sellerVisibleOrders(List<ProductOrderView> orders) => orders
      .where((o) => !(o.stage == ProductOrderStage.cancelled && !o.isPaid))
      .toList();

  /// Ödeme sonrası tam adres — `jobs/{id}/private/customer` (kural:
  /// `canReadJobPrivateCustomer`; ödenmemiş / kapanmış siparişte okunamaz).
  Future<String?> sellerVisibleAddress(String jobId) async {
    try {
      final snap = await _db.collection('jobs').doc(jobId).collection('private').doc('customer').get();
      final d = snap.data();
      if (d == null) return null;
      final note = '${d['addressNote'] ?? ''}'.trim();
      final full = '${d['fullAddress'] ?? d['addressLine'] ?? ''}'.trim();
      if (full.isEmpty) return null;
      return note.isEmpty ? full : '$full ($note)';
    } on FirebaseException {
      return null;
    }
  }

  /// Address and buyer phone for the seller, from the same record as the
  /// address (same rule). Null when the read failed, so the screen can offer a
  /// retry; a record without a field gives a null field.
  ///
  /// `street` is the address without the buyer's directions note: it is what a
  /// map application is asked to find.
  Future<SellerOrderContact?> sellerVisibleContact(String jobId) async {
    try {
      final snap = await _db.collection('jobs').doc(jobId).collection('private').doc('customer').get();
      final d = snap.data() ?? const <String, dynamic>{};
      final note = '${d['addressNote'] ?? ''}'.trim();
      final full = '${d['fullAddress'] ?? d['addressLine'] ?? ''}'.trim();
      final phone = '${d['customerPhone'] ?? ''}'.trim();
      return (
        address: full.isEmpty ? null : (note.isEmpty ? full : '$full ($note)'),
        street: full.isEmpty ? null : full,
        phone: phone.isEmpty ? null : phone,
      );
    } on FirebaseException {
      return null;
    }
  }

  /// What the seller's map application is asked to route to: the street
  /// address, then the district and the city, so a short address such as
  /// "Deneme Sokak No:1" is not looked up in another town. A part the buyer
  /// already wrote is not repeated. Null when there is no street address.
  static String? navigationDestination({required String? street, required String district}) {
    final base = (street ?? '').trim();
    if (base.isEmpty) return null;
    final lower = _foldTr(base);
    final parts = <String>[base];
    for (final extra in [district.trim(), ProductMarketplace.pilotCity]) {
      if (extra.isEmpty) continue;
      // Whole word only: "Bucak Sokak" does not already name the district "Buca".
      final asWord = RegExp('(^|[^a-zçğöşü0-9])${RegExp.escape(_foldTr(extra))}(\$|[^a-zçğöşü0-9])');
      if (asWord.hasMatch(lower)) continue;
      parts.add(extra);
    }
    return parts.join(', ');
  }

  /// Case folding that treats the Turkish dotted/dotless i alike.
  static String _foldTr(String s) =>
      s.replaceAll('İ', 'i').replaceAll('I', 'i').replaceAll('ı', 'i').toLowerCase();

  Future<void> respond(String jobId, {required bool accept, DateTime? scheduledAt, String? reason}) =>
      _call('respondProductOrder', {
        'jobId': jobId,
        'decision': accept ? 'accept' : 'reject',
        if (scheduledAt != null) 'scheduledDate': scheduledAt.toUtc().toIso8601String(),
        if (reason != null) 'reason': reason,
      });

  /// Accepted order: the seller moves the install time (the buyer is told).
  Future<void> reschedule(String jobId, DateTime scheduledAt) => _call('respondProductOrder', {
        'jobId': jobId,
        'decision': 'reschedule',
        'scheduledDate': scheduledAt.toUtc().toIso8601String(),
      });

  /// Accepted order: the seller steps back; the buyer is refunded in full.
  Future<void> withdraw(String jobId, String reason) => _call('respondProductOrder', {
        'jobId': jobId,
        'decision': 'withdraw',
        'reason': reason,
      });

  Future<String> uploadInstalledPhoto({
    required String uid,
    required String jobId,
    required XFile file,
  }) async {
    final bytes = await file.readAsBytes();
    final ref = FirebaseStorage.instance
        .ref()
        .child('productOrders/$jobId/$uid/${DateTime.now().millisecondsSinceEpoch}.jpg');
    final snap = await ref.putData(bytes, SettableMetadata(contentType: 'image/jpeg'));
    return snap.ref.getDownloadURL();
  }

  Future<void> markInstalled(String jobId, String photoUrl) =>
      _call('markProductInstalled', {'jobId': jobId, 'photoUrl': photoUrl});

  Future<void> confirmWithCode(String jobId, String code) =>
      _call('confirmJobOtp', {'jobId': jobId, 'otp': code});

  // ---- Fatura -------------------------------------------------------------

  Future<ProductInvoiceInfo> invoiceInfo(String jobId) async =>
      ProductInvoiceInfo.fromMap(await _call('getProductInvoiceInfo', {'jobId': jobId}));

  Future<void> uploadInvoice(String jobId, Uint8List bytes) =>
      _call('attachProductInvoice', {'jobId': jobId, 'pdfBase64': base64Encode(bytes)});

  /// Storage rule: only the buyer, the seller and staff can open it.
  Future<String> invoiceUrl(String path) => FirebaseStorage.instance.ref(path).getDownloadURL();

  // ---- CRM ----------------------------------------------------------------

  Stream<List<ProductOrderView>> watchProductOrdersForStaff() => _db
      .collection('jobs')
      .where('jobKind', isEqualTo: ProductMarketplace.jobKind)
      .limit(crmListingLimit)
      .snapshots()
      .map(_sortedOrders);

  Stream<List<ProductListing>> watchPendingReview() => _db
      .collection('productListings')
      .where('status', isEqualTo: 'pending_review')
      .limit(100)
      .snapshots()
      .map((s) => s.docs.map(ProductListing.fromDoc).toList());

  /// CRM "Ürünler" takibi: tüm ilanlar (her durum). Kural: personel okur.
  /// Pilot ölçeğinde istemci tarafı süzme yeterli; 500'e yaklaşınca sunucu
  /// tarafı sayfalama gerekir (ekran bunu uyarı olarak gösterir).
  static const int crmListingLimit = 500;

  Stream<List<ProductListing>> watchAllListingsForCrm() => _db
      .collection('productListings')
      .limit(crmListingLimit)
      .snapshots()
      .map((s) => s.docs.map(ProductListing.fromDoc).toList());

  /// En az bir ilçeye montaj fiyatı girmiş satıcılar (yoksa ürünü satılamaz).
  Stream<Set<String>> watchSellersWithInstallZones() => _db
      .collection('providerInstallZones')
      .limit(crmListingLimit)
      .snapshots()
      .map((s) => s.docs
          .where((d) => InstallZones.fromMap(d.id, d.data()).customerFees.values.any((v) => v > 0))
          .map((d) => d.id)
          .toSet());

  /// CRM: satıcının bütün ürün siparişleri (ödenmeden iptal olanlar dahil).
  Stream<List<ProductOrderView>> watchSellerOrdersForStaff(String uid) => _db
      .collection('jobs')
      .where('jobKind', isEqualTo: ProductMarketplace.jobKind)
      .where('acceptedProviderId', isEqualTo: uid)
      .limit(100)
      .snapshots()
      .map(_sortedOrders);

  /// Personel uid → görünen ad (yoksa e-posta). Kural `staff/{uid}` okumayı
  /// yalnız yöneticiye ve kişinin kendisine açar; okunamazsa null döner ve
  /// ekran kısa kimliği gösterir. Oturum boyunca önbellekte tutulur.
  final Map<String, Future<String?>> _staffNames = {};

  Future<String?> staffDisplayName(String uid) => _staffNames.putIfAbsent(uid, () async {
        try {
          final d = (await _db.collection('staff').doc(uid).get()).data();
          if (d == null) return null;
          return staffLabelFromDoc(d);
        } catch (_) {
          return null;
        }
      });

  static String? staffLabelFromDoc(Map<String, dynamic> d) {
    for (final k in const ['displayName', 'fullName', 'name', 'corporateEmail', 'email']) {
      final v = d[k]?.toString().trim() ?? '';
      if (v.isNotEmpty) return v;
    }
    return null;
  }

  Future<void> reviewListing(String listingId, {required bool approve, String? reason}) =>
      _call('reviewProductListing', {
        'listingId': listingId,
        'decision': approve ? 'approve' : 'reject',
        if (reason != null) 'reason': reason,
      });

  /// Ekip: yayındaki ürünü vitrinde öne çıkarır ya da geri alır.
  Future<void> setListingFeatured(String listingId, {required bool featured}) =>
      _call('setProductListingFeatured', {'listingId': listingId, 'featured': featured});

  static List<ProductOrderView> _sortedOrders(QuerySnapshot<Map<String, dynamic>> s) {
    final list = s.docs.map(ProductOrderView.fromDoc).toList();
    list.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
    return list;
  }
}

/// Tek satıcılı sepet (MVP). Farklı satıcıdan ürün eklenirse önce
/// mevcut sepetin boşaltılması gerekir — ekran kullanıcıya sorar.
class ProductCart extends ChangeNotifier {
  ProductCart._();
  static final instance = ProductCart._();

  String? sellerId;
  String? sellerName;
  final Map<String, int> quantities = {};
  final Map<String, ProductListing> listings = {};
  String? district;

  bool get isEmpty => quantities.isEmpty;
  int get itemCount => quantities.values.fold(0, (s, q) => s + q);

  bool conflictsWith(ProductListing listing) =>
      sellerId != null && sellerId != listing.providerId && quantities.isNotEmpty;

  void add(ProductListing listing) {
    if (conflictsWith(listing)) clear(notify: false);
    sellerId = listing.providerId;
    sellerName = listing.providerName;
    listings[listing.id] = listing;
    final next = (quantities[listing.id] ?? 0) + 1;
    quantities[listing.id] = next > ProductMarketplace.maxQuantity ? ProductMarketplace.maxQuantity : next;
    notifyListeners();
  }

  void setQuantity(String listingId, int quantity) {
    if (quantity <= 0) {
      quantities.remove(listingId);
      listings.remove(listingId);
      if (quantities.isEmpty) sellerId = null;
    } else {
      quantities[listingId] = quantity.clamp(1, ProductMarketplace.maxQuantity);
    }
    notifyListeners();
  }

  void setDistrict(String? value) {
    district = value;
    notifyListeners();
  }

  void clear({bool notify = true}) {
    sellerId = null;
    sellerName = null;
    quantities.clear();
    listings.clear();
    if (notify) notifyListeners();
  }

  List<Map<String, dynamic>> get payloadItems => quantities.entries
      .map((e) => {'listingId': e.key, 'quantity': e.value})
      .toList();
}

final productMarketplaceServiceProvider =
    Provider<ProductMarketplaceService>((ref) => ProductMarketplaceService.instance);

final productCartProvider = ChangeNotifierProvider<ProductCart>((ref) => ProductCart.instance);

/// Paid orders still waiting for this seller's answer (they lapse after 24 hours).
final sellerPendingOrderCountProvider = StreamProvider.autoDispose.family<int, String>((ref, uid) => ref
    .read(productMarketplaceServiceProvider)
    .watchSellerOrders(uid)
    .map(ProductMarketplaceService.pendingSellerOrderCount));

final installZonesProvider = StreamProvider.family<InstallZones, String>(
  (ref, providerId) => ProductMarketplaceService.instance.watchZones(providerId),
);
