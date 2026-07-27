# LEGACY — web-admin (Next.js)

**Status:** Retired from production authority (Web P2).

This directory is a historical Ant Design admin panel. It is **not** the canonical Cleanza CRM.

## Canonical replacement

| Role | Canonical surface |
|------|-------------------|
| Staff CRM / operations | Flutter CRM at `#/crm/dashboard` on `admin.cleanza.com.tr` |

## Production policy

- Do **not** deploy `web-admin/` to production hosting.
- Test-tools routes are disabled; hardcoded test passwords must not ship in client bundles.
- Use Flutter CRM staff gates (`CrmAccessGate`, `staff/{uid}`) for authorization.

## Redirect strategy

Production DNS for admin operations should resolve to the Flutter admin hosting target (`admin`).

Historical `web-admin` URLs should not be linked from product UI or public marketing.

## Local development

Legacy panel may be run locally for archaeology only:

```bash
cd web-admin
npm install
npm run dev
```

Never expose test-tools pages on a public hostname.
