# FoodVerse Master Information Register

Generated from `src/data/register.js`. Retention periods, mandatory or optional choices, access lists, verification rules and lawful bases are **left blank for you or your adviser to set**. Priorities follow your paper where it maps and are otherwise a proposal. Sensitivity levels are proposed starting points.

## Classification levels
1. Public
2. Internal business
3. Confidential
4. Restricted personal
5. Highly restricted

## Priorities
- P0: Needed for a responsible launch
- P1: Basic version at launch
- P2: After launch
- P3: Later

## Coverage in this app
| # | Area | Priority | Fields | Built | Partly | Not built |
|---|---|---|---|---|---|---|
| 1 | Customer information and preferences | P1 | 28 | 9 | 6 | 13 |
| 2 | Restaurant information and business operations | P0 | 42 | 38 | 3 | 1 |
| 3 | Food, menu and product information | P0 | 33 | 24 | 9 | 0 |
| 4 | Order and transaction information | P0 | 47 | 29 | 16 | 2 |
| 5 | Payment, finance and accounting information | P0 | 29 | 16 | 13 | 0 |
| 6 | Delivery, logistics and geographical information | P0 | 28 | 17 | 6 | 5 |
| 7 | Restaurant inventory and supply chain | P2 | 18 | 0 | 1 | 17 |
| 8 | Customer support, complaints and dispute information | P1 | 30 | 11 | 4 | 15 |
| 9 | Food safety, quality and incident information | P1 | 30 | 15 | 8 | 7 |
| 10 | Rider, restaurant and partner performance | P1 | 12 | 0 | 2 | 10 |
| 11 | Marketing, promotions and customer acquisition | P2 | 27 | 6 | 0 | 21 |
| 12 | AI and FoodVerse intelligence information | P2 | 32 | 2 | 0 | 30 |
| 13 | Employee and internal workforce information | P1 | 21 | 18 | 2 | 1 |
| 14 | Legal, compliance and regulatory information | P1 | 19 | 6 | 5 | 8 |
| 15 | Security, access and administrative activity | P0 | 30 | 20 | 9 | 1 |
| 16 | Communication and notification information | P1 | 30 | 3 | 8 | 19 |
| 17 | Ratings, reviews and feedback | P1 | 23 | 11 | 2 | 10 |
| 18 | Business strategy, revenue and management information | P2 | 42 | 3 | 14 | 25 |
| 19 | Platform configuration and service management | P0 | 21 | 12 | 8 | 1 |
| 20 | Data governance, privacy and information lifecycle | P1 | 18 | 11 | 4 | 3 |
| 21 | Special circumstances (structured workflows) | P2 | 16 | 0 | 3 | 13 |

## 1. Customer information and preferences
*Priority P1 · department: Customer experience · usual source: Customer*

> Optional preferences must stay genuinely optional. Allergy and health information needs extra safeguards. Never infer a medical condition from food choices.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-01-001 | Preferred name | Text | Restricted personal | Built | People |
| FV-01-002 | Preferred language | Text | Restricted personal | Built | People |
| FV-01-003 | Preferred currency | Text | Restricted personal | Not built yet | People |
| FV-01-004 | Saved delivery addresses | Text | Restricted personal | Built | People |
| FV-01-005 | Address type (home, office, other) | Text | Restricted personal | Partly built | People |
| FV-01-006 | Delivery instructions | Text | Restricted personal | Built | People |
| FV-01-007 | Preferred delivery method | Text | Restricted personal | Not built yet | People |
| FV-01-008 | Preferred payment method | Text | Highly restricted | Partly built | People |
| FV-01-009 | Favourite restaurants | Text | Restricted personal | Not built yet | People |
| FV-01-010 | Favourite food items | Text | Restricted personal | Not built yet | People |
| FV-01-011 | Food preferences | Choice | Restricted personal | Partly built | People |
| FV-01-012 | Preferred portion sizes | Text | Restricted personal | Not built yet | People |
| FV-01-013 | Dietary preferences and goals | Choice | Highly restricted | Built | People |
| FV-01-014 | Allergen avoidance information | Text | Highly restricted | Built | People |
| FV-01-015 | Preferred notification channels | Text | Restricted personal | Partly built | People |
| FV-01-016 | Marketing communication preferences | Choice | Restricted personal | Built | People |
| FV-01-017 | Accessibility preferences | Choice | Restricted personal | Partly built | People |
| FV-01-018 | Customer support preferences | Choice | Restricted personal | Built | People |
| FV-01-019 | Order frequency (derived) | Number | Restricted personal | Not built yet | People |
| FV-01-020 | Average order value (derived) | Money | Restricted personal | Not built yet | People |
| FV-01-021 | Favourite cuisines (derived) | Text | Internal business | Not built yet | People |
| FV-01-022 | Reorder frequency (derived) | Number | Restricted personal | Not built yet | People |
| FV-01-023 | Order cancellation pattern (derived) | Text | Restricted personal | Not built yet | People |
| FV-01-024 | Preferred ordering times (derived) | Date or time | Restricted personal | Not built yet | People |
| FV-01-025 | Promotion usage (derived) | Text | Restricted personal | Partly built | People |
| FV-01-026 | Customer inactivity (derived) | Text | Restricted personal | Not built yet | People |
| FV-01-027 | Restaurant preferences (derived) | Choice | Restricted personal | Built | People |
| FV-01-028 | Loyalty activity (derived) | Text | Restricted personal | Not built yet | People |

