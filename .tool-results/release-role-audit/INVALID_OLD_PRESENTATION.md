# Invalid Old Presentation Audit
Audited: `.tool-results/provider-corporate-presentation/index.html`
Generated: 2026-07-30T05:27:46.097Z
Total slides: 119
## Verdict
**INVALID — not acceptance evidence.** Reused screenshots, false PASS labels, wrong-role captures, and blocked workflows invalidate the deck.
## Counts
| Metric | Count |
|--------|------:|
| False PASS | 46 |
| Reused screenshot (same hash or demo archive) | 50 |
| Wrong-role screenshot (e.g. customer shown as provider) | 0 |
| Inaccessible route / BLOCKED capture | 62 |
| Missing/blank UI screenshot | 0 |
| Missing sandbox state / capture failure | 62 |
## Rules applied
- Customer home is not evidence for provider/team/corporate screens.
- “Sandbox screenshot for X” is not evidence.
- PASS requires the actual named screen opened with unique capture.
- Reused screenshots cannot be PASS.
- Missing data → BLOCKED; missing UI → FAIL/ISSUE.
## Sample invalid PASS / reuse entries
- **Standard Provider / Standart Usta** step 2 *Available Jobs List*: result=PASS, mode=sandbox-demo-archive, file=screenshots/standard-provider-02-job-list.png
- **Standard Provider / Standart Usta** step 8 *Messages*: result=PASS, mode=sandbox-demo-archive, file=screenshots/standard-provider-08-messages-tab.png
- **Standard Provider / Standart Usta** step 17 *Earnings*: result=PASS, mode=assembled, file=screenshots/standard-provider-17-earnings.png
- **Standard Provider / Standart Usta** step 18 *Academy*: result=PASS, mode=assembled, file=screenshots/standard-provider-18-academy.png
- **Standard Provider / Standart Usta** step 19 *Profile*: result=PASS, mode=assembled, file=screenshots/standard-provider-19-profile.png
- **Standard Provider / Standart Usta** step 20 *Documents*: result=PASS, mode=assembled, file=screenshots/standard-provider-20-documents.png
- **Standard Provider / Standart Usta** step 21 *Service Areas*: result=PASS, mode=assembled, file=screenshots/standard-provider-21-service-areas.png
- **Badged Provider / Rozetli Usta** step 2 *Badge on Profile*: result=PASS, mode=assembled, file=screenshots/badged-provider-02-badge-profile.png
- **Badged Provider / Rozetli Usta** step 3 *Badge on Offer*: result=PASS, mode=assembled, file=screenshots/badged-provider-03-badge-offer.png
- **Badged Provider / Rozetli Usta** step 5 *Badge Criteria*: result=PASS, mode=assembled, file=screenshots/badged-provider-05-badge-criteria.png
- **Badged Provider / Rozetli Usta** step 6 *Performance Indicators*: result=PASS, mode=assembled, file=screenshots/badged-provider-06-performance-indicators.png
- **Badged Provider / Rozetli Usta** step 8 *Higher-Trust Job Visibility*: result=PASS, mode=assembled, file=screenshots/badged-provider-08-higher-trust-visibility.png
- **Badged Provider / Rozetli Usta** step 11 *Requalification Path*: result=PASS, mode=assembled, file=screenshots/badged-provider-11-requalification.png
- **Discovery Operator / Keşif Operatörü** step 2 *Assigned Inspections*: result=PASS, mode=assembled, file=screenshots/discovery-operator-02-assigned-inspections.png
- **Discovery Operator / Keşif Operatörü** step 3 *Inspection Detail*: result=PASS, mode=assembled, file=screenshots/discovery-operator-03-inspection-detail.png
- **Discovery Operator / Keşif Operatörü** step 23 *Recommendation-Only Authority*: result=PASS, mode=assembled, file=screenshots/discovery-operator-23-recommendation-only.png
- **Discovery Operator / Keşif Operatörü** step 24 *Cannot Publish / Finalize*: result=PASS, mode=assembled, file=screenshots/discovery-operator-24-cannot-publish.png
- **Team Leader / Ekip Lideri** step 2 *Team Profile*: result=PASS, mode=assembled, file=screenshots/team-leader-02-team-profile.png
- **Team Leader / Ekip Lideri** step 3 *Member List*: result=PASS, mode=assembled, file=screenshots/team-leader-03-member-list.png
- **Team Leader / Ekip Lideri** step 8 *Available Team Jobs*: result=PASS, mode=assembled, file=screenshots/team-leader-08-team-jobs.png
- **Team Leader / Ekip Lideri** step 9 *Team Job Detail*: result=PASS, mode=assembled, file=screenshots/team-leader-09-team-job-detail.png
- **Team Leader / Ekip Lideri** step 10 *Multi-Trade Planning*: result=PASS, mode=assembled, file=screenshots/team-leader-10-multi-trade-planning.png
- **Team Leader / Ekip Lideri** step 11 *Team Offer*: result=PASS, mode=assembled, file=screenshots/team-leader-11-team-offer.png
- **Team Leader / Ekip Lideri** step 14 *Team Schedule*: result=PASS, mode=assembled, file=screenshots/team-leader-14-team-schedule.png
- **Team Leader / Ekip Lideri** step 18 *Project Progress*: result=PASS, mode=assembled, file=screenshots/team-leader-18-project-progress.png
- **Team Leader / Ekip Lideri** step 21 *Performance*: result=PASS, mode=assembled, file=screenshots/team-leader-21-performance.png
- **Team Member / Ekip Ustası** step 1 *Team Invitation*: result=PASS, mode=assembled, file=screenshots/team-member-01-invitation.png
- **Team Member / Ekip Ustası** step 3 *Assigned Team*: result=PASS, mode=assembled, file=screenshots/team-member-03-assigned-team.png
- **Team Member / Ekip Ustası** step 4 *Assigned Task List*: result=PASS, mode=assembled, file=screenshots/team-member-04-task-list.png
- **Team Member / Ekip Ustası** step 5 *Task Detail*: result=PASS, mode=assembled, file=screenshots/team-member-05-task-detail.png
- **Team Member / Ekip Ustası** step 7 *Schedule*: result=PASS, mode=assembled, file=screenshots/team-member-07-schedule.png
- **Team Member / Ekip Ustası** step 10 *Evidence Upload*: result=PASS, mode=assembled, file=screenshots/team-member-10-evidence-upload.png
- **Team Member / Ekip Ustası** step 12 *Team Communication*: result=PASS, mode=assembled, file=screenshots/team-member-12-team-communication.png
- **Corporate Customer / Kurumsal Müşteri** step 1 *Corporate Entry*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-01-corporate-entry.png
- **Corporate Customer / Kurumsal Müşteri** step 2 *Corporate Registration*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-02-registration.png
- **Corporate Customer / Kurumsal Müşteri** step 3 *Company Profile*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-03-company-profile.png
- **Corporate Customer / Kurumsal Müşteri** step 4 *Authorized Contact*: result=PASS, mode=assembled, file=screenshots/corporate-customer-04-authorized-contact.png
- **Corporate Customer / Kurumsal Müşteri** step 6 *Branch / Location Management*: result=PASS, mode=assembled, file=screenshots/corporate-customer-06-branch-locations.png
- **Corporate Customer / Kurumsal Müşteri** step 8 *Create Request*: result=PASS, mode=assembled, file=screenshots/corporate-customer-08-create-request.png
- **Corporate Customer / Kurumsal Müşteri** step 10 *Recurring Request*: result=PASS, mode=assembled, file=screenshots/corporate-customer-10-recurring-request.png
- **Corporate Customer / Kurumsal Müşteri** step 14 *Offer Review*: result=PASS, mode=assembled, file=screenshots/corporate-customer-14-offer-review.png
- **Corporate Customer / Kurumsal Müşteri** step 19 *Active Jobs*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-19-active-jobs.png
- **Corporate Customer / Kurumsal Müşteri** step 20 *Reports*: result=PASS, mode=assembled, file=screenshots/corporate-customer-20-reports.png
- **Corporate Customer / Kurumsal Müşteri** step 21 *Support*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-21-support.png
- **Corporate Customer / Kurumsal Müşteri** step 23 *Access Denied*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-23-access-denied.png
- **Corporate Customer / Kurumsal Müşteri** step 24 *Inactive User*: result=PASS, mode=sandbox-demo-archive, file=screenshots/corporate-customer-24-inactive-user.png