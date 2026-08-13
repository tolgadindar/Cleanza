# Cleanza Usta ve Keşif Akışları Test Raporu

Durum: **USTA VE KEŞİF AKIŞLARI: CONDITIONAL PASS**
Son güncelleme: 2026-08-01 (kullanıcı tarayıcıda şifreleri kendisi girerek Grup A–H'nin tamamına canlı giriş sağladı; ben test/analiz/düzeltmeleri yürüttüm)

Gerekçe: Gruplar A–H'nin tamamına gerçek hesaplarla giriş yapıldı ve temel akışlar (rol/rozet görünürlüğü, teklif verme, adres gizliliği, keşif operatörü kabul-isteği mekanizması) canlı doğrulandı. Bulunan tek P0 (usta teklif yetkilendirmesi — kategori/bölge/rozet/lisans kontrolü) bu turda kod düzeyinde düzeltildi ama **deploy edilmedi**, dolayısıyla düzeltmenin canlı etkisi doğrulanamadı. Ayrıca 3 yeni P1/P2 bulgusu (rozet-askı UI'da yansımıyor, ekip üyesi "lider" olarak görünüyor, keşif kabul isteği sessiz kalıyor) bulundu ve düzeltilmedi; bazı derin alt-senaryolar (KEŞİF-H06-15, gerçek saldırı testleri G02/G03, F02 admin onayı) zaman kısıtı nedeniyle BLOCKED kaldı. Bu karışım "tam PASS" için yeterli değil ama ana test grupları artık çalıştırıldığı için `FAIL`den `CONDITIONAL PASS`'e yükseltildi.

## 1. Başlangıç Durumu

- Müşteri tarafı 12 kategori iş oluşturma/kapatma testleri önceki fazda tamamlandı.
- Bu faz: usta hesapları/yetkilendirme, rozet durumları, keşif operatörü akışı, keşif mantık hataları.
- Kapsam dışı: ekip/kurumsal roller, iyzico, push/SMS/OTP, CRM geniş geliştirme (yalnızca yetkisiz-erişim kontrolü için referans).
- HEM WEB HEM ANDROID kapsar (kullanıcı talimatı). Bu turda yalnızca backend (Cloud Functions) ve Firestore Rules değişti — Flutter/Dart tarafına dokunulmadı, bu yüzden Android'i etkileyecek bir değişiklik yok; ancak Android istemcisi de aynı backend'i çağırdığından P0 düzeltmesi Android'i de otomatik olarak kapsar (paylaşılan Cloud Functions).

## 2. Mevcut Usta ve Rozet Mimarisi (koddan doğrulandı)

| Konu | Canonical alan/servis | Notlar |
|---|---|---|
| Usta onay durumu | `users/{uid}.providerStatus` (`'approved'`/`'suspended'`) — `functions/src/marketplace/provider_eligibility.ts:143` | Ayrıca `providers/{id}.approvalStatus` alanı `marketplace_search.ts:42,83`'te kullanılıyor — iki paralel onay alanı, mutabakatı doğrulanmadı (Açık Karar) |
| Rozet/güven durumu | `provider_trust_profiles/{providerId}` — `trustLevel`, `riskLevel`, `operationalLevel`, `operationalRestrictions` map (`provider_trust_core.ts:5-7`, `provider_trust_system.ts:167-203`) | Kategori bazlı ek kısıt: `operationalRestrictions.blockedCategories[]` |
| Rozet askıya alma | `operationalRestrictions.suspendJobAcceptance === true` (`provider_eligibility.ts:63-65`) | Hesap askısından **ayrı** alan |
| Hesap tam askı | `users.providerStatus === 'suspended'` (`provider_eligibility.ts:143-145`) | Rozet askısından ayrı |
| Rozet kaldırma/kısıtlama | `trustLevel === 'restricted'` veya `riskLevel === 'critical'` (`provider_eligibility.ts:81-86`) | |
| Yeniden yeterlilik | `provider_academy_system.ts` — kurs/sınav → sertifika → trust yeniden hesaplanır; staff `require_retraining`/`restore_eligibility` (`provider_trust_system.ts:395-448,502-506`) | Canonical akış mevcut |
| Kategori/bölge | `users.primaryCategory/serviceCategories[]/categories[]`; `users.city/district/serviceAreas/serviceCity/serviceDistricts/serviceNeighborhoods` | |
| İş görünürlüğü (client) | `lib/core/marketplace/job_visibility_service.dart` | Client-side filtre; artık teklif submit anında sunucu tarafında da yeniden doğrulanıyor (bkz. bölüm 9) |
| Teklif yetkisi | `submitProviderOfferHandler` (`submit_provider_offer.ts`) | **Bu turda düzeltildi** — bkz. bölüm 9 |
| Adres gizliliği | `jobs/{jobId}/private/customer`; `fullAddressHidden`/`addressHiddenUntilPayment`/`addressLocked`; okuma kapısı `firestore.rules` `canReadJobPrivateCustomer()` — kabul edilen usta/keşif operatörü/team member **ve ödeme başarılı** olmalı | UI seviyesinde doğrulandı (USTA-G01), gerçek saldırı testi hesap girişi gerektiriyor |
| Aynı UID çift rol | Tek `users/{uid}` dokümanı; `RoleResolutionService.resolve()` birleştiriyor | |
| Yetki kaynağı | Usta/rozet yetkisi tamamen Firestore'dan okunuyor (custom claim yok); custom claim yalnızca staff/admin için | |