## 2. Restaurant information and business operations
*Priority P0 · department: Restaurant onboarding · usual source: Restaurant*

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-02-001 | Restaurant display name | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-002 | Legal business name | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-003 | Trading name | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-004 | Restaurant description | Text | Internal business | Built | Restaurant profiles, Partners, Verification |
| FV-02-005 | Restaurant category | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-006 | Cuisine specialisations | Text | Internal business | Built | Restaurant profiles, Partners, Verification |
| FV-02-007 | Number of branches | Number | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-008 | Years of operation | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-009 | Ownership and management structure | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-010 | Restaurant operating model | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-011 | Customer service contact | Text | Restricted personal | Built | Restaurant profiles, Partners, Verification |
| FV-02-012 | Escalation contact | Text | Restricted personal | Built | Restaurant profiles, Partners, Verification |
| FV-02-013 | Branch ID | Identifier | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-014 | Branch physical address | Text | Restricted personal | Built | Restaurant profiles, Partners, Verification |
| FV-02-015 | Branch GPS coordinates | Location | Restricted personal | Built | Restaurant profiles, Partners, Verification |
| FV-02-016 | Branch operating hours | Date or time | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-017 | Holiday schedules | Date or time | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-018 | Service availability | Choice | Confidential | Not built yet | Restaurant profiles, Partners, Verification |
| FV-02-019 | Delivery coverage | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-020 | Pickup availability | Choice | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-021 | Dine-in availability | Choice | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-022 | Branch manager | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-023 | Branch contact information | Text | Restricted personal | Built | Restaurant profiles, Partners, Verification |
| FV-02-024 | Kitchen opening and closing times | Date or time | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-025 | Maximum daily order capacity | Number | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-026 | Maximum simultaneous orders | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-027 | Average preparation time | Date or time | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-028 | Food preparation workflow | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-029 | Kitchen equipment capacity | Number | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-030 | Ingredient sourcing arrangements | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-031 | Food storage arrangements | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-032 | Packaging procedures | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-033 | Kitchen operating status | Choice | Confidential | Partly built | Restaurant profiles, Partners, Verification |
| FV-02-034 | Commission agreement | Money | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-035 | Restaurant subscription plan | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-036 | Service charges | Money | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-037 | Applicable taxes | Money | Confidential | Partly built | Restaurant profiles, Partners, Verification |
| FV-02-038 | Settlement frequency | Number | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-039 | Settlement account | Number | Highly restricted | Partly built | Restaurant profiles, Partners, Verification |
| FV-02-040 | Refund responsibility arrangement | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-041 | Promotional contribution arrangement | Text | Confidential | Built | Restaurant profiles, Partners, Verification |
| FV-02-042 | Contract start and renewal dates | Date or time | Confidential | Built | Restaurant profiles, Partners, Verification |

## 3. Food, menu and product information
*Priority P0 · department: Merchant success · usual source: Restaurant*

> Keep verified laboratory or supplier nutrition separate from estimates. Do not present unverified values as guaranteed.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-03-001 | Food ID | Identifier | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-002 | Food name | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-003 | Category and subcategory | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-004 | Description and ingredients | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-005 | Cuisine and food type | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-006 | Meal category | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-007 | Base price | Money | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-008 | Applicable taxes | Money | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-009 | Discounts | Money | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-010 | Portions (small, medium, large) | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-011 | Add-ons and extras | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-012 | Substitutions | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-013 | Allergens | Text | Highly restricted | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-014 | Cross-contact warnings | Text | Restricted personal | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-015 | Dietary claims (vegetarian, vegan) | Text | Highly restricted | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-016 | Nutrition values (verified or estimated) | Money | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-017 | Main photograph | File | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-018 | Additional photographs | File | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-019 | Availability (available, sold out) | Choice | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-020 | Preparation time | Date or time | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-021 | Kitchen instructions | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-022 | Packaging type | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-023 | Storage and temperature requirements | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-024 | Ingredient suppliers and batch details | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-025 | Customer ratings and quality complaints | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-026 | Menu price change history | Money | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-027 | Menu version history | Text | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-028 | Ingredient substitution history | Text | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-029 | Seasonal menu schedule | Date or time | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-030 | Food item approval and takedown | Choice | Internal business | Built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-031 | Duplicate menu detection | Text | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-032 | Restricted product management | Text | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |
| FV-03-033 | Food recall management | Text | Internal business | Partly built | Restaurant profiles (menu detail), Menu moderation |

## 4. Order and transaction information
*Priority P0 · department: Operations · usual source: System*

