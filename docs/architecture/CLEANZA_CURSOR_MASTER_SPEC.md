# CLEANZA — CURSOR MASTER IMPLEMENTATION SPECIFICATION

## PURPOSE

Convert the approved Cleanza product architecture into one machine-readable implementation plan for the Flutter + Firebase repository.

**Active implementation worktree:** `C:\Cleanza\cleanza_phase2_clean`  
(Reference only: `C:\Cleanza\cleanza` — do not merge its dirty tree.)

This specification is the source of truth for:

- roles and permissions
- customer, provider, discovery, team and corporate workflows
- category and subcategory behavior
- discovery-level selection
- legal acceptance gates
- mock/real payment separation
- address and navigation authorization
- execution states
- evidence and quality control
- OTP and closure
- admin operations
- AI layers
- pilot readiness

Do not implement separate workflow logic inside individual screens. Screens must render the state and actions returned by canonical domain services.

---

# 0. REPOSITORY OWNERSHIP INDEX (Phase 01)

Actual repository paths for Cursor agents (extend these; do not fork parallel systems):

| Concern | Owner path |
|---------|------------|
| Gap map | `docs/architecture/CLEANZA_CURRENT_VS_TARGET.md` |
| Canonical IDs | `docs/architecture/CLEANZA_CANONICAL_IDS.md` |
| Implementation phases | `docs/architecture/CLEANZA_IMPLEMENTATION_PHASES.md` |
| Roles | `lib/core/roles/cleanza_roles.dart` |
| Super Test personas | `lib/core/super_test/super_test_persona_registry.dart` |
| Corporate org roles | `lib/core/corporate/organization_roles.dart` |
| 12-domain category registry | `lib/core/catalog/canonical_category_registry.dart` |
| Master taxonomy (28) | `lib/core/services/master_category_catalog.dart` |
| Operational services | `lib/core/services/service_catalog.dart` |
| Category aliases | `lib/core/marketplace/category_id_registry.dart` |
| Discovery level K0–K3 | `lib/core/catalog/discovery_level.dart`, `lib/core/discovery/discovery_level_resolver.dart` |
| Job flow decision | `lib/core/marketplace/job_flow_decision_service.dart` |
| Action vocabulary | `lib/core/orchestration/canonical_action_registry.dart` |
| Live current action | `lib/core/orchestration/current_action_facade.dart` |
| Legal protected actions | `lib/core/legal/legal_acceptance_matrix.dart` |
| Intake schemas | `lib/core/services/intake_form_schemas.dart` |
| Discovery schemas | `lib/core/discovery/discovery_form_schemas.dart` |

Phase 01 establishes registries and documentation only. Live workflow migration starts in later phases.

---

# 1. NON-NEGOTIABLE ENGINEERING RULES

1. Inspect and preserve all valid current work.
2. Do not reset, revert, discard, clean or overwrite current repository changes.
3. Do not create a second parallel architecture when a canonical service/model already exists.
4. Do not commit automatically.
5. Do not start real iyzico integration until the pre-iyzico exit gate is PASS.
6. Do not fabricate lawyer approval.
7. Current legal templates remain `approved_for_test`.
8. Test and production data must remain strictly isolated.
9. Every protected action must be:
   - actor validated
   - scope validated
   - state validated
   - server validated
   - idempotent
   - audit logged
10. Every workspace must show only the current valid primary action.
11. Future actions must not be shown as active buttons.
12. Client widgets must not independently decide:
   - required contracts
   - payment success
   - address visibility
   - next state
   - completion
13. Use one canonical workflow orchestrator and one current-action resolver.
14. Use Turkish user-facing labels and errors.
15. Never expose raw Firebase errors, internal IDs, stack traces or raw state names.
16. Run actual automated and live verification. Do not claim PASS from architecture review alone.

---

# 2. CANONICAL CLEANZA ARCHITECTURE

## 2.1 Universal lifecycle

All Cleanza work types must map to this lifecycle. Unnecessary stages remain disabled.

```text
REQUEST
→ DISCOVERY DECISION
→ DISCOVERY when required
→ PROJECT
→ PHASES
→ WORK PACKAGES
→ OFFERS
→ LEGAL ACCEPTANCE
→ PAYMENT
→ ASSIGNMENT
→ ADDRESS + NAVIGATION
→ EN ROUTE
→ ARRIVED
→ STARTED
→ BEFORE EVIDENCE
→ EXECUTION
→ AFTER EVIDENCE
→ WORKER COMPLETED
→ REVIEW
→ CORRECTION when required
→ CUSTOMER/LEADER APPROVAL
→ OTP
→ PACKAGE CLOSURE
→ NEXT PACKAGE
→ FINAL DELIVERY
→ PROJECT CLOSURE
```

## 2.2 Universal protected-action / legal-return behavior

**Supersedes** any prior “resume original action exactly once / executePendingAction /
acceptAndContinue / auto mock payment after acceptance” interpretation.

Permanent Cleanza law: **LEGAL ACCEPTANCE AND BUSINESS EXECUTION ARE SEPARATE.**