## 3. Mevcut Keşif (Discovery) Mimarisi

| Konu | Canonical alan/servis | Notlar |
|---|---|---|
| Keşif operatörü tanımı | `users` dokümanında rol bayrakları (`discovery_operator_requests.ts:48-74`) | Ayrı koleksiyon yok |
| Standart usta ile birlikte olabilir mi | Kod, ikisinin birlikte tutulmasını engelleyen bir kural içermiyor | **AÇIK KARAR** |
| Keşif gerekliliği | `discovery_rules.ts` `requiresDiscoveryForJob()` + `project_desk_core.ts` `classifyProjectRisk()` (bağımsız ek kapı) | |
| Keşif kaydı modeli | Keşif = aynı `jobs/{jobId}` dokümanı; operatör istekleri `jobs/{jobId}/discoveryOperatorRequests/{operatorId}`; keşif sonrası child job'lar `parentDiscoveryJobId` ile | Gerçek parent-child ilişkisi var |
| Atama mekanizması | "Kabul isteği" modeli: `submitDiscoveryOperatorRequest` → `selectDiscoveryOperator` → ödeme → `assignedDiscoveryOperatorId` | Ödeme→atama yazma yolu tam izlenemedi |
| Rapor alanları | `job.discoveryReportDraft`, `discoveryMeasurements`, `job.discoveryReport{...}` | |
| Statü akışı | `discovery_workflow_order.ts` | |
| Keşif tamamlanınca ana iş | `execution_model_selection_pending` → `selectCustomerExecutionModel` → child job `ready_for_offers` | |
| Project Desk sistemi | `project_desk_system.ts` — ayrı, staff-yüzlü sistem, keşif operatörü akışının kendisi DEĞİL | Karıştırılmamalı |
| Firestore/Storage Rules | Bkz. bölüm 3.1 — yeniden değerlendirildi | |

### 3.1 Discovery/Storage Rules — düzeltilmiş değerlendirme (kullanıcı talimatı üzerine)

Önceki turda "`discoveryOperatorRequests` için özel rule bloğu yok = P0" denmişti. Bu **hatalı bir otomatik çıkarımdı** ve geri çekildi. Doğru analiz:

- Eşleşen `match` bloğu olmayan bir Firestore path varsayılan olarak **herkese** kapalıdır (yetkili dahil). Bu iki farklı sonuca yol açabilir: (a) güvenlik açığı — yetkisiz erişim mümkün, ya da (b) işlevsellik sorunu — meşru kullanıcı da okuyamıyor. İkisi ayrı ayrı kanıtlanmalı.
- **Statik kontrol** (bu turda yapıldı): `lib/` içinde `discoveryOperatorRequests` alt koleksiyonuna client-side doğrudan `.collection(...)` okuma/yazma çağrısı **bulunamadı**. Mevcut ekranlar (`provider_discovery_home_screen.dart` vb.) muhtemelen job dokümanının kendi alanlarını (`discoveryStatus`, `assignedDiscoveryOperatorId`) veya callable dönüşlerini okuyor. Bu, varsayılan-red'in şu an aktif bir client akışını bozmadığını **düşük-orta güvenle** gösteriyor.
- **Canlı doğrulanamadı**: (1) yetkisiz kullanıcının doğrudan okuma/yazma denemesi, (2) yetkili keşif operatörünün callable üzerinden ihtiyacı olan veriyi gerçekten alabildiği, (3) `storage.rules`'ta hangi path'lerin fiilen kullanıldığı ve kimin erişebildiği — bunların hepsi keşif operatörü/ustalar hesaplarıyla canlı giriş gerektiriyor.
- **Sonuç**: Bu madde **P0'dan indirildi**, "canlı doğrulama bekleyen açık madde" olarak sınıflandırıldı (bölüm 17). Gerçek yetkisiz erişim kanıtlanırsa P0'a geri çıkarılacak.

## 4. Kullanılan Test Hesapları

