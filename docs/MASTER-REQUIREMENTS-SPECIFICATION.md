# FoodVerse Master Requirements and Information Capture Specification

Generated from the app's own data (`src/data/*`). It combines the 12 parts asked for in the Master Information paper. **Honest scope:** this specification says what the platform should capture and what this app already holds. Items marked *Not built yet* are requirements, not features. Retention periods, lawful bases, mandatory or optional choices, access lists and any statutory rate, fine or deadline are left **blank for you or your adviser to set**.

**Governing principle:** FoodVerse must capture not only what happened, but also who did it, when, why, what evidence supports it, who authorised it and what the outcome was. Information is recorded once, linked to the right records and reused.

## 1. Organisation and staffing
The app models staffing as roles and seats. Headcount, reporting lines and the staff responsibility matrix are set by you.

| Role | Seat | Purpose |
|---|---|---|
| Super admin | Super Admin | Everything, including fees, team, access and data. Keep this to one or two trusted people. |
| Executive and governance | Held by the Super Admin | Oversight: approvals, reports and the full accountability record. Cannot change fees or accounts. |
| Technical and security | Platform Admin | System health, integrations and security. No access to money or customer details. |
| Live operations | Operations Admin | Orders, delivery problems, restaurant operations and operational incidents. |
| Restaurant onboarding | Restaurant Admin | Reviews and verifies merchants, chefs and caterers, and decides applications. |
| Merchant success | Restaurant Admin | Restaurant performance, retention and merchant complaints. |
| Courier operations | Operations Admin | Courier onboarding, dispatch, welfare, suspensions and appeals. |
| Food safety | Held by an adviser (restricted) | Hygiene, allergens, food incidents and recalls. The only role besides the Super admin that opens fitness records. |
| Finance | Finance Admin | Money views, payouts, refunds, settlements and reports. |
| Support | Customer Support Admin | People, approvals, verification and disputes. |
| Support lead | Customer Support Admin | Everything support does, plus assigning work and overseeing the desk. |
| Trust and safety | Held by compliance adviser or Super Admin | Fraud and abuse. Recommends restrictions; a second admin approves suspensions. |
| Marketing and campaigns | Marketing Admin | Promotions, notices and loyalty. No access to payments or financial records. |
| Product and analytics | Held by the Platform Admin | Business intelligence and product performance. Read-only. |
| Compliance and privacy | Held by compliance adviser | Regulatory and data protection records, document access and audit evidence. |
| HR manager | Held by the Super Admin (limited module) | People records, leave, attendance, hiring, training and performance. Prepares payroll; finance approves it. |
| Auditor (read-only) | External auditor, time-limited | Independent review of who did what and why. Cannot change anything. Access ends on its expiry date. |

## 2. Administrative roles and permissions

