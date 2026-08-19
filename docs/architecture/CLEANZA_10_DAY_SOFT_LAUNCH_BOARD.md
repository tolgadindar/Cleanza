# Cleanza 10 Günlük Soft Launch Panosu

Hedef: 25 Ağustos 2026 kontrollü İzmir soft launch.

Bu pano Faz 18 pilot hazırlık kanıtlarını düzenler; kanonik fazların yerini
almaz. Üretim verisi, gerçek para ve hukuki onay gerektiren adımlar açık kullanıcı
onayı olmadan yürütülmez.

## Her iş için zorunlu loop

1. Uygula veya salt okunur kanıtı topla.
2. Müşteri açısından anlaşılabilirlik ve güven kontrolü.
3. Usta açısından ekonomik değer ve süreç kontrolü.
4. Kurumsal müşteri açısından yetki, fatura ve tekrar kullanım kontrolü.
5. Admin açısından izlenebilirlik, SLA ve geri alma kontrolü.
6. Mobil/masaüstü görsel kontrol.
7. Otomatik test ve gerekiyorsa canlı tarayıcı kanıtı.
8. Sonucu `PASS`, `WARNING`, `BLOCKED` veya `NOT TESTED` olarak kaydet.

## Günlük sıra

| Gün | P0 sonuç | Çıkış kanıtı |
|---|---|---|
| 14 Ağustos | Kapsamı sabitle, sosyal söylemi gerçek kapasiteyle eşitle | Profil ve plan kontrolü |
| 15 Ağustos | Pilot hazırlık metriklerindeki sabit/sahte varsayımları kaldır | Functions testleri + CRM görünümü |
| 16 Ağustos | Müşteri ve usta dönüşüm hunisini ölçülebilir yap | Analytics olay matrisi + DebugView |
| 17 Ağustos | Müşteri/usta giriş sayfalarını ayrıştır | Mobil/masaüstü CTA testi |
| 18 Ağustos | Arz yoğunluğu ve kategori/ilçe kapsama panosu | Gerçek onaylı usta ve kapsama verisi |
| 19 Ağustos | İlk 20 iş concierge ve SLA kurtarma akışı | CRM görevleri ve uyarılar |
| 20 Ağustos | Ödeme öncesi teknik kabul | Sandbox regresyonu; canlı para yok |
| 21 Ağustos | Sosyal medya demo ve güven içerikleri | IG/FB/TikTok/YouTube/LinkedIn kontrolü |
| 22 Ağustos | Rol bazlı uçtan uca pilot testi | Müşteri/usta/kurumsal/admin kanıtı |
| 23 Ağustos | P0/P1 hata kapatma ve tekrar test | Analyze + odaklı testler |
| 24 Ağustos | GO/NO-GO provası | Pilot checklist ve rollback planı |
| 25 Ağustos | Kontrollü açılış | Manuel GO kararı, izleme ve concierge |

## Değişmez GO kapıları

- Dış iletişim aktif kategori ve bölgelerle çelişmez.
- Yeterli arz olmayan kategori/bölge talebe açılmaz.
- İlk teklif süresi ve teklifsiz talep alarmı ölçülür.
- Sandbox ödeme, iade, hakediş ve muhasebe regresyonu geçer.
- Kontrollü canlı ödeme yalnızca açık üretim/gerçek para onayıyla yapılır.
- Yapılmış işe dayanmayan yorum, garanti veya başarı iddiası yayınlanmaz.
- İlk 20 temiz iş tamamlanmadan otomatik pazar genişlemesi yapılmaz.

## Başlangıç durumu — 14 Ağustos

- Pilot: `WARNING`
- Etkin ilçe: 3 (önceki canlı kanıt; hesaplama doğruluğu yeniden denetlenecek)
- Onaylı usta: 9
- Kategori kapsamı: 4 (hesaplama şu anda sabit değer; P0)
- İlk 20 temiz iş: 0/20
- Instagram bio: kontrollü ve kademeli açılış olarak düzeltildi
- Günlük 10 çalışma döngüsü: 15–24 Ağustos 09:00 için planlandı

## 14 Ağustos — teknik P0 ilerlemesi

- `evaluatePilotReadinessInternal` içindeki sabit `3 ilçe`, `4 kategori`,
  `activeProviders - 1` akademi ve koşulsuz `true` hazır değerleri kaldırıldı.
