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

  static const verificationFailed = 'Ödeme doğrulanamadı.';

  static const received = 'Ödeme Alındı';

  static const cancelled = 'Ödeme iptal edildi.';

  static const checkoutPreparing = 'Ödeme altyapısı hazırlanıyor.';

  static const secureCheckoutInfo =
      'Ödeme işlemi güvenli 3D Secure altyapısı ile gerçekleştirilecektir. Kart bilgileriniz Cleanza tarafından saklanmaz.';

  /// Legacy placeholder kept for transitional UI paths.
  static const checkoutUnavailable = serviceNotConfigured;
}