| Power | Super admin | Executive and governance | Technical and security | Live operations | Restaurant onboarding | Merchant success | Courier operations | Food safety | Finance | Support | Support lead | Trust and safety | Marketing and campaigns | Product and analytics | Compliance and privacy | HR manager | Auditor (read-only) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Suspend and restore accounts | yes |  |  |  |  |  | yes |  |  | yes | yes |  |  |  |  |  |  |
| Verify documents | yes |  |  |  | yes |  | yes |  |  | yes | yes |  |  |  |  |  |  |
| Approve applications | yes | yes |  |  | yes |  |  |  |  | yes | yes |  |  |  |  |  |  |
| Resolve disputes and refunds | yes |  |  | yes |  |  |  |  | yes | yes | yes |  |  |  |  |  |  |
| Send notices | yes |  |  |  |  |  |  |  |  | yes | yes |  | yes |  |  |  |  |
| Manage promotions | yes |  |  |  |  |  |  |  |  | yes | yes |  | yes |  |  |  |  |
| Warn accounts | yes |  |  | yes | yes | yes | yes | yes |  | yes | yes | yes |  |  |  |  |  |
| See personal details | yes |  |  |  |  |  |  |  |  | yes | yes | yes |  |  |  | yes |  |
| Second approver for team changes | yes |  |  |  |  |  |  |  |  | yes | yes |  |  |  |  |  |  |
| Assign cases and work | yes |  |  | yes |  |  |  |  |  |  | yes |  |  |  |  |  |  |
| Hold and release payouts | yes |  |  |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |
| Handle refunds | yes |  |  |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |
| Financial reports | yes | yes |  |  |  |  |  |  | yes |  |  |  |  | yes |  |  |  |
| Fees and settings | yes |  |  |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |
| HR records and payroll | yes |  |  |  |  |  |  |  |  |  |  |  |  |  |  | yes |  |
| Review documents | yes |  |  |  | yes |  | yes | yes |  | yes | yes | yes |  |  | yes |  |  |
| Open identity and financial documents | yes |  |  |  | yes |  | yes |  |  | yes | yes |  |  |  | yes |  |  |
| Open food-handler fitness records | yes |  |  |  |  |  |  | yes |  |  |  |  |  |  | yes |  |  |
| Change verification rules | yes |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Agreements, policies and obligations | yes |  |  |  |  |  |  |  |  |  |  |  |  |  | yes |  |  |
| Data protection records | yes |  |  |  |  |  |  |  |  |  |  |  |  |  | yes |  |  |
| Handle data requests | yes |  |  |  |  |  |  |  |  |  |  |  |  |  | yes |  |  |
| Read the audit and accountability records | yes | yes | yes |  |  |  |  |  |  |  |  |  |  |  | yes |  | yes |
| Work shared cases | yes | yes |  | yes | yes | yes | yes | yes | yes | yes | yes | yes |  |  | yes |  |  |
| Review and revoke admin access | yes |  | yes |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| System and integrations | yes |  | yes |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Operate orders | yes |  |  | yes |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Dispatch | yes |  |  | yes |  |  | yes |  |  |  |  |  |  |  |  |  |  |
| Courier management | yes |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |  |  |
| Delivery zones | yes |  |  | yes |  |  | yes |  |  |  |  |  |  |  |  |  |  |
| Incidents | yes |  |  | yes |  |  |  | yes |  |  |  |  |  |  |  |  |  |
| Food safety | yes |  |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |  |
| Merchant success | yes |  |  |  |  | yes |  |  |  |  |  |  |  |  |  |  |  |
| Fraud and trust | yes |  |  |  |  |  |  |  |  |  |  | yes |  |  |  |  |  |
| Business analytics | yes |  |  |  |  |  |  |  |  |  |  |  |  | yes |  |  |  |
| Ask for a refund | yes |  |  | yes |  |  |  |  | yes | yes | yes |  |  |  |  |  |  |
| Approve a refund | yes |  |  |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |
| Pay out a refund and close the day | yes |  |  |  |  |  |  |  | yes |  |  |  |  |  |  |  |  |
| Edit the information register | yes |  |  |  |  |  |  |  |  |  |  |  |  |  | yes |  |  |
| Edit restaurant profiles, branches and menu detail | yes |  |  |  | yes | yes |  |  |  |  |  |  |  |  |  |  |  |

## 3. Registration questions and document requirements
Levels: Core, Conditional, Optional, Risk-based. The app lists requirements; whether each is mandatory for a given business type is for you or your adviser to confirm with the relevant authority.

### Customer
Activation: Contact verified

| Requirement | Level |
|---|---|
| Mobile number verified by one-time code | Core |
| Email address verified | Core |
| Delivery address | Core |
| Government ID | Conditional |
| Date of birth or age check | Conditional |
| Profile photograph | Optional |

### Courier
Activation: Identity, the right licence for the vehicle, vehicle papers or owner permission, insurance and safety acknowledgement

| Requirement | Level |
|---|---|
| National ID card or NIN slip | Core |
| Second official ID (passport, driving licence or other accepted ID) | Core |
| Live selfie matched to the ID | Core |
| Recent passport photograph | Core |
| Residential address | Core |
| Emergency contact | Core |
| Proof of residential address | Conditional |
| Guarantor details | Optional |
| Police clearance or background check | Risk-based |
| Driving licence of the right class | Core |
| Vehicle registration and vehicle licence | Core |
| Proof of ownership, or the owner’s authorisation letter | Core |
| Vehicle insurance suitable for delivery use | Core |
| Roadworthiness certificate | Conditional |
| Local commercial transport permit | Conditional |
| Rider safety training record and equipment checklist | Core |
| Signed courier agreement | Core |
| Privacy notice acknowledged | Core |
| Bank account verification | Core |