- Sandbox/canlı usta ve sertifika verileri fail-closed ayrıldı.
- Etkin ilçe sayısı gerçek efektif `market_locations` ayarlarından okunuyor.
- Kategori kapsamı onaylı ustaların gerçek kategori kayıtlarından türetiliyor.
- Akademi uyumu gerçek aktif temel sistem sertifikasından hesaplanıyor.
- Açık düzeltme, şikâyet, uyuşmazlık ve ödeme hataları P0 sayısına giriyor.
- Kanıtı olmayan ödeme/AI/moderasyon/fiyat/uyuşmazlık kontrolleri artık `OK`
  değil, `NOT TESTED` gösteriliyor ve genel durumu `WARNING` tutuyor.
- TypeScript `--noEmit`: PASS.
- Faz 18 odaklı AI/pilot testleri: 17/17 PASS.
- Tam `functions/lib` build çıktısı, başka çalışan süreç dosyaları tuttuğu için
  yazma hatası verdi; kaynak tip kontrolü temizdir, canlı deploy yapılmadı.
- Pilot izleme ekranına gerçek para hunisi eklendi: talep, teklif alan iş,
  kabul, ödeme, tamamlanma, iptal ve aktif teklifsiz iş sayıları ile aşama
  dönüşüm yüzdeleri.
- Pilot izleme sorgularında sandbox/canlı veri izolasyonu düzeltildi; AI ve
  moderasyon sayıları da artık başka ortamın kayıtlarını karıştırmıyor.
- Faz 18 odaklı AI/pilot testleri yeni huni testiyle 18/18 PASS.
- CRM pilot ekranı odaklı Dart analizinde `No issues found`; Dart telemetri
  dosyasına erişemediği için komut çıkışı 1 döndü, analiz bulgusu temizdir.
- Firebase Analytics artık yalnızca kullanıcı açıkça analitik çerez izni
  verdiyse veri topluyor; karar verilmemiş veya reddedilmiş durumda kapalı.
- Başarılı e-posta kayıt/giriş, müşteri talebi ve usta teklifi ölçüme bağlandı.
- Analytics'e Firebase UID, iş ID'si, telefon, e-posta veya tam teklif tutarı
  gönderilmiyor; teklif yalnızca tutar bandı olarak ölçülüyor.
- Değişen dört Dart dosyasının odaklı analizinde yeni hata yok; görülen 22
  uyarı/bilgi mevcut büyük servis dosyalarının baseline bulguları.
- Rol kabuğu tutarlılık turu başladı: müşteri, kurumsal, ekip ve keşif ortak
  kabuklarında soldaki Cleanza logosu ana çalışma alanına döner; sağ üstteki
  hesap menüsü profil, çalışma alanı değiştirme, belgeler ve güvenli çıkış sunar.
- Usta ana ekranındaki ayrı metin çıkış düğmesi aynı profil menüsüne çevrildi;
  logo ana usta sekmesine döner. Admin başlığına da sol ana panel logosu ve sağ
  hesap/çıkış menüsü eklendi.
- Bağımsız işlem/ayrıntı ekranlarının ortak kabuğa taşınması henüz `IN PROGRESS`;
  tüm ekranlar doğrulanmadan "her ekranda tamam" sonucu verilmeyecek.
- Ortak `CleanzaWorkspaceAppBar` oluşturuldu. Talep oluşturma, hizmet detayı,
  teklif, müşteri iş detayı, ödeme, aktif iş, proje, keşif iş planı ve usta iş
  detayı akışlarındaki toplam 14 üst çubuk bu bileşene taşındı. Bu ekranlarda
  kalan ham `AppBar` sayısı 0; sol logo rol ana sayfasına, sağ profil menüsü
  hesap ve güvenli çıkışa gider.
- Web kategori vitrini 9'dan 15 kategoriye çıkarıldı; Çilingir/Kapı/Pencere,
  Demir Doğrama ve Su Arıtma açıkça eklendi. Kademeli kategoriler aktifmiş gibi
  sunulmuyor; adres, belge ve onaylı usta kapasitesi kontrolü belirtiliyor.
- Kanıtı bulunmayan sabit yedi ilçe pazarlama vaadi kaldırıldı. Bölge açılımı
  kategori-ilçe kapasitesi doğrulamasına bağlandı.
