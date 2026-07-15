# Contract Template Matrix

**Disclaimer:** Seed templates are `approved_for_test` placeholder text. They are **not** attorney-approved for production.

| documentType | Audience | Trigger | Required parties | Related transaction | Acceptance method | OTP req. | Legal review | Prod / test | Reacceptance |
|---|---|---|---|---|---|---|---|---|---|
| cleanza_constitution | public + all roles | registration, footer, profiles, disputes | acknowledgment / display | — | authenticated_click (ack) | no | required for prod | test seed only | on material version change |
| trust_and_safety_policy | public | public legal list | — | — | display | no | required for prod | test seed | version change |
| project_working_principles | public | public legal list | — | — | display | no | required for prod | test seed | version change |
| provider_authorization_principles | public / providers | public legal list | — | — | display | no | required for prod | test seed | version change |
| team_working_principles | public / teams | public legal list | — | — | display | no | required for prod | test seed | version change |
| complaint_and_appeal_policy | public | support / dispute | — | — | display | no | required for prod | test seed | version change |
| privacy_policy | public | onboarding / profile | — | — | display | no | required for prod | test seed | version change |
| cookie_policy | public | web / prefs | — | cookie prefs | preference record | no | required for prod | test seed | version change |
| platform_membership_agreement | user | onboarding | user | account | authenticated_click | no | required for prod | test seed | on version change |
| customer_framework_agreement | customer | customer activation | customer | account | authenticated_click | no | required for prod | test seed | on version change |
| provider_framework_agreement | provider | provider activation | provider | role | authenticated_click | no | required for prod | test seed | on version change |
| discovery_operator_framework_agreement | discovery_operator | discovery activation | discovery_operator | role | authenticated_click | no | required for prod | test seed | on version change |
| team_owner_framework_agreement | team_owner | team creation | team_owner | team | authenticated_click | no | required for prod | test seed | on version change |
| team_member_framework_agreement | team_member | membership | team_member | team | authenticated_click | no | required for prod | test seed | on version change |
| multi_team_membership_agreement | team_member | each team join | team_member | team-specific | authenticated_click | no | required for prod | test seed | per team; version change |
| kvkk_information_notice | user | onboarding | display record | account | display proof | no | required for prod | test seed | version change |
| optional_explicit_consent | user | optional purposes | user | consent | authenticated_click | no | required for prod | test seed | withdrawal supported |
| commercial_communication_consent | user | marketing channels | user | consent | authenticated_click | no | required for prod | test seed | channel-specific; withdrawal |
| discovery_service_agreement | customer + operator | discovery payment | customer, discovery_operator | discovery | authenticated_click | no | required for prod | test seed | material change → change order |
| direct_service_agreement | customer + provider | direct payment | customer, provider | direct_service | authenticated_click | no | required for prod | test seed | material change → change order |
| work_package_service_agreement | customer + provider | WP payment / offer bind | customer, provider | work_package | authenticated_click | no | required for prod | test seed | material change → change order |
| team_project_agreement | customer + team legal party | team project payment | customer, team_owner | team_project | authenticated_click | no | required for prod | test seed | material change → change order |
| early_performance_request | customer | when configured applicable | customer | linked tx | authenticated_click (separate) | no | attorney-controlled applicability | test seed | per request |
| change_order | affected parties | material scope/price/schedule/roster | requiredPartyUserIds | linked project/WP | authenticated_click | no | required for prod | test seed | creates new instance |
| confirmed_roster_acceptance | team_member | confirmed roster | each critical member | team_project | authenticated_click | no | required for prod | test seed | on replacement |
| otp_acceptance_record | customer | OTP verify | customer | milestone/WP | authenticated_click_and_otp | scoped | required for prod | test seed | per OTP event |
| final_delivery_record | customer | project completion | customer | project | authenticated_click | no | required for prod | test seed | per completion |
| terms_of_use | public | account create / first use | user | account | authenticated_click | no | required for prod | test seed | on version change |
| prohibited_conduct_policy | public + roles | profiles, contextual warnings | display | conduct | display / authenticated_click | no | required for prod | test seed | on version change |
| sanctions_policy | public + roles | profiles, appeals | display | sanctions | display / authenticated_click | no | required for prod | test seed | on version change |
| service_request_summary | customer | request submit | customer | job | authenticated_click | no | required for prod | test seed | per request |
| offer_record | provider | offer submit | provider | offer | authenticated_click | no | required for prod | test seed | per offer |
| accepted_offer_record | customer | offer accept | customer | offer | authenticated_click | no | required for prod | test seed | per accept |
| payment_terms | customer | payment initiate | customer | payment | authenticated_click | no | required for prod | test seed | per payment |
| work_order | provider / team | work accept / assignment | parties | assignment | authenticated_click | no | required for prod | test seed | per assignment |
| corporate_customer_agreement | corporate | corporate onboard | corporate_requester | org | authenticated_click | no | required for prod | test seed | on version change |
| corporate_authorized_user_agreement | corporate | corporate onboard | corporate_requester | org | authenticated_click | no | required for prod | test seed | on version change |
| corporate_approval_record | corporate | corporate approve | corporate_requester | job | authenticated_click | no | required for prod | test seed | per approval |
| corporate_recurring_plan | corporate | recurring plan | corporate_requester | plan | authenticated_click | no | required for prod | test seed | per plan |
| pest_provider_agreement | pest provider | pest activate | provider | role | authenticated_click | no | required for prod | test seed | on version change |
| pest_customer_safety_notice | customer | pest request | customer | job | authenticated_click | no | required for prod | test seed | per request |
| pest_application_report | pest provider | pest report | provider | visit | authenticated_click | no | required for prod | test seed | per visit |
| periodic_maintenance_plan | customer | plan create | customer | plan | authenticated_click | no | required for prod | test seed | per plan |
| periodic_visit_report | provider | visit report | provider | visit | authenticated_click | no | required for prod | test seed | per visit |
| periodic_official_inspection_report | provider | official inspection | provider | visit | authenticated_click | no | required for prod | test seed | per inspection |

## Placeholders (examples)

`{{customer.fullName}}`, `{{provider.fullName}}`, `{{team.legalPartyName}}`, `{{project.projectId}}`, `{{workPackage.title}}`, `{{offer.customerTotal}}`, `{{materialResponsibility}}`, `{{estimatedDuration}}`, `{{contractDate}}`

Missing required placeholders → generation blocked (`REQUIRED_PLACEHOLDER_MISSING`).
