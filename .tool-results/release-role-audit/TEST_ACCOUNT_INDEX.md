# Release Role Audit — Test Account Index

Updated: 2026-07-30T05:34:13.749Z

| Role | Masked email | Persona | Route | Readiness | Notes |
|---|---|---|---|---|---|
| Customer (simple test) | cu***t@cleanza.com.tr | customer | /#/customer-home | FAIL | Existing sandbox account |
| Standard Provider (simple test) | pr***t@cleanza.com.tr | provider_normal | /#/provider-home | FAIL | Existing sandbox account |
| Discovery Operator (simple test) | di***t@cleanza.com.tr | discovery_operator | /#/discovery-home | FAIL | Existing sandbox account |
| Multi-persona Super Test | cl***t@cleanza.com.tr | multi (switch via Test Rolü) | persona-dependent | PASS | Existing sandbox account |
| Active Badged Provider | re***d@cleanza.com.tr | provider_badged | /#/provider-home | FAIL | Admin SDK credential unavailable — use Super Test persona switch |
| Suspended Badged Provider | — | provider_badged | /#/provider-home | FAIL | Not provisioned — badge suspension state missing in sandbox |
| Removed-Badge Provider | — | provider_normal | /#/provider-home | FAIL | Not provisioned |
| Badge Requalification Provider | — | provider_normal | /#/provider-home | FAIL | Not provisioned |
| Team Leader | — | team_leader | /#/team-workspace | FAIL | Use Super Test persona switch; dedicated account blocked |
| Team Member | — | team_member | /#/team-workspace | FAIL | Use Super Test persona switch; dedicated account blocked |
| Corporate Owner/Admin | — | corporate_requester | /#/corporate-home | FAIL | Use Super Test persona switch |
| Corporate Creator | — | corporate_requester | /#/corporate-home | FAIL | Not provisioned as isolated account |
| Corporate Approver | — | corporate_requester | /#/corporate-home | FAIL | Not provisioned as isolated account |
| Corporate Finance | — | corporate_requester | /#/corporate-home | FAIL | Not provisioned as isolated account |
| CRM Super Admin | — | staff | /#/crm/dashboard | FAIL | Only if authorized staff test account exists — not verified in this run |