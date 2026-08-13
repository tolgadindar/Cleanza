# Cancellation Matrix — Live Sandbox

**Rules deploy:** PASS (2026-07-29) — expanded cancel-eligible statuses:
`discovery_request_open`, `discovery_required`, `kesif_bekliyor`, `pending_phone_verification`

| Request type | Category coverage | Live cancel test | Result |
|--------------|-------------------|------------------|--------|
| Standard waiting-for-offers | all 12 | NOT RUN | **FAIL** (no jobs created) |
| Urgent waiting-for-offers | all 12 | NOT RUN | **FAIL** |
| Planned job | all 12 | NOT RUN | **FAIL** |
| Price research | all 12 | NOT RUN | **FAIL** |
| Unassigned discovery | Tadilat | NOT RUN | **FAIL** |
| Project Desk | Tadilat / Periyodik | NOT RUN | **FAIL** |

**Flutter contract tests:** `job_intake_submit_test`, rules contract tests — PASS (pre-live).

**Live cancellation:** Blocked — no sandbox jobs created in this session.