> Every change should be timestamped and attributable to a person or system.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-04-001 | Order ID | Identifier | Confidential | Built | Orders, Transactions |
| FV-04-002 | Customer ID | Identifier | Confidential | Built | Orders, Transactions |
| FV-04-003 | Restaurant ID | Identifier | Confidential | Built | Orders, Transactions |
| FV-04-004 | Branch ID (order) | Identifier | Confidential | Built | Orders, Transactions |
| FV-04-005 | Assigned rider ID | Identifier | Confidential | Built | Orders, Transactions |
| FV-04-006 | Order date and time | Date or time | Confidential | Built | Orders, Transactions |
| FV-04-007 | Order source (web, mobile, AI assistant) | Text | Confidential | Partly built | Orders, Transactions |
| FV-04-008 | Order type (delivery, pickup, scheduled) | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-009 | Food items ordered | Text | Confidential | Built | Orders, Transactions |
| FV-04-010 | Quantity | Number | Confidential | Built | Orders, Transactions |
| FV-04-011 | Portion size ordered | Text | Confidential | Built | Orders, Transactions |
| FV-04-012 | Customisation and add-ons | Text | Confidential | Built | Orders, Transactions |
| FV-04-013 | Special instructions | Text | Confidential | Built | Orders, Transactions |
| FV-04-014 | Unit prices | Money | Confidential | Built | Orders, Transactions |
| FV-04-015 | Discounts applied | Money | Confidential | Built | Orders, Transactions |
| FV-04-016 | Taxes | Money | Confidential | Partly built | Orders, Transactions |
| FV-04-017 | Packaging charges | Money | Confidential | Built | Orders, Transactions |
| FV-04-018 | Food subtotal | Money | Confidential | Built | Orders, Transactions |
| FV-04-019 | Delivery charge | Money | Confidential | Built | Orders, Transactions |
| FV-04-020 | Service fee | Money | Confidential | Partly built | Orders, Transactions |
| FV-04-021 | Promotional contributions | Text | Confidential | Built | Orders, Transactions |
| FV-04-022 | Tip | Money | Confidential | Built | Orders, Transactions |
| FV-04-023 | Total payable | Money | Confidential | Built | Orders, Transactions |
| FV-04-024 | Amount paid | Money | Confidential | Partly built | Orders, Transactions |
| FV-04-025 | Outstanding balance | Money | Confidential | Built | Orders, Transactions |
| FV-04-026 | Restaurant acceptance time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-027 | Preparation start time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-028 | Preparation completion time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-029 | Rider assignment time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-030 | Pickup time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-031 | Estimated delivery time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-032 | Actual delivery time | Date or time | Confidential | Partly built | Orders, Transactions |
| FV-04-033 | Delivery confirmation (PIN) | Yes or no | Confidential | Built | Orders, Transactions |
| FV-04-034 | Customer confirmation or proof of delivery | Yes or no | Confidential | Not built yet | Orders, Transactions |
| FV-04-035 | Cancellation information | Text | Confidential | Built | Orders, Transactions |
| FV-04-036 | Restaurant rejection | Text | Confidential | Built | Orders, Transactions |
| FV-04-037 | Payment failure | Text | Confidential | Partly built | Orders, Transactions |
| FV-04-038 | Customer cancellation | Text | Confidential | Built | Orders, Transactions |
| FV-04-039 | Restaurant cancellation | Text | Confidential | Built | Orders, Transactions |
| FV-04-040 | Rider cancellation | Text | Confidential | Partly built | Orders, Transactions |
| FV-04-041 | Delayed preparation | Text | Confidential | Partly built | Orders, Transactions |
| FV-04-042 | Delivery failure | Text | Confidential | Partly built | Orders, Transactions |
| FV-04-043 | Missing or incorrect food report | Text | Confidential | Built | Orders, Transactions |
| FV-04-044 | Damaged packaging report | Text | Confidential | Not built yet | Orders, Transactions |
| FV-04-045 | Refund | Text | Confidential | Built | Orders, Transactions |
| FV-04-046 | Dispute | Text | Confidential | Built | Orders, Transactions |
| FV-04-047 | Change history (who, when) | Text | Confidential | Built | Orders, Transactions |

## 5. Payment, finance and accounting information
*Priority P0 · department: Finance · usual source: Payment provider and system*

> Use an auditable double-entry approach or a suitable accounting system. Never rely on editable totals alone.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-05-001 | Payment transaction ID | Identifier | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-002 | Order ID (payment) | Identifier | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-003 | Payment provider | Text | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-004 | Payment method | Text | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-005 | Payment reference | Identifier | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-006 | Transaction status | Choice | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-007 | Amount authorised | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-008 | Amount captured | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-009 | Amount reversed | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-010 | Refund amount | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-011 | Gateway fees | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-012 | Restaurant commission | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-013 | Delivery fees | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-014 | Rider earnings | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-015 | Platform revenue | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-016 | Promotional subsidy | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-017 | Tax amounts | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-018 | Settlement reference | Identifier | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-019 | Settlement date | Date or time | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-020 | Reconciliation status | Choice | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-021 | Chargeback information | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-022 | Ledger: customer payments | Text | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-023 | Ledger: restaurant earnings | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-024 | Ledger: rider earnings | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-025 | Ledger: platform revenue | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-026 | Ledger: promotional expenses | Money | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-027 | Ledger: refunds and reversals | Text | Highly restricted | Built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-028 | Ledger: payment gateway charges | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |
| FV-05-029 | Ledger: taxes and statutory liabilities | Money | Highly restricted | Partly built | Ledger, Transactions, Refunds, Payouts, Books |

## 6. Delivery, logistics and geographical information
*Priority P0 · department: Operations · usual source: Rider, system*

> Do not collect rider location when off duty or not using a location feature.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-06-001 | Delivery zones | Text | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-002 | Zone boundaries | Location | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-003 | Serviceable postcodes or neighbourhoods | Identifier | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-004 | Restaurant delivery radius | Text | Restricted personal | Partly built | Delivery zones (rules), Courier welfare |
| FV-06-005 | Distance-based delivery pricing | Number | Restricted personal | Not built yet | Delivery zones (rules), Courier welfare |
| FV-06-006 | Minimum order requirement | Text | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-007 | Delivery time estimates | Date or time | Restricted personal | Partly built | Delivery zones (rules), Courier welfare |
| FV-06-008 | Peak-hour surcharges | Money | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-009 | Weather-related delivery restrictions | Text | Restricted personal | Partly built | Delivery zones (rules), Courier welfare |
| FV-06-010 | Restricted delivery locations | Location | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-011 | Rider availability | Choice | Restricted personal | Partly built | Delivery zones (rules), Courier welfare |
| FV-06-012 | Rider shift start and end | Date or time | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-013 | Current delivery assignment | Text | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-014 | Rider GPS during active delivery | Location | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-015 | Pickup and delivery timestamps | Date or time | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-016 | Route information | Text | Restricted personal | Partly built | Delivery zones (rules), Courier welfare |
| FV-06-017 | Delivery distance | Number | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-018 | Failed delivery reason | Text | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-019 | Rider earnings (delivery) | Money | Highly restricted | Built | Delivery zones (rules), Courier welfare |
| FV-06-020 | Rider performance | Text | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-021 | Vehicle inspection history | Text | Restricted personal | Not built yet | Delivery zones (rules), Courier welfare |
| FV-06-022 | Order collection confirmation | Yes or no | Restricted personal | Not built yet | Delivery zones (rules), Courier welfare |
| FV-06-023 | Collection PIN or QR code | Identifier | Restricted personal | Not built yet | Delivery zones (rules), Courier welfare |
| FV-06-024 | Delivery confirmation PIN | Yes or no | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-025 | Customer acknowledgement | Text | Restricted personal | Partly built | Delivery zones (rules), Courier welfare |
| FV-06-026 | Proof-of-delivery photograph | File | Restricted personal | Built | Delivery zones (rules), Courier welfare |
| FV-06-027 | Failed delivery evidence | File | Restricted personal | Not built yet | Delivery zones (rules), Courier welfare |
| FV-06-028 | Incident report (courier welfare) | Text | Restricted personal | Built | Delivery zones (rules), Courier welfare |

