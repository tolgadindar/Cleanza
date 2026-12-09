import 'package:cleanza/features/products/crm_product_tracking.dart';
import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:flutter_test/flutter_test.dart';

final _now = DateTime(2026, 12, 9, 12);

ProductListing _l(
  String id, {
  String provider = 'u1',
  String name = 'Ahmet Usta',
  String status = 'active',
  String type = 'avize',
  bool inStock = true,
  bool test = false,
  String condition = 'new',
  int sales = 0,
  DateTime? created,
  DateTime? submitted,
  DateTime? updated,
  DateTime? reviewed,
  String? staffUid,
  String title = 'Kristal avize',
}) => ProductListing(
  id: id,
  providerId: provider,
  providerName: name,
  title: title,
  description: '',
  productType: type,
  subType: '',
  dimensions: '',
  images: const [],
  inStock: inStock,
  status: status,
  customerBasePrice: 1000,
  salesCount: sales,
  ratingSum: 0,
  ratingCount: 0,
  isTestData: test,
  condition: condition,
  createdAt: created,
  submittedAt: submitted,
  updatedAt: updated,
  reviewedAt: reviewed,
  createdByStaffUid: staffUid,
);

void main() {
  group('crmProductFlags', () {
    test('pending longer than 24h is flagged, shorter is not', () {
      final old = _l('a', status: 'pending_review', submitted: _now.subtract(const Duration(hours: 30)));
      final fresh = _l('b', status: 'pending_review', submitted: _now.subtract(const Duration(hours: 2)));
      expect(crmProductFlags(old, sellerHasZones: true, now: _now), [CrmProductFlag.pendingTooLong]);
      expect(crmProductFlags(fresh, sellerHasZones: true, now: _now), isEmpty);
    });

    test('active listing without install zones or stock is flagged', () {
      final l = _l('a', inStock: false);
      expect(
        crmProductFlags(l, sellerHasZones: false, now: _now),
        [CrmProductFlag.noInstallZones, CrmProductFlag.outOfStock],
      );
    });

    test('rejected listing is flagged until the usta edits it after review', () {
      final reviewed = _now.subtract(const Duration(days: 2));
      final notFixed = _l('a', status: 'rejected', reviewed: reviewed, updated: reviewed);
      final fixed = _l('b', status: 'rejected', reviewed: reviewed, updated: _now);
      expect(crmProductFlags(notFixed, sellerHasZones: true, now: _now), [CrmProductFlag.rejectedNotFixed]);
      expect(crmProductFlags(fixed, sellerHasZones: true, now: _now), isEmpty);
    });
  });

  group('CrmProductBoard', () {
    final board = CrmProductBoard(
      now: _now,
      sellersWithZones: {'u1'},
      listings: [
        _l('p1', status: 'pending_review', submitted: _now.subtract(const Duration(hours: 5))),
        _l('p2', status: 'pending_review', submitted: _now.subtract(const Duration(hours: 40))),
        _l('a1', sales: 3, updated: _now.subtract(const Duration(days: 1)), condition: 'used'),
        _l('a2', provider: 'u2', name: 'Şükrü Usta', title: 'Klima montajı', type: 'klima',
            updated: _now.subtract(const Duration(hours: 1)), staffUid: 'staff1'),
        _l('t1', test: true, sales: 9),
      ],
    );

    test('test data is excluded unless asked for', () {
      expect(board.summary(includeTest: false).total, 4);
      expect(board.summary(includeTest: true).total, 5);
      expect(board.summary(includeTest: false).totalSales, 3);
    });

    test('summary counts status, attention, oldest wait, used and staff-added', () {
      final s = board.summary(includeTest: false);
      expect(s.count(CrmProductStatus.pending), 2);
      expect(s.count(CrmProductStatus.active), 2);
      expect(s.sellers, 2);
      // p2 (>24h) + a2 (u2 has no install zones).
      expect(s.attention, 2);
      expect(s.oldestPendingWait, const Duration(hours: 40));
      expect(s.used, 1);
      expect(s.staffAdded, 1);
    });

    test('pending listings come first, oldest first; then newest change', () {
      final ids = board.filtered(const CrmProductFilter()).map((l) => l.id).toList();
      expect(ids, ['p2', 'p1', 'a2', 'a1']);
    });

    test('filters by status, type, condition, seller, attention', () {
      List<String> ids(CrmProductFilter f) => board.filtered(f).map((l) => l.id).toList();
      expect(ids(const CrmProductFilter(status: 'active')), ['a2', 'a1']);
      expect(ids(const CrmProductFilter(productType: 'klima')), ['a2']);
      expect(ids(const CrmProductFilter(condition: 'used')), ['a1']);
      expect(ids(const CrmProductFilter(providerId: 'u2')), ['a2']);
      expect(ids(const CrmProductFilter(onlyAttention: true)), ['p2', 'a2']);
    });

    test('search ignores Turkish case and accents', () {
      List<String> ids(String q) => board.filtered(CrmProductFilter(query: q)).map((l) => l.id).toList();
      expect(ids('SUKRU'), ['a2']);
      expect(ids('klİma'), ['a2']);
      expect(ids('p1'), ['p1']);
    });

    test('seller rows: attention first, then latest activity; counts and zone flag', () {
      final rows = board.sellers(includeTest: false);
      // Both need attention; u2 changed 1 h ago, u1 1 day ago.
      expect(rows.map((r) => r.providerId), ['u2', 'u1']);
      final u1 = rows.last;
      expect(u1.listingCount, 3);
      expect(u1.count(CrmProductStatus.pending), 2);
      expect(u1.totalSales, 3);
      expect(u1.hasZones, isTrue);
      expect(rows.first.hasZones, isFalse);
    });
  });

  test('crmWaitLabel', () {
    expect(crmWaitLabel(const Duration(minutes: 5)), '5 dk');
    expect(crmWaitLabel(const Duration(hours: 3)), '3 sa');
    expect(crmWaitLabel(const Duration(days: 2, hours: 1)), '2 gün');
  });

  test('staff label prefers name, then e-mail, else null', () {
    expect(ProductMarketplaceService.staffLabelFromDoc({'displayName': 'Ayşe', 'email': 'a@x'}), 'Ayşe');
    expect(ProductMarketplaceService.staffLabelFromDoc({'displayName': ' ', 'corporateEmail': 'a@cleanza'}), 'a@cleanza');
    expect(ProductMarketplaceService.staffLabelFromDoc({'role': 'agent'}), isNull);
  });
}
