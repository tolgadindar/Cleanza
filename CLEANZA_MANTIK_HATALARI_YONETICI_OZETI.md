# Cleanza Usta/Keşif Fazı — Mantık Hataları Yönetici Özeti

Son güncelleme: 2026-08-01. Detaylı kanıt ve dosya:satır referansları için [CLEANZA_USTA_VE_KESIF_TEST_RAPORU.md](CLEANZA_USTA_VE_KESIF_TEST_RAPORU.md).

## Durum

`USTA VE KEŞİF AKIŞLARI: CONDITIONAL PASS` — Gruplar A–H'nin tamamına canlı giriş yapıldı (kullanıcı şifreleri tarayıcıya kendisi girdi). P0 düzeltildi ama deploy edilmedi/canlı doğrulanmadı; 2 yeni P1 + 1 P2 bulundu, düzeltilmedi; bazı derin alt-senaryolar (G02/G03 saldırı testleri, KEŞİF-H06-H15 tam akış, F02 admin onayı, corp/CRM hesapları) zaman kısıtı nedeniyle BLOCKED kaldı.

## P1 — Bu turda bulunan yeni hatalar (düzeltilmedi)

### BADGE-STATUS-UI-STALE — Usta kendi rozet-askı durumunu göremiyor
- Rozeti askıya alınmış hesapla (`release.provider.badged.suspended`) giriş yapıldığında profilde hâlâ "Rozetli Usta — güven ve performans göstergeleriniz aktif" banner'ı gösterildi.
- Kök neden: `lib/screens/provider_home_screen.dart:701-704` yalnızca statik `user.isBadged` bayrağına bakıyor; gerçek `provider_trust_profiles/{id}.operationalRestrictions` hiç sorgulanmıyor. Ustanın kendi ekranı, kendi trust/askı durumunu asla gerçek kaynaktan okumuyor (`getProviderTrustProfile` yalnızca CRM ekranından çağrılıyor).
- Ayrıca bu test hesabının seed verisi de gerçek canonical alanı (`operationalRestrictions.suspendJobAcceptance`) değil, kullanılmayan bir `users.badgeSuspended` alanı kullanmış — test verisi kurulum sorunu ayrıca not edildi.

### TEAM-ROLE-LABEL-WRONG — Ekip üyesi "lider" olarak görünüyor
- `release.team.member` hesabı ("Test Ekip Üyesi") arayüzde "Rol: Ekip Lideri" gösterildi.
- Seed verisi ve etiket haritalama kodu doğru bulundu; sorun ekip çalışma alanı ekranının shell'e geçirdiği `WorkspaceKind` değerinin hesaplanma noktasında — tam kök nedeni izlenemedi. **Gerçek yetkiyi de etkileyip etkilemediği (yalnızca görsel mi) doğrulanmadı — öncelikli takip gerektirir.**

## P2 — Bu turda bulunan yeni hata

### DISCOVERY-REQUEST-UI-SILENT
- Keşif operatörü "Kabul İsteği Gönder"e bastığında (başarılı da olsa, "already-exists" ile reddedilse de) UI hiçbir görsel geri bildirim vermiyor; iş kartı durumu yansıtmıyor. Backend'in kendisi doğru çalışıyor (duplicate-koruma canlı doğrulandı).

## P0 — Kritik

### OFFER-AUTHZ-SERVER-GAP — Usta teklif yetkilendirmesi yalnızca client-side idi
- **Yeniden üretme**: Herhangi bir onaylı usta hesabıyla, kategorisi/hizmet bölgesi dışındaki veya rozet gerektiren bir işin `jobId`'sini bilerek `submitProviderOffer` callable'ını doğrudan çağırmak.
- **Beklenen**: Reddedilmeli (backend + Rules).
- **Gerçek (düzeltme öncesi)**: Kabul ediliyordu — `submitProviderOfferHandler` ve `firestore.rules`'daki `isValidProviderOfferCreate()` yalnızca onay/hukuki/telefon/job-durumu/duplicate kontrolü yapıyordu; kategori, bölge, rozet/trust, pest-license kontrolü hiç yoktu.
- **Kök neden**: Zengin yetkilendirme motoru (`job_visibility_service.dart`, `provider_authorization_service.dart`) yalnızca Flutter/Dart tarafında yazılmış, sunucu tarafı eşdeğeri hiç kurulmamış.
- **Etkilenen roller**: Tüm usta rolleri (standart, rozetli, askılı, kaldırılmış).
- **Etkilenen veri**: `offers` koleksiyonu — yetkisiz teklif belgesi oluşabilirdi.
- **Güvenlik etkisi**: Yüksek — yetkisiz iş erişimi/teklif, iş kuralı ihlali.
- **Veri bütünlüğü etkisi**: Orta — yanlış kategori/bölgeden teklif, müşteri deneyimini bozar.
- **Düzeltildi mi**: **Evet.** Yeni `functions/src/marketplace/provider_offer_eligibility.ts` (mevcut canonical yardımcıları besteleyen tek gate) + `submit_provider_offer.ts`'e entegrasyon + `firestore.rules`'ta doğrudan client-create kapatıldı.
- **Değiştirilen dosyalar**: `functions/src/marketplace/provider_offer_eligibility.ts` (yeni), `functions/src/marketplace/submit_provider_offer.ts`, `firestore.rules`.
- **Test kanıtı**: `tsc --noEmit` ve `npm run build` temiz. **Canlı doğrulama (rozetli/rozetsiz hesapla gerçek reddedilme) yapılamadı** — giriş kısıtı.
- **Deploy gereksinimi**: `functions:submitProviderOffer` + `firestore:rules`. Deploy edilmedi.
- **Ürün kararı**: UI'da yeni hata kodlarının (`category-not-authorized`, `outside-service-area`, `badge-required`) kullanıcıya nasıl gösterileceği henüz tasarlanmadı.

