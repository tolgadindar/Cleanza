# CLEANZA CORE SPEC

**Cleanza sistem anayasası** — roller, izinler, iş görünürlüğü, teklif uygunluğu, keşif, kilit mekanizması, durum akışı ve kabul testleri.

> Bu belge tek doğruluk kaynağıdır (Single Source of Truth).  
> Uygulama kodu bu spec ile çelişmemelidir. Çelişki varsa önce bu belge güncellenir, sonra kod.

**İlgili kod referansları**

| Konu | Dosya |
|------|--------|
| Rol çözümleme | `lib/core/roles/role_resolution_service.dart` |
| İş görünürlüğü / eşleşme | `lib/core/marketplace/job_visibility_service.dart` |
| Teklif uygunluğu / yazma | `lib/core/marketplace/provider_offer_eligibility.dart`, `lib/services/firestore_service.dart` (`submitOffer`) |
| Keşif zorunluluğu | `lib/core/marketplace/discovery_requirement_service.dart` |
| Durum normalizasyonu | `lib/core/marketplace/job_status_mapper.dart` |
| Admin CRM | `lib/screens/crm/crm_dashboard_screen.dart` |
| Usta açık işler | `lib/screens/provider_home_screen.dart` |
| Müşteri iş detayı | `lib/screens/job_detail_screen.dart` |

**Teklif koleksiyonu:** `offers/{offerId}` (üst seviye; iş alt koleksiyonu değil).

---

## 1. Roller

### 1.1 `customer` (Müşteri)

Marketplace işini açan, teklifleri değerlendiren, ödeme ve OTP onayı yapan son kullanıcı.

### 1.2 `provider_normal` (Normal Usta)

Onaylı kategori + seçili ilçe(ler) içindeki **normal** (keşif gerektirmeyen) açık işleri görür ve teklif verebilir.

### 1.3 `provider_discovery` (Keşif Ustası)

**Keşif gerektiren** işleri şehir genelinde görür; normal işlere teklif veremez (keşif tamamlanana kadar).

### 1.4 `provider_badged_emergency` (Rozetli — Acil Usta)

Onaylı rozet + acil müdahale yetkisi. Acil işlerde öncelik; planlı işlerde normal usta kuralları geçerli (kategori + ilçe).

### 1.5 `admin`

Tam operasyon yetkisi: tüm kullanıcılar, işler, teklifler, ödemeler, usta başvuruları, KPI/CRM.

Firestore: `staff/{uid}` (`role` ∈ `owner`, `admin`, `super_admin`) veya geçiş döneminde `admins/{uid}` (`role` ∈ `admin`, `owner`, `isActive == true`).

### 1.6 `call_center_agent` (Çağrı Merkezi Ajanı)

Kısıtlı personel rolü. Yalnızca atanmış / izin verilen veriyi görür ve işler. Tam admin değildir.

Firestore: `staff/{uid}` (`role` = `agent` veya `call_center_agent`).

---

## 2. İzinler (özet matris)

### 2.1 Müşteri (`customer`)

| Alan | İzin |
|------|------|
| **Görebilir** | Kendi işleri, kendi işine gelen teklifler, kendi mesajları, kendi ödeme durumu |
| **Oluşturabilir** | İş talebi, mesaj, ödeme başlatma, OTP onayı |
| **Güncelleyebilir** | Kendi işinde: teklif kabul, iptal (politikaya uygun), telefon yayınlama, ödeme sonrası alanlar |
| **Yapamaz** | Başkasının işini görme, teklif verme, usta onayı, admin CRM |

### 2.2 Normal Usta (`provider_normal`)

| Alan | İzin |
|------|------|
| **Görebilir** | Eşleşen açık işler (7 gün penceresi), kendi teklifleri, atandığı aktif iş, kendi kazanç/çekim |
| **Oluşturabilir** | Teklif (`offers/{offerId}`), mesaj, iş akışı güncellemeleri (yolda, başladı, tamamlandı) |
| **Güncelleyebilir** | Kendi bekleyen teklif fiyatı/notu, kendi profil alanları (kısıtlı) |
| **Yapamaz** | Keşif-only işler, eşleşmeyen kategori/ilçe, kilitliyken yeni iş/teklif, kendi açtığı işe teklif |

### 2.3 Keşif Ustası (`provider_discovery`)

| Alan | İzin |
|------|------|
| **Görebilir** | Keşif gerektiren açık işler (şehir geneli), kendi keşif/teklif akışı |
| **Oluşturabilir** | Keşif işlerine teklif, keşif raporu (akış tanımlıysa) |
| **Güncelleyebilir** | Kendi teklifleri, keşif durumu |
| **Yapamaz** | Normal (keşif gerektirmeyen) işleri görme/teklif, kilitliyken yeni iş |

### 2.4 Rozetli Acil Usta (`provider_badged_emergency`)