When a user reaches an action that requires contracts:

```text
BUSINESS SCREEN
→ USER SELECTS OR REACHES A PROTECTED BUSINESS ACTION
→ PRESERVE LegalReturnContext (route, actor, scope, transaction IDs, form state)
→ OPEN SEPARATE LEGAL SCREEN (missing documents only)
→ USER READS AND EXPLICITLY ACCEPTS
→ ACCEPTANCE RECORDS WRITTEN (server-validated)
→ LEGAL SCREEN CLOSES
→ ORIGINATING BUSINESS SCREEN RETURNS (context restored)
→ LEGAL PREREQUISITE APPEARS SATISFIED
→ USER EXPLICITLY PRESSES THE BUSINESS BUTTON AGAIN
→ BACKEND EXECUTES THAT BUSINESS ACTION EXACTLY ONCE
```

`LegalReturnContext` preserves navigation and form eligibility only.
It contains **no** executable business callback.

Legal acceptance may resume only: navigation, screen context, form state, legal eligibility.

Legal acceptance must **never** automatically execute: request creation, operator-request
submission, provider/team offer submission, offer acceptance, mock/real payment, assignment,
address authorization, Yola Çık / Ulaştım / Başladım, evidence submission, Bitirdim,
correction/Change Order approval, OTP generation/validation, package/project closure.

The system must never return the user to the same payment or contract button after valid
completion of that prerequisite.

## 2.3 Canonical entities

Use or consolidate these concepts:

- User
- Actor Persona
- Workspace
- Organization
- Organization Membership
- Service Location
- Request
- Discovery Request
- Operator Request
- Discovery Assignment
- Discovery Report
- Project
- Phase
- Work Package
- Offer
- Team Offer
- Payment Intent
- Payment
- Assignment
- Team
- Team Membership
- Work Assignment
- Legal Template
- Document Instance
- Acceptance
- Pending Protected Action
- Evidence
- Quality Review
- Correction Request
- Change Order
- Incident
- Dispute
- OTP
- Final Delivery Record
- Recurring Plan
- Maintenance Occurrence
- Audit Event

---

# 3. ROLE AND WORKSPACE MODEL

## 3.1 External roles

### Customer
- creates requests
- accepts discovery scope and provider/team offers
- accepts applicable legal documents
- pays
- follows execution
- requests correction
- approves delivery
- provides OTP

### Corporate Customer
Corporate is a workspace, not one simple role.

Internal organization permissions:

- requester
- approver
- finance
- manager/admin
- viewer

Corporate users operate only inside authorized organizations, branches, sites and service locations.

### Normal Provider
- sees eligible jobs
- submits offers
- executes assigned work
- uploads evidence
- completes work
- enters OTP when authorized

### Badged Provider
- includes verified category/quality privileges
- may receive higher-trust or category-limited opportunities

### Emergency Provider
- may access emergency jobs only when credentials and availability permit

### Discovery Operator
- sends discovery request
- receives assignment after customer acceptance and payment
- travels to address
- performs category-specific discovery
- creates work packages and report
- never decides “step-by-step” versus “team” for the customer

### Team Leader
Exactly one active leader per team execution.

Responsibilities:

- submits team offers
- confirms roster
- assigns work packages
- controls quality
- requests correction
- records customer verbal approval attestation where applicable
- enters final OTP

### Team Member
- sees only assigned tasks
- membership does not grant assignment or address access
- executes assigned package
- uploads evidence
- marks worker completion

### Regulated Provider
Examples:

- pest-control provider
- authorized periodic-control specialist

Visibility, offer permission and report permission are separate checks.

## 3.2 Internal role

### Admin
- provider/credential approvals
- legal-template review workflow
- live job monitoring
- payment/refund/payout monitoring
- incident/dispute review
- marketplace supply-demand analysis
- organization oversight
- category configuration
- audit and risk controls

---

# 4. DISCOVERY LEVEL MODEL

Use a canonical enum/registry, not scattered widget conditions.

## K0 — No discovery
Standard, low-uncertainty tasks. Form and media are sufficient.

Examples:

- faucet replacement
- light fixture installation
- single-room cleaning
- simple furniture assembly
- basic appliance connection

## K1 — Remote pre-discovery
Photo/video can determine scope. May escalate to field discovery.

Examples:

- painting estimate
- minor repair
- appliance fault
- small renovation
- standard pest-control request

## K2 — On-site discovery
Measurement, risk analysis and package creation are required.

Examples:

- bathroom renovation
- kitchen renovation
- full electrical/plumbing renewal
- large office/site service
- landscaping design
- measured door/window production

## K3 — Regulated/authorized workflow
Legal, credential, safety or official-report requirements exist.

Examples:

- regulated pest-control execution
- authorized official periodic control
- work requiring specific licensed authorization

Discovery level must be derived from:

- category
- subcategory
- answers
- risk flags
- scale
- location type
- corporate requirements
- regulation requirements

The resolver must return the reason and required next flow.

---

