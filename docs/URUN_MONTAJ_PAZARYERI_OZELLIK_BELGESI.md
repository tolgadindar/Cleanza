# Ürün + Montaj Pazaryeri — Özellik Belgesi (taslak v1)

Tarih: 2026-12-07 · Durum: TASLAK, kod yok · Kapsam: Web + Android (ortak Flutter)

## 1. Özet

Onaylı "satıcı ustalar" (ilk pilot: avize satıp takan Erdem) ürünlerini Cleanza'ya yükler.
Müşteri İzmir'deki tüm satıcıların ürünlerini tek ekranda görür (Trendyol mantığı),
ilçesini seçer, **ürün + montaj dahil tek fiyatı** görür, Cleanza'ya öder. Siparişi satan
usta alır, takar; iş tamamlanınca iyzico hakedişi komisyon düşülmüş olarak ustanın hesabına gönderir (iyzico takvimiyle, 7–15 gün).

Neden: sabit fiyat + görsel = teklif beklemeden satın alma. Reklamda net fiyat
gösterilebilir ("İzmir'in her yerine takılı, 2.360 TL"). Sepet tutarı yüksek; aynı altyapı
sonra klima, kombi, su arıtma, kamera, stor perde gibi "ürün + montaj" işlerine açılır.

## 2. Fiyat kuralı

Usta iki rakam girer: **ürün fiyatı** ve **ilçe montaj ücreti**. Müşteri tek toplam görür.

```
ustaTutarı    = ürün + montaj(ilçe)
komisyon      = ustaTutarı × oran           (oran: cleanza_pricing.ts → resolveCommissionRate, bugün %15)
komisyonKDV   = komisyon × %20
müşteriFiyatı = ustaTutarı + komisyon + komisyonKDV
```

Örnek: 1.000 TL avize + 1.000 TL montaj → komisyon 300 + KDV 60 → **müşteri 2.360 TL**, usta 2.000 TL.

- **KARAR (Tolga, 2026-12-07):** fiyatları usta belirler; müşteri fiyatı = ürün + montaj + komisyon + komisyon KDV'si
  (mevcut `calculateCleanzaPricing` kuralıyla aynı). Müşteri ve reklam yalnız bu toplamı görür.
- **Usta yalnız kendi tutarını görür** (ürün + montaj = hesabına geçecek para). Usta ekranlarında komisyon
  ve müşteri fiyatı gösterilmez.
- iyzico kesintisi (%2,29 + 0,25 TL) müşteriye yansımaz, ustadan düşülmez (mevcut ilke).
- **Çoklu sipariş indirimi:** aynı siparişte aynı satıcıdan birden fazla ürün → komisyon oranı düşer
  — **KARAR (Tolga, 2026-12-07): 1 ürün %15, 2 ürün %12, 3+ ürün %10.** İndirim yalnız komisyondan;
  ustanın tutarı değişmez.
- Fiyatı **her zaman sunucu hesaplar** ve sipariş anında anlık görüntü olarak saklar. İstemcideki
  fiyat yalnız gösterimdir. Yeni formül yazılmaz; `cleanza_pricing.ts` genişletilir (DO_NOT_DUPLICATE).

## 3. Kullanıcı akışları

### 3.1 Müşteri
1. Giriş: ana sayfa / Elektrik kategorisi → **"Takılı Ürünler › Avize"**, ya da bir usta profilindeki **"Ürünler"** sekmesi.
2. Liste ekranı: üstte **ilçe seçici** (seçilince tüm fiyatlar montaj dahil yeniden hesaplanır).
   - Sıralama: önerilen, fiyat artan/azalan, puan, çok satan.
   - Filtre: fiyat aralığı, avize tipi (sarkıt, plafonyer, aplik, LED, kristal…), satıcı puanı, "ilçeme montaj yapanlar".
3. Ürün detayı: görsel galerisi, açıklama/ölçüler, montaj dahil fiyat, satıcı kartı (puan, satış sayısı), yorumlar.
   Buton: **"Takılı olarak satın al"**. Seçilen ilçeye montaj yoksa buton kapalı.
4. Sepet: MVP'de **tek satıcı** (farklı satıcıdan ürün eklenirse uyarı). Çoklu ürün indirimi burada görünür.
5. Adres + tercih edilen montaj günü → mevcut iyzico ödeme ekranı.
6. "Siparişlerim": durum takibi, randevu, "Montaj tamamlandı, onaylıyorum", sorun bildir, yorum yaz.

### 3.2 Satıcı usta
1. Profilde **"Ürünlerim"**: ürün ekle/düzenle (en az 3 görsel, başlık, tip, ölçü, ürün fiyatı, stok var/yok), yayından kaldır.
   Yeni ya da değişen ürün Cleanza onayına gider.