## 7. Restaurant inventory and supply chain
*Priority P2 · department: Merchant success · usual source: Restaurant*

> For launch, build menu availability and stock-out first. Full inventory can follow.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-07-001 | Menu availability and stock-out | Choice | Internal business | Partly built | Stock (basic) |
| FV-07-002 | Ingredient names | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-003 | Ingredient categories | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-004 | Supplier information | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-005 | Supplier contact details | Text | Restricted personal | Not built yet | Stock (basic) |
| FV-07-006 | Purchase prices | Money | Internal business | Not built yet | Stock (basic) |
| FV-07-007 | Stock quantities | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-008 | Reorder levels | Number | Internal business | Not built yet | Stock (basic) |
| FV-07-009 | Expiry dates | Date or time | Internal business | Not built yet | Stock (basic) |
| FV-07-010 | Batch numbers | Number | Internal business | Not built yet | Stock (basic) |
| FV-07-011 | Storage locations | Location | Internal business | Not built yet | Stock (basic) |
| FV-07-012 | Storage temperatures | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-013 | Stock movements | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-014 | Wastage quantities | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-015 | Damaged stock | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-016 | Stock adjustment reasons | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-017 | Ingredient substitution records | Text | Internal business | Not built yet | Stock (basic) |
| FV-07-018 | Supplier delivery dates | Date or time | Internal business | Not built yet | Stock (basic) |

## 8. Customer support, complaints and dispute information
*Priority P1 · department: Customer support · usual source: Customer, staff*

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-08-001 | Ticket (case) ID | Identifier | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-002 | Customer ID (complaint) | Identifier | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-003 | Order ID (complaint) | Identifier | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-004 | Complaint category | Text | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-005 | Complaint description | Text | Internal business | Built | Cases, Disputes, Compensation |
| FV-08-006 | Supporting evidence | File | Restricted personal | Partly built | Cases, Disputes, Compensation |
| FV-08-007 | Assigned officer | Text | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-008 | Priority | Text | Restricted personal | Partly built | Cases, Disputes, Compensation |
| FV-08-009 | Response timestamps | Date or time | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-010 | Resolution | Text | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-011 | Refund or compensation | Text | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-012 | Customer satisfaction | Text | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-013 | Escalation history | Text | Restricted personal | Built | Cases, Disputes, Compensation |
| FV-08-014 | Appeal information | Text | Restricted personal | Partly built | Cases, Disputes, Compensation |
| FV-08-015 | Category: food quality | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-016 | Category: food contamination | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-017 | Category: allergic reaction | Text | Highly restricted | Not built yet | Cases, Disputes, Compensation |
| FV-08-018 | Category: missing items | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-019 | Category: incorrect orders | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-020 | Category: late delivery | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-021 | Category: rider misconduct | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-022 | Category: restaurant misconduct | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-023 | Category: payment problems | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-024 | Category: refund disputes | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-025 | Category: account problems | Number | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-026 | Category: privacy complaints | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-027 | Category: fraud allegations | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-028 | Category: discrimination or harassment | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-029 | Category: technical problems | Text | Restricted personal | Not built yet | Cases, Disputes, Compensation |
| FV-08-030 | Urgent escalation for serious food safety allegations | Text | Restricted personal | Partly built | Cases, Disputes, Compensation |

## 9. Food safety, quality and incident information
*Priority P1 · department: Food safety · usual source: Inspector, restaurant, staff*

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-09-001 | Restaurant inspection dates | Date or time | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-002 | Inspection officer | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-003 | Inspection results | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-004 | Hygiene assessment scores | Number | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-005 | Food handler compliance status | Choice | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-006 | Food storage inspection results | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-007 | Temperature records | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-008 | Pest control records | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-009 | Cleaning schedules | Date or time | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-010 | Water quality test results | Text | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-011 | Food safety training records | Text | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-012 | Food-related complaints | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-013 | Suspected contamination incidents | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-014 | Allergen incidents | Text | Highly restricted | Built | Governance (food safety), Playbooks |
| FV-09-015 | Food recall records | Text | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-016 | Corrective and preventive actions | Text | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-017 | Follow-up inspection results | Text | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-018 | Incident reference | Identifier | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-019 | Incident date and time | Date or time | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-020 | Incident location | Location | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-021 | People and businesses involved | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-022 | Food items involved | Text | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-023 | Description of what happened | Text | Internal business | Built | Governance (food safety), Playbooks |
| FV-09-024 | Evidence | File | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-025 | Immediate response (playbook) | Text | Restricted personal | Built | Governance (food safety), Playbooks |
| FV-09-026 | Investigation findings | Text | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-027 | Root cause | Text | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-028 | Corrective action | Text | Restricted personal | Partly built | Governance (food safety), Playbooks |
| FV-09-029 | Preventive action | Text | Restricted personal | Not built yet | Governance (food safety), Playbooks |
| FV-09-030 | Closure approval | Choice | Restricted personal | Partly built | Governance (food safety), Playbooks |

## 10. Rider, restaurant and partner performance
*Priority P1 · department: Operations · usual source: System, staff*

