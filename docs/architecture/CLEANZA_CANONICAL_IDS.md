# Cleanza Canonical IDs

Machine-readable ID policy for Phase 01+. Prefer these IDs for **new writes**.
Keep legacy aliases readable forever (or until a documented data migration).

See also: [CLEANZA_CURRENT_VS_TARGET.md](CLEANZA_CURRENT_VS_TARGET.md).

---

## Roles

| Canonical ID | Workspace | Super Test actor key | Read aliases |
|--------------|-----------|----------------------|--------------|
| `customer` | customer | `supertest:customer` | — |
| `corporate_requester` | corporate | `supertest:corporate_requester` | `corporate` |
| `provider_normal` | provider | `supertest:provider_normal` | `normal` |
| `provider_badged` | provider | `supertest:provider_badged` | `badged`, `verified`, `rozetli` |
| `provider_emergency` | provider | `supertest:provider_emergency` | `emergency` |
| `provider_badged_emergency` | provider | — | legacy combined |
| `discovery_operator` | discovery_operator | `supertest:discovery_operator` | `provider_discovery`, `discovery`, `kesif` |
| `provider_pest_control` | provider | `supertest:provider_pest_control` | — |
| `provider_periodic_specialist` | provider | `supertest:provider_periodic_specialist` | — |
| `team_leader` | team_leader | `supertest:team_leader` | `team_owner`, `team_manager` |
| `team_member` | team_member | `supertest:team_member` | — |
| `admin` | admin | — | — |
| `call_center_agent` | staff | — | — |

Corporate **organization** roles remain in `OrganizationRoles` (`requester`, `approver`, `finance`, …).

Owner: `lib/core/roles/cleanza_roles.dart`.

---

## Workspaces

Public login (`CanonicalWorkspace`): `customer` | `provider` | `corporate`.

Operational Super Test shells: `discovery_operator` | `team_leader` | `team_member`.

---

## Categories (12 domains)

| Canonical ID | Turkish | Home / legacy aliases |
|--------------|---------|------------------------|
| `temizlik` | Temizlik | `cleaning` |
| `su_tesisati` | Su Tesisatı | `tesisat`, `plumbing` |
| `elektrik` | Elektrik | `electric` |
| `boya_badana` | Boya / Badana | `boya`, `painting` |
| `montaj` | Montaj | `installation`, `montaj_kurulum` |
| `tadilat` | Tadilat | `renovation` |
| `beyaz_esya` | Beyaz Eşya | — |
| `klima` | Kombi ve Klima | `combi_heating`, `klima_havalandirma` |
| `peyzaj` | Peyzaj | `bahce_dis`, `landscaping` |
| `kapi_pencere` | Kapı / Pencere | `door_window` |
| `pest_control` | İlaçlama / Haşere | `ilaclama`, `hasere` |
| `periodic_maintenance` | Periyodik Bakım | `periyodik_bakim` |

Subcategory IDs: see `CanonicalCategoryRegistry` (`lib/core/catalog/`).

Compatibility:

- `CategoryIdRegistry` — alias → canonical category/service target
- `ServiceCatalog` — operational job/offer IDs
- `MasterCategoryCatalog` — 28-category project taxonomy
- `ProjectTradeRegistry` — English trade / `needs_*` IDs

---

## Discovery levels

| Level | Meaning | Maps toward |
|-------|---------|-------------|
| `k0` | No discovery | `RequestType.directService` / `DiscoveryType.none` |
| `k1` | Remote pre-discovery | `remote_pre_discovery` / `remote` |
| `k2` | On-site discovery | `onsite_discovery` / `onsite` |
| `k3` | Regulated / authorized | onsite + credential path |

**Not the same as** pricing `DiscoveryTier` (`basic` / `standard` / `complex`).

Owner: `lib/core/catalog/discovery_level.dart`, `lib/core/discovery/discovery_level_resolver.dart`.

---

## Actions

Stable vocabulary: `lib/core/orchestration/canonical_action_registry.dart`.

Protected legal keys remain `LegalProtectedAction.*`. Phase 01 does **not** replace live CTA wiring.

---

## Compatibility policy

1. **Read** all documented aliases.
2. **Write** canonical IDs on new records.
3. Do not invent parallel registries.
4. Functions/rules remain authoritative for permission and money.
5. Super Test actor keys (`supertest:*`) must not be renamed without an explicit migration plan.