2. **"Montaj bölgelerim"**: İzmir ilçe listesi, her ilçe için montaj ücreti (boş = o ilçeye gitmiyor).
   Ürün bazında opsiyonel ek montaj ücreti (büyük kristal avize vb.).
3. **"Siparişler"**: yeni sipariş bildirimi (push + SMS) → 24 saat içinde **onayla / reddet** → randevu → "Montaj tamamlandı".
4. **"Hakedişlerim"**: mevcut finans ekranı; sipariş bazında beklemede / ödendi.
5. Usta her yerde (ürün, sipariş, hakediş) yalnız kendi tutarını görür: ürün fiyatı + montaj ücreti.

### 3.3 Cleanza (CRM)
- **Satıcı onayı:** ustaya `product_seller` yetkisi, mevcut capability onay altyapısıyla (yeni sistem değil).
- **Ürün onay kuyruğu:** görsel/fiyat/başlık kontrolü, gerekçeli onayla/reddet.
- **Sipariş takibi:** geciken onay, geciken montaj, şikayetler, iadeler.

## 4. Sipariş yaşam döngüsü

```
ödeme_bekliyor → ödendi → usta_onayladı → randevulu → montaj_tamamlandı
   → tamamlandı (müşteri OTP kodu / 3 gün itirazsız) → iyzico onayı (otomatik) → iyzico ustaya öder
```

- (KARAR: 24 saat ve 3 gün, Tolga 2026-12-07.) Usta 24 saatte onaylamazsa veya reddederse: sipariş iptal, **tam iade** (mevcut `iyzico_reversal`).
- Montajdan önce müşteri iptali: tam iade, ustaya ödeme yok.
- Montaj sonrası sorun: mevcut anlaşmazlık akışı (`dispute_release_holds`), hakediş bekletilir.
- **Hakedişi iyzico gönderir (mevcut kural, sahip kararı 2026-10-07):** iş `completed` olunca
  `autoReleaseIyzicoPaymentForJob` ödemeyi iyzico'da hemen onaylar; Cleanza ayrıca bekletmez, usta
  bir şeye basmaz. Para ustanın iyzico alt üye işyeri hesabına iyzico'nun kendi ödeme takvimiyle geçer
  (7–15 gün bu süredir). Açık anlaşmazlık varsa (`dispute_release_holds`) onay yapılmaz.
  Başarısız onay CRM "Hakedişler" sekmesinde görünür. Bu yüzden usta satış açmadan önce
  `ensureIyzicoSubMerchant` + finans profili onayını tamamlamış olmalı.
- Tamamlanma mevcut OTP kapısıyla olur (`confirmJobOtp`: müşteri kodu ustaya verir). "3 gün itirazsız
  otomatik onay" yeni bir kuraldır (KARAR, Tolga 2026-12-07: kalsın). Yalnız `product_install` işlerine uygulanır: montaj_tamamlandı + 3 gün + açık anlaşmazlık yok → tamamlandı → otomatik iyzico onayı. Müşteriye 1. ve 2. günde "onayla / sorun bildir" hatırlatması gider. Mevcut OTP kapısı diğer işlerde aynen kalır.

## 5. Teknik tasarım (öneri — uygulamadan önce CANONICAL_FLOWS / DO_NOT_DUPLICATE okunacak)

### 5.1 Ana karar: sipariş = sabit fiyatlı, doğrudan atanmış bir `jobs` kaydı
Ödeme, hakediş, iade, anlaşmazlık, yorum ve fatura bugün `jobs` + `payments` üzerine kurulu.
Ayrı bir sipariş sistemi bunların hepsini kopyalamak demek. Öneri: sipariş, `jobs` içinde
`jobKind: 'product_install'`, teklif aşaması olmadan doğrudan satıcıya atanmış, fiyatı sabit bir iş
olarak oluşturulur; ürün kalemleri iş kaydında anlık görüntü olarak tutulur. Uygulama oturumu bunu
`CANONICAL_FLOWS.md` ile doğrulamalı (**Karar 4**, teknik).

### 5.2 Yeni veri
| Koleksiyon | İçerik | Okuma |
|---|---|---|
| `productListings/{id}` | providerId, serviceId `elektrik`, productType `avize`, subType, title, description, images[], productPrice, extraInstallFee, inStock, status (`draft/pending_review/active/paused/rejected`), ratingAvg, ratingCount, salesCount, city, test işaretleri (`isTestData` + `testRunId`) | `active` olanlar herkese açık |
| `providerInstallZones/{providerId}` | city, `{ilçe: montajÜcreti}` haritası | herkese açık (fiyat göstermek için) |
| `jobs/{id}` (mevcut) | `jobKind: 'product_install'`, `productItems[]`, `pricingSnapshot`, `sellerProviderId` | mevcut kurallar |