# 5. CUSTOMER WORKFLOW

## 5.1 Universal customer flow

```text
SELECT CATEGORY
→ SELECT SUBCATEGORY
→ COMPLETE DYNAMIC FORM
→ UPLOAD REQUIRED MEDIA
→ DISCOVERY DECISION
→ DIRECT OFFER OR DISCOVERY
→ REVIEW OFFER/SCOPE
→ ACCEPT REQUIRED DOCUMENTS
→ SELECT PAYMENT
→ PAYMENT COMPLETES
→ FOLLOW ASSIGNMENT
→ VIEW AUTHORIZED PROGRESS
→ REVIEW EVIDENCE
→ REQUEST CORRECTION OR APPROVE
→ PROVIDE OTP
→ VIEW HISTORY/GUARANTEE
```

Customer sees:

- current job/package
- one current required action
- offer comparison
- discovery report
- payment
- evidence
- correction
- OTP
- history

Customer never sees:

- provider internal controls
- team leader internal checklist
- admin risk signals
- future actions as active controls

---

# 6. CATEGORY AND SUBCATEGORY REGISTRY

Create one canonical category registry. Each subcategory must define:

- categoryId
- subcategoryId
- Turkish display name
- eligible provider types
- default discovery level
- escalation conditions
- customer form schema
- remote discovery media schema
- on-site discovery schema
- offer schema
- credential requirements
- evidence schema
- quality checklist
- work-package template
- legal-document matrix
- payment behavior
- address authorization policy
- OTP policy
- corporate extensions
- recurring-plan support
- emergency support

## 6.1 Cleaning

Subcategories:

- home cleaning
- office cleaning
- empty-home cleaning
- post-construction cleaning
- sofa cleaning
- mattress cleaning
- carpet cleaning
- curtain cleaning
- window cleaning
- kitchen deep cleaning
- bathroom deep cleaning
- apartment/stair cleaning
- recurring cleaning

Discovery:

- K0: standard home/office, sofa, carpet, window
- K1/K2: post-construction, empty large property, large office, site/corporate

Customer fields:

- area m²
- room count
- dirt level
- sensitive surfaces
- material/equipment expectation
- date/time
- access
- photos

Evidence:

- general before/after
- heavy stain
- sensitive/damaged surface
- exclusions
- customer notes

## 6.2 Plumbing

Subcategories:

- faucet/mixer
- cistern
- toilet
- siphon
- blockage
- leak detection
- water line
- drain
- boiler/radiator connection
- plumbing renewal

Discovery:

- K0: faucet, siphon, cistern, basic blockage
- K1/K2: leak, hidden line, line renewal, breaking required

Customer fields:

- fault location
- urgency
- water shutoff
- building age
- photo/video
- visible leakage
- access

Evidence:

- problem point
- valve/meter
- replaced part
- leak/pressure test
- final dry-state proof

## 6.3 Electrical

Subcategories:

- socket/switch
- light fixture
- lighting
- fuse/panel
- residual-current protection
- cable/line installation
- fault
- bell/camera
- appliance connection

Discovery:

- K0: socket/switch/light fixture
- K1/K2: panel, new line, leakage current, whole installation

Customer fields:

- risk
- outage state
- panel photo
- line need
- appliance load
- building age

Evidence:

- panel
- route
- old installation
- test result
- risk closure note

## 6.4 Painting and wall finishing

Subcategories:

- single room
- full home
- ceiling
- exterior
- damp/mould
- plaster/render
- wallpaper
- touch-up
- decorative paint

Discovery:

- K0/K1: room, ceiling, touch-up
- K2: full home, exterior, damp, plaster/render

Customer fields:

- area
- rooms
- ceiling
- paint type
- furnished/unfurnished
- damp/mould
- photos

Evidence:

- each room
- wall/ceiling defects
- floor/furniture protection
- before/after
- final touch-up

## 6.5 Installation and assembly

Subcategories:

- furniture
- TV
- shelf
- curtain/cornice
- built-in appliance
- shower cabin
- door accessory
- small accessory
- office equipment

Discovery:

- K0: normal furniture, TV, shelf, curtain
- K1: mixed installation, unknown wall/floor, missing fittings

Customer fields:

- item count
- wall/floor type
- dimensions
- brand/model
- available parts
- access

Evidence:

- product label
- installation area
- anchor/fixing
- stability
- final working state

## 6.6 Renovation

Subcategories:

- small repair
- bathroom
- kitchen
- tile/ceramic
- flooring
- drywall
- wall demolition
- door/window renovation
- complete renovation

Discovery:

- K1: small repair
- K2: bathroom, kitchen, tile, flooring, walls
- K2 mandatory: complete renovation

Customer fields:

- area
- demolition
- infrastructure
- material preference
- desired result
- budget band where allowed
- photos/videos

Required work-package logic:

```text
PROTECTION/PREPARATION
→ DEMOLITION
→ FIRST DEBRIS REMOVAL
→ ELECTRICAL/PLUMBING
→ WATERPROOFING
→ SURFACE PREPARATION
→ TILE/PAINT
→ INSTALLATION
→ FINAL DEBRIS REMOVAL
→ POST-CONSTRUCTION CLEANING
→ FINAL CONTROL
```

Demolition, debris removal and cleaning are separate packages.

## 6.7 White goods

Subcategories:

- washing machine
- dishwasher
- refrigerator
- oven
- hob
- dryer
- installation
- fault
- connection
- part replacement

Discovery:

- K0/K1: standard installation/basic fault
- K2: built-in, infrastructure or multi-device project

Customer fields:

- device type
- brand/model
- error code
- warranty
- connection point
- access

Evidence:

- device label
- error code
- connection area
- operating test
- leak/electrical test where applicable

## 6.8 Boiler and air conditioning

Subcategories:

- AC installation
- AC maintenance
- gas/performance
- AC fault
- boiler maintenance
- boiler fault
- radiator cleaning
- thermostat

Discovery:

- K0/K1: maintenance/filter/basic fault
- K2/K3: installation infrastructure, gas/safety, multi-unit

Customer fields:

- device brand/model
- error code
- maintenance history
- indoor/outdoor location
- line distance
- safety risk

Evidence:

- labels
- indoor/outdoor units
- pipe route
- cleaning
- performance result
- fault code
- safety note

## 6.9 Landscaping

Subcategories:

- garden maintenance
- lawn mowing
- pruning
- irrigation
- plant/soil
- landscape design
- seasonal maintenance

Discovery:

- K1: care/pruning
- K2: design, irrigation, soil/ground arrangement

Customer fields:

- area
- plants/lawn
- irrigation
- season
- access
- photos

Evidence:

- general garden
- soil/ground
- irrigation
- measurement
- before/after

## 6.10 Door and window

Subcategories:

- lock
- hinge
- door adjustment
- window repair
- PVC window
- insect screen
- glass replacement
- measured production

Discovery:

- K0/K1: lock, hinge, adjustment, screen
- K2: measured production, glass, PVC

Customer fields:

- dimensions
- material
- problem
- production need
- photos

Evidence:

- measurements
- damage
- opening/closing video
- isolation
- security check

## 6.11 Pest control

Subcategories:

- cockroach/ant
- rodent
- flea
- bedbug
- mosquito
- general pests
- warehouse/site/institution
- recurring program

Discovery:

- K1: standard residential pest
- K2/K3: heavy infestation, site/institution, warehouse, recurring program

Customer fields:

- pest type
- intensity
- child/pet
- food/medicine area
- affected areas
- previous treatment
- safety requirements

Provider requirements:

- regulated credential check
- product/application authorization
- report authority

Evidence/report:

- risk area
- nest/trace
- product record
- application area
- re-entry period
- safety instructions
- application report

## 6.12 Periodic maintenance

Subcategories:

- home maintenance check-up
- apartment/site maintenance
- business maintenance
- AC/boiler plan
- plumbing/electrical inspection
- official-control distinction

Discovery:

- K1/K2: preventive maintenance
- K3: official periodic control/report

Customer fields:

- asset list
- location
- frequency
- authorization requirement
- report type

System must keep separate:

- preventive maintenance
- authorized official periodic control

---

# 7. PROVIDER WORKFLOW

## 7.1 Universal provider flow

```text
VIEW ELIGIBLE JOB
→ VERIFY CATEGORY/PERSONA/CREDENTIAL
→ ENTER OFFER
→ ACCEPT ONLY MISSING PROVIDER/OFFER DOCUMENTS
→ OFFER SUBMITS ONCE
→ CUSTOMER SELECTS
→ PAYMENT COMPLETES
→ ASSIGNMENT ACTIVATES
→ FULL ADDRESS + NAVIGATION
→ ADRESE GİT / YOLA ÇIK
→ ADRESE VARDIM / ULAŞTIM
→ BAŞLADIM
→ BEFORE EVIDENCE
→ EXECUTION
→ AFTER EVIDENCE
→ BİTİRDİM
→ REVIEW/CORRECTION
→ OTP/DELIVERY
→ EARNINGS
```

Rules:

- listing visibility and offer authorization are separate
- Super Test may list all active test jobs in the current testRunId
- production self-offer remains denied
- same UID with different Super Test actor personas may act only under strict test boundaries
- full address is hidden until selection + required payment + active assignment
- only one primary action is shown

## 7.2 Category-specific provider standards

Each category registry entry must define:

- offer fields
- material included/excluded
- duration
- warranty
- evidence groups
- completion checklist
- credential requirements
- regulated report requirements

---

# 8. DISCOVERY OPERATOR WORKFLOW

## 8.1 Universal discovery flow

