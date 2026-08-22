# Cleanza — Google Play Data Safety Çalışma Envanteri

Bu belge Play Console formuna veri giriş rehberidir. Nihai beyan, yayına giden sürüm ve üçüncü taraf SDK davranışlarıyla tekrar karşılaştırılmalıdır.

| Veri türü | Toplanır | Paylaşım/işleyici | Amaç | Kullanıcıya bağlı | Silme talebi |
|---|---:|---|---|---:|---:|
| Ad, soyad | Evet | Firebase/Google Cloud | Hesap ve hizmet yürütme | Evet | Evet; yasal saklama hariç |
| E-posta | Evet | Firebase Authentication | Giriş, güvenlik, destek | Evet | Evet; yasal saklama hariç |
| Telefon | Evet | Firebase, SMS sağlayıcısı | Kimlik doğrulama, iş iletişimi | Evet | Evet; yasal saklama hariç |
| Adres/konum | Evet | Firebase, Google Maps | Hizmet eşleştirme ve navigasyon | Evet | Evet; işlem kaydı saklama hariç |
| Fotoğraf/video | Kullanıcı seçerse | Firebase Storage | Talep ve iş kanıtları | Evet | Evet; uyuşmazlık/yasal saklama hariç |
| Mesajlar | Evet | Firebase | İş iletişimi, güvenlik ve destek | Evet | Evet; güvenlik/yasal saklama hariç |
| İşlem/teklif verisi | Evet | Firebase, ödeme kuruluşu | Hizmet ve ödeme yürütme | Evet | Yasal süre sonunda |
| Finansal bilgiler | Usta/ödeme sırasında | iyzico ve yetkili işleyiciler | Tahsilat, iade, hakediş | Evet | Mevzuat süresine tabi |
| Uygulama etkileşimleri | İzin verilirse | Firebase Analytics | Ürün analizi | Dolaylı | Evet/anonimleştirme |
| Çökme tanılama | Evet | Firebase Crashlytics | Güvenlik ve hata giderme | Dolaylı | Saklama politikasına tabi |
| Cihaz/uygulama kimlikleri | Evet | Firebase hizmetleri | Güvenlik, bildirim, kötüye kullanım önleme | Dolaylı | Evet/rotasyon |

## Güvenlik cevapları

- Aktarım sırasında şifreleme: Evet (HTTPS/TLS).
- Kullanıcı veri silme talebi: Uygulama içi `Hesap → Hesabı Kapatma` ve `https://www.cleanza.com.tr/hesap-silme`.
- Analitik: Kullanıcı açık rıza vermeden etkinleştirilmez.
- Çocuklara yönelik uygulama: Hayır.
- Bağımsız güvenlik incelemesi: Henüz beyan edilmemeli.

## Yayın öncesi tekrar kontrol edilecek SDK'lar

- Firebase Authentication
- Cloud Firestore / Cloud Functions / Storage
- Firebase Analytics / Crashlytics / Messaging / App Check
- Google Maps ve konum servisleri
- iyzico
- Netgsm/SMS bildirim kanalı
