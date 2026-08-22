# Cleanza Android Yayın Kontrol Listesi

## Teknik paket

- [x] Güncel çalışma ağacından `app-release.aab` üretildi
- [x] Release keystore ile imzalandı; APK Signature Scheme v2 doğrulandı
- [x] `versionName=1.0.2` ve `versionCode=7` olarak yükseltildi
- [x] Target SDK 36 paket içinden doğrulandı
- [ ] Play App Signing ayarı doğrulandı
- [ ] Maps anahtarı paket adı + release SHA-1/SHA-256 ile kısıtlandı
- [ ] App Check Play Integrity üretimde doğrulandı

## Uygulama politikaları

- [ ] Uygulama içi hesap silme gerçek cihazda geçti
- [x] Dış hesap silme URL'si HTTP 200
- [x] Gizlilik URL'si HTTP 200
- [ ] Data Safety formu SDK envanteriyle eşleşiyor
- [ ] Kamera, konum, fotoğraf ve bildirim izin açıklamaları doğru
- [ ] İçerik derecelendirme formu tamamlandı
- [ ] Reklam içeriyor mu sorusu doğru cevaplandı
- [ ] Uygulama erişimi için inceleme hesabı ve talimatları girildi

## Mağaza vitrini

- [x] Uygulama adı: Cleanza
- [x] Kısa/tam açıklama dosyası hazırlandı
- [x] 512×512 PNG mağaza ikonu hazırlandı
- [x] 1024×500 özellik grafiği hazırlandı
- [x] Altı telefon/akış ekran görüntüsü paketlendi
- [x] Destek e-postası, web, gizlilik ve hesap silme URL'leri hazırlandı

## Test ve yayın

- [ ] `flutter analyze`
- [x] Odaklı Flutter testleri
- [x] Tam `flutter test`: 1.123 geçti, 3 bilinçli atlandı
- [x] Functions TypeScript build ve test: 464/464 geçti
- [ ] Release AAB gerçek Android cihazda/internal testing üzerinden doğrulandı
- [ ] Müşteri, usta, kurumsal ve admin kritik akışları geçti
- [ ] Yeni kişisel hesapsa 12 testçi / 14 gün kapalı test tamamlandı
- [ ] Kontrollü rollout ve geri alma sorumlusu belirlendi

## 21 Ağustos 2026 otomatik doğrulama notları

- AAB: `build/app/outputs/bundle/release/app-release.aab` (81,2 MB)
- APK: `build/app/outputs/flutter-apk/app-release.apk` (83,2 MB)
- APK SHA-256: `105ACA59EC1EA6645F783D8FE468418CE552FFDC06126B1596C4836356C2908B`
- AAB SHA-256: `C89D5430856C7B201FC739114D9969BF4CACA2F4CCE6EDA4821AC83126F7B494`
- `flutter analyze`: derleme hatası 0; mevcut teknik borç 85 uyarı + 628 bilgi.
- Canlı uygulama, hesap silme ve gizlilik URL'leri HTTP 200.
- İşaretlenmeyen maddeler Play Console, gerçek cihaz/internal testing veya işletme kararı gerektirir.