- Web typecheck: PASS; lint: PASS; Next üretim derlemesi: PASS (28 sayfa).
- Port 5101 üzerinde mobil 390x844 ve masaüstü 1440x1000 tarayıcı denetimi:
  15/15 kategori, Demir Doğrama ve Su Arıtma görünür; sabit yedi ilçe vaadi yok;
  yatay taşma yok. Görsel kanıtlar `.tool-results/phase18-live/` altında.
- Flutter biçimlendirme tamamlandı. Proje analiz süreci harici Dart kilidi nedeniyle
  120 saniyede sonuç vermedi; bu tur için canlı Flutter sonucu `NOT TESTED`.
- İkinci müşteri üst-kabuk turunda sorun/destek bildirimi, fiyat araştırması
  geçmişi, favori ustalar, ödeme yöntemleri, usta takibi ve İşlerim ekranları
  ortak logolu profil menüsüne taşındı. Toplam 15 dosyada 21 kanonik bağımsız
  üst çubuk kullanılıyor. Giriş/kayıt ve kamu hukuki ekranları bilerek kapsam
  dışında; kalan oturumlu ekran migrasyonu sürüyor.
- Port 5000 salt okunur HTTP kontrolünde hâlâ `DOWN`; başka ajan süreçlerine
  müdahale edilmedi. Flutter canlı rol kontrolü bu nedenle `NOT TESTED`.
- Usta günlük kullanım turu tamamlandı: takvim, AI asistanı, açık uyuşmazlıklar,
  çalışma bölgeleri, hizmet alanları, teklifler, değerlendirmeler ve portföy
  ekranlarındaki 10 üst çubuk kanonik yapıya taşındı; seçilen dosyalarda ham
  `AppBar` kalmadı.
- Admin günlük operasyon turunda vaka detayı, müşteri 360, usta 360, iş detayı,
  kalite kontrol ve gider pusulası inceleme ekranları kanonik yapıya taşındı.
- Güncel toplam: 29 dosyada 37 kanonik üst çubuk. Ham `AppBar` içeren 68 dosya
  kaldı; bunların bir bölümü giriş/kayıt, kamu hukuki belge veya test merkezi
  ekranı olduğundan rol profili gereksinimi ayrıca sınıflandırılacak.
- Üçüncü müşteri turunda çalışma yöntemi değişikliği, fiyat araştırması ve
  detayı, ekip teklif listesi/detayı, proje ödemesi, kalite değerlendirmesi ile
  dört acil/ödeme-bekleme ekranı daha taşındı. Acil akışın kapatma davranışı
  korunurken logo ve hesap menüsü eklendi.
- Güncel toplam: 40 dosyada 48 kanonik üst çubuk; ham `AppBar` içeren dosya
  sayısı 57'ye düştü. Kalanlar üretim, kamu/giriş ve test-only olarak
  sınıflandırıldı; yalnızca oturumlu üretim ekranları zorunlu migrasyondadır.
- Keşif/ekip operasyon turunda bakım ve ilaçlama raporu, müşteri keşif sihirbazı,
  saha keşif görevi, ekip davetleri, lider kalite incelemesi ve ekip teklifi
  ekranları taşındı. Keşif sihirbazının adım içi geri davranışı yeni ortak
  `onBack` desteğiyle korundu.
- Güncel toplam: 47 dosyada 55 kanonik üst çubuk; ham `AppBar` içeren dosya
  sayısı 50. Değiştirilen dosyalar format ve `git diff --check` kontrolünden
  geçti.
- Ortak üst çubuk aktif uygulama modunu okuyacak şekilde genişletildi. Paylaşılan
  hesap/adres/bildirim/davet ekranlarında logo müşteri, usta veya kurumsal aktif
  çalışma alanının doğru ana sayfasına döner; sabit müşteri varsayımı kaldırıldı.
- Hesap, adresler, bildirim ayarları, vergi/ödeme bilgileri, davet, ortak çalışma
  alanı hesabı, müşteri AI rehberi/asistanı ve alt iş/teklif ekranları taşındı.
- Güncel toplam: 57 dosyada 67 kanonik üst çubuk; ham `AppBar` içeren dosya
  sayısı 40. Format ve CRLF uyumlu `git diff --check`: PASS.
- Usta profil/kazanç turunda Akademi ve sınav, kazanç/bakiye, para çekme,
  kısa mülakat, usta profili, ekip merkezi ve ekip profili ekranları taşındı;
  mevcut sekmeler ve özel aksiyonlar korundu.
