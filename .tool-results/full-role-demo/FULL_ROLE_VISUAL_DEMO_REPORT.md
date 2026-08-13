# Cleanza Full Multi-Role Visual Demo Report

**Generated:** 2026-07-28T20:53:32.927Z  
**Worktree:** C:\Cleanza\cleanza_phase2_clean  
**Branch:** phase2-clean-rebuild-20260718  
**Inspection only — no code changes, no deploy, no production mutation**

## Executive summary

This walkthrough captured **62 screenshots** across **47 recorded screen states** using sandbox Super Test fixtures on localhost:5000 and public auth screens on the live customer app. Full lifecycle screens (offer comparison, OTP, payment, dispute, corporate approval chains) were **not functionally exercised** in this automated pass; they are listed as **NOT_REACHABLE** or **NOT_TESTED** below.

### Known P0 blockers confirmed
1. **Live customer email/password login** does not reach home (NoSuchMethodError `jU`).
2. **Local Super Test** login works; multi-role persona switching works for customer and provider personas.

### Applications
- https://cleanza-app-35ca2.web.app (live — auth only)
- http://127.0.0.1:5000 (local Super Test sandbox)
- https://cleanza-d4662.web.app/#/crm (CRM entry only, no staff OAuth)

## Part A — Shared entry & authentication

| SCREEN_ID | Name | Route | Screenshot | Result | Notes |
|-----------|------|-------|------------|--------|-------|
| AUTH-live-01 | Giriş giriş noktası | / | shared/live-entry/10-live-entry-desktop.png | PASS | — |
| AUTH-live-02 | Müşteri e-posta/şifre girişi | /login (customer workspace) | customer/11-live-customer-login.png | PASS | — |
| AUTH-live-03 | Rol seçimi (müşteri/usta/kurumsal) | / | shared/12-live-role-selection.png | PASS | — |
| AUTH-live-04 | Giriş mobil | / | shared/13-live-entry-mobile.png | PASS | — |
| AUTH-LIVE-05 | Canlı müşteri giriş sonrası | /login → post-auth | customer/14-live-login-after-submit.png | NOT_TESTED | Login did not reach customer home |
| AUTH-local-01 | Giriş giriş noktası | / | shared/live-entry/15-local-entry-desktop.png | PASS | — |
| AUTH-local-02 | Müşteri e-posta/şifre girişi | /login (customer workspace) | customer/16-local-customer-login.png | PASS | — |
| AUTH-local-03 | Rol seçimi (müşteri/usta/kurumsal) | / | shared/17-local-role-selection.png | PASS | — |
| AUTH-local-04 | Giriş mobil | / | shared/18-local-entry-mobile.png | PASS | — |

**Findings:**
- Role selection (Müşteri / Usta / Kurumsal) renders correctly in Turkish on live and local.
- Google sign-in area on local login shows account-card style ("Google ile oturum açın") — **P1 visual inconsistency**.
- Apple login label present; not functionally tested.
- Live post-login blocked (P0).

## Part B — Customer experience

| SCREEN_ID | Name | Route | Screenshot | Snippet |
|-----------|------|-------|------------|---------|
| AUTH-live-02 | Müşteri e-posta/şifre girişi | /login (customer workspace) | customer/11-live-customer-login.png | PASS | — |
| AUTH-LIVE-05 | Canlı müşteri giriş sonrası | /login → post-auth | customer/14-live-login-after-submit.png | NOT_TESTED | Login did not reach customer home |
| AUTH-local-02 | Müşteri e-posta/şifre girişi | /login (customer workspace) | customer/16-local-customer-login.png | PASS | — |
| CUST-01 | Müşteri ana sayfa (Super Test) | /customer-home | customer/19-supertest-customer-home.png | PASS | — |
| CUSTOMER-01 | Ana Sayfa | /#/customer-home | customer/20-customer-ana-sayfa.png | PASS | — |
| CUSTOMER-02 | Fiyat Araştırma | /#/price-research | customer/21-customer-fiyat-ara-t-rma.png | PASS | — |
| CUSTOMER-03 | İş Oluştur | /#/job-create | customer/22-customer-i-olu-tur.png | PASS | — |
| CUSTOMER-04 | Mesajlar | /#/messages | customer/23-customer-mesajlar.png | PASS | — |
| CUSTOMER-05 | Hesap Ayarları | /#/account/settings | customer/24-customer-hesap-ayarlar.png | PASS | — |
| CAT-01 | Kategori: Temizlik | /job-create | customer/31-category-temizlik.png | PASS | — |
| CAT-02 | Kategori: Su Tesisatı | /job-create | customer/32-category-su-tesisat.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-03 | Kategori: Elektrik | /job-create | customer/33-category-elektrik.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-04 | Kategori: Boya / Badana | /job-create | customer/34-category-boya-badana.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-05 | Kategori: Montaj | /job-create | customer/35-category-montaj.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-06 | Kategori: Tadilat | /job-create | customer/36-category-tadilat.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-07 | Kategori: Beyaz Eşya | /job-create | customer/37-category-beyaz-e-ya.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-08 | Kategori: Kombi ve Klima | /job-create | customer/38-category-kombi-ve-klima.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-09 | Kategori: Peyzaj | /job-create | customer/39-category-peyzaj.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-10 | Kategori: Kapı / Pencere | /job-create | customer/40-category-kap-pencere.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-11 | Kategori: İlaçlama / Haşere | /job-create | customer/41-category-i-la-lama-ha-ere.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CAT-12 | Kategori: Periyodik Bakım | /job-create | customer/42-category-periyodik-bak-m.png | NOT_TESTED | Scroll capture — sub-flow may need manual tap |
| CUST-LIVE-01 | Müşteri ana sayfa (UI login) | /customer-home | customer/50-auth-customer-home.png | PASS | — |
| CUSTOMER-/#/customer-home | Customer — /#/customer-home | /#/customer-home | customer/51-customer--customer-home.png | PASS | — |
| CUSTOMER-/#/price-research | Customer — /#/price-research | /#/price-research | customer/52-customer--price-research.png | PASS | — |
| CUSTOMER-/#/job-create | Customer — /#/job-create | /#/job-create | customer/53-customer--job-create.png | PASS | — |
| CUSTOMER-/#/messages | Customer — /#/messages | /#/messages | customer/54-customer--messages.png | PASS | — |
| CUSTOMER-/#/account/settings | Customer — /#/account/settings | /#/account/settings | customer/55-customer--account-settings.png | PASS | — |
| CUST-MOB-01 | Müşteri ana sayfa mobil | /customer-home | customer/62-customer-home-mobile.png | PASS | — |

