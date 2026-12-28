/// Turkish payment UI strings (provider-neutral).
class PaymentMessages {
  PaymentMessages._();

  static const waiting = 'Ödeme Bekleniyor';

  static const payButton = 'Ödeme Yap';

  static const checkoutStarting = 'Ödeme işlemi başlatılıyor...';

  static const paymentPageOpening = 'Ödeme sayfası açılıyor...';

  static const serviceNotConfigured = 'Ödeme servisi henüz yapılandırılmadı.';

  static const checkoutSuccess = 'Ödeme başarıyla tamamlandı.';

  static const checkoutFailed = 'Ödeme başarısız oldu.';

  static const checkoutStartFailed =
      'Ödeme işlemi başlatılamadı. Lütfen daha sonra tekrar deneyin.';

  static const missingAcceptedOffer =
      'Kabul edilen teklif bulunamadı. Ödeme başlatılamıyor.';

  static const offerMismatch =
      'Seçili teklif doğrulanamadı. Ödeme başlatılamıyor.';

  static const verificationFailed = 'Ödeme doğrulanamadı.';

  static const paymentVerifying = 'Ödeme doğrulanıyor...';

  static const paymentHeld = 'Ödeme alındı ve güvenli havuzda bekletiliyor.';

  static const paymentFraudReview =
      'Ödeme güvenlik incelemesinde. Destek ekibi bilgilendirildi.';

  static const paymentPollingTimeout =
      'Ödeme doğrulaması zaman aşımına uğradı. İş detayından durumu kontrol edin.';

  static const received = 'Ödeme Alındı';

  static const cancelled = 'Ödeme iptal edildi.';

  static const heldUntilApproval =
      'Ödemeniz, iş bitip siz onaylayana kadar güvenli kasada tutulur.';

  static const checkoutPreparing = 'Ödeme altyapısı hazırlanıyor.';

  static const secureCheckoutInfo =
      'Ödeme işlemi güvenli 3D Secure altyapısı ile gerçekleştirilecektir. Kart bilgileriniz Cleanza tarafından saklanmaz.';

  /// Legacy placeholder kept for transitional UI paths.
  static const checkoutUnavailable = serviceNotConfigured;
}