### Restaurant
Activation: Business identity, premises and food safety checks, bank verification

| Requirement | Level |
|---|---|
| CAC certificate or business name registration | Core |
| CAC status report or certified extract | Core |
| Owner's or director's government ID | Core |
| Beneficial ownership information | Risk-based |
| Authorisation letter for a representative | Conditional |
| Tax ID | Core |
| Business address evidence | Core |
| Bank account verification | Core |
| Food premises registration or operating permit | Core |
| Premises hygiene inspection record | Core |
| Fumigation or pest control certificate | Core |
| Water quality analysis | Conditional |
| Fire safety evidence | Conditional |
| Food safety and hygiene policy | Core |
| Food-handler fitness records for kitchen staff | Core |
| Food hygiene training records | Core |
| HACCP-based food safety plan | Conditional |
| NAFDAC registration or listing for packaged products | Conditional |
| Menu with ingredients and allergen information | Core |
| Signed merchant and settlement agreement | Core |

### Chef
Activation: Identity, food-handler fitness and restaurant link

| Requirement | Level |
|---|---|
| Government ID | Core |
| Passport photograph | Core |
| Food-handler fitness record | Core |
| Food hygiene training certificate | Core |
| Allergen-handling training record | Core |
| Kitchen inspection | Conditional |
| Link to an approved restaurant, or independent food-business onboarding | Core |
| HACCP training certificate | Conditional |
| Culinary qualification or portfolio | Optional |
| Chef code of conduct signed | Core |

### Caterer
Activation: Business, premises, food-handler records and capacity

| Requirement | Level |
|---|---|
| CAC certificate or business name registration | Core |
| CAC status report or certified extract | Core |
| Owner's or director's government ID | Core |
| Beneficial ownership information | Risk-based |
| Authorisation letter for a representative | Conditional |
| Tax ID | Core |
| Business address evidence | Core |
| Bank account verification | Core |
| Food premises registration or operating permit | Core |
| Premises hygiene inspection record | Core |
| Fumigation or pest control certificate | Core |
| Water quality analysis | Conditional |
| Fire safety evidence | Conditional |
| Food safety and hygiene policy | Core |
| Food-handler fitness records for kitchen staff | Core |
| Food hygiene training records | Core |
| HACCP-based food safety plan | Conditional |
| Preparation capacity statement | Core |
| Equipment inventory | Core |
| Food transport plan with temperature control | Core |
| Staff and chef register | Core |
| Cancellation and refund policy | Core |
| Public or product liability insurance | Conditional |
| Event venue approval | Conditional |
| NAFDAC registration for packaged products | Conditional |
| Signed catering agreement | Core |

### Business partner
Activation: Legal identity, authorised representative and signed agreement

| Requirement | Level |
|---|---|
| CAC registration (or ID for an individual) | Core |
| CAC status report or certified extract | Core |
| Tax ID | Conditional |
| Company profile | Core |
| Directors and ownership information | Core |
| Authorised representative's ID | Core |
| Board resolution or authorisation letter | Core |
| Business address evidence | Core |
| Bank account verification | Core |
| Signed partnership agreement | Core |
| Non-disclosure agreement | Conditional |

## 4. Information and data fields
576 fields in 21 areas. Full detail: `MASTER-INFORMATION-REGISTER.csv`. Summary:

| # | Area | Domain | Priority | Class | Fields | Built | Partly | Not yet |
|---|---|---|---|---|---|---|---|---|
| 1 | Customer information and preferences | People and identity | P1 | Restricted personal | 28 | 9 | 6 | 13 |
| 2 | Restaurant information and business operations | Businesses and merchants | P0 | Confidential | 42 | 38 | 3 | 1 |
| 3 | Food, menu and product information | Food and catalogue | P0 | Internal business | 33 | 24 | 9 | 0 |
| 4 | Order and transaction information | Orders and transactions | P0 | Confidential | 47 | 29 | 16 | 2 |
| 5 | Payment, finance and accounting information | Finance and accounting | P0 | Highly restricted | 29 | 16 | 13 | 0 |
| 6 | Delivery, logistics and geographical information | Delivery and logistics | P0 | Restricted personal | 28 | 17 | 6 | 5 |
| 7 | Restaurant inventory and supply chain | Businesses and merchants | P2 | Internal business | 18 | 0 | 1 | 17 |
| 8 | Customer support, complaints and dispute information | Customer experience | P1 | Restricted personal | 30 | 11 | 4 | 15 |
| 9 | Food safety, quality and incident information | Risk and compliance | P1 | Restricted personal | 30 | 15 | 8 | 7 |
| 10 | Rider, restaurant and partner performance | Businesses and merchants | P1 | Confidential | 12 | 0 | 2 | 10 |
| 11 | Marketing, promotions and customer acquisition | Marketing and growth | P2 | Internal business | 27 | 6 | 0 | 21 |
| 12 | AI and FoodVerse intelligence information | AI and intelligence | P2 | Restricted personal | 32 | 2 | 0 | 30 |
| 13 | Employee and internal workforce information | Workforce and HR | P1 | Restricted personal | 21 | 18 | 2 | 1 |
| 14 | Legal, compliance and regulatory information | Risk and compliance | P1 | Confidential | 19 | 6 | 5 | 8 |
| 15 | Security, access and administrative activity | Governance, security and audit | P0 | Highly restricted | 30 | 20 | 9 | 1 |
| 16 | Communication and notification information | Customer experience | P1 | Confidential | 30 | 3 | 8 | 19 |
| 17 | Ratings, reviews and feedback | Customer experience | P1 | Confidential | 23 | 11 | 2 | 10 |
| 18 | Business strategy, revenue and management information | Reporting and decision intelligence | P2 | Confidential | 42 | 3 | 14 | 25 |
| 19 | Platform configuration and service management | System configuration | P0 | Confidential | 21 | 12 | 8 | 1 |
| 20 | Data governance, privacy and information lifecycle | Governance, security and audit | P1 | Restricted personal | 18 | 11 | 4 | 3 |
| 21 | Special circumstances (structured workflows) | Orders and transactions | P2 | Confidential | 16 | 0 | 3 | 13 |

### Sensitivity classes

1. Public
2. Internal business
3. Confidential
4. Restricted personal
5. Highly restricted

## 5. Business and operational workflows
Structured workflows, not extra text boxes (area 21):

- Scheduled order: date, time, preparation deadline, confirmation
- Bulk order: quantity, recipients, delivery, payment responsibility
- Group order: organiser, participants, selections, payment split
- Corporate order: company account, requester, purchase order, billing
- Gift order: sender, recipient, instructions, message
- Surprise delivery: contact procedure, confidentiality
- Birthday order: occasion date, preferences, instructions
- Food substitution: original, replacement, customer approval
- Partial fulfilment: items missing and delivered, adjustment
- Restaurant closure: reason, affected orders, notification
- Delivery accident: details, response, insurance
- Food contamination: food, batch, restaurant, customers, investigation
- Payment dispute: reference, evidence, outcome
- Service outage: services, start, impact, recovery
- Lost property: description, order, recovery
- Customer account takeover: incident, account, recovery

Order life cycle and exceptions are fields of area 4. Food-safety incident playbooks exist for allergen, illness, hygiene and foreign-object incidents (editable steps).

## 6. Financial and transaction records

### Order and transaction information
Every change should be timestamped and attributable to a person or system.