- Talep oluşturma sihirbazının üç durum başlığı (kontrol, engelli ve aktif form)
  taşındı; form adımı geri davranışı korundu.
- Admin hukuk, fiyatlandırma/büyüme, usta belge onayı ve CRM Rehber ekranları
  taşındı.
- Güncel toplam: 68 dosyada 83 kanonik üst çubuk; ham `AppBar` içeren dosya
  sayısı 29. Bu sayı giriş/kayıt, kamu hukuki belge ve test merkezlerini de
  içeriyor; üretim için gerekli gerçek kalan sayı daha düşüktür.
- Admin usta başvuru inceleme ve Akademi yönetimi/düzenleme; paylaşılan profil,
  canlı destek ve usta profilinin boş/hata durumları taşındı.
- Güncel toplam: 72 dosyada 91 kanonik üst çubuk; ham `AppBar` içeren dosya
  sayısı 25. Ayrıca başarı durumunda özel tasarım kullanan 1 `SliverAppBar`
  bulundu; tam "her ekran" kanıtı için bu da ayrıca ele alınacak.
- Özel usta profilindeki `SliverAppBar` kaldırıldı; görsel profil kahraman alanı
  korunarak kanonik üst çubuğa taşındı. Kaynakta kalan `SliverAppBar`: 0.
- Müşteri/usta ana alanlarının alt mesaj/kampanya durumları, CRM global arama,
  kurumsal onboarding ve paylaşılan mesaj detayı taşındı. Mesaj ekranının avatar,
  çevrimiçi durumu, favori ve şikâyet/engelleme aksiyonları korundu.
- Oturumlu hukuki ekranlar (iptal/cayma, sözleşme inceleme/onay, hukuk merkezi,
  belgelerim ve belge detayı) aktif rol algılayan kanonik başlığa taşındı.
- Güncel toplam: 82 dosyada 109 kanonik üst çubuk. Kalan 15 ham başlığın tamamı
  giriş/kayıt, kamu hukuki belge veya iç test merkezidir.
- `tool/phase18_authenticated_header_contract.js`: PASS; oturumlu üretim
  ihlali 0, bilinçli kamu/auth/test istisnası 15, bayat allowlist 0.
- 15–25 Ağustos geri sayım paketi tek yayın otoritesine dönüştürüldü: 11 ana
  Instagram/Facebook gönderisi, Europe/Istanbul saatleri, eşleşen görsel ve
  platform destek içerikleri `social_media/2026-08-25-soft-launch/` altında.
- Geri sayım görsellerindeki boş logo alanı kaldırıldı; kanonik şeffaf
  `assets/images/cleanza-logo.png` her görsele gömüldü. Lansman günündeki
  amatör “0 BUGÜN” ifadesi yalnızca “BUGÜN” olarak düzeltildi.
- `tool/phase18_social_launch_audit.js`: PASS; 11/11 görsel 1080×1350,
  11/11 takvim satırı, 15–25 Ağustos tarih aralığı, genel WhatsApp ve web
  adresi mevcut, genel yayında özel 0850 numarası yok.
- İlk, orta ve son gün görselleri manuel görsel kontrolden geçti; logo ve metin
  güvenli alan içinde, yatay/dikey kırpılma görülmedi.
- Meta Business Suite canlı zamanlama kontrolü `BLOCKED`: in-app Browser
  `business.facebook.com` için `ERR_TOO_MANY_REDIRECTS` döndürdü. Dosyalar
  yayınlanmaya hazırdır ancak Meta takviminde Instagram+Facebook rozetleriyle
  doğrulanana kadar “zamanlandı” sayılmaz.
- Pilot para hunisi ilk teklif gecikmesini de ölçüyor: kanıtlı ilk teklifi olan
  iş sayısı, medyan ve P90 ilk teklif süresi ile en eski aktif teklifsiz talebin
  yaşı admin Pilot Hazırlığı ekranına eklendi. Keyfî SLA eşiği veya kanıtsız
  süre üretilmiyor; eksik zaman damgası metrik dışında bırakılıyor.
- TypeScript `--noEmit`: PASS. Geçici Functions derlemesi: PASS. Faz 18 AI/pilot
  odaklı testleri: 20/20 PASS; Firestore benzeri zaman damgası, ilk teklif ve
  teklifsiz yaş senaryoları dahil.