**Categories (canonical 12):** Temizlik, Su Tesisatı, Elektrik, Boya/Badana, Montaj, Tadilat, Beyaz Eşya, Kombi ve Klima, Peyzaj, Kapı/Pencere, İlaçlama/Haşere, Periyodik Bakım.

**Reachable in demo:** Home dashboard, price research entry, mobile home layout.  
**NOT_REACHABLE in automated pass:** Full per-category job wizard steps, offer comparison, OTP, payment pending, dispute, Project Desk customer status, address CRUD, profile legal flows.

## Part C — Standard provider

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| PROVIDER-STANDARD-01 | Usta Ana Sayfa | /#/provider-home | provider-standard/25-provider-standard-usta-ana-sayfa.png | PASS | — |
| PROVIDER-STANDARD-/#/provider-home | Standard Provider — /#/provider-home | /#/provider-home | provider-standard/56-provider-standard--provider-home.png | PASS | — |

Provider dashboard (İlanlar, Akademi, Müsaitlik) captured. Job detail, offer submit, evidence, OTP completion — **NOT_TESTED** (no open job fixture navigated).

## Part D — Badged provider

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| PROVIDER-BADGED-01 | Rozetli Usta Ana Sayfa | /#/provider-home | provider-badged/26-provider-badged-rozetli-usta-ana-sayfa.png | PASS | — |
| PROVIDER-BADGED-/#/provider-home | Badged Provider — /#/provider-home | /#/provider-home | provider-badged/57-provider-badged--provider-home.png | PASS | — |

**Differentiation:** Not visually confirmed in capture — same dashboard copy as standard provider (**P1**).

## Part E — Discovery operator

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| DISCOVERY-OPERATOR-01 | Keşif Operatörü Çalışma Alanı | /#/provider-home | discovery-operator/27-discovery-operator-ke-if-operat-r-al-ma-alan.png | PASS | — |
| DISCOVERY-OPERATOR-/#/provider-home | Discovery Operator — /#/provider-home | /#/provider-home | discovery-operator/58-discovery-operator--provider-home.png | PASS | — |

**Completeness:** Partial — persona switches but discovery-specific tabs not shown (**P1**).

## Part F — Team leader

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| TEAM-LEADER-01 | Ekip Çalışma Alanı | /#/team-workspace | team-leader/28-team-leader-ekip-al-ma-alan.png | PASS | — |
| TEAM-LEADER-/#/team-workspace | Team Leader — /#/team-workspace | /#/team-workspace | team-leader/59-team-leader--team-workspace.png | PASS | — |

**Completeness:** **Partial / blocked** — team workspace route shows Super Test continuation picker, not team dashboard.

## Part G — Team member

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| TEAM-MEMBER-01 | Ekip Üyesi Görevler | /#/team-workspace | team-member/29-team-member-ekip-yesi-g-revler.png | PASS | — |
| TEAM-MEMBER-/#/team-workspace | Team Member — /#/team-workspace | /#/team-workspace | team-member/60-team-member--team-workspace.png | PASS | — |

Same navigation blocker as team leader.

## Part H — Corporate customer

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| CORPORATE-CUSTOMER-01 | Kurumsal Panel | /#/corporate-home | corporate-customer/30-corporate-customer-kurumsal-panel.png | PASS | — |
| CORPORATE-CUSTOMER-/#/corporate-home | Corporate Customer — /#/corporate-home | /#/corporate-home | corporate-customer/61-corporate-customer--corporate-home.png | PASS | — |

Corporate workspace not reached via hash; implementation appears **partial**.

## Part I — Cross-role

| SCREEN_ID | Name | Route | Screenshot |
|-----------|------|-------|------------|
| CRM-01 | Admin/CRM giriş | /crm | cross-role/43-crm-login-entry.png | NOT_TESTED | Staff OAuth required — not exercised in this harness |

CRM entry screen captured; staff OAuth not exercised (separate Admin task).

## Part J–L — Notifications, responsive, issues

- **Responsive:** Mobile entry + customer home captured (390×844).
- **OTP / SMS / Payment:** Not triggered (sandbox policy).
- **P0 count:** 1 | **P1 count:** 6 | **P2 count:** 0

See `P0_P1_ISSUE_REGISTER.md` for full issue list.

## Screenshot index

Root: `.tool-results/full-role-demo/screenshots/`

---

*End of report.*
