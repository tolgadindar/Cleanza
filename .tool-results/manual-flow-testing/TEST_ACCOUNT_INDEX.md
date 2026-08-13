# Manual Flow Test Account Index

Updated: 2026-07-30T06:14:36.056Z

| Role | Masked email | Persona | Expected route | Sign-in | Re-login | Ready | Notes |
|------|--------------|---------|----------------|---------|----------|-------|-------|
| Customer | cu***t@cleanza.com.tr | customer | /#/customer-home | PASS | PASS | PASS | persona=n/a primaryRole=customer |
| Approved Standard Provider | pr***t@cleanza.com.tr | provider_normal | /#/provider-home | PASS | PASS | PASS | persona=n/a primaryRole=provider_normal |
| Active Badged Provider | re***d@cleanza.com.tr | provider_badged | /#/provider-home | PASS | PASS | PASS | persona=provider_badged primaryRole=provider_badged |
| Suspended Badged Provider | re***d@cleanza.com.tr | provider_badged | /#/provider-home | PASS | PASS | PASS | persona=provider_badged primaryRole=provider_badged |
| Removed Badge Provider | re***d@cleanza.com.tr | provider_normal | /#/provider-home | PASS | PASS | PASS | persona=provider_normal primaryRole=provider_normal |
| Badge Requalification Provider | re***l@cleanza.com.tr | provider_normal | /#/provider-home | PASS | PASS | PASS | persona=provider_normal primaryRole=provider_normal |
| Discovery Operator | di***t@cleanza.com.tr | discovery_operator | /#/discovery-home | PASS | PASS | PASS | persona=discovery_operator primaryRole=discovery_operator |
| Team Leader | re***r@cleanza.com.tr | team_leader | /#/team-workspace | PASS | PASS | PASS | persona=team_leader primaryRole=team_leader |
| Team Member | re***r@cleanza.com.tr | team_member | /#/team-workspace | PASS | PASS | PASS | persona=team_member primaryRole=team_member |
| Corporate Owner/Admin | re***r@cleanza.com.tr | corporate_requester | /#/corporate-home | PASS | PASS | PASS | persona=corporate_requester primaryRole=corporate_requester |
| Corporate Request Creator | re***r@cleanza.com.tr | corporate_requester | /#/corporate-home | PASS | PASS | PASS | persona=corporate_requester primaryRole=corporate_requester |
| Corporate Approver | re***r@cleanza.com.tr | corporate_requester | /#/corporate-home | PASS | PASS | PASS | persona=corporate_requester primaryRole=corporate_requester |
| Corporate Finance/Viewer | re***e@cleanza.com.tr | corporate_requester | /#/corporate-home | PASS | PASS | PASS | persona=corporate_requester primaryRole=corporate_requester |
| CRM Super Admin | cr***t@cleanza.com.tr | super_admin | /#/crm-dashboard | PASS | PASS | PASS | staffActive=true crmAccess=true |