```text
VIEW ELIGIBLE DISCOVERY REQUEST
→ ACCEPT WORKSPACE AGREEMENTS
→ SEND OPERATOR REQUEST
→ CUSTOMER REVIEWS SCOPE/FEE
→ CUSTOMER ACCEPTS
→ CUSTOMER SELECTS PAYMENT
→ MISSING PAYMENT DOCUMENTS
→ ACCEPT AND CONTINUE
→ PAYMENT COMPLETES ONCE
→ ASSIGNMENT ACTIVE
→ FULL ADDRESS + NAVIGATION
→ ADRESE GİT
→ ADRESE VARDIM
→ KEŞFE BAŞLA
→ CATEGORY-SPECIFIC INSPECTION
→ PHOTO/VIDEO
→ MEASUREMENT
→ WORK ITEMS
→ DEPENDENCIES
→ RISK/EXCLUSIONS
→ REPORT
→ SUBMIT ONCE
→ CUSTOMER REVIEWS
→ CUSTOMER SELECTS STEP-BY-STEP OR TEAM
```

The Discovery Operator:

- does not submit a normal provider offer for discovery
- does not select the customer’s project execution model
- does not see full address before paid active assignment
- must use category-specific dynamic discovery forms
- must create canonical work packages and dependencies

## 8.2 Category-specific discovery fields

### Cleaning
- area
- rooms
- dirt level
- sensitive surfaces
- access
- required equipment
- general-area photos
- heavy-stain photos
- risky-surface photos

### Plumbing
- leak/line/drain
- pressure
- access
- breaking requirement
- parts
- problem-point photo/video
- valve/meter
- test evidence

### Electrical
- panel
- line
- load
- residual-current risk
- device count
- safety risk
- panel/route/old-system photos

### Painting
- area
- walls/ceiling
- damp/mould
- plaster/render
- furniture
- protection
- room-by-room photos

### Installation
- product
- dimensions
- wall/floor
- connection
- fitting/missing parts
- label, area and measurement evidence

### Renovation
- demolition
- infrastructure
- floor
- wall
- material
- dependencies
- area photo/video
- measurements
- risk areas
- current condition

### White goods
- brand/model
- connection
- error code
- access
- label/error/connection evidence

### Boiler/AC
- device
- indoor/outdoor unit
- line
- maintenance history
- risk
- label/location/error evidence

### Landscaping
- area
- soil
- irrigation
- plant
- sun
- drainage
- access
- garden/irrigation/ground evidence

### Door/window
- dimensions
- frame
- hinge/lock
- glass/PVC
- production need
- dimension/damage/open-close evidence

### Pest control
- pest
- intensity
- children/pets
- food/medicine area
- re-entry
- risk/nest/application evidence
- regulated credentials

### Periodic maintenance
- asset list
- frequency
- report type
- authorization
- equipment label
- current risk
- official-control separation

### Corporate/site
- organization
- branch/site/facility
- responsible person
- access time
- approval chain
- budget
- common-area and access evidence

---

# 9. TEAM WORKFLOW

```text
CUSTOMER SELECTS TEAM MODEL
→ TEAM OFFER REQUEST
→ ELIGIBLE TEAM LEADER SUBMITS OFFER
→ CUSTOMER SELECTS
→ LEGAL DOCUMENTS
→ PAYMENT
→ TEAM EXECUTION ACTIVE
→ EXACTLY ONE TEAM LEADER
→ ROSTER CONFIRMED
→ LEADER ASSIGNS PACKAGE
→ ASSIGNED MEMBER SEES TASK + ADDRESS
→ MEMBER TRAVELS/ARRIVES/STARTS
→ MEMBER EVIDENCE
→ MEMBER BİTİRDİM
→ LEADER QUALITY REVIEW
→ CORRECTION OR APPROVAL
→ CUSTOMER VERBAL APPROVAL ATTESTATION
→ NEXT PACKAGE
→ FINAL OTP
→ PROJECT CLOSE
```

Rules:

- membership is not assignment
- a member sees only assigned tasks
- an unassigned member cannot see full address
- one active package cannot be incorrectly assigned twice
- team work does not close without required leader review

---

# 10. CORPORATE WORKFLOW

## 10.1 Data hierarchy

```text
ORGANIZATION
→ BRANCH/SITE/FACILITY
→ BUILDING/BLOCK
→ SERVICE LOCATION
→ REQUEST/PROJECT/RECURRING PLAN
```

## 10.2 Universal corporate flow

```text
SELECT ORGANIZATION
→ SELECT SERVICE LOCATION
→ VALIDATE REQUEST AUTHORITY
→ CREATE REQUEST
→ RESOLVE INTERNAL APPROVAL/BUDGET
→ APPROVAL
→ DISCOVERY/OFFER
→ AUTHORIZED OFFER ACCEPTANCE
→ LEGAL DOCUMENTS
→ AUTHORIZED FINANCE PAYMENT
→ ASSIGNMENT
→ ADDRESS/NAVIGATION
→ EXECUTION
→ REPORTING
→ CORPORATE COMPLETION APPROVAL
→ OTP/FINAL DELIVERY WHEN REQUIRED
→ CLOSE
```

P0 security rules:

- no cross-organization data
- no unauthorized approval
- no unauthorized payment
- no budget bypass
- no unrelated service-location access

## 10.3 Corporate category extensions