| Field | Status |
|---|---|
| Order ID | Built |
| Customer ID | Built |
| Restaurant ID | Built |
| Branch ID (order) | Built |
| Assigned rider ID | Built |
| Order date and time | Built |
| Order source (web, mobile, AI assistant) | Partly built |
| Order type (delivery, pickup, scheduled) | Partly built |
| Food items ordered | Built |
| Quantity | Built |
| Portion size ordered | Built |
| Customisation and add-ons | Built |
| Special instructions | Built |
| Unit prices | Built |
| Discounts applied | Built |
| Taxes | Partly built |
| Packaging charges | Built |
| Food subtotal | Built |
| Delivery charge | Built |
| Service fee | Partly built |
| Promotional contributions | Built |
| Tip | Built |
| Total payable | Built |
| Amount paid | Partly built |
| Outstanding balance | Built |
| Restaurant acceptance time | Partly built |
| Preparation start time | Partly built |
| Preparation completion time | Partly built |
| Rider assignment time | Partly built |
| Pickup time | Partly built |
| Estimated delivery time | Partly built |
| Actual delivery time | Partly built |
| Delivery confirmation (PIN) | Built |
| Customer confirmation or proof of delivery | Not built yet |
| Cancellation information | Built |
| Restaurant rejection | Built |
| Payment failure | Partly built |
| Customer cancellation | Built |
| Restaurant cancellation | Built |
| Rider cancellation | Partly built |
| Delayed preparation | Partly built |
| Delivery failure | Partly built |
| Missing or incorrect food report | Built |
| Damaged packaging report | Not built yet |
| Refund | Built |
| Dispute | Built |
| Change history (who, when) | Built |

### Payment, finance and accounting information
Use an auditable double-entry approach or a suitable accounting system. Never rely on editable totals alone.

| Field | Status |
|---|---|
| Payment transaction ID | Built |
| Order ID (payment) | Built |
| Payment provider | Partly built |
| Payment method | Built |
| Payment reference | Partly built |
| Transaction status | Built |
| Amount authorised | Partly built |
| Amount captured | Partly built |
| Amount reversed | Partly built |
| Refund amount | Built |
| Gateway fees | Partly built |
| Restaurant commission | Built |
| Delivery fees | Built |
| Rider earnings | Built |
| Platform revenue | Built |
| Promotional subsidy | Built |
| Tax amounts | Partly built |
| Settlement reference | Partly built |
| Settlement date | Partly built |
| Reconciliation status | Partly built |
| Chargeback information | Partly built |
| Ledger: customer payments | Built |
| Ledger: restaurant earnings | Built |
| Ledger: rider earnings | Built |
| Ledger: platform revenue | Built |
| Ledger: promotional expenses | Built |
| Ledger: refunds and reversals | Built |
| Ledger: payment gateway charges | Partly built |
| Ledger: taxes and statutory liabilities | Partly built |

Ledgers the paper asks for: customer payments, restaurant earnings, rider earnings, platform revenue, promotional expenses, refunds and reversals, gateway charges, taxes and statutory liabilities. An auditable double-entry approach or a suitable accounting system is required; **tax rules are for an accountant**.

## 7. Governance, compliance and security

### Security, access and administrative activity
Audit logs must be tamper-resistant and protected from ordinary administrator deletion.

| Field | Class | Status |
|---|---|---|
| Admin user ID | Highly restricted | Built |
| Login timestamp | Restricted personal | Built |
| Logout timestamp | Highly restricted | Built |
| Login success or failure | Restricted personal | Built |
| Authentication method | Highly restricted | Built |
| MFA status | Restricted personal | Built |
| Session information | Restricted personal | Partly built |
| Device and security signals | Restricted personal | Partly built |
| IP address (where justified) | Restricted personal | Not built yet |
| Accessed module | Highly restricted | Built |
| Action performed | Highly restricted | Built |
| Previous value | Highly restricted | Partly built |
| New value | Highly restricted | Partly built |
| Reason for change | Highly restricted | Built |
| Approval reference | Highly restricted | Built |
| Approving administrator | Highly restricted | Built |
| Failed access attempts | Highly restricted | Partly built |
| Permission changes | Highly restricted | Built |
| Security incidents | Highly restricted | Partly built |
| Account lockouts | Highly restricted | Built |
| Emergency access usage | Highly restricted | Built |
| Full approval chain for sensitive actions | Highly restricted | Built |
| Approval chain: settlement account change | Highly restricted | Partly built |
| Approval chain: large refund | Highly restricted | Built |
| Approval chain: suspending a restaurant | Highly restricted | Built |
| Approval chain: commission change | Highly restricted | Built |
| Approval chain: payment settings change | Highly restricted | Partly built |
| Approval chain: sensitive data export | Highly restricted | Partly built |
| Approval chain: another admin’s permissions | Highly restricted | Built |
| Tamper-resistant audit log (hash chain) | Highly restricted | Built |

