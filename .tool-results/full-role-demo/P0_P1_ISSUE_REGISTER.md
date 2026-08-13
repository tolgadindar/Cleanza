# P0 / P1 Issue Register — Full Role Visual Demo

## ISS-001 (P1)

- **ROLE:** Customer
- **SCREEN:** Müşteri giriş
- **ROUTE:** /login
- **DESCRIPTION:** Google giriş alanı kart/hesap seçici görünümünde; tam genişlikte Cleanza hizalı buton değil.
- **TYPE:** visual
- **REPRODUCTION:** Aç: müşteri giriş ekranı
- **EXPECTED:** Tam genişlik Cleanza Google butonu
- **ACTUAL:** Tutarsız Google hesap kartı görünümü
- **SCREENSHOT:** customer/02-local-customer-login.png
- **LIKELY_OWNER:** lib/screens/login_screen.dart
- **RELEASE_BLOCKER:** NO

## ISS-002 (P1)

- **ROLE:** Super Test
- **SCREEN:** Bootstrap
- **ROUTE:** callable
- **DESCRIPTION:** Super Test bootstrap partial: {"error":{"message":"Geçersiz senaryo","status":"INVALID_ARGUMENT"}}
- **TYPE:** data
- **REPRODUCTION:** ensureSuperTestAccount/startSuperTestRun
- **EXPECTED:** Active test run
- **ACTUAL:** Callable warning
- **SCREENSHOT:** —
- **LIKELY_OWNER:** functions/test_accounts
- **RELEASE_BLOCKER:** NO

## ISS-003 (P0)

- **ROLE:** Customer
- **SCREEN:** Canlı giriş sonrası
- **ROUTE:** /customer-home
- **DESCRIPTION:** Canlı müşteri e-posta/şifre girişi sonrası NoSuchMethodError: method not found: 'jU' (bilinen blokör).
- **TYPE:** authentication
- **REPRODUCTION:** https://cleanza-app-35ca2.web.app → müşteri giriş → test hesabı
- **EXPECTED:** Müşteri ana sayfası
- **ACTUAL:** Giriş formunda kalır veya runtime hatası
- **SCREENSHOT:** customer/05-live-login-after-submit.png
- **LIKELY_OWNER:** lib/main.dart / post_auth_navigation
- **RELEASE_BLOCKER:** YES

## ISS-004 (P1)

- **ROLE:** Team Leader / Corporate
- **SCREEN:** Çalışma alanı
- **ROUTE:** /team-workspace, /corporate-home
- **DESCRIPTION:** Hash ile doğrudan ekip/kurumsal çalışma alanına gidildiğinde Süper Test rol seçici ekranı görünüyor; operasyonel panel açılmıyor.
- **TYPE:** navigation
- **REPRODUCTION:** Super Test → persona team_leader/corporate → /#/team-workspace veya /#/corporate-home
- **EXPECTED:** Ekip Lideri / Kurumsal panel
- **ACTUAL:** "Nasıl devam etmek istersin?" seçici
- **SCREENSHOT:** team-leader/59-team-leader--team-workspace.png
- **LIKELY_OWNER:** lib/core/routing/post_login_route_resolver.dart
- **RELEASE_BLOCKER:** NO

## ISS-005 (P1)

- **ROLE:** Badged Provider
- **SCREEN:** Usta ana sayfa
- **ROUTE:** /provider-home
- **DESCRIPTION:** Rozetli usta ile standart usta ana sayfa görünümü otomatik yakalamada ayırt edilemedi; rozet/trust sinyali ekran görüntüsünde belirgin değil.
- **TYPE:** missing feature
- **REPRODUCTION:** Persona provider_badged → provider home
- **EXPECTED:** Rozetli usta görsel farklılığı
- **ACTUAL:** Standart usta ile aynı dashboard metni
- **SCREENSHOT:** provider-badged/57-provider-badged--provider-home.png
- **LIKELY_OWNER:** lib/screens/provider_home_screen.dart
- **RELEASE_BLOCKER:** NO

## ISS-006 (P1)

- **ROLE:** Discovery Operator
- **SCREEN:** Keşif operatörü çalışma alanı
- **ROUTE:** /provider-home
- **DESCRIPTION:** Keşif operatörü personası seçildiğinde keşif sekmeleri (Keşif Talepleri/Aktif Keşif) yerine genel usta ilan panosu görünüyor.
- **TYPE:** authorization
- **REPRODUCTION:** Persona discovery_operator → provider home
- **EXPECTED:** Keşif operatörü sekmeleri
- **ACTUAL:** Genel usta ilan listesi
- **SCREENSHOT:** discovery-operator/58-discovery-operator--provider-home.png
- **LIKELY_OWNER:** lib/core/shell/workspace_destinations.dart
- **RELEASE_BLOCKER:** NO

## ISS-007 (P1)

- **ROLE:** Customer
- **SCREEN:** Derin link navigasyonu
- **ROUTE:** /job-create, /messages, /account/settings
- **DESCRIPTION:** Hash rotaları (#/job-create vb.) müşteri oturumunda ana sayfaya geri düşüyor; hedef ekran açılmıyor.
- **TYPE:** navigation
- **REPRODUCTION:** Giriş yap → /#/job-create
- **EXPECTED:** İş oluşturma sihirbazı
- **ACTUAL:** Ana sayfa içeriği
- **SCREENSHOT:** customer/53-customer--job-create.png
- **LIKELY_OWNER:** lib/main.dart route table
- **RELEASE_BLOCKER:** NO