| Alan | İzin |
|------|------|
| **Görebilir** | Normal usta kuralları + acil işler (öncelikli) |
| **Oluşturabilir** | Acil ve planlı eşleşen işlere teklif |
| **Güncelleyebilir** | Normal usta ile aynı |
| **Yapamaz** | Acil yetkisi olmadan acil işe teklif, kilitliyken yeni iş |

### 2.5 Admin (`admin`)

| Alan | İzin |
|------|------|
| **Görebilir** | Tüm kullanıcılar, işler, teklifler, ustalar, başvurular, ödemeler, durumlar, KPI |
| **Oluşturabilir** | Personel görevleri, test araçları, admin notları (tanımlı alanlar) |
| **Güncelleyebilir** | Usta onay/red/askı, rol atama, iş iptal/kapatma, şikâyet inceleme |
| **Yapamaz** | Global Firestore kuralını gevşetme, müşteri adına ödeme formülünü değiştirme, SMTP/AI/iyzico formülüne müdahale (operasyon politikası) |

### 2.6 Çağrı Merkezi Ajanı (`call_center_agent`)

| Alan | İzin |
|------|------|
| **Görebilir** | `staff.permissions` anahtarlarına göre (Bölüm 9) |
| **Oluşturabilir** | İzinli ise: görev, şikâyet kaydı, not |
| **Güncelleyebilir** | İzinli ise: iş detay alanları, kapatma |
| **Yapamaz** | İzinsiz tüm iş listesi, izinsiz ödeme detayı, izinsiz usta onayı |

---

## 3. İş görünürlük kuralları

Merkezi motor: `JobVisibilityService`.

### 3.1 Ortak ön koşullar (tüm ustalar)

- `providerStatus == approved` ve `isProviderApproved == true`
- `documentsApproved == true`
- `interviewApproved == true` (veya `interviewCompleted` çözümlenmiş onay)
- `canReceiveJobs` / `canSubmitOffers` açık
- İş son 7 gün içinde oluşturulmuş (`listingWindowDays`)
- Terminal durumda değil (`completed`, `cancelled`, `expired`)
- Müşteri kendi işini görmez (usta olarak)
- `isLockedByActiveJob == true` ise yalnızca `activeJobId` işi görülür; diğerleri **görünmez**

### 3.2 Normal usta

- Yalnızca **onaylı kategori/hizmet** ile eşleşen işler
- Yalnızca **seçili ilçe(ler)** (`serviceDistricts` / `serviceAreas`) içindeki işler
- `visibleToNormalProviders != false`
- Keşif gerektiren işler **görünmez** (`discovery_only`)
- Planlı işler için `canReceiveScheduledJobs` gerekir (rozetli/acil hariç)

### 3.3 Keşif ustası

- Yalnızca keşif gerektiren ve keşif raporu tamamlanmamış işler
- `visibleToDiscoveryProviders == true`
- **Şehir geneli** (`serviceCity` = iş `city`); ilçe kısıtı keşif işlerinde uygulanmaz
- Normal işleri görmez

### 3.4 Rozetli / acil usta

- Acil işlerde öncelik ve `canHandleEmergency` / `canReceiveEmergencyJobs`
- Planlı işlerde normal usta kuralları

### 3.5 Kilitli usta

`isLockedByActiveJob == true` olduğunda:

- Yeni açık iş listesi **boş** (aktif iş hariç)
- Yeni teklif **verilemez**
- Yalnızca aktif iş iş akışı ekranları

### 3.6 Admin

- Tüm işler (canlı CRM stream; provider filtreleri uygulanmaz)
- Tam adres ve özel müşteri alanları (`isStaffViewer`)

### 3.7 Çağrı merkezi ajanı

- `canViewJobs == true` ise atanmış / izinli işler
- Tam liste yok; admin kadar geniş erişim yok

---

## 4. Teklif uygunluğu (Offer Eligibility)

Merkezi kontroller: `JobVisibilityService.canProviderOffer`, `ProviderOfferEligibility.evaluate`, `FirestoreService.submitOffer`.

Teklif verebilmek için **tümü** gerekli:

| # | Kural |
|---|--------|
| 1 | Onaylı usta (`providerStatus == approved`) |
| 2 | `documentsApproved == true` |
| 3 | `interviewApproved == true` |
| 4 | Kategori / hizmet eşleşmesi |
| 5 | Konum eşleşmesi (keşif işlerinde şehir; normalde ilçe) |
| 6 | Kendi işi değil (`job.customerId != provider.uid`) |
| 7 | `isLockedByActiveJob != true` (veya kilitli iş bu iş) |
| 8 | Keşif işi → yalnızca keşif ustası / keşif yetkisi |
| 9 | İş `isOpenForOffers` veya keşif aşamasında uygun |
| 10 | Aynı iş için bekleyen teklif yok (`offers`, `status == pending`) |
| 11 | Acil iş → acil yetkili usta |