### Legal, compliance and regulatory information
Obligations differ by business type, for example a packaged food maker versus a restaurant selling fresh meals. Confirm each with the authority or your adviser.

| Field | Class | Status |
|---|---|---|
| Applicable regulatory authority | Confidential | Built |
| Regulatory requirement | Confidential | Built |
| Business activity affected | Confidential | Partly built |
| Responsible compliance officer | Confidential | Not built yet |
| Compliance status | Confidential | Built |
| Effective date | Confidential | Partly built |
| Renewal deadline | Confidential | Partly built |
| Inspection history | Confidential | Not built yet |
| Regulatory correspondence | Confidential | Not built yet |
| Compliance findings | Confidential | Not built yet |
| Corrective actions (compliance) | Confidential | Not built yet |
| Outstanding obligations | Confidential | Built |
| Legal disputes | Confidential | Not built yet |
| Contractual obligations | Confidential | Partly built |
| Contract renewal dates | Confidential | Partly built |
| Insurance coverage | Confidential | Not built yet |
| Policy version accepted | Confidential | Built |
| Date of acceptance | Confidential | Built |
| Regulatory applicability register | Confidential | Not built yet |

### Data governance, privacy and information lifecycle
Marketing consent is not consent to unrelated processing. Deleting an account should start the deletion or anonymisation workflow, subject to legal retention duties.

| Field | Class | Status |
|---|---|---|
| Data category | Restricted personal | Built |
| Data owner or responsible department | Restricted personal | Built |
| Purpose of collection | Restricted personal | Built |
| Lawful processing basis | Restricted personal | Partly built |
| Collection source | Restricted personal | Partly built |
| Consent record | Restricted personal | Built |
| Access classification | Restricted personal | Built |
| Authorised personnel | Restricted personal | Partly built |
| Sharing recipients | Restricted personal | Not built yet |
| Retention period | Restricted personal | Built |
| Retention start date | Restricted personal | Partly built |
| Deletion or anonymisation date | Restricted personal | Built |
| Marketing consent kept separate from other processing | Restricted personal | Not built yet |
| Data subject requests | Restricted personal | Built |
| Access and correction requests | Restricted personal | Built |
| Data breach records | Restricted personal | Built |
| Third-party processing arrangements | Restricted personal | Built |
| Cross-border transfer information | Restricted personal | Not built yet |

### Platform configuration and service management
Every important configuration change needs a version, effective date, responsible administrator and approval history.

| Field | Class | Status |
|---|---|---|
| Geography: countries, states, cities, neighbourhoods | Confidential | Partly built |
| Delivery zones (configuration) | Confidential | Built |
| Supported currencies and display rules | Confidential | Partly built |
| Tax rates | Confidential | Built |
| Pricing: fees, commissions and rules | Confidential | Built |
| Platform and regional operating hours | Confidential | Partly built |
| Minimum and maximum order limits | Confidential | Built |
| Delivery rules | Confidential | Partly built |
| Payment methods and provider settings | Highly restricted | Partly built |
| Refund eligibility and approval thresholds | Confidential | Built |
| Account and verification requirements | Confidential | Partly built |
| Notification templates and triggers | Confidential | Partly built |
| Promotion rules and restrictions | Confidential | Built |
| Authentication and access policies | Confidential | Partly built |
| AI model configuration and permitted capabilities | Confidential | Not built yet |
| Support escalation rules and service hours | Confidential | Built |
| Maintenance schedules and downtime announcements | Confidential | Built |
| Configuration version | Confidential | Built |
| Effective date | Confidential | Built |
| Responsible administrator | Confidential | Built |
| Approval history | Confidential | Built |

## 8. Food safety and quality management

### Food safety, quality and incident information