> Do not reduce a person or business to one score. Keep the evidence, explain the method and allow challenges.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-10-001 | Customer: order frequency, complaints, payment reliability | Money | Confidential | Not built yet | Overview (basic) |
| FV-10-002 | Restaurant: acceptance rate, preparation time, cancellations, ratings | Date or time | Confidential | Partly built | Overview (basic) |
| FV-10-003 | Rider: delivery success, punctuality, complaints, safety incidents | Text | Confidential | Partly built | Overview (basic) |
| FV-10-004 | Chef: training compliance, quality, safety | Text | Confidential | Not built yet | Overview (basic) |
| FV-10-005 | Caterer: fulfilment reliability, bulk orders, quality | Money | Confidential | Not built yet | Overview (basic) |
| FV-10-006 | Supplier: delivery reliability, quality, traceability | Money | Confidential | Not built yet | Overview (basic) |
| FV-10-007 | Logistics partner: performance, incidents, SLA | Text | Confidential | Not built yet | Overview (basic) |
| FV-10-008 | Payment partner: success, downtime, settlement | Date or time | Confidential | Not built yet | Overview (basic) |
| FV-10-009 | Technology partner: availability, response, security incidents | Choice | Confidential | Not built yet | Overview (basic) |
| FV-10-010 | Scoring methodology (explained) | Text | Confidential | Not built yet | Overview (basic) |
| FV-10-011 | Underlying evidence retained | File | Confidential | Not built yet | Overview (basic) |
| FV-10-012 | Way to challenge a record | Text | Confidential | Not built yet | Overview (basic) |

## 11. Marketing, promotions and customer acquisition
*Priority P2 · department: Marketing · usual source: System, staff*

> Promotion rules must be transparent. Staff must not be able to alter eligibility or discounts secretly.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-11-001 | Campaign ID | Identifier | Internal business | Not built yet | Promotions |
| FV-11-002 | Campaign name | Text | Internal business | Built | Promotions |
| FV-11-003 | Campaign source | Text | Internal business | Not built yet | Promotions |
| FV-11-004 | Advertising channel | Text | Internal business | Not built yet | Promotions |
| FV-11-005 | Referral code | Identifier | Internal business | Not built yet | Promotions |
| FV-11-006 | Affiliate ID | Identifier | Internal business | Not built yet | Promotions |
| FV-11-007 | Customer acquisition source | Text | Internal business | Not built yet | Promotions |
| FV-11-008 | Campaign start and end dates | Date or time | Internal business | Built | Promotions |
| FV-11-009 | Target audience | Text | Internal business | Not built yet | Promotions |
| FV-11-010 | Promotion eligibility | Text | Internal business | Built | Promotions |
| FV-11-011 | Discount limits | Money | Internal business | Built | Promotions |
| FV-11-012 | Maximum redemption | Text | Internal business | Built | Promotions |
| FV-11-013 | Promotion funding party | Text | Internal business | Not built yet | Promotions |
| FV-11-014 | Redemption history | Text | Internal business | Built | Promotions |
| FV-11-015 | Marketing expenditure | Money | Internal business | Not built yet | Promotions |
| FV-11-016 | Conversion rate | Number | Internal business | Not built yet | Promotions |
| FV-11-017 | Customer acquisition cost | Money | Internal business | Not built yet | Promotions |
| FV-11-018 | Campaign return on investment | Text | Internal business | Not built yet | Promotions |
| FV-11-019 | Loyalty account ID | Number | Internal business | Not built yet | Promotions |
| FV-11-020 | Points earned | Text | Internal business | Not built yet | Promotions |
| FV-11-021 | Points redeemed | Text | Internal business | Not built yet | Promotions |
| FV-11-022 | Points expired | Text | Internal business | Not built yet | Promotions |
| FV-11-023 | Referral source | Text | Internal business | Not built yet | Promotions |
| FV-11-024 | Referral status | Choice | Internal business | Not built yet | Promotions |
| FV-11-025 | Reward eligibility | Text | Internal business | Not built yet | Promotions |
| FV-11-026 | Reward issuance | Text | Internal business | Not built yet | Promotions |
| FV-11-027 | Reward reversal | Text | Internal business | Not built yet | Promotions |

## 12. AI and FoodVerse intelligence information
*Priority P2 · department: Technology · usual source: System*

> The assistant must not place an order, change payment details or commit a customer without confirmation. Do not keep whole conversations indefinitely.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-12-001 | Conversation reference | Identifier | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-002 | Customer reference (AI) | Identifier | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-003 | Session date and time | Date or time | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-004 | Interaction type | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-005 | Input category (text, voice, image) | File | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-006 | Requested outcome | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-007 | AI response | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-008 | Recommended food items | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-009 | Recommended restaurants | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-010 | Recommendation accepted or rejected | Choice | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-011 | User feedback on AI | Money | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-012 | Escalation to human support | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-013 | Response time | Date or time | Restricted personal | Built | Assistant (basic) |
| FV-12-014 | Token consumption | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-015 | API cost | Money | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-016 | Error rate | Number | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-017 | Hallucination reports | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-018 | Recommendation relevance | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-019 | Failed searches | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-020 | Order conversion from recommendations | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-021 | Safety policy violations | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-022 | Model version | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-023 | Prompt and configuration version | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-024 | Approved AI capabilities | Text | Restricted personal | Built | Assistant (basic) |
| FV-12-025 | Restricted actions | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-026 | Model provider | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-027 | Model version history | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-028 | Human approval requirements | Choice | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-029 | Data handling rules | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-030 | Evaluation results | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-031 | AI incident records | Text | Restricted personal | Not built yet | Assistant (basic) |
| FV-12-032 | Correction history | Text | Restricted personal | Not built yet | Assistant (basic) |

## 13. Employee and internal workforce information
*Priority P1 · department: HR · usual source: Employee, HR*

