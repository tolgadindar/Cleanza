# Technical Package Identifier Migration Note

**Phase 20 P1 — out of scope for user-visible cleanup**

The following identifiers remain unchanged in this slice and require a separate
owner-approved migration project (App Store / Play Console / Firebase console):

| Platform | Identifier | Status |
|----------|------------|--------|
| Android `applicationId` | `com.birtakimyazilim.cleanza` | Unchanged |
| iOS `bundle identifier` | `com.birtakimyazilim.cleanza` | Unchanged |
| Firebase iOS bundle (`firebase_options.dart`) | `com.birtakimyazilim.cleanza` | Unchanged |
| Firebase app registrations | Existing project apps | Unchanged |

## Recommended future migration (not executed here)

1. Register new Firebase Android/iOS apps with target package `com.cleanza.app` (or owner-chosen ID).
2. Update `android/app/build.gradle` `applicationId` and iOS `PRODUCT_BUNDLE_IDENTIFIER`.
3. Re-submit store listings; coordinate deep links and password-reset domains.
4. Run dual-app period if required for existing installs.

## Formal legal entity placeholder

User-visible branding now shows **Cleanza**. The registered legal company name for
contracts/KVKK must be confirmed by the product owner — do not substitute
"Cleanza Company" unless that is the registered entity.

**Owner confirmation required:** `[REGISTERED_LEGAL_ENTITY_NAME]`

## Support contacts (applied in P1 UI)

- `info@cleanza.com.tr`
- `destek@cleanza.com.tr`
