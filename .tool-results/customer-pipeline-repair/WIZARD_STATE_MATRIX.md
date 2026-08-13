# WIZARD_STATE_MATRIX

| Scenario | Result | Evidence |
| --- | --- | --- |
| Step index +1 / -1 | PASS | `job_intake_wizard_navigation_test.dart` |
| Service selection persists across steps | PASS | unit test |
| Answers persist on back navigation | PASS | unit test |
| Scheduling selections persist | PASS | unit test |
| Summary reflects latest location | PASS | unit test |
| Async availability stale response ignored | PASS | `_availabilityGeneration` guard |
| Double-tap next blocked | PASS | `_isAdvancingStep` mutex |
| Discovery flow uses `CustomerJobFlowContext` | PASS | wizard availability + create |

Interactive browser step 7/8 oscillation: **READY FOR PO RETEST** after web rebuild.