### Cleaning
- office
- apartment/site
- post-construction
- recurring
- location, area, frequency, hours, responsible person, report

### Plumbing
- fault/leak/renewal/common area
- emergency state, outage, site approval, maintenance record

### Electrical
- fault/panel/lighting/line/common area
- authorized contact, power shutdown, risk, report

### Painting/Renovation
- office/site/common area/bathroom/kitchen
- field discovery, packages, phase approvals

### Installation
- office furniture/shelf/sign/equipment
- item list, locations, access hours, batch execution

### White goods/Boiler/AC
- multi-device
- asset registry, frequency, brand/model, report

### Landscaping
- site/garden/irrigation/design
- recurring plan, season, material, site responsible

### Door/Window
- common area/security door/window/isolation
- measurement, access, production approval, security

### Pest control
- site/warehouse/restaurant/office/recurring
- credential, product record, re-entry, application report

### Periodic maintenance
- site/facility maintenance
- authorized-person distinction, report, schedule, approval chain

### Emergency work
- plumbing/electrical/AC/security risk
- fast approval limits, escalation and audit

### Change Order
- out-of-scope work
- scope comparison, price, authorized approval, additional payment

---

# 11. LEGAL ACCEPTANCE ARCHITECTURE

## 11.1 Workspace-level acceptance

Reusable while actor, version and content hash remain valid:

- Customer Platform Agreement
- Provider Platform Agreement
- Discovery Operator Agreement
- Team Leader Agreement
- Team Member Agreement
- Corporate Customer Agreement
- Corporate Authorized User Agreement
- confidentiality/address obligations
- Prohibited Conduct and Sanctions Policy

## 11.2 Transaction-specific acceptance

Exact transaction/scope:

- Service Request Summary
- Discovery Scope and Fee Agreement
- Operator Request
- Offer Record
- Team Offer Record
- Payment Terms
- Work Order
- Work-Package Scope
- Change Order
- Corporate Approval Record
- Final OTP and Delivery Record
- Pest-Control Application Report
- Periodic Maintenance Plan/Visit Record

A new document instance is required when material values change:

- price
- scope
- provider/team/operator
- duration
- warranty
- package
- location
- change order
- template version/content hash

## 11.3 Legal loop prevention

Use one canonical scope builder for:

- document instance creation
- acceptance write
- acceptance lookup
- protected-action validation

Canonical keys include:

- actorKey
- protectedActionKey
- transaction IDs
- templateType
- version
- contentHash
- scopeHash
- documentInstanceId
- testRunId

Accepted valid documents must not be requested again.

## 11.4 Lawyer status

Test documents:

- status: `approved_for_test`
- display:
  - TEST TASLAĞI
  - HUKUKÇU ONAYI BEKLENİYOR
  - GERÇEK İŞLEMLERDE KULLANILAMAZ

Production approval requires real metadata:

- approvedByUid
- approvedByDisplayName
- approverRole
- approvedAt server timestamp
- legalReviewReference
- reviewedTemplateVersion
- contentHash
- effectiveAt

Never fabricate lawyer approval.

## 11.5 Legal return (navigation only)

Preferred concept: **LegalReturnContext**.

Fields (conceptual): origin route, actorKey, workspace, protectedActionKey, scope IDs
(jobId / offerId / paymentId / projectId / workPackageId / testRunId), form restoration
keys. No `execute`, `onAccepted`, or business callback.

After acceptance: close legal UI → restore origin business screen → user presses business CTA.

---

# 12. PAYMENT ARCHITECTURE

## 12.1 Current phase

Strict Super Test mock payment only.

Mock payment must:

- require explicit user selection of the payment CTA
- open only missing legal documents on a **separate** legal screen when needed
- after acceptance, return to the payment screen without executing payment
- execute only when the user explicitly presses the payment button again
- never call iyzico
- never call PayTR
- be idempotent
- preserve acceptance references
- advance to the exact post-payment state only after that explicit payment CTA
- return existing success on retry

## 12.2 Real payment gate

Do not start iyzico until:

- P0 = 0
- P1 = 0
- legal loops = 0
- payment loops = 0
- mock/real separation verified
- full tests pass
- representative live flows pass

Credentials must be secrets in Firebase/Cloud Functions only.

---

# 13. ADDRESS AND NAVIGATION POLICY

Before valid selection + payment + assignment:

- show only province
- district
- neighborhood

After valid paid active assignment, full address is visible only to:

- selected provider
- assigned Discovery Operator
- active Team Leader
- assigned Team Member
- explicitly authorized regulated provider

Navigation:

- Google Maps
- Yandex Navigation

Use coordinates when available; fallback to encoded address.

Opening navigation must not change workflow state.

State changes only from explicit actions such as:

- Adrese Git / Yola Çık
- Adrese Vardım / Ulaştım

Revoke live operational address access when:

- assignment is cancelled
- provider/operator is rejected
- member is unassigned
- job closes
- incident policy requires revocation

---

# 14. WORK PACKAGE AND DEPENDENCY MODEL

