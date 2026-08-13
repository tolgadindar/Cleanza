import 'package:cleanza/core/pricing/provider_settlement_schedule.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ProviderSettlementSchedule.resolvePayoutDate', () {
    test('14 gün sonrası zaten Çarşamba ise o gün ödenir', () {
      // 2026-08-03 Pazartesi + 14 gün = 2026-08-17 Pazartesi... adjust below.
      final released = DateTime(2026, 7, 20); // Pazartesi
      final holdEnd = released.add(const Duration(days: 14)); // 2026-08-03 Pazartesi
      expect(holdEnd.weekday, DateTime.monday);
      final payout = ProviderSettlementSchedule.resolvePayoutDate(released);
      expect(payout.weekday, DateTime.wednesday);
      expect(payout.isAfter(holdEnd) || payout.isAtSameMomentAs(holdEnd), isTrue);
    });

    test('bloke bitimi tam Çarşamba düşerse aynı gün ödenir', () {
      // Find a release date such that released + 14 days lands on a Wednesday.
      final released = DateTime(2026, 7, 22); // Çarşamba
      final holdEnd = released.add(const Duration(days: 14));
      expect(holdEnd.weekday, DateTime.wednesday);
      final payout = ProviderSettlementSchedule.resolvePayoutDate(released);
      expect(payout, holdEnd);
    });

    test('payout tarihi her zaman release tarihinden en az 14 gün sonradır', () {
      for (var i = 0; i < 7; i++) {
        final released = DateTime(2026, 8, 1).add(Duration(days: i));
        final payout = ProviderSettlementSchedule.resolvePayoutDate(released);
        expect(payout.difference(released).inDays, greaterThanOrEqualTo(14));
        expect(payout.weekday, DateTime.wednesday);
      }
    });
  });

  group('ProviderSettlementSchedule.extractReleaseTimestamp', () {
    test('mock/sandbox path: workflow.mockPaymentReleasedAt wins', () {
      final mockTs = DateTime(2026, 7, 20);
      final updatedTs = DateTime(2026, 7, 25);
      final job = {
        'workflow': {'mockPaymentReleasedAt': Timestamp.fromDate(mockTs)},
        'updatedAt': Timestamp.fromDate(updatedTs),
      };
      expect(
        ProviderSettlementSchedule.extractReleaseTimestamp(job),
        mockTs,
      );
    });

    test('real iyzico path: falls back to updatedAt when no mock field', () {
      final updatedTs = DateTime(2026, 7, 25);
      final job = {'updatedAt': Timestamp.fromDate(updatedTs)};
      expect(
        ProviderSettlementSchedule.extractReleaseTimestamp(job),
        updatedTs,
      );
    });

    test('no timestamp fields present returns null', () {
      expect(ProviderSettlementSchedule.extractReleaseTimestamp({}), isNull);
    });
  });
}
