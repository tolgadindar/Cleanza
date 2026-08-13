# ROOT_CAUSE

## Service availability (P0)
- Callable responses were parsed without enforcing `reason=available ⇒ available=true`.
- Unknown/`market_closed` reasons defaulted to `ServiceAvailabilityReasonCode.available` while keeping `available=false` from payload → contradictory logs and false “no provider” UI blocks.
- Callable transport failures returned `null` and fell back to client Firestore provider scan (permission/no match) → false business rejection.
- Sandbox simple-test accounts received `no_provider` from availability while create path had `sandboxAvailabilityBypass` → wizard/create blocked before callable create.

## App Check localhost (P0)
- Stale web bundle used `localhost-debug-only` reCAPTCHA key; source now uses debug-token path and never hardcodes placeholder keys.
- Localhost no longer activates reCAPTCHA without `RECAPTCHA_SITE_KEY` or registered debug token.

## CRM staff probes (P0)
- `CrmStaffAccessService.resolveAccess` ran email collection scan + `CrmStaffDiagnostics` (`staff limit(10)`) on every deny in debug, including customer sessions.

## Wizard state (P1)
- Async availability checks lacked generation guards and step-advance mutex → duplicate next/back could oscillate steps 7/8.

## Discovery routing (P0)
- Wizard used `JobFlowDecisionService`; create/availability used weaker `CategoryMarketplaceRules` only → `requiresDiscovery` mismatch for Boya/Badana and dekoratif boya.

## Submission UI (P1)
- Technical/callable failures surfaced as generic coverage rejection; rate limit and market_closed lacked dedicated Turkish messages.