Required fields:

- sequence
- canonicalOrder
- dependsOnWorkPackageIds
- phaseId
- status
- active/locked
- offerable
- assigned actor
- completion prerequisites

Active package:

- incomplete
- all dependencies complete
- lowest canonical order

Do not use createdAt or alphabetical order.

Required renovation order:

```text
PROTECTION/PREPARATION
→ DEMOLITION
→ FIRST DEBRIS REMOVAL
→ ELECTRICAL/PLUMBING
→ WATERPROOFING
→ SURFACE PREPARATION
→ TILE/PAINT
→ INSTALLATION
→ FINAL DEBRIS REMOVAL
→ POST-CONSTRUCTION CLEANING
→ FINAL CONTROL/OTP
```

---

# 15. EVIDENCE, REVIEW AND OTP

## 15.1 Execution sequence

```text
ADRESE GİT / YOLA ÇIK
→ ADRESE VARDIM / ULAŞTIM
→ BAŞLADIM
→ BEFORE EVIDENCE
→ EXECUTION
→ AFTER EVIDENCE
→ BİTİRDİM
```

Prevent:

- arrival before departure
- start before arrival
- completion without evidence
- reused evidence
- out-of-order transitions
- duplicate completion

## 15.2 Review

Normal provider:

- customer or required reviewer
- correction request
- correction evidence
- approval

Team:

- member completes
- Team Leader reviews
- correction or approval
- customer verbal approval attestation where applicable

“Bitirdim” never means final closure by itself.

## 15.3 OTP

OTP becomes available only when:

- required packages complete
- required evidence complete
- corrections closed
- required reviews approved
- payment allows closure
- no blocking incident
- final legal documents accepted

Prevent:

- early OTP
- wrong actor
- reuse
- excessive attempts
- duplicate closure
- incomplete project closure

After valid OTP:

- create one final delivery record
- record completedAt server timestamp
- set progress 100%
- close execution once
- revoke live operational address access
- preserve immutable history

---

# 16. ADMIN COMMAND CENTER

Admin must monitor:

## Live operations
- delayed work
- payment waiting
- legal-gate stuck
- no-offer jobs
- address-open jobs
- correction waiting
- OTP waiting

## Provider health
- documents
- approval
- category eligibility
- performance
- cancellation
- correction
- complaints
- credential expiry

## Marketplace
- province/category demand
- provider shortage
- offer time
- conversion
- cancellation
- profitability

## Finance
- mock/real payment
- refunds
- provider payout
- commission
- payout hold

## Legal/disputes
- template versions
- acceptances
- incidents
- evidence
- appeals
- human review

## Corporate
- organizations
- locations
- budgets
- approvals
- recurring plans
- reports

---

# 17. AI ARCHITECTURE

AI never independently applies irreversible sanctions, payments or permanent bans.

## AI 1 — User Guide and Assistant
Role-aware and screen-aware.

- explains current screen
- explains current/next action
- detects incomplete fields
- guides category/subcategory selection
- explains why an action is blocked
- guides to the correct button
- helps customer/provider/discovery/corporate users

## AI 2 — Workflow and Quality Watcher
- missing fields
- missing evidence
- wrong package order
- contract/payment prerequisites
- scope contradictions
- change-order need
- risk and quality warnings

## AI 3 — Safety and Operations AI
- message moderation
- off-platform payment
- job theft
- threats/abuse
- fake evidence
- delays
- incident summarization
- remediation suggestions
- human escalation

## AI 4 — Management and Strategy AI
Admin-only.

- daily operational summary
- risk and opportunity analysis
- province/category capacity
- provider shortage
- conversion/profitability
- staffing and budget suggestions
- controlled scenario comparison
- future planning dialogue with management

AI must receive only authorized, minimized and auditable context.

---

# 18. POST-CORE MODULES

After core workflow and payment are stable:

1. Calendar/capacity and backup-provider engine
2. Guarantee/damage claim center
3. Advanced performance/ranking engine
4. Training/certification/reverification
5. Fixed-price quick services
6. Marketplace analytics
7. Admin command center
8. Four AI layers

---

# 19. IMPLEMENTATION PHASES

Authoritative index: [CLEANZA_IMPLEMENTATION_PHASES.md](CLEANZA_IMPLEMENTATION_PHASES.md).  
Exact phase instructions: `docs/architecture/phases/PHASE_XX.txt`.

Do not rename, reorder, or invent alternate phase maps.