| Field | Status |
|---|---|
| Restaurant inspection dates | Built |
| Inspection officer | Built |
| Inspection results | Built |
| Hygiene assessment scores | Built |
| Food handler compliance status | Partly built |
| Food storage inspection results | Built |
| Temperature records | Built |
| Pest control records | Built |
| Cleaning schedules | Not built yet |
| Water quality test results | Not built yet |
| Food safety training records | Not built yet |
| Food-related complaints | Built |
| Suspected contamination incidents | Built |
| Allergen incidents | Built |
| Food recall records | Not built yet |
| Corrective and preventive actions | Partly built |
| Follow-up inspection results | Not built yet |
| Incident reference | Built |
| Incident date and time | Built |
| Incident location | Partly built |
| People and businesses involved | Built |
| Food items involved | Partly built |
| Description of what happened | Built |
| Evidence | Partly built |
| Immediate response (playbook) | Built |
| Investigation findings | Partly built |
| Root cause | Not built yet |
| Corrective action | Partly built |
| Preventive action | Not built yet |
| Closure approval | Partly built |

### Food, menu and product information
Keep verified laboratory or supplier nutrition separate from estimates. Do not present unverified values as guaranteed.

| Field | Status |
|---|---|
| Food ID | Built |
| Food name | Built |
| Category and subcategory | Built |
| Description and ingredients | Built |
| Cuisine and food type | Built |
| Meal category | Built |
| Base price | Built |
| Applicable taxes | Partly built |
| Discounts | Partly built |
| Portions (small, medium, large) | Built |
| Add-ons and extras | Built |
| Substitutions | Built |
| Allergens | Built |
| Cross-contact warnings | Built |
| Dietary claims (vegetarian, vegan) | Partly built |
| Nutrition values (verified or estimated) | Partly built |
| Main photograph | Partly built |
| Additional photographs | Built |
| Availability (available, sold out) | Built |
| Preparation time | Built |
| Kitchen instructions | Built |
| Packaging type | Built |
| Storage and temperature requirements | Built |
| Ingredient suppliers and batch details | Built |
| Customer ratings and quality complaints | Built |
| Menu price change history | Built |
| Menu version history | Built |
| Ingredient substitution history | Partly built |
| Seasonal menu schedule | Built |
| Food item approval and takedown | Built |
| Duplicate menu detection | Partly built |
| Restricted product management | Partly built |
| Food recall management | Partly built |

## 9. AI and intelligence requirements
The assistant must not place an order, change payment details or commit a customer without confirmation. Do not keep whole conversations indefinitely.

| Field | Priority |
|---|---|
| Conversation reference | P2 |
| Customer reference (AI) | P2 |
| Session date and time | P2 |
| Interaction type | P2 |
| Input category (text, voice, image) | P2 |
| Requested outcome | P2 |
| AI response | P2 |
| Recommended food items | P2 |
| Recommended restaurants | P2 |
| Recommendation accepted or rejected | P2 |
| User feedback on AI | P2 |
| Escalation to human support | P2 |
| Response time | P2 |
| Token consumption | P2 |
| API cost | P2 |
| Error rate | P2 |
| Hallucination reports | P2 |
| Recommendation relevance | P2 |
| Failed searches | P2 |
| Order conversion from recommendations | P2 |
| Safety policy violations | P2 |
| Model version | P2 |
| Prompt and configuration version | P2 |
| Approved AI capabilities | P2 |
| Restricted actions | P2 |
| Model provider | P2 |
| Model version history | P2 |
| Human approval requirements | P2 |
| Data handling rules | P2 |
| Evaluation results | P2 |
| AI incident records | P2 |
| Correction history | P2 |

## 10. Admin dashboard modules

- Overview
- My work
- Account security
- Exception centre
- Live monitor
- Rider locations
- Approvals
- Disputes
- Cases
- Menu moderation
- Courier welfare
- Courier operations
- Dispatch places
- Auto-dispatch
- Reserved shifts
- Grades and probation
- Fleet services
- Delivery zones
- Compensation and targets
- Fraud and trust
- Review moderation
- Governance
- Information register
- Record books
- Performance profiles
- Communication log
- Ledger
- Restaurant profiles
- Business KPIs
- Rewards and loyalty
- Service command centre
- Support desk
- Messages
- Team chat
- Meetings
- Team activity
- Assistant
- Transactions
- Refunds
- Pricing governance
- Payouts
- Reports
- Profit and tax
- People
- HR and staff
- Food orders
- Kitchen board
- Stock and recipes
- Chef bookings
- Catering
- Partners
- Promotions
- Notices
- Fees and settings
- Admin team
- Live server
- Audit log
- Data
- Accountability centre
- Safety and fraud checks
- Access review
- Verification centre
- Legal and agreements
- Data protection
- Registers
- Analytics lab
- Home
- Needs attention
- Support
- keydown