**Kaynak:** `offers/{offerId}` — `jobId`, `providerId`, `providerAmount`, `customerTotal`, `pricing` / `pricingSnapshot`, `status`, `createdAt`, `updatedAt`.

---

## 5. Keşif kuralları

Merkezi değerlendirme: `DiscoveryRequirementService`, `CategoryMarketplaceRules`.

Keşif **gerekir** when any:

| Tetikleyici | Örnek |
|-------------|--------|
| Kategori | Tadilat, komple tadilat, boya badana (yenileme), elektrik/su tesisatı yenileme |
| Hizmet | `banyo_tadilati`, `mutfak_tadilati`, `tam_tadilat`, `komple_tadilat` |
| Karma iş | Birden fazla usta branşı (`needs_electrical` + `needs_plumbing` + …) |
| Yıkım / kırım | `demolition`, `breaking` cevapları |
| Müşteri seçimi | `yerinde_kesif` / `on_site_discovery == true` |
| Büyük alan | `areaSqm >= 80` |
| Ölçüm | `urgencyType == measurement_required` |
| Belirsizlik | Admin/kategori metadata `requiresDiscovery == true` |
| İş tipi | `jobType == kesif`, `physicalDiscoveryRequested == true` |

Keşif işinde:

- `status` → `discovery_required` (veya eşdeğeri)
- `offerStatus` → `locked_until_discovery` (normal ustalara kapalı)
- `visibleToDiscoveryProviders == true`
- `visibleToNormalProviders == false` (veya keşif tamamlanana kadar)

---

## 6. İş akışı kilidi (Workflow Locking)

Müşteri teklifi kabul ettiğinde (`acceptOffer`):

```
providers/{uid}.activeJobId = jobId
providers/{uid}.isLockedByActiveJob = true
users/{uid} — aynı alanlar senkron
```

Kilitliyken:

- Yeni iş görünürlüğü kapalı
- Yeni teklif kapalı
- Yalnızca aktif iş akışı

Kilit **yalnızca** geçerli tamamlanma akışında kalkar:

- OTP onayı / iş `completed` / geçerli iptal (`confirmJobOtp`, staff iptali vb.)
- `activeJobId` silinir, `isLockedByActiveJob = false`

---

## 7. İş durum akışı (Work Status Flow)

### 7.1 Kanonik durumlar

| Durum | Türkçe | Açıklama |
|-------|--------|----------|
| `open` | Açık | İş yayında, teklif bekleniyor |
| `offer_pending` | Teklif bekleniyor | Teklif(ler) geldi, müşteri karar vermedi |
| `offer_accepted` | Teklif kabul | Müşteri ustayı seçti |
| `payment_pending` | Ödeme bekliyor | Kabul sonrası ödeme alınmadı |
| `payment_received` | Ödeme alındı | Ödeme tamam; usta yola çıkabilir |
| `provider_on_the_way` | Usta yolda | Konum / durum güncellendi |
| `provider_arrived` | Usta geldi | Sahada varış |
| `before_media_required` | Önce medya | İş öncesi foto/video zorunlu |
| `in_progress` | Devam ediyor | İş yapılıyor |
| `after_media_required` | Sonra medya | İş sonrası foto/video zorunlu |
| `otp_pending` | OTP bekliyor | Müşteri onayı bekleniyor |
| `completed` | Tamamlandı | İş kapandı |
| `closed` | Kapatıldı | Operasyonel kapanış (admin/sistem) |
| `disputed` | İtirazlı | Uyuşmazlık incelemesi |
| `cancelled` | İptal | Geçerli iptal akışı |

### 7.2 Firestore `status` eşlemesi (`JobStatusMapper`)

| Spec | Firestore / normalize |
|------|------------------------|
| `open` | `open`, `pending`, `waiting_offers` |
| `offer_pending` | `offer_received`, `offer_submitted`, `pending_offers` |
| `offer_accepted` | `offer_accepted`, `active` |
| `payment_pending` | `payment_pending` (+ ödeme alınmadı) |
| `payment_received` | `offer_accepted` + `paymentStatus == odeme_alindi` |
| `provider_on_the_way` | `provider_on_the_way` |
| `in_progress` | `work_started`, `inProgress` |
| `otp_pending` | `otp_pending`, `work_completed_waiting_otp` |
| `completed` | `completed`, `otp_confirmed` |
| `disputed` | `disputed`, `dispute` |
| `cancelled` | `cancelled` |
| Keşif | `discovery_required`, `kesif_bekliyor` |

`provider_arrived`, `before_media_required`, `after_media_required`, `closed` — iş kuralları ve medya politikası ile genişletilir; mapper güncellenene kadar komşu durumlara map edilebilir.

