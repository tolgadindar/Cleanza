# LEGACY — web-app (Next.js)

**Status:** Retired from production authority (Web P2).

This directory is a historical Next.js customer/provider prototype. It must **not** receive production traffic after Web P2 hosting alignment.

## Canonical replacements

| Role | Canonical surface |
|------|-------------------|
| Customer / provider application | Flutter `build/web` → Firebase hosting target `app` → `app.cleanza.com.tr` |
| Public marketing | `web-landing/` → Firebase hosting target `landing` → `cleanza.com.tr` / `www.cleanza.com.tr` |
| Staff CRM | Flutter `#/crm/*` → Firebase hosting target `admin` → `admin.cleanza.com.tr` |

## Deploy policy

- Do **not** deploy `web-app/` as the `app` hosting target.
- `firebase.json` `app` target serves `build/web` only.
- Code is retained for reference and diff archaeology only.

## Local development

If you must inspect legacy UI locally:

```bash
cd web-app
npm install
npm run dev
```

Do not point DNS or Firebase custom domains at this app.