> Keep a responsibility matrix so each operational activity has an owner, reviewer and approver.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-13-001 | Employee ID | Identifier | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-002 | Full name | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-003 | Department | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-004 | Job title | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-005 | Employment type | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-006 | Employment start date | Date or time | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-007 | Employment status | Choice | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-008 | Reporting manager | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-009 | Assigned responsibilities | Text | Restricted personal | Partly built | HR, Admin team, Access review |
| FV-13-010 | Work location | Location | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-011 | Work schedule | Date or time | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-012 | Attendance | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-013 | Leave records | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-014 | Training records | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-015 | Performance reviews | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-016 | Disciplinary records | Text | Highly restricted | Partly built | HR, Admin team, Access review |
| FV-13-017 | Equipment issued | Text | Restricted personal | Not built yet | HR, Admin team, Access review |
| FV-13-018 | System access | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-019 | Access approval history | Choice | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-020 | Exit and offboarding records | Text | Restricted personal | Built | HR, Admin team, Access review |
| FV-13-021 | Staff responsibility matrix (roles and who holds them) | Text | Restricted personal | Built | HR, Admin team, Access review |

## 14. Legal, compliance and regulatory information
*Priority P1 · department: Compliance · usual source: Compliance officer*

> Obligations differ by business type, for example a packaged food maker versus a restaurant selling fresh meals. Confirm each with the authority or your adviser.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-14-001 | Applicable regulatory authority | Text | Confidential | Built | Legal and agreements, Verification |
| FV-14-002 | Regulatory requirement | Text | Confidential | Built | Legal and agreements, Verification |
| FV-14-003 | Business activity affected | Text | Confidential | Partly built | Legal and agreements, Verification |
| FV-14-004 | Responsible compliance officer | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-005 | Compliance status | Choice | Confidential | Built | Legal and agreements, Verification |
| FV-14-006 | Effective date | Date or time | Confidential | Partly built | Legal and agreements, Verification |
| FV-14-007 | Renewal deadline | Date or time | Confidential | Partly built | Legal and agreements, Verification |
| FV-14-008 | Inspection history | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-009 | Regulatory correspondence | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-010 | Compliance findings | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-011 | Corrective actions (compliance) | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-012 | Outstanding obligations | Text | Confidential | Built | Legal and agreements, Verification |
| FV-14-013 | Legal disputes | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-014 | Contractual obligations | Text | Confidential | Partly built | Legal and agreements, Verification |
| FV-14-015 | Contract renewal dates | Date or time | Confidential | Partly built | Legal and agreements, Verification |
| FV-14-016 | Insurance coverage | Text | Confidential | Not built yet | Legal and agreements, Verification |
| FV-14-017 | Policy version accepted | Choice | Confidential | Built | Legal and agreements, Verification |
| FV-14-018 | Date of acceptance | Date or time | Confidential | Built | Legal and agreements, Verification |
| FV-14-019 | Regulatory applicability register | Text | Confidential | Not built yet | Legal and agreements, Verification |

## 15. Security, access and administrative activity
*Priority P0 · department: Technology · usual source: System*

> Audit logs must be tamper-resistant and protected from ordinary administrator deletion.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-15-001 | Admin user ID | Identifier | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-002 | Login timestamp | Date or time | Restricted personal | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-003 | Logout timestamp | Date or time | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-004 | Login success or failure | Text | Restricted personal | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-005 | Authentication method | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-006 | MFA status | Choice | Restricted personal | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-007 | Session information | Text | Restricted personal | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-008 | Device and security signals | Text | Restricted personal | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-009 | IP address (where justified) | Text | Restricted personal | Not built yet | Audit, Accountability, Access review (sign-ins) |
| FV-15-010 | Accessed module | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-011 | Action performed | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-012 | Previous value | Money | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-013 | New value | Money | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-014 | Reason for change | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-015 | Approval reference | Choice | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-016 | Approving administrator | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-017 | Failed access attempts | Text | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-018 | Permission changes | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-019 | Security incidents | Text | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-020 | Account lockouts | Number | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-021 | Emergency access usage | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-022 | Full approval chain for sensitive actions | Choice | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-023 | Approval chain: settlement account change | Number | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-024 | Approval chain: large refund | Choice | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-025 | Approval chain: suspending a restaurant | Choice | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-026 | Approval chain: commission change | Money | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-027 | Approval chain: payment settings change | Choice | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-028 | Approval chain: sensitive data export | Choice | Highly restricted | Partly built | Audit, Accountability, Access review (sign-ins) |
| FV-15-029 | Approval chain: another admin’s permissions | Choice | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |
| FV-15-030 | Tamper-resistant audit log (hash chain) | Text | Highly restricted | Built | Audit, Accountability, Access review (sign-ins) |

## 16. Communication and notification information
*Priority P1 · department: Customer experience · usual source: System*

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-16-001 | Communication ID | Identifier | Confidential | Built | Messages, Broadcast |
| FV-16-002 | Recipient ID | Identifier | Confidential | Partly built | Messages, Broadcast |
| FV-16-003 | Recipient category | Text | Confidential | Partly built | Messages, Broadcast |
| FV-16-004 | Communication channel | Text | Confidential | Built | Messages, Broadcast |
| FV-16-005 | Message category | Text | Confidential | Partly built | Messages, Broadcast |
| FV-16-006 | Message content or template reference | Identifier | Confidential | Partly built | Messages, Broadcast |
| FV-16-007 | Triggering event | Text | Confidential | Partly built | Messages, Broadcast |
| FV-16-008 | Date and time sent | Date or time | Confidential | Partly built | Messages, Broadcast |
| FV-16-009 | Delivery status | Choice | Confidential | Not built yet | Messages, Broadcast |
| FV-16-010 | Read status | Choice | Confidential | Not built yet | Messages, Broadcast |
| FV-16-011 | Failed delivery reason | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-012 | Retry history | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-013 | Communication preference | Choice | Confidential | Built | Messages, Broadcast |
| FV-16-014 | Consent status | Choice | Confidential | Partly built | Messages, Broadcast |
| FV-16-015 | Sender or responsible department | Text | Confidential | Partly built | Messages, Broadcast |
| FV-16-016 | Separation of transactional and marketing messages | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-017 | Category: order confirmation | Yes or no | Confidential | Not built yet | Messages, Broadcast |
| FV-16-018 | Category: payment confirmation | Yes or no | Confidential | Not built yet | Messages, Broadcast |
| FV-16-019 | Category: preparation updates | Date or time | Confidential | Not built yet | Messages, Broadcast |
| FV-16-020 | Category: rider assignment | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-021 | Category: delivery updates | Date or time | Confidential | Not built yet | Messages, Broadcast |
| FV-16-022 | Category: refund notifications | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-023 | Category: account verification | Number | Confidential | Not built yet | Messages, Broadcast |
| FV-16-024 | Category: document expiry reminders | File | Confidential | Not built yet | Messages, Broadcast |
| FV-16-025 | Category: restaurant announcements | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-026 | Category: promotional messages | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-027 | Category: support updates | Date or time | Confidential | Not built yet | Messages, Broadcast |
| FV-16-028 | Category: security alerts | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-029 | Category: policy changes | Text | Confidential | Not built yet | Messages, Broadcast |
| FV-16-030 | Category: emergency notifications | Text | Confidential | Not built yet | Messages, Broadcast |

