# Cross-Role Workflow Visual Demo

## Scenario coverage

| Scenario | Status | Evidence |
|----------|--------|----------|
| 1 Standard service (customer → provider → offer → payment) | NOT_TESTED | No end-to-end fixture navigated |
| 2 Badged provider trust display | NOT_TESTED | Badge not visible in comparison |
| 3 Discovery / Project Desk handoff | NOT_TESTED | Discovery operator UI not isolated |
| 4 Team job allocation | NOT_TESTED | Team workspace blocked |
| 5 Corporate approval chain | NOT_TESTED | Corporate home blocked |

## Matched views captured
- Super Test persona switch sequence (scenario06): customer, provider, discovery, team_leader, team_member, corporate_requester
- Screenshots: `screenshots/*/5x-scenario06-*.png`

## Recommendation
Product owner review should use **local Super Test** on port 5000 with manual in-app navigation for lifecycle states not reachable via hash routes.
