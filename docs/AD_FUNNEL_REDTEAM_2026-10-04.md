# Reklam hunisi: neden kimse üye olmuyor? (4 Ekim 2026)

Kaynak: Meta Reklam Yöneticisi (hesap 884339110614522, son 30 gün), Olay Yöneticisi,
canlı site ve kod. Rakamlar o gün okunan değerlerdir.

## Veri
| Kampanya | Harcama | Gösterim | Bağlantı tıklaması | Sayfa görüntüleme (LPV) |
|---|---|---|---|---|
| Müşteri A-B (27-30 Eyl, Kopya) | 298,64 TL | 6.735 | 223 | 161 |
| Usta A-B (Kopya) | 293,79 TL | 7.226 | 226 | 132 |
| Müşteri A-B | 142,76 TL | 2.086 | 91 | 76 |
| Usta A-B | 125,23 TL | 2.272 | 63 | 48 |
| Usta Başvurusu Trafik (aktif) | 17,45 TL | 362 | 12 | 9 |
| Müşteri Dönüşüm (aktif) | 8,29 TL | 105 | 4 | 1 |
| **Toplam** | **886 TL** | **18.786** | **619** | **427** |

- Reklam çalışıyor: tıklama başına ~1,3 TL, tıklama oranı %3-5 (yüksek).
- Hunide kopuş: 619 tıklamadan 427 sayfa görüntüleme; sonra yaklaşık **7 işlem**
  (Lead 3, iş oluşturma 2, kayıt 1, usta başvurusu birkaç). Sayfa görüntülemeden
  işleme dönüşüm ~%1-1,5. Hedef: %5-15.
- Pixel 4 haftada yalnızca 37 PageView görmüş (çerez onayı öncesi çalışmıyor).

## Asıl sebep (kodda bulundu)
`web/index.html`: Instagram/Facebook uygulama içi tarayıcıdan (UA: Instagram,
FBAN, FBAV, TikTok…) gelen herkese Flutter hiç yüklenmeden **tam ekran uyarı**
gösteriliyordu: "Cleanza'yı tam görmek için tarayıcında aç". Reklam trafiğinin
neredeyse tamamı bu tarayıcılardan geliyor. Ziyaretçi uygulamayı hiç görmüyor,
form hiç açılmıyor. iOS'ta düğme çalışmıyor (yalnızca "⋯ menüsünden aç" yazısı).
Meta'nın "sayfa görüntüleme" sayacı bu uyarı sayfası için de artıyor, bu yüzden
görüntüleme var ama işlem yok.

## Destekleyen sebepler
1. **Ağır uygulama:** `main.dart.js` 8,1 MB (sıkıştırılmış ~2,3 MB), CanvasKit 6,9 MB.
   Masaüstünde bile ~10 sn beyaz ekran sonra çark; telefonda daha uzun.
   `main.dart.js` ayrıca `no-store` ile sunuluyor, hiç önbelleğe alınmıyor.
2. **Güvensiz adres:** Usta reklamı `cleanza-app-35ca2.web.app` adresine iniyor
   (markasız, Firebase alan adı), pixel ve alan adı doğrulaması `cleanza.com.tr` için.
3. **Ölçüm yok:** Pixel çerez onayına bağlı; Meta dönüşümü göremiyor, optimizasyon
   hedefleri (kaydı tamamlama) hiç olay almıyor.
4. **Dağınık yapı:** Son 30 günde 12 kampanya, çoğu 8-17 TL; 4 taslak yayınlanmamış;
   "Kopya" kampanyalar; Müşteri A-B ve Usta A-B kampanyaları (27-30 Eyl) eski, uzun
   usta/müşteri akışına gidiyordu (hızlı başvuru formu 1 Ekim'de çıktı). Yeni akış
   neredeyse hiç trafik görmedi (~10 sayfa görüntüleme).
5. **Kitle:** Gönderi etkileşiminin büyük kısmı 55+ yaş (65+ kadın %33,7) ve düşük
   niyetli.
6. **Mesaj tutarsızlığı:** Sayfada "temizlik" dili, ürün usta platformu.

## Çözüm
Yapıldı (kod): uygulama içi tarayıcıda uyarı artık sonuç vermiyor yerine **WhatsApp'tan
yaz** düğmesi gösteriyor; usta alan adında başlık "Hallet, kazan.", müşteri alan
adında "Cleanzala, hallolsun." WhatsApp uygulama içi tarayıcıdan sorunsuz açılır,
yani ziyaretçi o anda dönüşebilir.

Önerilen (reklam hesabı, sende):
1. Mevcut tüm web trafiği kampanyalarını duraklat (aktif ikisi dahil).
2. Tek usta + tek müşteri kampanyası, hedef **"Mesajlar > WhatsApp"** (WhatsApp'a
   tıkla-yaz). Uygulama yüklenmesine ve çerez onayına bağımlı değil, sonuç doğrudan
   ölçülür (konuşma başına maliyet).
3. Kitle: usta için erkek 25-55, müşteri için 30-60; İzmir +40 km; 65+ hariç;
   Audience Network kapalı.
4. Günlük 40-60 TL, 7 gün sabit; ortak CPA (konuşma başına maliyet) görülmeden
   bütçe artırma.
5. İlk 20 konuşma elle takip edilsin (CRM): kaçı gerçek usta/talep oldu.

Sonraki (kod): sade, hızlı, statik açılış sayfası (Next.js `web-landing`) + hızlı
başvuru; `main.dart.js` için `no-cache` (doğrulamalı) önbellek; çerez onayı öncesi
çerezsiz sayaçla huni ölçümü.
