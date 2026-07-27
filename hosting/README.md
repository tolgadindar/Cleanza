# Firebase hosting targets (Web P2)

| Target | `public` / `source` | Domain (canonical) |
|--------|---------------------|--------------------|
| `landing` | `web-landing` (Next.js frameworks) | `cleanza.com.tr`, `www.cleanza.com.tr` |
| `app` | `build/web` (Flutter) | `app.cleanza.com.tr` |
| `admin` | `build/web` (Flutter, shared artifact) | `admin.cleanza.com.tr` |

Site ID mapping: see `.firebaserc` and [WEB_P2_HOSTING_DEPLOY_RUNBOOK.md](../architecture/WEB_P2_HOSTING_DEPLOY_RUNBOOK.md).

Legacy directories `web-app/` and `web-admin/` are **not** hosting sources.
