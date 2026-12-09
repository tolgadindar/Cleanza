# Ürün + Montaj Faz A — Uygulama Planı (onay bekliyor)

Tarih: 2026-12-07 · Kod yazılmadı · Kaynak: `docs/URUN_MONTAJ_PAZARYERI_OZELLIK_BELGESI.md`

## Onaylaman gerekenler

| # | Soru | Önerim |
|---|---|---|
| 0 | **Kod nerede yazılacak?** Bu oturum `exciting-mendel` worktree'sine kilitli; kanonik ağaca yazma bir kancayla engelli. Worktree 3 commit ve tüm commit'siz değişikliklerin gerisinde | Oturumu `C:\Cleanza\cleanza_phase2_clean` klasörüne taşımama izin ver (ya da orada yeni, worktree'siz bir oturum aç ve bu planı ver) |
| 1 | Aynı siparişte 2 avize: montaj ücreti kaç kez? Komisyon kademesi neyi sayar? | Montaj **her adet için**; kademe **toplam adet** (2 aynı avize = %12) |
| 2 | Usta "Montaj tamamlandı" derken fotoğraf? (Bugün Elektrik işinde 4 etiketli fotoğraf zorunlu) | **1 adet "takılı ürün" fotoğrafı** zorunlu |
| 3 | Canlı kontrol: yerel Web gerçek Firebase'e bağlı, emülatör yok; yeni callable'lar deploy edilmeden çalışmaz | Kod + testlerden sonra **sen deploy edersin**, ben test hesaplarıyla (mock ödeme, SMS yok) denerim |

## Ana öneri doğrulandı: sipariş = `jobs` (`jobKind: 'product_install'`)

Uyuyor, ama koda bakınca şu uyarlamalar şart:

1. **`offers` kaydı açılmaz**, `job.acceptedOfferId = product_<jobId>`. Neden: `offers` herkese okunur, `onOfferCreated` müşteriye usta tutarını bildirir, müşteri teklif fiyatını değiştirebiliyor.
2. **Müşteri toplamı ve komisyon `jobs` kaydında durmaz** (her giriş yapan okuyabiliyor) → `productOrderPrivate/{jobId}`. İş kaydında yalnız usta tutarları.
3. `confirmJobOtp`: ürün siparişinde tek-aktif-iş kilidi aranmaz (satıcının aynı anda birçok siparişi olur).
4. Hakediş kapısı: yalnız `product_install` için OTP yerine `autoConfirmedAt` de kabul edilir (3 gün kuralı).
5. İade: sistem iadesi `iyzico_reversal.ts`'ten ortak fonksiyon olarak ayrılır; ürün siparişinde müşterinin doğrudan `reverseIyzicoPayment` çağrısı reddedilir (yoksa montajdan sonra da iade alabilir).
6. `onJobCreated` (elektrikçilere "yeni iş" bildirimi) ve normal iptal akışı ürün siparişini atlar.

Yeni durum adı yok: `payment_pending → payment_received → work_completed_waiting_otp → completed / cancelled`; alt aşama `productOrder.stage` (`awaiting_seller → accepted` (randevu tarihiyle) `→ installed`).

## Backend

Yeni (`functions/src/marketplace/product_*.ts`, `index.ts` kaydı):
`upsertProductListing`, `setProductListingAvailability`, `setProviderInstallZones`, `reviewProductListing` (staff), `quoteProductOrder`, `createProductOrder` (idempotent), `respondProductOrder`, `markProductInstalled`, `cancelProductOrder`; zamanlayıcılar `expireProductOrders` (24 saat → iptal + tam iade) ve `autoConfirmProductOrders` (1. ve 2. gün hatırlatma, 3. gün tamamlama; açık anlaşmazlık varsa dokunmaz).

Genişletilen: `pricing/cleanza_pricing.ts` (+ `lib/core/pricing/cleanza_pricing.dart`; oran = min(mevcut tutar kademesi, adet kademesi)), `iyzico_checkout.ts`, `iyzico_reversal.ts`, `payment_verification.ts`, `confirm_job_otp.ts`, `iyzico_callback.ts` (iptal edilmiş siparişe geç gelen ödeme → iade), `regulated_work_gate.ts` + `provider_capability_admin.ts` (`product_seller` yetkisi), `job_reviews.ts` (ürün puanı), `customer_job_cancellation.ts`, bildirim kataloğu, `index.ts`.

Satış açma şartı (sunucu): `product_seller` onaylı + finans profili onaylı + iyzico alt üye işyeri var + mevcut Elektrik belge kapısı (`grandfather` modda etkisiz).

## Kurallar

| Yol | Değişiklik |
|---|---|
| `productListings/{id}` (yeni) | Okuma: `active` ve test olmayan → herkese; diğerleri sahibi/staff. Yazma kapalı. Yalnız KDV+komisyon dahil fiyat tutar |
| `productListings/{id}/private/seller` (yeni) | Ustanın kendi tutarı; sahibi + staff okur; yazma kapalı |
| `providerInstallZones/{uid}` + `/private/seller` (yeni) | Aynı ayrım: herkese dahil fiyat, ustaya kendi ücreti |
| `productOrderPrivate/{jobId}` (yeni) | Yalnız siparişin müşterisi + staff okur; yazma kapalı |
| `jobs/{jobId}` (**sıkılaştırma**) | `jobKind == 'product_install'` için istemciden create/update/delete kapalı (staff yolu hariç). Diğer işler değişmez |
| Storage `productListings/{uid}/{listingId}/{file}` (yeni) | Okuma herkese; yazma yalnız o usta, yalnız görsel, boyut sınırlı |
| `firestore.indexes.json` | Liste sorguları ve iki zamanlayıcı için index |

## Ekranlar (`lib/features/products/`, Web + Android)

- Müşteri: liste (ilçe seçici, sıralama, filtre), detay, tek satıcılı sepet, adres + montaj günü + mevcut iyzico ödeme, Siparişlerim (onay kodu, sorun bildir, yorum).
- Usta: Ürünlerim, ürün düzenleme, Montaj bölgelerim, sipariş kartı (onayla/reddet, tamamlandı). Yalnız kendi tutarı görünür.
- Giriş noktaları: ana sayfa/Elektrik, `pro_profile_screen.dart` "Ürünler" sekmesi, usta menüsü, mevcut iş listelerinden ürün siparişine yönlendirme.
- CRM: "Ürün Onayları" bölümü; satıcı onayı mevcut "Usta Belge Onayı" ekranında.

## Testler

Functions: fiyat/komisyon, sipariş geçişleri, 24 saat / 3 gün uygunluğu, hakediş kapısı (`npm test` listesine eklenir). Flutter: fiyat aynası, ilçe seçici, usta ekranında komisyon/müşteri fiyatı görünmediği. `flutter analyze`, functions build, Web + Android build.

## Notlar

- Kanonik ağaçta commit'siz değişiklikler var (`index.ts`, `firestore_service.dart`, CRM dosyaları): yalnız ekleme yapılır; deploy'da o değişiklikler de paketlenir.
- Canlı satıştan önce mesafeli satış sözleşmesi / cayma hakkı metni gerekiyor (bu planda yok).
- Özellik belgesi kanonik ağaca `docs/` altına kopyalandı (`cp`, kanca engellemeden önce; izlenmeyen tek yeni dosya).

## Ek (8 Ara 2026): Avize dışı elektrik ürünleri — sahip onaylı
- Kategoriler (`productType` → alt tür, sunucu `PRODUCT_TYPES`, istemci `ProductMarketplace.types`): Avize (mevcut 8 tür), Aydınlatma & LED, Priz & Anahtar, Sigorta & Kaçak Akım, Elektrikli Şofben & Termosifon, Aspiratör & Davlumbaz, Tavan Vantilatörü, Akıllı Ev. Gazlı şofben, kombi/termostat, klima ve komple pano yenileme kapsam dışı.
- Belgeli iş yalnız Sigorta & Kaçak Akım: ilan kaydında ve siparişte elektrik belge kapısına `panel_yenileme` göstergesi geçer (grandfather modunda etkisiz, strict'te `{uid}_elektrik` onaylı belge ister).
- Fiyat modeli değişmedi: ilçe montaj ücreti her adet için (sahip kararı, avize ile aynı); satır başı adet sınırı 10 → 20.
- Geriye uyum: `productType` alanı olmayan ilan ve eski istemciden gelen kayıt = `avize`. Sipariş işinin `serviceName`'i türden gelir ("Avize montajı" / karışık sepette "Ürün montajı"); `productItems[].productType` yazılır.
