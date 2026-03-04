class PaymentConfig {
  // GÜVENLİK UYARISI: Canlı ortamda Merchant Key ve Salt gibi hassas bilgilerin
  // sunucu tarafında saklanması gerekir. Bu yapı test amaçlıdır.

  // PayTR API Anahtarları (Backend tarafına taşındı)
  // static const String merchantId = "..."; 
  // static const String merchantKey = "...";
  // static const String merchantSalt = "...";
  
  // PayTR API URL (Backend kullanılıyor)
  // static const String apiUrl = "...";

  // Callback URL'ler (Webview'da yakalamak için)
  static const String successUrl = "https://www.cleanza.com/payment/success";
  static const String failUrl = "https://www.cleanza.com/payment/fail";
  
  static const String currency = "TL"; // PayTR genelde TL kullanır
}
