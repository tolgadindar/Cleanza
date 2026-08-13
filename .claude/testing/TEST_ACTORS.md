# Cleanza Sandbox Test Actors

> **Passwords are not stored in `CLAUDE.md` or tracked project files.**
>
> The local password reference, when needed by the human operator, is:
> `C:\Cleanza\cleanza_phase2_clean\.tool-results\manual-flow-testing\TEST_ACCOUNTS.local.txt`
>
> Claude must:
> - never open, read, print, summarize, copy, commit, or modify that local password file (or `.tool-results\release-role-audit\TEST_ACCOUNT_CREDENTIALS.local.txt`, same policy)
> - never ask the user to paste passwords into chat
> - refer to test accounts by email and role only
> - ask the human operator to perform login when credentials are required
> - never use these accounts against production data outside approved sandbox testing
>
> Both files are enforced as read-denied at the tool-permission level in `.claude/settings.json` (`permissions.deny`), not just by this instruction.

Permissions below are **not independently verified against source in this pass** unless marked "verified" — do not treat an unmarked allowed/denied action as confirmed. `functions/src/test_accounts/seed_test_accounts_core.ts` (confirmed by direct read) stamps sandbox users/jobs with `isTestAccount: true`, `isTestData: true`, and a `testRunId`; per-actor role gating beyond that comes from `functions/src/admin/staff_permissions.ts`, `firestore.rules`, and the marketplace/admin callables named in `FEATURE_OWNERSHIP.md` — confirm the specific rule/check before relying on an allowed/denied claim for a security-sensitive test.

| Actor | Email | Role | Purpose | Allowed actions | Denied actions | Fixture markers | Live manual testing completed? |
|---|---|---|---|---|---|---|---|
| General customer | `customer.test@cleanza.com.tr` | customer | Standard customer job creation and cancellation | Create/cancel jobs, standard customer flows | Provider/staff/admin actions | `isTestAccount`, `isTestData`, `testRunId` (verified field names, seeding source) | Not tracked in this pass — check `.tool-results/manual-flow-testing/` and phase logs for evidence before marking PASS |
| Standard provider | `provider.test@cleanza.com.tr` | standard provider | Provider onboarding, ordinary marketplace and offer flow | Submit offers, standard provider workflow | Badge-gated actions, staff/admin actions | same as above | Not tracked in this pass |
| Active badged provider | `release.provider.badged@cleanza.com.tr` | active badged provider | Badge-eligible provider flows | Badge-gated actions per `provider_trust_system.ts` | Actions requiring a badge tier this account doesn't hold | same as above | Not tracked in this pass |
| Suspended badge provider | `release.provider.badged.suspended@cleanza.com.tr` | provider, badge suspended | Suspended-badge restriction behavior | Non-badge-gated provider actions | Badge-gated actions (this is the negative-path actor — denial is the expected/correct behavior to verify) | same as above | Not tracked in this pass |
| Removed badge provider | `release.provider.badged.removed@cleanza.com.tr` | provider, badge removed | Badge-removal behavior | Non-badge-gated provider actions | Badge-gated actions (negative-path actor) | same as above | Not tracked in this pass |
| Badge requalification provider | `release.provider.badged.requal@cleanza.com.tr` | provider, requalification required | Requalification lifecycle | Requalification flow (`provider_academy_system.ts` — `getProviderAcademyStatus`, `getProviderCompetencyEligibility`) | Badge-gated actions until requalified | same as above | Not tracked in this pass |
| Discovery provider | `discovery.test@cleanza.com.tr` | discovery provider | Discovery-required jobs and discovery routing | `discovery_operator_requests.ts` flow | Non-discovery provider actions outside scope | same as above | Not tracked in this pass |
| Team leader | `release.team.leader@cleanza.com.tr` | provider team leader | Team ownership and leader permissions | `team_system.ts` leader actions (`transferTeamLeadership`, team review submission) | Actions reserved for individual (non-team) providers where team context doesn't apply | same as above | Not tracked in this pass |
| Team member | `release.team.member@cleanza.com.tr` | provider team member | Member restrictions and assignments | `team_execution.ts` member actions (`markTeamProjectMockPayment`-adjacent assignment flows) | Leader-only actions (`transferTeamLeadership`, team review submission) | same as above | Not tracked in this pass |
| Corporate owner | `release.corp.owner@cleanza.com.tr` | corporate account owner | Corporate ownership and highest organization authority | `organization_system.ts` owner actions | n/a beyond org scope | same as above | Not tracked in this pass |
| Corporate creator | `release.corp.creator@cleanza.com.tr` | corporate request creator | Creating corporate requests | `createCorporateRequest` (`corporate_recurring_system.ts`) | Approval/finance actions reserved for other corporate roles | same as above | Not tracked in this pass |
| Corporate approver | `release.corp.approver@cleanza.com.tr` | corporate approver | Approval workflows and cancellation authority tests | `approveCorporateRequest` (`corporate_recurring_system.ts`) | Creator-only or finance-only actions | same as above | Not tracked in this pass |
| Corporate finance | `release.corp.finance@cleanza.com.tr` | corporate finance actor | Finance visibility and payment-related authorization | Finance-scoped reads (`markCorporateMockPayment`-adjacent) | Approval/creation actions outside finance scope | same as above | Not tracked in this pass |
| CRM staff test | `crm.test@cleanza.com.tr` | CRM/staff sandbox actor | CRM route and staff authorization tests | CRM actions per `staff_permissions.ts` scope assigned to this account | Actions outside assigned permission scope (this is the actor to use for negative-path staff-authorization tests) | same as above | Not tracked in this pass |

## Using these actors

- Refer to actors by email + role only, as above. Never request or paste a password.
- When a flow requires login, ask the human operator to sign in; continue the flow once they confirm the session is active.
- Do not assume sandbox privileges from the email address alone — see `TEST_DATA_POLICY.md`. Server-side markers are authoritative.
- Before marking any "Allowed actions" / "Denied actions" cell above as confirmed for a specific test, verify it against the relevant callable or `firestore.rules` block — this table records intended scope from the request that created it, not a verified permission audit.