## P1 — Kritik akışı bozan ama düzeltildi

### DATA-LOGIC — submitProviderOffer duplicate kontrolü race condition
- **Yeniden üretme**: Aynı usta/job için 2+ eşzamanlı `submitProviderOffer` çağrısı.
- **Beklenen**: Yalnızca bir teklif oluşmalı.
- **Gerçek (düzeltme öncesi)**: Teorik olarak ikisi de "mevcut teklif yok" sorgusunu geçip iki ayrı teklif oluşturabilirdi (check-then-act, atomik değil).
- **Kök neden**: Duplicate-kontrol sorgusu ve teklif oluşturma iki ayrı, sırasız Firestore işlemiydi.
- **Düzeltildi mi**: **Evet** — kontrol+oluşturma+job-sayaç güncellemesi tek Firestore transaction'ına alındı (Firestore, çakışan transaction'ları otomatik retry/fail ettirir).
- **Değiştirilen dosyalar**: `submit_provider_offer.ts`.
- **Test kanıtı**: Kod incelemesiyle doğrulandı. **Gerçek 10+ paralel istek yük testi yapılmadı** — açık madde.
- **Deploy gereksinimi**: Yukarıdaki P0 ile aynı deploy.

### REVIEWS-RULES-MISSING — `reviews` koleksiyonu Firestore Rules'ta tanımsızdı
- **Yeniden üretme**: Usta profilinde "Değerlendirmeler" kartı → `permission-denied`.
- **Kök neden**: `firestore.rules`'ta `reviews/{reviewId}` için hiç `match` bloğu yok; varsayılan red.
- **Düzeltildi mi**: **Hayır — bu turda önce eklendi, sonra kullanıcı talimatıyla geri alındı.** Gerekçe: ürün kararı (kim/ne zaman review yazabilir, veri herkese açık mı) netleşmeden genel okuma izni vermek riskli; yazma zaten hiçbir ekrandan çağrılmıyor (ölü kod), bu yüzden usta/keşif testleri için zorunlu değil.
- **Değiştirilen dosyalar**: Yok (net diff sıfır).
- **Deploy gereksinimi**: Yok.
- **Ürün kararı gerekiyor**: Bölüm 14, rapor.

## Yeniden Sınıflandırılan (P0 → düşük risk / açık madde)

### DISCOVERY-RULES-GAP
- Önceki turda `discoveryOperatorRequests` alt koleksiyonu için rule bloğu yokluğu otomatik olarak P0 sayılmıştı. Kullanıcının belirttiği gibi bu **hatalı bir çıkarımdı**: rule yokluğu varsayılan-red demektir, bu tek başına ne güvenlik açığı ne de kanıtlanmış bir işlevsellik sorunudur.
- Statik inceleme: client'ın bu alt koleksiyonu doğrudan okumadığı doğrulandı (düşük-orta güven).
- **Canlı doğrulama gerekiyor** (keşif operatörü + yetkisiz hesap girişi) — giriş kısıtı nedeniyle yapılamadı.

## P2 — Düşük etkili

### JOBCARD-OFFER-LABEL
- İş listesi kartı, usta zaten teklif vermiş olsa da her zaman "Teklif Ver" gösteriyor.
- **Kök neden**: `job_listing_card.dart`'ta per-viewer "bu usta zaten teklif verdi mi" alanı/stream'i yok.
- **Düzeltildi mi**: Hayır — işlevsel bir hata değil (tıklama doğru ekrana gidip gerçek durumu gösteriyor), ayrı iş kalemi olarak önerildi.

## Açık Karar (hata değil, ürün sorusu)

### MATRIX-WORKSPACE-REFRESH
- `provider.test` gibi sabit matrix test hesaplarında, müşteri moduna geçiş sonrası tam sayfa yenilemede otomatik olarak usta moduna dönülüyor.
- Kök neden koddan doğrulandı (`TestAccountConstants.isMatrixEmail` fast path). Gerçek dual-role production kullanıcılarını da etkileyip etkilemediği doğrulanamadı — böyle bir hesap sandbox'ta yok.
- Düzeltilmedi — production davranışını yanlışlıkla değiştirme riski var.

## Giriş Kısıtı (tekrar özet)

Şifre gerektiren hiçbir hesaba (ortak sandbox şifresi dahil) bu oturumda giriş yapılamadı — bu bir araç arızası değil, geçerli bir politika kısıtıdır. `customer.test` ve `provider.test` zaten oturum açıkken/kullanıcı şifreyi kendisi girdiğinde test edildi. Kalan 8 hesap (rozetli, askılı, kaldırılmış, yeniden-yeterlilik, keşif operatörü, ekip, kurumsal, CRM) ve bunlara bağlı ~25 test kodu **BLOCKED**.