## 11. Database entities and relationships
Each area names the records it connects to (record once, link everywhere):

| Area | Related records | Domain |
|---|---|---|
| 1. Customer information and preferences | Customer profile, orders, support cases | People and identity |
| 2. Restaurant information and business operations | Branches, menu, settlement, verification documents | Businesses and merchants |
| 3. Food, menu and product information | Restaurant, order items, reviews, recalls | Food and catalogue |
| 4. Order and transaction information | Customer, restaurant, branch, rider, payment, refund, case | Orders and transactions |
| 5. Payment, finance and accounting information | Order, settlement, refund, chargeback, ledger | Finance and accounting |
| 6. Delivery, logistics and geographical information | Order, rider, zone, incident | Delivery and logistics |
| 7. Restaurant inventory and supply chain | Menu, suppliers, food safety | Businesses and merchants |
| 8. Customer support, complaints and dispute information | Customer, order, payment, refund, evidence | Customer experience |
| 9. Food safety, quality and incident information | Restaurant, food item, customer, complaint, recall | Risk and compliance |
| 10. Rider, restaurant and partner performance | Orders, complaints, incidents, reviews | Businesses and merchants |
| 11. Marketing, promotions and customer acquisition | Orders, customers, loyalty | Marketing and growth |
| 12. AI and FoodVerse intelligence information | Customer, recommendations, orders, support | AI and intelligence |
| 13. Employee and internal workforce information | Admin accounts, roles, access review | Workforce and HR |
| 14. Legal, compliance and regulatory information | Documents, agreements, privacy, incidents | Risk and compliance |
| 15. Security, access and administrative activity | Admin users, approvals, audit log | Governance, security and audit |
| 16. Communication and notification information | Recipient, triggering event, consent | Customer experience |
| 17. Ratings, reviews and feedback | Verified order, restaurant, rider | Customer experience |
| 18. Business strategy, revenue and management information | Orders, finance, HR, marketing | Reporting and decision intelligence |
| 19. Platform configuration and service management | Approvals, audit, pricing, zones | System configuration |
| 20. Data governance, privacy and information lifecycle | All records | Governance, security and audit |
| 21. Special circumstances (structured workflows) | Order, customer, restaurant, payment | Orders and transactions |

Worked example: a complaint about an incorrect order links the customer, restaurant and branch, order, food items, rider, payment transaction, evidence, support ticket, investigation, refund or compensation and final resolution.

## 12. MVP versus future phases

| Priority | Meaning | Areas |
|---|---|---|
| P0 | Needed for a responsible launch | 2. Restaurant information and business operations; 3. Food, menu and product information; 4. Order and transaction information; 5. Payment, finance and accounting information; 6. Delivery, logistics and geographical information; 15. Security, access and administrative activity; 19. Platform configuration and service management |
| P1 | Basic version at launch | 1. Customer information and preferences; 8. Customer support, complaints and dispute information; 9. Food safety, quality and incident information; 10. Rider, restaurant and partner performance; 13. Employee and internal workforce information; 14. Legal, compliance and regulatory information; 16. Communication and notification information; 17. Ratings, reviews and feedback; 20. Data governance, privacy and information lifecycle |
| P2 | After launch | 7. Restaurant inventory and supply chain; 11. Marketing, promotions and customer acquisition; 12. AI and FoodVerse intelligence information; 18. Business strategy, revenue and management information; 21. Special circumstances (structured workflows) |
| P3 | Later | none assigned yet |

Priorities for areas follow the paper's section 23 where it maps and are otherwise a proposal for you to confirm.

## Gaps and open decisions for you or your adviser
- Retention periods, lawful processing bases and cross-border transfer rules.
- Which documents are mandatory for each business type (for example packaged food versus fresh meals), confirmed with the authority.
- Staff responsibility matrix: owner, reviewer and approver for each activity.
- Ledger design or accounting system choice.
- Which fields are mandatory versus optional.