## 17. Ratings, reviews and feedback
*Priority P1 · department: Customer experience · usual source: Customer*

> Restaurants and staff must not be able to remove legitimate negative reviews in secret.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-17-001 | Rating: food quality | Text | Confidential | Not built yet | Review moderation |
| FV-17-002 | Rating: food quantity | Number | Confidential | Not built yet | Review moderation |
| FV-17-003 | Rating: food presentation | Text | Confidential | Not built yet | Review moderation |
| FV-17-004 | Rating: packaging | Text | Confidential | Not built yet | Review moderation |
| FV-17-005 | Rating: restaurant service | Text | Confidential | Not built yet | Review moderation |
| FV-17-006 | Rating: preparation time | Date or time | Confidential | Not built yet | Review moderation |
| FV-17-007 | Rating: delivery punctuality | Text | Confidential | Not built yet | Review moderation |
| FV-17-008 | Rating: rider professionalism | Text | Confidential | Not built yet | Review moderation |
| FV-17-009 | Rating: overall experience | Text | Confidential | Partly built | Review moderation |
| FV-17-010 | Review ID | Identifier | Confidential | Built | Review moderation |
| FV-17-011 | Customer ID (review) | Identifier | Confidential | Built | Review moderation |
| FV-17-012 | Order ID (review) | Identifier | Confidential | Built | Review moderation |
| FV-17-013 | Restaurant ID (review) | Identifier | Confidential | Built | Review moderation |
| FV-17-014 | Rider ID (review) | Identifier | Confidential | Not built yet | Review moderation |
| FV-17-015 | Written review | Text | Confidential | Built | Review moderation |
| FV-17-016 | Review photographs | File | Confidential | Not built yet | Review moderation |
| FV-17-017 | Review submission time | Date or time | Confidential | Built | Review moderation |
| FV-17-018 | Moderation status | Choice | Confidential | Built | Review moderation |
| FV-17-019 | Reported review reason | Text | Confidential | Built | Review moderation |
| FV-17-020 | Moderation decision | Text | Confidential | Built | Review moderation |
| FV-17-021 | Appeal outcome | Text | Confidential | Built | Review moderation |
| FV-17-022 | Restaurant response | Text | Confidential | Built | Review moderation |
| FV-17-023 | Reviews tied to verified orders | Text | Confidential | Partly built | Review moderation |

## 18. Business strategy, revenue and management information
*Priority P2 · department: Executive · usual source: System, finance*

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-18-001 | Gross merchandise value | Money | Confidential | Partly built | Reports, Lab |
| FV-18-002 | Net platform revenue | Money | Confidential | Partly built | Reports, Lab |
| FV-18-003 | Restaurant commissions | Money | Confidential | Built | Reports, Lab |
| FV-18-004 | Delivery revenue | Money | Confidential | Partly built | Reports, Lab |
| FV-18-005 | Service fee revenue | Money | Confidential | Partly built | Reports, Lab |
| FV-18-006 | Refund expenditure | Money | Confidential | Built | Reports, Lab |
| FV-18-007 | Marketing expenditure (report) | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-008 | Payment processing costs | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-009 | Operating expenses | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-010 | Contribution margin | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-011 | Profitability | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-012 | Total orders | Money | Confidential | Partly built | Reports, Lab |
| FV-18-013 | Completed orders | Text | Confidential | Partly built | Reports, Lab |
| FV-18-014 | Cancelled orders | Text | Confidential | Partly built | Reports, Lab |
| FV-18-015 | Average fulfilment time | Date or time | Confidential | Not built yet | Reports, Lab |
| FV-18-016 | Average preparation time (report) | Date or time | Confidential | Not built yet | Reports, Lab |
| FV-18-017 | Average delivery time | Date or time | Confidential | Not built yet | Reports, Lab |
| FV-18-018 | Orders per restaurant | Text | Confidential | Partly built | Reports, Lab |
| FV-18-019 | Orders per delivery zone | Text | Confidential | Partly built | Reports, Lab |
| FV-18-020 | Delivery success rate | Number | Confidential | Not built yet | Reports, Lab |
| FV-18-021 | Customer complaints (count) | Number | Confidential | Built | Reports, Lab |
| FV-18-022 | Refund rate | Number | Confidential | Partly built | Reports, Lab |
| FV-18-023 | Registered customers | Text | Confidential | Partly built | Reports, Lab |
| FV-18-024 | Active customers | Text | Confidential | Partly built | Reports, Lab |
| FV-18-025 | New customers | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-026 | Repeat customers | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-027 | Customer retention | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-028 | Customer acquisition cost (report) | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-029 | Customer lifetime value | Date or time | Confidential | Not built yet | Reports, Lab |
| FV-18-030 | Restaurant acquisition | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-031 | Active restaurants | Text | Confidential | Partly built | Reports, Lab |
| FV-18-032 | Rider acquisition | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-033 | Geographical expansion | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-034 | Department budgets | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-035 | Monthly expenditure | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-036 | Staff headcount | Number | Confidential | Partly built | Reports, Lab |
| FV-18-037 | Outstanding liabilities | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-038 | Cash flow | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-039 | Revenue forecasts | Money | Confidential | Not built yet | Reports, Lab |
| FV-18-040 | Business targets | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-041 | Target achievement | Text | Confidential | Not built yet | Reports, Lab |
| FV-18-042 | Department performance | Text | Confidential | Not built yet | Reports, Lab |

