import '../../models/job_card.dart';

/// Ana sayfadaki "Ödeme Bekleyen İşiniz Var" şeridinin açacağı yer.
enum PendingPaymentTarget {
  /// "İşlerim" sekmesi: teklifle gelen normal işler burada listelenir.
  jobsTab,

  /// "Ürün Siparişlerim": ürün + montaj siparişleri yalnız burada görünür.
  productOrders,
}

/// Ödeme bekleyen işlerin hepsi ürün siparişiyse müşteri sipariş listesine
/// gider. "İşlerim" sekmesi ürün siparişlerini göstermediği için oraya
/// götürmek müşteriyi boş bir ekranda bırakıyordu ("devam eden işiniz yok").
/// Arada tek bir normal iş bile varsa eski davranış korunur.
PendingPaymentTarget pendingPaymentTargetFor(Iterable<JobCard> pendingJobs) {
  final jobs = pendingJobs.toList();
  if (jobs.isEmpty) return PendingPaymentTarget.jobsTab;
  return jobs.every((job) => job.isProductInstallOrder)
      ? PendingPaymentTarget.productOrders
      : PendingPaymentTarget.jobsTab;
}