### 7.3 Tipik mutlu yol

```
open → offer_pending → offer_accepted → payment_pending → payment_received
  → provider_on_the_way → provider_arrived → before_media_required
  → in_progress → after_media_required → otp_pending → completed → closed
```

---

## 8. Admin izinleri

Admin / owner / super_admin:

- Tüm `users`, `jobs`, `offers`, `providers` okuma
- Usta başvurusu onay / red / askı
- Rol ve personel atama (`staff/{uid}`)
- Görev kuyruğu ve KPI (CRM dashboard — canlı stream)
- İş override / kapatma / iptal
- İtiraz inceleme
- Ödeme durumu görüntüleme (finansal formül değiştirme **yasak**)

CRM erişim: `staff.canAccessCrm == true` veya `role` ∈ `admin`, `owner`, `super_admin`.

---

## 9. Çağrı merkezi ajanı izin anahtarları

`staff.permissions` veya üst düzey alanlar:

| Anahtar | Açıklama |
|---------|----------|
| `canViewJobs` | İşleri görüntüleme |
| `canEditJobDetails` | İş detay düzenleme |
| `canViewCustomers` | Müşteri kayıtları |
| `canContactCustomers` | Müşteri iletişim |
| `canContactProviders` | Usta iletişim |
| `canManageComplaints` | Şikâyet yönetimi |
| `canAssignTasks` | Görev atama |
| `canViewProviderApplications` | Usta başvurularını görme |
| `canApproveProviders` | Usta onaylama |
| `canViewPayments` | Ödeme durumu görme |
| `canCloseJobs` | İş kapatma |

**Uygulama notu:** `StaffPermissions` şu an `canViewJobs`, `canManageJobs`, `canViewProviders`, `canAssignTasks`, `canReviewProviders` alanlarını okur. Spec'teki ek anahtarlar genişletme hedefidir; yeni izinler bu belgeye göre eklenir.

Ajan **asla** izinsiz tam veri setini görmez.

---

## 10. Kabul testleri

### AT-01 — Müşteri iş açar

**Given** onaylı müşteri  
**When** kategori + ilçe + hizmet ile iş oluşturur  
**Then** `jobs/{jobId}` oluşur, `status` açık, admin CRM'de anlık görünür

### AT-02 — Eşleşen usta işi görür

**Given** onaylı normal usta (Elektrik, Konak)  
**When** aynı kategori + ilçede açık iş var  
**Then** provider açık iş listesinde iş görünür (`JobVisibilityService` match)

### AT-03 — Eşleşmeyen usta görmez

**Given** onaylı usta farklı ilçe veya kategori  
**When** iş listesi yüklenir  
**Then** iş listede yok; red nedeni loglanır (`wrong_district`, `wrong_category`)

### AT-04 — Usta teklif verir

**Given** uygun usta + açık iş  
**When** `submitOffer` çağrılır  
**Then** `offers/{offerId}` oluşur, `status=pending`, iş `offerStatus` güncellenir

### AT-05 — Müşteri teklifi görür

**Given** işe pending teklif var  
**When** müşteri iş detayını açar  
**Then** teklif kartı canlı stream ile görünür

### AT-06 — Usta teklif günceller

**Given** bekleyen teklif  
**When** usta fiyat/not günceller  
**Then** `offers/{offerId}.updatedAt` ve tutarlar güncellenir; müşteri + admin görür

### AT-07 — Admin iş ve teklifi görür

**Given** admin CRM açık  
**When** müşteri iş açar / usta teklif verir  
**Then** KPI, iş listesi, görev kuyruğu ve iş detayı anlık güncellenir

### AT-08 — Keşif ustası yalnızca keşif işlerini görür

**Given** keşif ustası + normal açık iş + keşif işi  
**When** açık iş listesi yüklenir  
**Then** yalnızca keşif işi görünür; normal iş `not_discovery_job` veya `discovery_only` ile filtrelenir

### AT-09 — Kabul sonrası kilit

**Given** müşteri teklifi kabul etti  
**When** `acceptOffer` tamamlanır  
**Then** `isLockedByActiveJob=true`, `activeJobId=jobId`

### AT-10 — Kilitli usta başka yere teklif veremez

**Given** kilitli usta  
**When** başka işe teklif veya liste  
**Then** teklif reddedilir (`provider_locked`); yeni işler listede yok

---

## Değişiklik politikası

1. Bu dosya değişmeden iş kuralı değiştirilmez.  
2. Firestore kuralları bu spec'i **sıkılaştırır**, global `allow read/write: true` **yasak**.  
3. Ödeme formülü (iyzico), SMTP, AI — bu spec kapsamı dışındadır; dokunulmaz.  
4. Türkçe kullanıcı metinleri korunur.

**Sürüm:** 1.0  
**Son güncelleme:** 2026-06-24