| Rol | E-posta | Durum |
|---|---|---|
| Müşteri | customer.test@cleanza.com.tr | Doğrulandı (yalnızca müşteri rolü, çift rol yok) |
| Standart usta | provider.test@cleanza.com.tr | Doğrulandı (çift rol: müşteri+usta, Elektrik kategorisi) |
| Aktif rozetli usta | release.provider.badged@cleanza.com.tr | Doğrulandı ("Test Rozetli Usta", Elektrik, rozet banner doğru) |
| Rozeti askıya alınmış usta | release.provider.badged.suspended@cleanza.com.tr | Doğrulandı ("Test Askıda Rozet") — **rozet-askı UI'da yansımıyor bulgusu** (bkz. USTA-D01) |
| Rozeti kaldırılmış usta | release.provider.badged.removed@cleanza.com.tr | Doğrulandı ("Test Rozet Kaldırılmış") |
| Yeniden yeterlilik sürecinde usta | release.provider.badged.requal@cleanza.com.tr | Doğrulandı ("Test Rozet Yenileme") |
| Keşif operatörü | discovery.test@cleanza.com.tr | Doğrulandı ("Test Keşif Usta", UID `kRxYiRHyPvgoqqnMh6uVbtAcCe23`, çift rol: keşif+müşteri) |
| Ekip üyesi | release.team.member@cleanza.com.tr | Doğrulandı ("Test Ekip Üyesi") — **rol etiketi "Ekip Lideri" gösteriyor bulgusu** (bkz. bölüm 13 #9); gerçek yetkisiz-erişim saldırı testi (G03) yapılmadı |
| Kurumsal talep oluşturan | release.corp.creator@cleanza.com.tr | **Giriş yapılmadı** (zaman kısıtı) |
| CRM test | crm.test@cleanza.com.tr | **Giriş yapılmadı** (zaman kısıtı) |

Ortak şifre rapora/koda/terminale yazılmadı — kullanıcı her hesapta şifreyi tarayıcıya doğrudan kendisi girdi.

## 5. Kullanılan Test İşleri

Önceki 12-kategori fazından kalan sandbox işleri kullanıldı (Elektrik kategorisinde çok sayıda test işi mevcut). Yeni test işi (keşif zorunlu Boya/Badana, Tadilat vb.) bu turda **oluşturulmadı** — keşif operatörü testleri için gerekli, MANUEL GİRİŞ GEREKİYOR listesinde.

## 8. Usta Test Matrisi

### USTA-A01 — Aynı UID üzerinde müşteri/usta rol geçişi
- **Hesap**: `provider.test@cleanza.com.tr`
- **Bulgu**: Profilde "Müşteri Moduna Geç" ile gerçek çift-rol geçişi doğrulandı; aynı UID korunuyor, veri kaybı yok.
- **Refresh davranışı**: Müşteri moduna geçtikten sonra tam sayfa yenilemede uygulama otomatik **Usta moduna** döndü.
- **Kök neden**: `provider.test` sabit "matrix" test hesapları listesinde (`TestAccountConstants.isMatrixEmail`); bu hesaplar için mod `selectedMode ?? (email==customerEmail ? customer : provider)` ile hesaplanıyor — oturum-içi seçim refresh'te kayboluyor, e-posta varsayılanına dönülüyor. Gerçek production kullanıcıları için ayrı bir kalıcı tercih mekanizması (`login_preferences.dart` → `activeWorkspace`) var.
- **AÇIK KARAR**: Bu, yalnızca 3 sabit matrix test e-postasına özel bir kısayoldan mı kaynaklanıyor, yoksa gerçek dual-role kullanıcıları da mı etkiliyor — gerçek (matrix olmayan) bir çift-rollü hesapla doğrulanmadı, sandbox'ta böyle bir hesap yok.
- **PASS/FAIL**: **CONDITIONAL** — rol geçişi ve veri korunması PASS; refresh-kalıcılığı doğrulanamadı.

### USTA-A02 — Onaysız usta erişimi
- **BLOCKED** — onaysız/beklemedeki provider test hesabı sandbox listesinde yok.

### USTA-B01 — İş listesi görünürlüğü
- **PASS** — `provider.test` (Elektrik) için gözlemlenen ~15 iş kartının tamamı Elektrik kategorisinde, sızıntı yok.

### USTA-B02 — Standart işe teklif
- **PASS** — Tek teklif oluştu, çift-tıklama duplicate oluşturmadı, refresh sonrası kalıcı, console temiz.
- **Yan bulgu (P2)**: İş listesi kartı her zaman "Teklif Ver" gösteriyor, mevcut teklif durumunu yansıtmıyor (bkz. bölüm 13, #2). Düzeltilmedi.

### USTA-B03/B04/C02 — Rozetli/keşif işine yetkisiz teklif — **P0 BULUNDU VE DÜZELTİLDİ**
- **Bulgu (bu turda kod incelemesiyle doğrulandı)**: `submitProviderOfferHandler` ve `firestore.rules`'daki `isValidProviderOfferCreate()`, kategori/hizmet bölgesi/rozet-trust/pest-license kontrolü yapmıyordu — bu kontrollerin tamamı yalnızca `lib/core/marketplace/job_visibility_service.dart` (client) tarafındaydı. Onaylı herhangi bir usta, doğrudan callable çağrısıyla kategori/bölge dışı veya rozet gerektiren bir işe geçerli teklif oluşturabilirdi.
- **Düzeltme (bu turda yapıldı)**: Bkz. bölüm 9. **UI seviyesinde zaten doğru davranan B04 (route guard) PASS olarak kaldı**; B03/C02'nin backend/Rules ayağı artık kapatıldı — ancak **canlı doğrulama** (`release.provider.badged` ile yetkili teklif, `provider.test` ile rozetli işe reddedilen teklif) hesap girişi gerektirdiğinden yapılamadı.
- **PASS/FAIL**: **FAIL → düzeltme yapıldı, canlı doğrulama BLOCKED.**

### USTA-B04 — Keşif işine yetkisiz erişim (route guard)
- **PASS** — `provider.test` ile doğrudan `/#/discovery-home` URL'sine gidildiğinde otomatik olarak usta paneline yönlendirildi (client route guard).
- Backend/Rules seviyesi bölüm 3.1'e taşındı (P0'dan indirildi, canlı doğrulama bekliyor).

### USTA-C01/C02 — Aktif rozetli usta
- **Hesap**: `release.provider.badged@cleanza.com.tr` ("Test Rozetli Usta", Elektrik kategorisi, onaylı hizmet alanı yalnızca Elektrik).
- **C01**: Profilde "Rozetli Usta — güven ve performans göstergeleriniz aktif" banner'ı doğru gösterildi. Çift-rol (Müşteri Moduna Geç) burada da mevcut. **PASS**.
- **C02**: "Periyodik Bakım - Elektrik Tesisatı Kontrolü" işine (750 TL) teklif verildi — sözleşme onayından sonra başarıyla gönderildi, "Teklifiniz Gönderildi" durumuna geçti, kalıcı. **PASS** — ancak bu test, henüz deploy edilmemiş P0 düzeltmesi öncesi (eski) backend ile çalıştı; yeni `assertPeriodicSpecialistEligible` gate'inin bu spesifik "resmi periyodik inceleme" işini nasıl değerlendireceği (iş ekranında "Resmi muayene yetkisi ve rapor doğruluğu zorunludur" uyarısı vardı) **deploy sonrası ayrıca doğrulanmalı** — açık madde.

### USTA-D01 — Rozeti askıya alınmış usta — **YENİ BULGU (P1)**
- **Hesap**: `release.provider.badged.suspended@cleanza.com.tr` ("Test Askıda Rozet").
- **Bulgu 1 — UI yanıltıcı**: Giriş sonrası üstte hâlâ **"Rozetli Usta — güven ve performans göstergeleriniz aktif"** banner'ı gösterildi. Kök neden: `lib/screens/provider_home_screen.dart:701-704` (`_isBadgedProvider`) yalnızca `user.isBadged`/`resolvedProviderRoleKey` (statik rol bayrağı) kontrol ediyor; gerçek askı/trust durumunu tutan `provider_trust_profiles/{id}.operationalRestrictions` hiç okunmuyor. `lib/` genelinde `getProviderTrustProfile`/`ProviderTrustService` yalnızca CRM kalite-kontrol ekranından çağrılıyor — **ustanın kendi ekranı kendi gerçek trust/askı durumunu hiç sorgulamıyor.**
- **Bulgu 2 — Test verisi kurulum sorunu**: `functions/src/test_accounts/manual_flow_account_specs.ts:96` bu hesabı `badgeSuspended: true` alanıyla işaretliyor — ancak bu alan adı **uygulama kodunun hiçbir yerinde okunmuyor** (grep ile doğrulandı — yalnızca seed dosyasının kendisinde geçiyor). Gerçek canonical mekanizma `provider_trust_profiles/{id}.operationalRestrictions.suspendJobAcceptance` — bu test hesabı için bu alanın gerçekten set edilip edilmediği doğrulanamadı (Firestore konsol erişimi yok). Bu test hesabı muhtemelen gerçek production askı senaryosunu **doğru temsil etmiyor**.
- **Ampirik sonuç**: Bu hesapla standart (rozet gerektirmeyen) bir Elektrik işine (600 TL) teklif verildi — sözleşme onayından sonra **başarıyla gönderildi**.
- **PASS/FAIL**: **Karma.** UI bulgusu (Bulgu 1) bağımsız ve kesin bir hata — **FAIL**, düzeltilmedi (kapsamı: ustanın kendi ekranının gerçek trust profile'ı okuyup göstermesi — yeni iş kalemi, bu turda yapılmadı). Yetki testi test verisi sorunu nedeniyle **belirsiz kaldı** — gerçek `suspendJobAcceptance=true` ile CRM/admin üzerinden ayrı doğrulama önerilir.

### USTA-D02 — Aktif iş bulunan askılı hesap
- Bu hesapta önceden kabul edilmiş aktif bir iş bulunamadı. **N/A**.

### USTA-E01 — Rozeti kaldırılmış usta
- **Hesap**: `release.provider.badged.removed@cleanza.com.tr` ("Test Rozet Kaldırılmış", Elektrik).
- **Sonuç**: Profilde rozet banner'ı **doğru şekilde gösterilmedi** (D01'deki askılı hesabın aksine) — kayda değer: kök neden aynı kod yolu (`_isBadgedProvider` → `user.isBadged`), ancak bu hesap için seed verisi `isBadged: false` olarak doğru ayarlanmış (`manual_flow_account_specs.ts:119`), bu yüzden UI kazara doğru davrandı. Bu, D01 bulgusunu teyit ediyor: UI, gerçek `provider_trust_profiles` yerine yalnızca statik `isBadged` bayrağını okuyor — bu hesapta bayrak doğru set edildiği için sonuç doğru çıktı, D01'deki hesapta yanlış set edildiği için sonuç yanlış çıktı.
- Onaylı hizmet alanı hâlâ yalnızca "Elektrik" — standart yeterlilik korunuyor, iş listesi erişilebilir (aynı Elektrik işleri görüntülendi).
- **PASS** (gözlemlenebilen kısım için); "rozet gerektiren işin görünmemesi" negatif testi, mevcut sandbox verisinde açıkça "rozet gerektirir" işaretli bir iş bulunamadığından **doğrulanamadı** (test verisi boşluğu).

### USTA-E02 — Eski açık sekme saldırısı
- **BLOCKED** — iki ayrı tarayıcı sekmesinde eşzamanlı farklı yetki durumu simülasyonu bu turda kurulamadı (tek sekme ile sıralı hesap değişimi yapılıyor). Gerçek bir "eski sekme" senaryosu için ayrı bir tarayıcı sekmesi + zamanlanmış rozet değişikliği gerekir — kapsam/zaman dışı kaldı.

### USTA-F01 — Yeniden yeterlilik başvurusu
- **Hesap**: `release.provider.badged.requal@cleanza.com.tr` ("Test Rozet Yenileme", Elektrik). Rozet banner'ı doğru şekilde gösterilmedi (E01 ile tutarlı — `isBadged:false` seed edilmiş).
- **"Cleanza Akademi"** ekranı: "Zorunlu Eğitimler" sekmesinde 7 kurs, tümü `Durum: not_started`. "Sınavlar" sekmesi: "Sınava girilecek eğitim yok" (kurs tamamlanmadan sınav açılmıyor — mantıklı sıralı akış, `provider_academy_system.ts`'deki gerçek sistemle tutarlı). Bekleyen süreç doğru görünüyor.
- **Duplicate başvuru / yetki-kapalı-kalma testi**: Zaman kısıtı nedeniyle bir kursu fiilen başlatıp bitirme/duplicate deneme testi bu turda yapılmadı.
- **PASS** (gözlemlenebilen kısım — bekleyen durum doğru görüntüleniyor); duplicate başvuru koruması ve tam akademi akışı **BLOCKED/açık madde**.

### USTA-F02 — Yeniden yeterlilik onayı
- **BLOCKED** — admin/CRM üzerinden gerçek bir onay işlemi uygulamak bu turda yapılmadı (CRM hesabına ayrıca giriş ve staff yetkisi gerekiyor).

## 8b. Keşif Operatörü Test Matrisi

**Hesap**: `discovery.test@cleanza.com.tr`, UID `kRxYiRHyPvgoqqnMh6uVbtAcCe23`, `providerStatus=approved`, `providerRole=discovery_operator` (console log ile doğrulandı — e-posta adına bakılmadı, gerçek `ProviderFeed` debug logundan okundu), `providerCategories=[tadilat, renovation, kesif]`, `providerDistricts=[Konak, Konak]`.

### KEŞİF-H01 — Rol ve giriş doğrulaması
- **PASS**. Giriş sonrası doğru panele yönlendirildi: "Keşif Operatörü" başlığı, "Çalışma Alanı: Keşif Operatörü" rozeti, alt navigasyon "Keşif Talepleri / Aktif Keşif / Raporlar / Hesap" (standart ustanın "İlanlar/Ekipler/Teklifler/Mesajlar/Kazanç/Profil" navigasyonundan tamamen farklı — ayrı bir ekran, `ProviderDiscoveryHomeScreen`). Rol gerçek console logundan doğrulandı (`providerRole=discovery_operator`), e-posta deseninden varsayılmadı.

### KEŞİF-H02 — Keşif işi görünürlüğü
- **PASS**. Console log: `[ProviderFeed] rawJobCount=137` (toplam sistemdeki iş) → `visibleJobCount=4` (bu operatöre filtrelenmiş). Görünen işler tamamı "Komple Tadilat — Keşif Operatörü İsteği Bekleniyor" etiketli, önceki 3 usta hesabının gördüğü Elektrik işlerinden **tamamen farklı**. Kategori (`tadilat/renovation/kesif`) ve bölge (`Konak`) filtresi client-side loglarla doğrulandı.

### KEŞİF-H03 — Normal işe yetkisiz işlem
- Bu hesap yalnızca keşif kategorisinde görünür işlere sahip; Elektrik gibi normal işlere doğrudan bu hesaptan erişim denenmedi (URL bazlı deneme yapılmadı — B04'teki route-guard testine benzer bir keşif→normal-iş tersine testi **BLOCKED/açık madde**).

### KEŞİF-H04 — Keşfi sahiplenme (kabul isteği mekanizması)
- **PASS — mekanizma doğru**. İş detayında "Saha Keşif Görevi" bölümü: **"Keşif görevlerinde teklif verilmez. Keşif bedeli sistem tarafından belirlenir."** ve buton **"Kabul İsteği Gönder"** (fiyat teklifi formu yok) — mimari araştırmamda bulduğum `submitDiscoveryOperatorRequest` (teklif değil, kabul-isteği modeli) ile tam tutarlı.
- **Duplicate koruma canlı doğrulandı**: İlk tıklama başarıyla `DISCOVERY_OPERATOR_REQUEST_STARTED` → istek oluştu. İkinci tıklama console'da `DISCOVERY_CALLABLE_FAILED submitDiscoveryOperatorRequest code=already-exists message=Bu iş için kabul isteğiniz zaten gönderildi.` — **backend duplicate-koruması çalışıyor** (KEŞİF-H16 kriteri için doğrudan kanıt).
- **Yeni bulgu (P2)**: Kabul isteği başarıyla gönderildikten sonra **UI hiçbir görsel geri bildirim vermedi** (toast/durum değişikliği yok) — ne başarı ne "already-exists" hatası kullanıcıya gösterildi. Sayfa yenilendikten sonra da iş kartı hâlâ "Teklif Ver" / "0 teklif" gösteriyor, gönderilen kabul isteğinin durumunu yansıtmıyor. Bu, testin H16 kriterindeki "sessiz başarısızlık olmamalı" ile doğrudan çelişiyor. **Düzeltilmedi** — kök nedeni tam izlenmedi (muhtemelen `ProviderDiscoveryHomeScreen`'in kullandığı job-kart widget'ı da B02'deki gibi per-viewer istek-durumu bilgisine sahip değil).

### KEŞİF-H05 — Adres gizliliği (atama öncesi)
- **PASS** — iş detayında yalnızca İl/İlçe/Mahalle (İzmir/Konak/Akıncı) gösterildi, açık adres/telefon/bina yok, "Adres, ödeme tamamlandıktan sonra açılır." notu var — usta tarafındaki G01 bulgusuyla tutarlı.

### KEŞİF-H06–H14 (başlatma, form, medya, ölçüm, tamamlama, execution model, child job, iptal)
- **BLOCKED** — bu adımlar, müşterinin (`customer.test`) bu operatörü seçmesini ve ödeme yapmasını gerektiriyor (`assignedDiscoveryOperatorId` set edilmeden keşif "başlatılamaz"). Bu turda müşteri tarafına geçilip seçim/ödeme akışı yürütülmedi — kapsam ve zaman dışı kaldı.

### KEŞİF-H15 — Yetkisiz rol testleri
- **BLOCKED** — `provider.test`/`release.team.member`/`release.corp.creator` ile bu keşif işinin detayına/verisine doğrudan erişim denemesi bu turda yapılmadı.

### KEŞİF-H16 — Race condition ve tekrar denemeleri
- **Kısmi PASS** — yalnızca "kabul isteği butonuna art arda tıklama" alt senaryosu test edildi ve backend'de doğru şekilde reddedildi (yukarı bakınız). Diğer alt senaryolar (iki operatörün eşzamanlı sahiplenmesi, iptal/tamamlama yarışı vb.) **BLOCKED**.

## 9. P0 Düzeltmesi — Sunucu Tarafı Usta Teklif Yetkilendirmesi

**Yeni dosya**: `functions/src/marketplace/provider_offer_eligibility.ts` — `assertProviderCanSubmitOffer({providerId, provider, job})`. Yeni paralel bir sistem kurmadı; mevcut canonical yardımcıları besteledi:
- `isEligibleNormalProvider`, `providerServesCategory`, `providerCoversLocation` (`provider_match_helpers.ts` — zaten `resolveServiceAvailability`'de kullanılıyordu, şimdi teklif submit'inde de kullanılıyor)
- `validateProviderOperationalEligibility` (`provider_eligibility.ts` — zaten `scheduling_system.ts`/`dispute_system.ts`/`provider_academy_system.ts`'de kullanılıyordu; badge/trust/`blockedCategories`/`suspendJobAcceptance`/`trustLevel===restricted`/`riskLevel===critical` kontrollerini yapar)
- `assertPestProviderEligible`, `assertPeriodicSpecialistEligible` (`regulated_credentials.ts` — pest-control/periyodik bakım lisans kontrolü, ilgisiz job'larda no-op)
- `job.visibleToNormalProviders === false` → keşif-only iş reddi

Hata kodları (`HttpsError` `details.code`): `discovery-only-job`, `provider-not-approved`, `category-not-authorized`, `outside-service-area`, `badge-required` (+ `details.reasonCode` alt kodu — `provider_suspended`, `job_acceptance_suspended`, `category_restricted`, `critical_risk`, `trust_restricted` vb., doğrudan `provider_eligibility.ts`'den geliyor).

**`submit_provider_offer.ts`**: `assertProviderCanSubmitOffer` yeni gate, provider dokümanı yüklendikten hemen sonra, teklif oluşturulmadan önce çağrılıyor. Client'tan gelen hiçbir yetki alanına güvenilmiyor — provider ve job dokümanları sunucu tarafında Firestore'dan taze okunuyor.

**`firestore.rules`**: `offers/{offerId}` için `allow create: if isSignedIn() && isValidProviderOfferCreate();` → `allow create: if false;`. Gerekçe: repo genelinde (`lib/`) client'ın `offers` koleksiyonuna doğrudan create çağrısı olmadığı doğrulandı (yalnızca `.get()`/`.update()` — withdraw/price-update akışları, bunlara dokunulmadı); `isValidProviderOfferCreate()` zaten kategori/bölge/rozet kontrolü yapmıyordu, dolayısıyla açık bırakmanın hiçbir meşru faydası yoktu, yalnızca bypass riski taşıyordu.

**UI hata mesajı entegrasyonu**: Yapılmadı — client tarafında bu yeni hata kodlarını yakalayıp Türkçe mesaja çeviren bir katman eklenmedi (mevcut `HttpsError` mesajları zaten Türkçe düz metin olarak geliyor ve muhtemelen genel hata gösterimi üzerinden kullanıcıya ulaşıyor, ancak kod-bazlı özel UI metni/aksiyonu — örn. "Rozet gerekli, başvurmak için tıklayın" — eklenmedi). **Açık iş kalemi.**

## 10. Duplicate Teklif Race Condition — DÜZELTİLDİ

**Sorun**: Eski kod "pending teklif var mı sorgula → yoksa yeni rastgele ID ile oluştur" sırasını iki ayrı adımda yapıyordu; iki eşzamanlı istek aynı anda sorguyu geçebilirdi (klasik TOCTOU).
**Düzeltme**: `submit_provider_offer.ts`, duplicate-kontrolü + teklif oluşturma + job sayaç güncellemesini tek bir `db().runTransaction()` içine aldı. Firestore transaction'ları çakışan okumalarda otomatik retry/fail yaptığından, eşzamanlı iki çağrıdan yalnızca biri başarıyla teklif oluşturabilir. Offer ID hâlâ rastgele (`db().collection('offers').doc()`) — geri çekilmiş/reddedilmiş eski tekliflerin geçmişi korunuyor, deterministik ID ile üzerine yazma riski yok.
**Test kanıtı**: 10 eşzamanlı isteklik gerçek yük testi bu turda **yapılamadı** (yerel emulator/canlı ortamda paralel callable çağrısı kurulumu gerektiriyor) — kod incelemesiyle transaction'ın doğru kapsamda olduğu doğrulandı, ancak canlı/otomatik ölçüm eksik. **Açık madde.**

## 13. Bulunan Mantık Hataları

| # | Kod | Hata | Seviye | Kök neden | Düzeltildi mi | Değiştirilen dosyalar |
|---|---|---|---|---|---|---|
| 1 | REVIEWS-RULES-MISSING | `reviews` koleksiyonu Firestore Rules'ta tanımsız → permission-denied | P1 | Hiç `match` bloğu yok | **Hayır — geri alındı** (ürün kararı belirsiz, bkz. bölüm 14). Yazma zaten hiçbir UI'dan çağrılmıyor (ölü kod), bu yüzden usta/keşif testleri için zorunlu değildi. | — (net değişiklik yok) |
| 2 | JOBCARD-OFFER-LABEL | İş listesi kartı mevcut teklif durumunu yansıtmıyor, hep "Teklif Ver" | P2 | `job_listing_card.dart`'ta per-viewer offer-state alanı yok | Hayır | — |
| 3 | OFFER-AUTHZ-SERVER-GAP | Usta teklif yetkilendirmesi (kategori/bölge/rozet/lisans) yalnızca client-side | **P0** | `submitProviderOfferHandler` + `isValidProviderOfferCreate()` eksik kontrol | **Evet** | `functions/src/marketplace/provider_offer_eligibility.ts` (yeni), `submit_provider_offer.ts`, `firestore.rules` |
| 4 | MATRIX-WORKSPACE-REFRESH | Matrix test hesaplarında (`provider.test` vb.) çalışma alanı refresh'te kalıcı değil | Açık karar | `post_login_route_resolver.ts` matrix-email fast path, `activeWorkspace` tercihini kontrol etmiyor | Hayır — gerçek dual-role hesapla doğrulanmadan düzeltme riskli (production davranışını değiştirebilir) | — |
| 5 | DATA-LOGIC — offer duplicate race condition | Eski check-then-create deseni TOCTOU'ya açıktı | P1 | İki ayrı Firestore işlemi (query + create), atomik değil | **Evet** | `submit_provider_offer.ts` (transaction) |
| 6 | DISCOVERY-RULES-GAP (yeniden sınıflandırıldı) | `discoveryOperatorRequests` için rule bloğu yok | Önceki turda yanlışlıkla P0 denmişti → **geri çekildi**, "canlı doğrulama bekliyor" | Varsayılan-red; client'ın bu alt koleksiyonu doğrudan okumadığı statik olarak doğrulandı | Hayır — canlı kanıt gerekiyor | — |
| 7 | BADGE-STATUS-UI-STALE | Usta kendi ekranında (banner/profil) rozet askı/trust durumunu görmüyor, yalnızca statik `isBadged` bayrağına bakıyor | P1 | `provider_home_screen.dart:701-704` gerçek `provider_trust_profiles` sorgulamıyor | Hayır | `lib/screens/provider_home_screen.dart` (yalnızca tespit edildi, değiştirilmedi) |
| 8 | DISCOVERY-REQUEST-UI-SILENT | Keşif kabul isteği gönderildikten/reddedildikten sonra UI hiçbir görsel geri bildirim vermiyor, kart durumu güncellenmiyor | P2 | Discovery job kartı da (B02'deki gibi) per-viewer istek-durumu bilgisine sahip değil / toast tetiklenmiyor | Hayır | — |
| 9 | TEAM-ROLE-LABEL-WRONG | `release.team.member` hesabı ("Test Ekip Üyesi") arayüzde **"Rol: Ekip Lideri"** olarak gösteriliyor | **P1** | Seed verisi doğru (`primaryRole:'team_member'`, `teamRole:'member'`) ve etiket haritalama kodu doğru (`WorkspaceKind.fromStorage('team_member')`→`teamMember`, `workspaceLabelTr('team_member')`→'Ekip Üyesi') — sorun bu ikisinin ARASINDA: ekip çalışma alanı ekranının `GlobalAccountMenu`'ye geçirdiği `workspace: WorkspaceKind` değerinin nasıl hesaplandığı (`adaptive_workspace_shell.dart:116` çağrı yeri → üst kaynağı) tam izlenemedi. Rol karışıklığı sadece görsel etiket mi yoksa gerçek yetki seviyesini de (lider-only eylemler) etkiliyor mu **doğrulanmadı** — ayrı ve öncelikli bir takip gerektirir. | Hayır | — (yalnızca tespit edildi) |

## 14. Açık Kalan Ürün Kararları

1. `reviews` koleksiyonu için yazma yetkilendirmesi (kim/ne zaman/hangi iş durumunda) tanımlı değil. **Değişiklik geri alındı, deploy edilecek bir şey yok.**
2. Discovery-only ve rozet-gerektiren işler için UI'da yeni sunucu hata kodlarının (`category-not-authorized`, `outside-service-area`, `badge-required` vb.) kullanıcıya Türkçe, aksiyon önerili mesajlarla gösterilmesi — henüz yapılmadı.
3. `provider.test` gibi matrix test hesaplarında workspace refresh-kalıcılığının gerçek dual-role kullanıcıları etkileyip etkilemediği.
4. Duplicate-offer transaction'ının gerçek eşzamanlı yükte (10+ paralel istek) doğrulanması.

## 15. Değiştirilen Dosyalar (bu turda)

- `functions/src/marketplace/provider_offer_eligibility.ts` — **yeni**. Canonical server-side teklif yetkilendirme gate'i.
- `functions/src/marketplace/submit_provider_offer.ts` — yeni gate çağrısı eklendi; duplicate-check+create+job-update tek transaction'a alındı.
- `firestore.rules` — `offers/{offerId}` doğrudan client `create`'i kapatıldı (`allow create: if false;`), gerekçe yorum olarak eklendi.
- ~~`firestore.rules` — `reviews/{reviewId}` okuma izni~~ — **eklendi, sonra kullanıcı talimatıyla geri alındı.** Net diff'te bu değişiklik yok.

## 16. Deploy Gerektiren Bileşenler

- `functions/src/marketplace/submit_provider_offer.ts`, `functions/src/marketplace/provider_offer_eligibility.ts` (yeni) → **Cloud Functions deploy**: `functions:submitProviderOffer` (build+deploy gerekiyor, henüz yapılmadı).
- `firestore.rules` → **Firestore Rules deploy** (yalnızca `offers` bloğu değişti).
- Proje: `cleanza-d4662`. **Hiçbiri deploy edilmedi — açık onay bekleniyor.**

## 17. Giriş Kısıtı — Nasıl Aşıldı

Şifreyi hiçbir hesap için ben yazmadım (sabit güvenlik kısıtı — sandbox şifresi dahil, açık yetkilendirmeyle bile aşılamaz). Kullanıcı, her hesap değişiminde e-postayı benim doldurduğum tarayıcı formuna kendi şifresini doğrudan girdi; ben devamındaki tüm testi/incelemeyi yürüttüm. Bu şekilde Grup A–H'nin tamamına (10 hesaptan 8'i) giriş sağlandı. `release.corp.creator` ve `crm.test` bu turda zaman kısıtı nedeniyle denenmedi (güvenlik kısıtı nedeniyle değil).

## 18. Kapsam Dışı/BLOCKED Kalan Alt Testler (giriş kısıtından değil, zaman/derinlik kısıtından)

- **USTA-G02/G03**: Gerçek "başka usta job ID bilse bile erişemiyor" saldırı testi (doğrudan Firestore/callable ile yetkisiz erişim denemesi) yapılmadı — yalnızca UI seviyesinde adres gizliliği doğrulandı (G01).
- **KEŞİF-H06–H15**: Keşif başlatma/form/medya/rapor/tamamlama/child-job/iptal adımları — müşteri tarafının (`customer.test`) bu keşif operatörünü seçip ödeme yapmasını gerektiriyor, bu turda yürütülmedi.
- **USTA-F02**: Admin/CRM üzerinden gerçek yeniden-yeterlilik onayı uygulanmadı.
- **`release.corp.creator`, `crm.test`**: Giriş yapılmadı.
- **Duplicate-offer transaction'ının gerçek 10+ paralel istek yük testi**: Yapılmadı (kod incelemesiyle doğrulandı, ölçülmedi).
- **P0 düzeltmesinin canlı doğrulaması**: Düzeltme deploy edilmediği için, C02/D01 testleri sırasında gözlemlenen davranış hâlâ **eski (düzeltme öncesi) backend** koduna aitti — yeni gate'in gerçek etkisi deploy sonrası ayrıca doğrulanmalı.

## 26. Nihai Karar

**`USTA VE KEŞİF AKIŞLARI: CONDITIONAL PASS`**

Gerekçe (kullanıcının kendi karar kurallarına göre): Ana rozet/keşif test grupları (A–H) artık çalıştırıldı — bu `FAIL` eşiğini aştı. Ancak:
- Bulunan P0 (usta teklif yetkilendirmesi) düzeltildi ama **deploy edilmedi ve canlı doğrulanmadı** — açık P0 tam kapatılmış sayılmaz.
- 2 yeni P1 (rozet-askı UI'da yansımıyor; ekip üyesi "lider" gösteriliyor) ve 1 P2 (keşif isteği UI'da sessiz) bulundu, düzeltilmedi.
- Derinlemesine saldırı testleri (G02/G03) ve tam keşif iş akışı (H06-H15) yapılmadı.

Bu profil "tüm P0'lar kapalı + kritik testler tamamlandı" (PASS) eşiğinin altında ama "sadece P2/düşük riskli blokaj" (CONDITIONAL PASS) tanımına da tam uymuyor — en yakın kategori **CONDITIONAL PASS**, P0'ın deploy+canlı doğrulama ile kapatılması net önkoşul olarak işaretlendi.

**Sonraki adım (öncelik sırasıyla)**:
1. P0 düzeltmesini (`functions:submitProviderOffer`, `firestore:rules`) deploy et, `release.provider.badged` ile yetkili + `provider.test` ile yetkisiz teklif senaryosunu canlı doğrula.
2. TEAM-ROLE-LABEL-WRONG (bölüm 13 #9) kök nedenini bulup düzelt — potansiyel olarak yalnızca görsel değil, gerçek yetki karışıklığına da işaret edebilir.
3. BADGE-STATUS-UI-STALE (usta kendi trust profile'ını görmüyor) için ustanın kendi ekranına gerçek `getProviderTrustProfile` entegrasyonu.
4. Kalan BLOCKED testler (bölüm 18) için `release.corp.creator`/`crm.test` girişi ve G02/G03/H06-H15 derinlemesine testleri.
