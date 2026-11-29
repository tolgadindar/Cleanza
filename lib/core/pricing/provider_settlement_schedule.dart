import 'package:cloud_firestore/cloud_firestore.dart';

/// Usta hakediş ödeme tarihi hesaplayıcı.
///
/// iyzico'nun 26.10.2026'da Cleanza hesabı için güncellediği "Haftalık +7
/// gün" hakediş modeline dayanır: Pazartesi-Pazar arası gerçekleşen
/// işlemler bir haftalık periyot oluşturur; periyot Pazar günü 23:59'da
/// kapanır, ardından 7 günlük bloke süresi başlar; bloke süresi
/// tamamlanınca bakiye hesaba aktarılır (artık ayrıca bir Çarşamba günü
/// beklemiyor — önceki 14 gün + Çarşamba modelinin yerine geçti).
/// Yalnızca görüntüleme amaçlıdır — gerçek ödeme zamanlaması iyzico'nun
/// kendi hakediş işlemesine bağlıdır.
class ProviderSettlementSchedule {
  ProviderSettlementSchedule._();

  static const holdDaysAfterWeekEnd = 7;

  /// [releasedAt] — ödemenin ustaya bırakıldığı (release/onay) an.
  /// Döndürülen tarih: işlemin düştüğü haftalık periyodun bitişi (o haftanın
  /// Pazar günü) + 7 gün bloke süresi.
  static DateTime resolvePayoutDate(DateTime releasedAt) {
    final day = DateTime(releasedAt.year, releasedAt.month, releasedAt.day);
    final daysUntilWeekEnd = (DateTime.sunday - day.weekday + 7) % 7;
    final weekEnd = day.add(Duration(days: daysUntilWeekEnd));
    return weekEnd.add(const Duration(days: holdDaysAfterWeekEnd));
  }

  /// `jobs/{jobId}` dokümanından ödemenin bırakıldığı anı okur — mock/sandbox
  /// akışı `workflow.mockPaymentReleasedAt` yazar, gerçek iyzico akışı
  /// `paymentStage` alanını `updatedAt` ile aynı anda 'released' yapar (bkz.
  /// functions/src/payments/iyzico_release.ts). İkisi de yoksa null.
  static DateTime? extractReleaseTimestamp(Map<String, dynamic> job) {
    final workflow = job['workflow'] as Map<String, dynamic>?;
    final mockReleasedAt = workflow?['mockPaymentReleasedAt'];
    if (mockReleasedAt is Timestamp) return mockReleasedAt.toDate();
    final updatedAt = job['updatedAt'];
    if (updatedAt is Timestamp) return updatedAt.toDate();
    return null;
  }
}