- Değişen CRM Dart ekranı biçimlendirildi. Odaklı Dart analiz komutu kaynak
  çözümlemesinde 60 saniye bekleyip zaman aşımına uğradı; bu turda Dart analiz
  sonucu `NOT TESTED`, PASS olarak raporlanmıyor.
- İlk 20 iş concierge müdahalesi için mevcut Pilot Hazırlığı ekranına en eski
  teklifsiz talepler kuyruğu eklendi. Kayıtlar bekleme yaşına göre sıralanıyor,
  kategori/ilçe gösteriyor ve yetkili admini mevcut CRM iş detayına götürüyor;
  ayrı veya ekran-yerel bir iş akışı icat edilmedi.
- Risk kuyruğu tamamlanmış, kapatılmış, iptal edilmiş veya teklif almış işleri
  dışarıda bırakıyor; zaman damgası eksikse süre uydurmuyor. Liste ilk 20 kayıtla
  sınırlı ve canlı/sandbox veri izolasyonu mevcut backend filtresini koruyor.
- Functions kaynak tip kontrolü ve geçici derleme: PASS. Güncel Faz 18 AI/pilot
  odaklı testleri: 21/21 PASS. Dart ekranı yeniden biçimlendirildi ve
  `git diff --check`: PASS; tam Dart analiz kilidi hâlâ ayrı açık kanıttır.

## 14 Ağustos — GO/NO-GO denetim güncellemesi

- `cleanza.com.tr` yalnızca `hosting:landing` hedefiyle üretime alındı. Ana sayfa,
  hizmetler, hizmet bölgeleri, iletişim, robots.txt ve sitemap.xml HTTP 200 verdi.
  Genel 0850 numarası ve sabit yedi ilçe iddiası kaldırıldı; WhatsApp, 15 kategori,
  Demir Doğrama ve Su Arıtma canlıda doğrulandı.
- Ödeme, iade, hakediş, uyuşmazlık, hukuki kabul ve kurumsal mutabakat odaklı
  Functions regresyonu: 48/48 PASS. Gerçek para çekimi yapılmadı.
- Salt okunur canlı ödeme denetiminde bir etkin canlı finans profili bulundu;
  buna karşılık 7 Ağustos tarihli iyzico alt-üye oluşturma hatası ve kontrollü
  canlı tahsilat kanıtı eksik. Ödeme kapısı bu nedenle henüz `GO` değildir.
- Salt okunur üretim denetiminde müşteri hesabına bağlı 44 canlı iş ve 19 teklif
  görüldü; çoğunluğu iptal/test geçmişi niteliğinde olmasına rağmen `isTestData`
  ile sınıflandırılmamış. Üretim metriği temizliği açık kullanıcı onayı olmadan
  yapılmayacak; mevcut durum P0 veri hijyeni engelidir.
- `tool/phase18_e2e/inspect_live_pilot_supply.js` ile kişisel verisiz canlı arz
  ölçümü: 39 canlı usta kaydı, 8 onaylı usta, 8/8 hizmet alanı tanımlı; fiilî
  kapsam 1 ilçe (Konak) ve 2 kategori (elektrik, tadilat). Temel Cleanza Akademi
  sertifikası 0/8. Kontrollü açılış bu kapasitenin dışına taşamaz.
- Hukuk yapılandırması ve odaklı testler temiz; ancak onaylı metinlerdeki
  `https://app.cleanza.com.tr` adresi ile geçici Firebase uygulama adresi arasında
  ürün/hukuk kararı gerekiyor. Onaylı metin sessizce değiştirilmeyecek.
- Meta Business Suite yönlendirme döngüsü nedeniyle 11 günlük Instagram/Facebook
  takviminin platform rozetleri canlıda doğrulanamadı. Görseller ve içerik takvimi
  hazır; platform zamanlaması `NOT TESTED` kalıyor.
- Bugünkü karar: `NO-GO`. Açılabilecek en erken biçim, yalnızca doğrulanmış Konak
  ve mevcut kategori kapasitesine bağlı, manuel concierge gözetimli kontrollü
  soft launch'tır. Akademi, üretim veri hijyeni, canlı ödeme ve rol bazlı canlı
  uygulama testi kapanmadan genel açılış yapılmaz.
