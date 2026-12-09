# Cleanza reklam ve büyüme stratejisi (5 Ekim 2026)

Tek cümle: **önce usta (arz), sonra müşteri (talep); reklam parası yalnızca ölçülebilen, doğrudan kayda giden yola gider.**

## 1. Teşhis (5 Ekim 2026, Reklam Yöneticisi + canlı sunucu)

| Gösterge | Müşteri seti | Usta seti |
|---|---|---|
| Harcama (4 Eki 16:19'dan beri) | 18,97 TL | 17,14 TL |
| Gösterim / erişim | 145 / 135 | 176 / 163 |
| Sonuç | 0 | 1 konuşma (17,14 TL) |
| Bin gösterim maliyeti (hesap) | ≈ 131 TL | ≈ 97 TL |
| Günlük bütçe / gerçekleşen | 57 TL / ≈ %30 | 57 TL / ≈ %30 |

Bulgular:
1. **Reklam kimseye gösterilmiyor.** İki günde toplam ≈ 320 gösterim. "Reklam kötü" demek için henüz veri yok; önce gösterim lazım.
2. **Öğrenme çıkmaz.** Meta bir kampanyadan haftada ~50 sonuç ister; iki ayrı kampanyaya bölünmüş ~114 TL/gün ile (konuşma başı ~17 TL) haftada ~23 sonuç çıkar, iki kampanya da öğrenmede kalır.
3. **Konuşma ≠ kayıt.** WhatsApp'a yazan, kayıt olmuyor. Ölçtüğümüz sonuç iş sonucu değil.
4. **Arz yok.** Canlı sunucuda (8 İzmir ilçesi) eşleşen usta: Su Tesisatı 4, Kapı/Pencere 4, Kombi-Klima 1, Periyodik Bakım 1; **diğer 11 kategoride 0**. Elektrik/Temizlik için müşteri çeksek teklif gelmez.
5. Müşteri reklamında **yayınlanmamış bir düzenleme** bekliyor ("Gözden Geçir ve Yayınla (1)"). Hedef: İzmir +40 km, yaş 25+, tüm ilgi alanları, WhatsApp Durum dahil, teklif stratejisi "en yüksek hacim".
6. Uygulamada Meta SDK yok; Events Manager hata sayfası verdi (pixel durumu doğrulanamadı).

## 2. İlkeler
- Bütçe tavanı **≈ 2000 TL/ay (≈ 66 TL/gün)**. Bu bütçeyle iki taraflı pazar yeri, ücretli reklamla tek başına kurulmaz. Reklam, ücretsiz kanalların üstüne eklenen hızlandırıcıdır.
- **Tek kampanya, tek hedef** (öğrenme için). Parçalamak yok.
- Ölçü "tıklama/konuşma" değil: **kayıtlı usta**, **açılmış iş**, **iş başına maliyet**.
- İlk dokunuştan sonra araya hiçbir şey girmez: Android'e Play linki; uygulama kullanıcıyı doğrudan doğru ekrana indirir (kurulum referrer yönlendirmesi, `1.0.7+32`).

## 3. Para dağılımı (toplam değişmez)
| Pay | Hedef |
|---|---|
| **%70** | Usta kazanımı (tek kampanya) |
| **%30** | Müşteri, **yalnızca arzı olan kategoriler**: Su Tesisatı (acil su kaçağı/tıkanıklık), Kapı/Pencere, Kombi |
| 0 | Elektrik, Temizlik vb. usta sayısı ≥ 3 olana kadar müşteri reklamı yok |

## 4. Usta kampanyası
- **Hedef kitle:** İzmir (+40 km), **yalnızca Android**, erkek ağırlıklı, 24-55 yaş. İki hücre test: (A) geniş (Advantage+), (B) iş unvanı/ilgi (elektrik, tesisat, boya, tadilat, kombi servisi). 5 gün sonra kazananı bırak.
- **Hedef:** Trafik, Play Store bağlantısı; link:
  `https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza&referrer=utm_source%3Dmeta%26utm_medium%3Dpaid%26utm_campaign%3Dusta_android_izmir`
- **Kreatif (3 açı, video + görsel, ilk 3 sn'de vurgu):**
  1. Gelir: "İzmir'de ustaysan müşteri sana gelsin. Ücretsiz başvur, 2 dakikada."
  2. Güven: "Ödeme iş başlamadan güvenceye alınır. Müşteri peşinen öder, sen emin ol."
  3. Yerellik: "İzmir ustaları için: Elektrik, Tesisat, Boya, Klima... iş burada."
- **CTA:** "Şimdi yükle". Metin kısa, yerel dil, rakam yok (kanıtlanmamış söz verme).
- **Durdurma/ölçekleme kuralları:** 1000 gösterimde tıklama oranı < %0,8 ise kreatifi değiştir; 7 günde tıklama başı > 10 TL ise hedefi daralt; kayıtlı usta başına maliyet hedefi ≤ 60 TL; hedefi tutan hücreye %20'şer artırarak bütçe ver.

## 5. Müşteri kampanyası (arz olan kategoriler)
- Mesaj: "Su kaçağı mı var? İzmir'de onaylı ustadan teklif al." Aciliyet + net fayda.
- Kitle: İzmir (+40 km), Android, 25-60.
- Hedef: Play (müşteri referrer: `utm_campaign=musteri_android_su_izmir`), uygulama müşteri akışına düşer.
- Önce usta sayısı yükselmeden büyütme.

## 6. Ücretsiz kanallar (reklamdan daha yüksek getiri, bu hafta başla)
**Usta:**
- İzmir esnaf/usta WhatsApp ve Facebook grupları (kendi hesabımızla, spam değil, fayda odaklı).
- **Hırdavatçı, elektrik ve tesisat malzemecileri**: tezgâh afişi + QR (Play linki, `utm_source=afis_<dükkan>`).
- Oda ve MYO/kurs hocaları; "usta getir, usta kazan" yönlendirme.
- Mevcut CRM lead listesine 5 dakika içinde WhatsApp/telefon dönüşü (hız dönüşümü iki katına çıkarır).

**Müşteri:**
- **Google İşletme Profili** + yerel arama ("İzmir tesisatçı", "su kaçağı"); acil kategorilerde **Google Arama reklamı** (niyet yüksek, sosyal medyadan daha ucuz kayıt).
- **Site/apartman yöneticileri** ve emlakçılar (tek kişi, tekrar eden iş).
- Mahalle WhatsApp/Facebook grupları.

## 7. Ölçüm (haftalık, Pazartesi)
Gösterim, tıklama, kurulum (Play Console UTM raporu), kayıtlı usta (CRM), onaylı usta, açılan iş, teklif alan iş, maliyet/usta, maliyet/iş. Tek kaynak: CRM + Play Console. UTM ilk dokunuşta uygulamada saklanıyor.

## 8. Riskler (red team)
- Kurulum sürtünmesi yüksek; ölçerek yönetiriz. Gerekirse hızlı başvuru formu (anında kayıt) yedek.
- iPhone kullanıcıları dışarıda (bilinçli karar).
- Instagram içi tarayıcıda web akışı çalışmıyor; reklamlar yalnızca Play'e gider.
- Rakamlar (tıklama başı vb.) piyasa tahminidir, bu hesaptan doğrulanmadı; 5. günde gerçek veriyle güncellenir.
- Arz yokken müşteri çekmek itibar zararı verir.

## 9. 7 günlük takvim
- **Gün 0-1:** Müşteri reklamını durdur, bütçeyi usta kampanyasına topla; Play yayına çıkınca Android-only trafik kampanyası; yayınlanmamış düzenleme temizlenir.
- **Gün 1-3:** Afiş/QR basımı, WhatsApp grupları, Google İşletme Profili.
- **Gün 3-5:** A/B hücre verisi, kötü kreatifi kes.
- **Gün 5-7:** İlk 20 usta hedefi; ardından Elektrik/Temizlik için müşteri testi.