## 19. Platform configuration and service management
*Priority P0 · department: Executive · usual source: Administrator*

> Every important configuration change needs a version, effective date, responsible administrator and approval history.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-19-001 | Geography: countries, states, cities, neighbourhoods | Number | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-002 | Delivery zones (configuration) | Text | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-003 | Supported currencies and display rules | Text | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-004 | Tax rates | Money | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-005 | Pricing: fees, commissions and rules | Money | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-006 | Platform and regional operating hours | Date or time | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-007 | Minimum and maximum order limits | Text | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-008 | Delivery rules | Text | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-009 | Payment methods and provider settings | Text | Highly restricted | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-010 | Refund eligibility and approval thresholds | Choice | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-011 | Account and verification requirements | Number | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-012 | Notification templates and triggers | Text | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-013 | Promotion rules and restrictions | Text | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-014 | Authentication and access policies | Text | Confidential | Partly built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-015 | AI model configuration and permitted capabilities | Text | Confidential | Not built yet | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-016 | Support escalation rules and service hours | Date or time | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-017 | Maintenance schedules and downtime announcements | Date or time | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-018 | Configuration version | Text | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-019 | Effective date | Date or time | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-020 | Responsible administrator | Text | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |
| FV-19-021 | Approval history | Choice | Confidential | Built | Settings (order limits, maintenance), Pricing governance, Zones |

## 20. Data governance, privacy and information lifecycle
*Priority P1 · department: Compliance · usual source: Compliance officer*

> Marketing consent is not consent to unrelated processing. Deleting an account should start the deletion or anonymisation workflow, subject to legal retention duties.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-20-001 | Data category | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-002 | Data owner or responsible department | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-003 | Purpose of collection | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-004 | Lawful processing basis | Text | Restricted personal | Partly built | Data protection, Information register |
| FV-20-005 | Collection source | Text | Restricted personal | Partly built | Data protection, Information register |
| FV-20-006 | Consent record | Choice | Restricted personal | Built | Data protection, Information register |
| FV-20-007 | Access classification | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-008 | Authorised personnel | Text | Restricted personal | Partly built | Data protection, Information register |
| FV-20-009 | Sharing recipients | Text | Restricted personal | Not built yet | Data protection, Information register |
| FV-20-010 | Retention period | Date or time | Restricted personal | Built | Data protection, Information register |
| FV-20-011 | Retention start date | Date or time | Restricted personal | Partly built | Data protection, Information register |
| FV-20-012 | Deletion or anonymisation date | Date or time | Restricted personal | Built | Data protection, Information register |
| FV-20-013 | Marketing consent kept separate from other processing | Number | Restricted personal | Not built yet | Data protection, Information register |
| FV-20-014 | Data subject requests | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-015 | Access and correction requests | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-016 | Data breach records | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-017 | Third-party processing arrangements | Text | Restricted personal | Built | Data protection, Information register |
| FV-20-018 | Cross-border transfer information | Text | Restricted personal | Not built yet | Data protection, Information register |

## 21. Special circumstances (structured workflows)
*Priority P2 · department: Operations · usual source: Customer, restaurant, staff*

> Design these as structured workflows, not extra text boxes on registration forms.

| ID | Field | Type | Class | Status | Where |
|---|---|---|---|---|---|
| FV-21-001 | Scheduled order: date, time, preparation deadline, confirmation | Date or time | Confidential | Not built yet |  |
| FV-21-002 | Bulk order: quantity, recipients, delivery, payment responsibility | Number | Confidential | Not built yet |  |
| FV-21-003 | Group order: organiser, participants, selections, payment split | Text | Confidential | Not built yet |  |
| FV-21-004 | Corporate order: company account, requester, purchase order, billing | Number | Confidential | Not built yet |  |
| FV-21-005 | Gift order: sender, recipient, instructions, message | Text | Confidential | Not built yet |  |
| FV-21-006 | Surprise delivery: contact procedure, confidentiality | Text | Restricted personal | Not built yet |  |
| FV-21-007 | Birthday order: occasion date, preferences, instructions | Date or time | Confidential | Not built yet |  |
| FV-21-008 | Food substitution: original, replacement, customer approval | Choice | Confidential | Not built yet |  |
| FV-21-009 | Partial fulfilment: items missing and delivered, adjustment | Text | Confidential | Not built yet |  |
| FV-21-010 | Restaurant closure: reason, affected orders, notification | Text | Confidential | Not built yet |  |
| FV-21-011 | Delivery accident: details, response, insurance | Text | Confidential | Partly built |  |
| FV-21-012 | Food contamination: food, batch, restaurant, customers, investigation | Text | Confidential | Partly built |  |
| FV-21-013 | Payment dispute: reference, evidence, outcome | File | Confidential | Partly built |  |
| FV-21-014 | Service outage: services, start, impact, recovery | Text | Confidential | Not built yet |  |
| FV-21-015 | Lost property: description, order, recovery | Text | Internal business | Not built yet |  |
| FV-21-016 | Customer account takeover: incident, account, recovery | Number | Confidential | Not built yet |  |

