import 'package:cleanza/core/pricing/provider_settlement_schedule.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ProviderSettlementSchedule.resolvePayoutDate', () {
    // Haftalık +7 gün modeli (iyzico güncellemesi, 26.10.2026): Pazartesi-
    // Pazar bir periyot, periyot Pazar 23:59'da kapanır, +7 gün bloke.

    test('işlem Pazartesi olursa o haftanın Pazarı + 7 gün ödenir', () {
      final released = DateTime(2026, 7, 20); // Pazartesi
      final payout = ProviderSettlementSchedule.resolvePayoutDate(released);
      // Haftanın Pazarı: 2026-07-26; +7 gün: 2026-08-02.
      expect(payout, DateTime(2026, 8, 2));
    });

    test('işlem Pazar olursa aynı gün periyot kapanır, +7 gün ödenir', () {
      final released = DateTime(2026, 7, 26); // Pazar
      final payout = ProviderSettlementSchedule.resolvePayoutDate(released);
      expect(payout, DateTime(2026, 8, 2));
    });

    test('haftanın her günü için payout her zaman o haftanın Pazarından sonradır ve 7 gün blokaj içerir', () {
      for (var i = 0; i < 7; i++) {
        final released = DateTime(2026, 8, 3).add(Duration(days: i)); // Pazartesi..Pazar
        final payout = ProviderSettlementSchedule.resolvePayoutDate(released);
        final daysUntilWeekEnd =
            (DateTime.sunday - released.weekday + 7) % 7;
        final weekEnd = DateTime(
          released.year,
          released.month,
          released.day,
        ).add(Duration(days: daysUntilWeekEnd));
        expect(weekEnd.weekday, DateTime.sunday);
        expect(payout, weekEnd.add(const Duration(days: 7)));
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