| Phase | Exact name |
|------:|------------|
| 01 | Architecture Audit and Canonical Registry (Mimari Denetim ve Kanonik Kayıt Sistemi) |
| 02 | Sözleşme ve İşlem Döngüsü Motoru |
| 03 | Tek Mevcut Adım Motoru |
| 04 | Keşif Yaşam Döngüsü |
| 05 | Doğrudan Hizmet Akışı |
| 06 | Proje ve İş Paketleri |
| 07 | Ekip Lideri ve Ekip Üyesi |
| 08 | Kurumsal Müşteri |
| 09 | İlaçlama ve Periyodik Bakım |
| 10 | Kanıt, Kalite, Düzeltme, Ek İş ve OTP |
| 11 | Tam Regresyon ve iyzico Öncesi Kontrol |
| 12 | iyzico Sandbox ve Kontrollü Canlı Geçiş |
| 13 | Admin Komuta Merkezi |
| 14 | Takvim, Kapasite ve Yedek Usta |
| 15 | Güven Endeksi ve Cleanza Akademi |
| 16 | Garanti, Hasar ve Uyuşmazlık Merkezi |
| 17 | Sabit Fiyatlı İşler ve Büyüme Motoru |
| 18 | Dört AI Sistemi ve Pilot Hazırlığı |

## Phase 01 — Architecture Audit and Canonical Registry
- map existing models/services/functions/rules/screens
- identify duplicate workflow logic
- create one gap map
- create/repair canonical role/category/discovery/action registries
- no risky behavior migration yet

## Phase 02 — Sözleşme ve İşlem Döngüsü Motoru
- legal matrix + protected-action prerequisites
- `LegalReturnContext` (navigation/form only)
- missing documents only; acceptance persistence
- legal-loop prevention
- **no** auto-execute of business actions after acceptance

## Phase 03 — Tek Mevcut Adım Motoru
- one current action per role/workspace
- no null action for valid state
- Turkish labels
- route from backend truth

## Phase 04 — Keşif Yaşam Döngüsü
- operator request → customer acceptance → payment → assignment → travel → report → decision

## Phase 05 — Doğrudan Hizmet Akışı
- request → offers → selection → payment → assignment → execution → correction → OTP

## Phase 06 — Proje ve İş Paketleri
- dependencies, step-by-step, package closure, next package, final project closure

## Phase 07 — Ekip Lideri ve Ekip Üyesi
- team offer, leader/member, assignment, quality review, OTP

## Phase 08 — Kurumsal Müşteri
- organization/location, authority, budget/approval, payment, execution/report, recurring

## Phase 09 — İlaçlama ve Periyodik Bakım
- pest control, preventive maintenance, authorized official periodic control

## Phase 10 — Kanıt, Kalite, Düzeltme, Ek İş ve OTP
- evidence, quality, correction, Change Order, OTP/closure gates

## Phase 11 — Tam Regresyon ve iyzico Öncesi Kontrol

Required final statements:

```text
PRE-IYZIYO EXIT GATE: PASS
CORRECTION EXIT GATE: PASS
IYZIYO MAY START: YES
P0: 0
P1: 0
```

## Phase 12 — iyzico Sandbox ve Kontrollü Canlı Geçiş
- sandbox then controlled live; never before Phase 11 gate PASS

## Phase 13 — Admin Komuta Merkezi
- CRM/admin command center operations

## Phase 14 — Takvim, Kapasite ve Yedek Usta
- calendar, capacity, backup provider

## Phase 15 — Güven Endeksi ve Cleanza Akademi
- trust index and academy

## Phase 16 — Garanti, Hasar ve Uyuşmazlık Merkezi
- warranty, damage, dispute center

## Phase 17 — Sabit Fiyatlı İşler ve Büyüme Motoru
- fixed-price jobs and growth engine

## Phase 18 — Dört AI Sistemi ve Pilot Hazırlığı
- four AI systems and pilot readiness

---

# 20. GLOBAL TEST REQUIREMENTS

For every phase:

- format changed Dart files
- `flutter analyze`
- focused unit tests
- focused widget/navigation tests
- relevant Cloud Function tests
- relevant Firestore/Storage rules tests
- `flutter test`
- Functions build if changed
- web production build for release gates
- targeted deployment only
- live acceptance using Super Test
- honest remaining-failure report

Never report PASS from unit tests alone.

---

# 21. MANDATORY RUNTIME COMMAND

Every Cursor implementation prompt must include and use:

```bat
cd /d C:\Cleanza\cleanza && flutter run -d web-server --web-port=5000 --web-hostname=localhost
```

Before starting a second server:

```bat
netstat -ano | findstr :5000
```

Do not start a second Flutter server when a healthy Cleanza listener already exists.

Application link:

[Open Cleanza](http://localhost:5000)

---

# 22. REQUIRED FINAL REPORT FORMAT

```text
APPLICATION

Application status:
RUNNING / FAILED / BLOCKED

Open Cleanza:
[Open Cleanza](http://localhost:5000)

Port:
5000

HTTP check:
200 / FAILED

TASK RESULT

Phase:
...

Status:
PASS / PARTIAL / FAIL / BLOCKED

Existing architecture reused:
...

Duplicate architecture created:
YES / NO

Exact root causes:
...

Implemented:
...

Not implemented:
...

P0:
...

P1:
...

Changed files:
...

Commands actually executed:
...

Flutter analyze:
...

Focused tests:
...

Full flutter test:
...

Functions build:
...

Rules tests:
...

Web build:
...

Targeted deployment:
...

Live verification:
...

Remaining failures:
...
```
