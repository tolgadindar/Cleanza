import 'package:cloud_firestore/cloud_firestore.dart';

/// Usta hakediş ödeme tarihi hesaplayıcı.
///
/// Gerçek iyzico "Pazaryeri Sanal POS Kullanım Sözleşmesi" hakediş
/// koşullarına dayanır: Blokaj Oranı %100, Bloke Gün Süresi 14 gün; onay
/// (release) sonrası bloke süresi bitince haftalık Çarşamba günü ödenir.
/// Yalnızca görüntüleme amaçlıdır — gerçek ödeme zamanlaması iyzico'nun
/// kendi hakediş işlemesine bağlıdır.
class ProviderSettlementSchedule {
  ProviderSettlementSchedule._();

  static const holdDays = 14;

  /// [releasedAt] — ödemenin ustaya bırakıldığı (release/onay) an.
  /// Döndürülen tarih: bloke süresi bitiminden sonraki ilk Çarşamba.
  static DateTime resolvePayoutDate(DateTime releasedAt) {
    final holdEnd = DateTime(
      releasedAt.year,
      releasedAt.month,
      releasedAt.day,
    ).add(const Duration(days: holdDays));
    final daysUntilWednesday = (DateTime.wednesday - holdEnd.weekday + 7) % 7;
    return holdEnd.add(Duration(days: daysUntilWednesday));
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
