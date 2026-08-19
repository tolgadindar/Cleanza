# Cleanza 25 Ağustos 2026 Soft Launch — GO/NO-GO Raporu

Tarih: 14 Ağustos 2026  
Faz: 18 — İzmir pilot operasyonu  
Karar: **NO-GO (bugün)**

Bu karar ürünün kötü olduğu anlamına gelmez. Teknik temel ve kamusal web önemli
ölçüde hazırdır; fakat canlı arz, üretim veri hijyeni, gerçek ödeme kanıtı ve
platform zamanlaması genel açılış için henüz yeterli değildir.

## Yönetici özeti

25 Ağustos hedefi korunabilir; ancak açılış yalnızca doğrulanmış kapasitede,
manuel concierge gözetiminde ve kapalı devre kontrollü soft launch olmalıdır.
Bugünkü canlı arz 8 onaylı usta, Konak ve 2 kategoriyle sınırlıdır. 15 kategori
vitrini ürün kapsamını anlatabilir; her kategorinin her ilçede aktif olduğu
iddia edilmemelidir.

## Doğrulanan sonuçlar

| Alan | Durum | Kanıt |
|---|---|---|
| Ortak uygulama başlığı | PASS — kaynak | 82 dosya, 109 kanonik başlık; oturumlu üretim ihlali 0 |
| Kamusal web | PASS — canlı | 6 kritik URL HTTP 200; WhatsApp mevcut; genel 0850 yok |
| Web kategori anlatımı | PASS — canlı | 15 kategori; Demir Doğrama ve Su Arıtma görünür |
| Web kalite | PASS | typecheck, lint ve 28 sayfalık üretim derlemesi |
| Sosyal içerik paketi | PASS — dosya | 11 görsel, 1080×1350, 15–25 Ağustos takvimi |
| Sosyal içerik güvenliği | PASS | Genel 0850 yok; web ve WhatsApp mevcut |
| Pilot metrikleri | PASS — kaynak | İlk teklif medyan/P90, teklifsiz yaş ve ilk 20 concierge kuyruğu |
| Functions pilot testleri | PASS | 21/21 |
| Ödeme/hukuk regresyonu | PASS — sandbox/kaynak | 48/48; gerçek para kullanılmadı |
| Canlı arz alan tanımı | PASS | 8/8 onaylı ustanın hizmet alanı mevcut |

## Açık engeller

### P0 — Canlı arz yetersiz ve dar

- 39 canlı usta kaydının 8'i onaylı.
- Fiilî kapsama: yalnızca Konak.
- Fiilî kategori kapsamı: elektrik ve tadilat.
- Temel Cleanza Akademi uyumu: 0/8.

Sonuç: kategori/ilçe uygunluğu sunucu tarafından kapatılmalı; kapasite olmayan
talep alınmamalı veya açıkça bekleme listesine yönlendirilmelidir.

### P0 — Üretim veri hijyeni

Salt okunur ölçümde tek müşteri hesabına bağlı 44 canlı iş ve 19 teklif bulundu.
Kayıtların çoğu iptal/test geçmişi görünümünde, fakat test olarak işaretli değil.
Bu durum pilot KPI'larını kirletir. Silme veya yeniden sınıflandırma üretim verisi
değişikliği olduğundan açık kullanıcı onayı ve önce kuru çalışma raporu gerektirir.

### P0 — Kontrollü canlı ödeme kanıtı yok

Bir etkin canlı finans profili bulunuyor; 7 Ağustos tarihli iyzico alt-üye
oluşturma hatası mevcut. Sandbox regresyonu başarılı olsa da gerçek tahsilat,
iade ve hakediş kanıtı yoktur. Gerçek para testi ayrıca açık onay gerektirir.

### P0 — Canlı uygulama rol testi eksik

Port 5000 çalışmadığı ve Flutter analiz süreci başka çalışan Dart durumunda
takıldığı için müşteri, usta, kurumsal ve admin canlı tarayıcı turu tamamlanmadı.
Kaynak sözleşmesi PASS olsa da canlı kullanıcı deneyimi `NOT TESTED` kalır.

### P1 — Meta zamanlaması doğrulanmadı

11 günlük paket hazırdır. Meta Business Suite in-app Browser'da yönlendirme
döngüsü verdiğinden Instagram ve Facebook zamanlama rozetleri doğrulanamadı.
Platform takviminde görünmeden “zamanlandı” denmeyecektir.

### P1 — Hukuki uygulama URL'si kararı

Onaylı hukuki metinlerde `https://app.cleanza.com.tr` bulunuyor; mevcut uygulama
Firebase adresinde çalışıyor. Ya bu alt alan adı devreye alınmalı ya da yeni
hukuki belge sürümü hukuk onayından geçmelidir. Mevcut onaylı metin değiştirilemez.

## Rol bazlı değerlendirme

### Müşteri

Güçlü taraf: web anlatımı, WhatsApp erişimi ve güvenli kategori seçimi nettir.
Risk: kapasite olmayan kategori/ilçede talep alınırsa ilk deneyim bozulur.

### Usta

Güçlü taraf: teklif, çalışma alanı, profil, kazanım ve concierge altyapısı var.
Risk: Akademi uyumu 0/8; açılıştan önce standart, iletişim ve kanıt eğitimi şart.

### Kurumsal müşteri

Güçlü taraf: SLA, onay, fatura/mutabakat odaklı testler geçiyor.
Risk: dar arz nedeniyle kurumsal söz vermek için henüz yeterli operasyon yok.

### Admin

Güçlü taraf: ilk teklif gecikmesi ve en eski teklifsiz talepler görünür.
Risk: kirli üretim verisi yanlış karar üretebilir; ilk 20 iş manuel yönetilmelidir.

## 25 Ağustos'a kadar zorunlu kapanış sırası

1. Üretim verisini kuru çalışmayla sınıflandır; kullanıcı onayı sonrası yalnızca
   doğrulanmış test kalıntılarını düzelt.
2. Sekiz onaylı ustaya temel Akademi eğitimini tamamlat ve 8/8 kanıtla.
3. Konak + elektrik/tadilat kapasitesini gerçek uygunluk kurallarıyla doğrula;
   kapasite dışını bekleme listesine kapat.
4. Port 5000'i mevcut iş süreçlerine zarar vermeden kaldır; dört rolün canlı uçtan
   uca turunu ve mobil/masaüstü görünümü kaydet.
5. Açık onay verilirse en düşük riskli kontrollü canlı ödeme, iade ve hakediş testi.
6. Meta Business Suite oturum/yönlendirme sorununu çöz; 11 gönderiyi IG+FB
   rozetleri ve Europe/Istanbul saatleriyle doğrula.
7. `app.cleanza.com.tr` yönlendirmesi veya yeni hukuk sürümü kararını kapat.
8. 24 Ağustos'ta rollback, iletişim, concierge ve GO/NO-GO provasını çalıştır.

## GO koşulu

Genel açılış için tüm P0 maddeler PASS olmalıdır. Bunlar kapanmazsa 25 Ağustos'ta
yalnızca davetli, Konak ve doğrulanmış kategori kapasitesiyle kontrollü açılış
yapılır; genişleme manuel GO kararına bağlı kalır.