Liste sıralaması için `productListings` üzerinde montajsız müşteri fiyatı saklanır; seçilen ilçenin
montajı istemcide eklenir, kesin fiyat sipariş anında sunucuda hesaplanır.

### 5.3 Yeni callable'lar (`functions/src/marketplace/product_*.ts`, `index.ts`'e kayıt)
- `upsertProductListing`, `setProductListingAvailability` (usta)
- `reviewProductListing` (staff; yetki `staff_permissions.ts`)
- `setProviderInstallZones` (usta)
- `quoteProductOrder` (sepet + ilçe → sunucu fiyatı)
- `createProductOrder` (idempotent, `createCustomerJobRequest` ile aynı ilke; ödeme mevcut iyzico checkout)
- `respondProductOrder` (usta onay/ret), `markProductInstalled`, `confirmProductOrder`
- Zamanlayıcılar: 24 saat onaysız sipariş iptali, 3 gün otomatik müşteri onayı

### 5.4 Güvenlik
- Ürün görselleri: `storage.rules` içinde yalnız `productListings/{providerId}/…` yolu, yalnız o usta yazar, boyut/tür sınırı.
- `firestore.rules`: `productListings` yazımı yalnız callable üzerinden; `active` olmayan ürünü yalnız sahibi ve staff okur.
- Adres gizliliği aynen geçerli: tam adres ödeme sonrası ve yalnız atanan ustaya açılır.
- Yorum yalnız tamamlanmış siparişin sahibi tarafından (mevcut `submitJobReview` kuralı); sahte yorum olmaz.

### 5.5 Ekranlar (Flutter, Web + Android)
- Müşteri: ürün listesi, ürün detayı, sepet, Siparişlerim (mevcut iş takibi ekranının ürün görünümü).
- Usta: Ürünlerim, ürün düzenleme, Montaj bölgelerim, sipariş kartı aksiyonları; `provider_profile_screen.dart` içine "Ürünler" sekmesi.
- CRM: satıcı onayı (mevcut capability ekranı), ürün onay kuyruğu, sipariş listesi filtresi.

## 6. Yasal / muhasebe — muhasebeci ve avukatla netleşecek (`docs/PAYMENT_MODEL_LEGAL_BRIEF.md` ile birlikte)
- Fatura: usta müşteriye ürün + montaj faturası; Cleanza komisyon faturasını müşteriye mi ustaya mı keser?
- Mesafeli satış sözleşmesi, ön bilgilendirme formu, **cayma hakkı** (montajı yapılmış üründe istisna var mı?).
- Cleanza'nın aracı hizmet sağlayıcı yükümlülükleri (ETBİS kaydı, satıcı bilgilerinin gösterimi).
- Satıcının vergi mükellefiyeti (iyzico alt üye işyeri zaten istiyor).
- Ürün görselleri: usta kendi çeker; üretici/marka görselleri izinsiz kullanılmaz.

## 7. Aşamalar
- **Faz A — Pilot (yalnız Erdem, İzmir, avize, 10–20 ürün):** satıcı + ürün onayı, ürün ekleme, montaj
  bölgeleri, liste/detay, tek satıcılı sepet + çoklu ürün indirimi, ödeme, sipariş akışı, hakediş, yorum.
  Bitince reklam: "İzmir'in her yerine takılı avize" + net fiyat (reklam bütçesi ayrıca onaylanır).
- **Faz B — Açık satıcılar:** diğer avize satıcılarının başvurusu, satıcılar arası filtre/sıralama, CRM sipariş paneli.
- **Faz C — Yeni kategoriler:** klima, kombi, su arıtma, kamera, stor perde; ustalarla anlaşmalar.

Kapsam dışı (şimdilik): kargo / montajsız satış, çok satıcılı sepet, kupon, İzmir dışı.

## 8. Tolga'nın vereceği kararlar
1. ~~Müşteri fiyatı~~ → KARARLAŞTI: usta fiyatı + komisyon + KDV (örnek 2.360 TL); usta yalnız kendi tutarını görür.
2. ~~Çoklu ürün komisyon oranları~~ → KARARLAŞTI: 2 ürün %12, 3+ ürün %10.
3. ~~Hakediş bekleme süresi~~ → KARARLAŞTI: Cleanza bekletmez; iş tamamlanınca iyzico onaylanır, ödemeyi iyzico kendi takvimiyle yapar (mevcut kural).
4. (Teknik) Siparişi `jobs` üzerine kurmak — uygulama oturumu CANONICAL_FLOWS ile doğrulayacak.
5. ~~Onay süreleri~~ → KARARLAŞTI: usta onayı 24 saat, otomatik müşteri onayı 3 gün.
6. Erdem'le pilot: ürün sayısı, ilçe montaj ücretleri, fatura kesebiliyor mu.
