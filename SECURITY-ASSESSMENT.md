# SECURITY-ASSESSMENT.md — Security Assessment Framework

## ملخص بالعربية

- هذا الملف هو إطار تقييم الأمان: الهدف، نموذج التهديد، قائمة الفحص، ومواعيد الإصلاح.
- التقييم لم يبدأ. كل البنود حالتها «Not assessed»، ولا يوجد هنا حكم بأن أي جزء آمن أو مصاب.
- نقاط التحقق الناتجة من قراءة الكود غير منشورة هنا لأن الريبو عام، وهي غير مؤكدة وبدون درجة خطورة.
- التنفيذ مهمة مهمة بالترتيب المعتمد Q01–Q18 في `PLANS.md`، بعد انتهاء مهمة هيكل الإدارة وإبلاغ نتيجتها.
- القرارات المطلوبة من المالك في قسم «Open decisions for the owner».

## 1. Status and rules

| Field             | Value                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Document state    | Framework only. No assessment, exploit, scan, or fix has been run for it                                    |
| Drafted           | 2026-12-26, from reading the code at commit `582e967`                                                       |
| Product           | Single-restaurant ordering and operations, one installation, cash only today; hosted gateway planned in Q18 |
| Work starts       | After the management shell task is finished and its result is reported                                      |
| Related documents | `SECURITY.md` (baseline), `ARCHITECTURE.md`, `API-CONTRACTS.md`                                             |

Rules for editing this file:

1. A status changes only with evidence: a test name, a command with its output, or a scan report.
2. Reading code produces a lead, not a result.
3. Never write a password, key, token, or customer record here. Refer to its location only.
4. This repository is public. Do not publish reproduction steps for an unfixed finding (see D-01).
5. Update the affected rows in the same commit as each security task.

Statuses: `Not assessed`, `In progress`, `Pass`, `Finding open`, `Fixed, re-tested`, `Risk accepted` (owner only), `Not applicable` (with a reason).

## 2. Target and method

| Purpose         | Standard                                | Use here                                                                      |
| --------------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| Verification    | OWASP ASVS 5.0.0, Level 2               | Target for the whole product; Level 2 includes Level 1                        |
| Higher bar      | OWASP ASVS 5.0.0, selected Level 3      | Management, sessions, logs, and file handling (section 2.1)                   |
| Priority        | OWASP Top 10:2025                       | Orders the work by risk category                                              |
| API priority    | OWASP API Security Top 10:2023          | Orders the endpoint and SignalR work                                          |
| Process         | NIST SSDF 1.1 (SP 800-218)              | PO prepare, PS protect the software, PW produce it well, RV respond to issues |
| Threat analysis | STRIDE                                  | Section 4                                                                     |
| Severity        | CVSS v4.0 (assumption; owner said CVSS) | Confirmed findings only, never leads                                          |

ASVS requirements are cited as `v5.0.0-chapter.section.requirement`. The numbers used here were looked up in the chapter files of the official `v5.0.0` tag. The text beside them is a paraphrase, so read the original before recording a pass.

### 2.1 Selected Level 3 items

| Area             | Requirement     | Why it is selected                                               |
| ---------------- | --------------- | ---------------------------------------------------------------- |
| Management       | `v5.0.0-8.4.2`  | Management access must not rest on one layer                     |
| Management       | `v5.0.0-8.3.2`  | Permission changes should take effect immediately                |
| Sessions         | `v5.0.0-7.5.3`  | Extra verification before highly sensitive operations            |
| Sign-in          | `v5.0.0-6.3.8`  | Responses should not reveal which accounts exist                 |
| Sign-in          | `v5.0.0-6.5.6`  | A lost authenticator can be revoked                              |
| Logs             | `v5.0.0-16.3.2` | Level 3 part: also log authorization decisions and data access   |
| Error handling   | `v5.0.0-16.5.4` | A last-resort handler keeps details and avoids process failure   |
| File handling    | `v5.0.0-5.2.6`  | Reject images with excessive pixel dimensions                    |
| File handling    | `v5.0.0-5.2.4`  | Limit stored file count and volume per user                      |
| Export           | `v5.0.0-1.2.10` | Neutralise spreadsheet formulas in any export                    |
| Resource control | `v5.0.0-15.2.5` | Isolate risky parsing where the size limits alone are not enough |

### 2.2 Process mapping (NIST SSDF)

| Practice group | What it means in this repository                                                     |
| -------------- | ------------------------------------------------------------------------------------ |
| PO             | This framework, roles, deadlines, and the CI security jobs in section 6              |
| PS             | Protected `main`, reviewed changes, pinned dependencies and actions, clean secrets   |
| PW             | Threat model before design, failing test first, second review, automated checks      |
| RV             | Finding records, deadlines, re-test with a variant, and a regression test kept in CI |

## 3. System inventory

Paths are relative to the repository root. `Features/` means `backend/src/BabAlHara.Api/Features/`.

### 3.1 HTTP endpoints

The policy column is what the code declares. Whether it is enforced correctly is not assessed.

| Surface                                 | Defined in                                                                                                                   | Declared access               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Antiforgery token                       | `Platform/Security/SecurityEndpoints.cs:16`                                                                                  | Public                        |
| Staff session, per portal               | `Platform/Security/SecurityEndpoints.cs:33`                                                                                  | Public sign-in, rate limited  |
| Staff session, generic (compatibility)  | `Platform/Security/SecurityEndpoints.cs:180`                                                                                 | Public sign-in, rate limited  |
| Menu, delivery areas (read)             | `Features/Catalog/CatalogEndpoints.cs:12`                                                                                    | Public                        |
| Menu images (read)                      | `Features/Catalog/MenuImageEndpoints.cs:13`                                                                                  | Public                        |
| Restaurant status and profile (read)    | `Features/RestaurantControl/RestaurantControlEndpoints.cs:18`, `Features/RestaurantProfile/RestaurantProfileEndpoints.cs:18` | Public                        |
| Create order                            | `Features/Ordering/OrderEndpoints.cs:16`                                                                                     | Public, rate limited          |
| Track order, reorder preview            | `Features/OrderTracking/OrderTrackingEndpoints.cs:15`                                                                        | Tracking cookie or customer   |
| Contact form                            | `Features/Contact/ContactEndpoints.cs:23`                                                                                    | Public, rate limited          |
| Customer account                        | `Features/Customer/CustomerAuthEndpoints.cs:42`                                                                              | Public sign-in, then Customer |
| Kitchen                                 | `Features/Kitchen/KitchenEndpoints.cs:20`                                                                                    | Kitchen policy                |
| Menu item availability alias            | `Features/Kitchen/KitchenEndpoints.cs:164`                                                                                   | Kitchen policy                |
| Cashier orders, cash confirmation       | `Features/Cashier/CashierEndpoints.cs:14`                                                                                    | Cashier policy                |
| Driver list and assignment              | `Features/Driver/DriverEndpoints.cs:20`                                                                                      | Cashier policy                |
| Driver orders and transitions           | `Features/Driver/DriverEndpoints.cs:68`                                                                                      | Driver policy                 |
| Management catalog, images, menu import | `Features/Catalog/ManagementCatalogEndpoints.cs:13`                                                                          | Management policy             |
| Management employees                    | `Features/Management/ManagementEmployeeEndpoints.cs:16`                                                                      | Management policy             |
| Management reports                      | `Features/Management/ManagementReportsEndpoints.cs:13`                                                                       | Management policy             |
| Management operations                   | `Features/Operations/OperationsEndpoints.cs:13`                                                                              | Management policy             |
| Management restaurant status            | `Features/RestaurantControl/RestaurantControlEndpoints.cs:32`                                                                | Management policy             |
| Management restaurant profile and logo  | `Features/RestaurantProfile/RestaurantProfileEndpoints.cs:32`                                                                | Management policy             |
| Management inquiries                    | `Features/Contact/ContactEndpoints.cs:88`                                                                                    | Management policy             |
| Health                                  | `backend/src/BabAlHara.Api/Program.cs:561`                                                                                   | Public                        |

`Platform/` means `backend/src/BabAlHara.Api/Platform/`. The policies are declared at `backend/src/BabAlHara.Api/Program.cs:125`. Kitchen, Cashier, and Driver policies also admit Manager and Admin; the Management policy admits Manager and Admin.

### 3.2 SignalR hubs

| Hub                    | Class                                           | Declared access            |
| ---------------------- | ----------------------------------------------- | -------------------------- |
| `/hubs/kitchen`        | `Features/Kitchen/KitchenHub.cs:15`             | Kitchen policy             |
| `/hubs/cashier`        | `Features/Cashier/CashierHub.cs:19`             | Cashier policy             |
| `/hubs/driver`         | `Features/Driver/DriverHub.cs:15`               | Driver policy              |
| `/hubs/operations`     | `Features/Operations/OperationsHub.cs:17`       | Management policy          |
| `/hubs/order-tracking` | `Features/OrderTracking/OrderTrackingHub.cs:15` | Tracking cookie on connect |

### 3.3 Other entry points

- Command-line switches: `--seed-data`, `--seed-admin`, `--seed-demo` (`backend/src/BabAlHara.Api/Program.cs:433`, `:472`, `:498`).
- File parsers: `backend/src/BabAlHara.Infrastructure/Catalog/MenuFileParser.cs` (CSV, XLSX), and image checks in `ManagementCatalogService.cs` and `RestaurantProfileService.cs`.
- Install: `infra/compose.yaml`, `infra/Dockerfile`, `infra/install.sh`, `infra/install.ps1`.
- CI and deployment: `.github/workflows/ci.yml`, `.github/workflows/deploy-monster.yml`.

## 4. Threat model (STRIDE)

### 4.1 Assets

| ID  | Asset                                                            | Main concern               |
| --- | ---------------------------------------------------------------- | -------------------------- |
| A1  | Customer name, phone, address, and order history                 | Confidentiality            |
| A2  | Staff accounts, roles, sessions, and future TOTP secrets         | Confidentiality, integrity |
| A3  | Prices, totals, delivery fees, and order states                  | Integrity                  |
| A4  | Cash confirmation and who performed it                           | Integrity, accountability  |
| A5  | Menu, images, and restaurant identity                            | Integrity                  |
| A6  | Guest tracking tokens                                            | Confidentiality            |
| A7  | Database, backups, `.env`, and cookie-protection keys            | Confidentiality, integrity |
| A8  | Ordering and kitchen screens during service hours                | Availability               |
| A9  | Source, dependencies, build pipeline, and deployment credentials | Integrity                  |

### 4.2 Actors

| Actor                                 | Expected access                                                 |
| ------------------------------------- | --------------------------------------------------------------- |
| Anonymous visitor or bot              | Public menu, order creation, contact form                       |
| Guest customer                        | Own order through the tracking cookie                           |
| Registered customer                   | Own profile and orders                                          |
| Kitchen, Cashier, Driver              | Own operational actions; a driver sees only assigned deliveries |
| Manager                               | Management, without employee accounts (D-16)                    |
| Admin                                 | Everything in management, including privileged accounts         |
| Former or disabled employee           | None                                                            |
| Person using an unattended device     | None                                                            |
| Installer or host operator            | Server, `.env`, database, and command-line switches             |
| Compromised library, action, or image | None                                                            |

### 4.3 Trust boundaries

1. Internet to reverse proxy or published port (`infra/compose.yaml:75`).
2. Proxy to API: who may set the client address, scheme, and host.
3. Customer surface to staff surface. Both share one origin today; the Host gate (Q12) adds this boundary.
4. Browser to API: cookies, antiforgery token, and request bodies.
5. HTTP request to a long-lived SignalR connection.
6. Uploaded file to parser and image storage.
7. API to SQL Server.
8. Server operator to the application's seed commands and secrets.
9. GitHub Actions to the hosted environment and its credentials.
10. Payment gateway to API: webhooks and server-side verification (planned, Q18).

### 4.4 Main threats

| STRIDE                 | Threat to this product                                                                    | Boundary | Checklist                          |
| ---------------------- | ----------------------------------------------------------------------------------------- | -------- | ---------------------------------- |
| Spoofing               | Password guessing or reuse against a staff portal                                         | 4        | SES-01, SES-02, SES-03             |
| Spoofing               | A forged client address avoids or misdirects rate limits                                  | 2        | NET-01, NET-02                     |
| Spoofing               | Known demo or default accounts exist on a real installation                               | 8        | SEC-02                             |
| Tampering              | The client influences price, total, fee, or order state                                   | 4        | ORD-01, ORD-02                     |
| Tampering              | A cross-site request performs a staff action                                              | 4        | SES-07                             |
| Tampering              | A changed dependency, action, or image enters the build                                   | 9        | SUP-01, SUP-02, SUP-03             |
| Tampering              | A forged or replayed payment message marks an unpaid order as paid (planned gateway, Q18) | 10       | PAY-03, PAY-04, PAY-05             |
| Repudiation            | A cash, price, role, or status change cannot be tied to a person                          | 4        | ORD-05, LOG-01                     |
| Information disclosure | A customer or driver reads an order that is not theirs                                    | 4, 5     | AUTHZ-02, AUTHZ-03, AUTHZ-05       |
| Information disclosure | A guest tracking token leaks or is guessed                                                | 4        | SES-08                             |
| Information disclosure | Logs, errors, or browser storage expose personal data                                     | 4        | LOG-02, LOG-04, WEB-05             |
| Denial of service      | An import file or image consumes memory, CPU, or storage                                  | 6        | FILE-01, FILE-02, FILE-03, FILE-05 |
| Denial of service      | Automated fake or repeated orders disrupt the kitchen                                     | 1        | ORD-03, ORD-06                     |
| Elevation of privilege | A lower role reaches a management function                                                | 3, 4     | AUTHZ-01, AUTHZ-04, NET-03         |
| Elevation of privilege | A removed role still works through an old cookie or live connection                       | 5        | SES-06, AUTHZ-06                   |
| Elevation of privilege | Script runs in a staff browser from stored text or an uploaded file                       | 4, 6     | WEB-01, WEB-02, FILE-06            |
| Elevation of privilege | The application's database account can do more than the product needs                     | 7        | INF-02                             |

## 5. Working rules

### 5.1 Second review

A second reviewer who did not write the change must approve any change to:

- sign-in, sessions, cookies, antiforgery, password reset, or TOTP;
- roles, policies, endpoint access, SignalR access, or the Host gate;
- menu import, image upload, or any file parser;
- payment, refund, or webhook handling.

The reviewer gets the diff and the acceptance criteria, not the author's conclusion, and records the result in the pull request or finding record. The product owner still decides on merging to `main`.

### 5.2 Fix deadlines

| Severity | CVSS v4.0 score | Mitigate within | Fix within |
| -------- | --------------- | --------------- | ---------- |
| Critical | 9.0 to 10.0     | 24 hours        | 72 hours   |
| High     | 7.0 to 8.9      | Not set         | 7 days     |
| Medium   | 4.0 to 6.9      | Not set         | 30 days    |
| Low      | 0.1 to 3.9      | Not set         | 90 days    |

Assumption: the clock starts when a finding is confirmed with proof. A deadline extension or an accepted risk needs the owner's written decision and an expiry date.

### 5.3 Finding record template

```text
ID:                 SEC-FIND-YYYY-NNN
Title:              Neutral, one line
Status:             Confirmed / Mitigated / Fixed / Re-tested / Risk accepted
Checklist item:     For example AUTHZ-02
Confirmed on:       Date, commit, environment
Severity:           CVSS v4.0 score, vector, and rating
Deadline:           Date from section 5.2
Affected:           path:line, endpoint, roles, data
Impact:             What a real attacker gains in this product
Proof:              Private location of the exact reproduction; test data only
Failing test:       Test name and its failing output before the fix
Fix:                Commit and short explanation
Re-test, same:      Original proof repeated; result and output
Re-test, variant:   Modified proof (other role, object, encoding, route, or transport); result
Regression test:    Test name and the CI job that keeps running it
Second review:      Reviewer, date, result
Residual risk:      What remains, and who accepted it
```

Order of work: proof, failing test, fix, same proof, modified variant, regression test in CI, second review, then update the checklist row.

## 6. Automated checks in CI

The "today" column comes from reading the workflow files, not from running them.

| Check                | Tool                 | Today                                                                    | Planned gate                                            |
| -------------------- | -------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------- |
| SAST                 | Semgrep              | **Planned, not present**                                                 | Fail on new high-confidence results in changed code     |
| Secrets              | Gitleaks             | **Planned, not present.** A custom pattern step exists (`ci.yml:54`)     | Scan full history once, then every change               |
| Dependencies, images | Trivy or OSV-Scanner | **Planned, not present.** npm and .NET steps exist (`ci.yml:41`, `:118`) | Fail on fixable critical or high results                |
| DAST                 | OWASP ZAP            | **Planned, not present**                                                 | Baseline scan against a staging copy, never production  |
| Import fuzzing       | To be selected       | **Planned, not present**                                                 | Short run for each parser change; longer scheduled run  |
| Permission matrix    | xUnit integration    | Partial role tests exist; no generated full matrix was found             | Fail when an endpoint or hub is missing from the matrix |

Rules: use synthetic data only; pin tools and actions to a full version or commit; triage every suppression with a reason and expiry date; confirm the licence and cost of each tool before adoption. `gitleaks-action` states that organisation-owned repositories need a licence key and personal accounts do not.

Fuzzing targets: CSV quoting, delimiters, and encodings; XLSX containers, shared strings, cell references, and XML; image headers. Expected result for any input: a controlled validation error within the agreed time and memory limits, with nothing saved.

## 7. Permission matrix

This is the expected result to test, derived from `PRODUCT.md` and the declared policies; where they differ on employee accounts, `PRODUCT.md` applies (D-16). It is not a statement of current behaviour. Abbreviations: Y allowed, N denied, Own means only the actor's own or assigned object.

| Resource and action                                                 | Anon | Guest | Customer | Kitchen | Cashier | Driver | Manager | Admin |
| ------------------------------------------------------------------- | ---- | ----- | -------- | ------- | ------- | ------ | ------- | ----- |
| Public menu, images, areas, profile, status                         | Y    | Y     | Y        | Y       | Y       | Y      | Y       | Y     |
| Antiforgery token, health                                           | Y    | Y     | Y        | Y       | Y       | Y      | Y       | Y     |
| Send the contact form                                               | Y    | Y     | Y        | Y       | Y       | Y      | Y       | Y     |
| Customer registration and sign-in                                   | Y    | Y     | Y        | Y       | Y       | Y      | Y       | Y     |
| Call staff sign-in and session check (public, sign-in rate limited) | Y    | Y     | Y        | Y       | Y       | Y      | Y       | Y     |
| Receive a portal session, by the role of the account that signs in  | N    | N     | N        | Own     | Own     | Own    | Y       | Y     |
| Sign-out (public route; ends only the caller's own session)         | Y    | Y     | Own      | Own     | Own     | Own    | Own     | Own   |
| Create an order                                                     | Y    | Y     | Y        | Y       | Y       | Y      | Y       | Y     |
| Track an order, reorder preview                                     | N    | Own   | Own      | N       | N       | N      | N       | N     |
| Customer profile and order list                                     | N    | N     | Own      | N       | N       | N      | N       | N     |
| Kitchen queue, details, transitions                                 | N    | N     | N        | Y       | N       | N      | Y       | Y     |
| Menu item availability                                              | N    | N     | N        | Y       | N       | N      | Y       | Y     |
| Cashier queue, cash confirmation                                    | N    | N     | N        | N       | Y       | N      | Y       | Y     |
| Driver list, assign a driver                                        | N    | N     | N        | N       | Y       | N      | Y       | Y     |
| Assigned driver orders (read)                                       | N    | N     | N        | N       | N       | Own    | Own     | Own   |
| Start delivery, mark delivered                                      | N    | N     | N        | N       | N       | Own    | Y       | Y     |
| Manage catalog, images, import                                      | N    | N     | N        | N       | N       | N      | Y       | Y     |
| Manage delivery areas (planned feature)                             | N    | N     | N        | N       | N       | N      | Y       | Y     |
| Reports, operations, inquiries                                      | N    | N     | N        | N       | N       | N      | Y       | Y     |
| Restaurant status, profile, logo                                    | N    | N     | N        | N       | N       | N      | Y       | Y     |
| List employees (Admin only, D-16)                                   | N    | N     | N        | N       | N       | N      | N       | Y     |
| Change Kitchen, Cashier, Driver staff (Admin only, D-16)            | N    | N     | N        | N       | N       | N      | N       | Y     |
| Change Manager or Admin accounts                                    | N    | N     | N        | N       | N       | N      | N       | Y     |
| Refund or cancel a payment (planned, Q18)                           | N    | N     | N        | N       | N       | N      | N       | Y     |
| Payment reconciliation report (planned, Q18; roles to be confirmed) | N    | N     | N        | N       | N       | N      | N       | Y     |
| Hub: kitchen                                                        | N    | N     | N        | Y       | N       | N      | Y       | Y     |
| Hub: cashier                                                        | N    | N     | N        | N       | Y       | N      | Y       | Y     |
| Hub: driver                                                         | N    | N     | N        | N       | N       | Own    | Y       | Y     |
| Hub: operations                                                     | N    | N     | N        | N       | N       | N      | Y       | Y     |
| Hub: order tracking (tracking cookie only)                          | N    | Own   | N        | N       | N       | N      | N       | N     |

For portal sessions, Own means the portal of that role. Manager and Admin accounts are accepted on every portal.

A customer or staff member who also holds a valid tracking cookie, or a staff member who also holds a customer session, is tested as that second identity.

Test dimensions for every row:

1. Every role and no role, against every method and every alias route.
2. Own object, another person's object, an unknown object, and an object in the wrong state.
3. Disabled account, changed role, changed password, expired session, and signed-out session.
4. The correct portal cookie, a cookie from another portal, and several cookies together.
5. Fields: extra or privileged properties in the request, and personal data in the response.
6. After Q12, both the customer host and the staff host, including negotiation and transport requests for hubs.

SignalR rules for the assessment:

- A group is a delivery address, not protection. Check permission before joining and before sending.
- ASP.NET Core caches the identity for the life of a connection and does not refresh it by itself. Test that disabling a user, changing a role, resetting a password, signing out, and reaching the session cap all end access on open connections.
- Compare each event's recipients and fields with what that role may read over HTTP.

## 8. Checklist

Priority: **P0** can directly expose accounts, customer data, money, or the server, or protects a public launch. **P1** is needed to meet the Level 2 target. **P2** is hardening or assurance. Every item is `Not assessed`; evidence is empty until work is done.

References use Top 10:2025 (`A01` to `A10`), API Top 10:2023 (`API1` to `API10`), and ASVS 5.0.0 numbers without the version prefix to keep the tables readable.

### 8.1 P0

| ID       | Verify that                                                                                                                                                                                                                                                         | Reference                                | Status       | Evidence |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------ | -------- |
| AUTHZ-01 | Every endpoint and method matches the role matrix, including alias routes                                                                                                                                                                                           | A01, API5, ASVS 8.2.1                    | Not assessed | None     |
| AUTHZ-02 | Customers, guests, and drivers can reach only their own objects                                                                                                                                                                                                     | A01, API1, ASVS 8.2.2                    | Not assessed | None     |
| AUTHZ-03 | Each hub rejects wrong roles at negotiation and connection, and group joins are authorised                                                                                                                                                                          | A01, API5, ASVS 8.2.1                    | Not assessed | None     |
| AUTHZ-04 | Only an Admin can list, create, change, disable, or reset employee accounts; every such request from a Manager is refused                                                                                                                                           | A01, API5, ASVS 8.2.1, 8.2.2             | Not assessed | None     |
| AUTHZ-06 | Open SignalR connections lose access after disable, role change, reset, sign-out, and expiry                                                                                                                                                                        | A01, A07, ASVS 7.4.2, 7.4.3, 8.3.2 (L3)  | Not assessed | None     |
| SES-01   | Brute-force and credential-stuffing controls apply equally on every sign-in route                                                                                                                                                                                   | A07, API2, ASVS 6.3.1, 6.3.4             | Not assessed | None     |
| SES-02   | Admin cannot obtain a management session on any route without TOTP                                                                                                                                                                                                  | A07, API2, ASVS 6.3.3                    | Not assessed | None     |
| SES-04   | Staff sessions slide for 8 hours and always end 12 hours after sign-in                                                                                                                                                                                              | A07, ASVS 7.3.1, 7.3.2                   | Not assessed | None     |
| SES-06   | Disable, role change, and password reset end existing sessions within the agreed time                                                                                                                                                                               | A07, API2, ASVS 7.4.2, 7.4.3, 8.3.2 (L3) | Not assessed | None     |
| SES-07   | Every state-changing cookie request is rejected without valid CSRF protection, JSON and form                                                                                                                                                                        | A01, ASVS 3.5.1, 3.5.2                   | Not assessed | None     |
| SES-08   | Guest tracking tokens are unguessable, stored hashed, expire, and work for one order only                                                                                                                                                                           | A01, API1, ASVS 7.2.3                    | Not assessed | None     |
| FILE-01  | Import and image requests over the size limit are rejected before costly processing                                                                                                                                                                                 | A06, API4, ASVS 5.1.1, 5.2.1             | Not assessed | None     |
| FILE-02  | XLSX uncompressed size, entry count, rows, and columns are limited before expansion                                                                                                                                                                                 | A06, API4, ASVS 5.2.3                    | Not assessed | None     |
| FILE-03  | XLSX XML processing refuses document types and external entities, and stays within limits                                                                                                                                                                           | A05, ASVS 1.5.1                          | Not assessed | None     |
| ORD-01   | Prices, fees, totals, and payment state come only from the server; extra fields have no effect                                                                                                                                                                      | A06, API3, ASVS 2.2.2, 15.3.3            | Not assessed | None     |
| ORD-02   | Order states follow allowed transitions only, for each role, under concurrent requests                                                                                                                                                                              | A06, API6, ASVS 2.3.1                    | Not assessed | None     |
| ORD-03   | Retries and double submission create one order, without blocking a genuine second order                                                                                                                                                                             | A06, API6, ASVS 2.3.3                    | Not assessed | None     |
| ORD-04   | Cash can be confirmed once per order, by a permitted role, in the right state                                                                                                                                                                                       | A01, API6, ASVS 2.3.1                    | Not assessed | None     |
| ORD-05   | Each cash movement records actor, role, order, amount, UTC time, and result, and is tamper-aware                                                                                                                                                                    | A09, ASVS 16.2.1, 16.4.2                 | Not assessed | None     |
| NET-01   | Forwarded address, scheme, and host are accepted only from the configured trusted proxy                                                                                                                                                                             | A02, API8, ASVS 4.1.3, 15.3.4            | Not assessed | None     |
| NET-03   | The customer host returns 404 for staff routes, APIs, and hubs; only the staff host serves them                                                                                                                                                                     | A01, ASVS 3.5.4, 8.4.2 (L3)              | Not assessed | None     |
| WEB-01   | No untrusted value reaches a security-bypass or raw HTML sink in Angular                                                                                                                                                                                            | A05, ASVS 1.2.1, 3.2.2                   | Not assessed | None     |
| INJ-01   | All database access is parameterised, including filters, sorting, and reports                                                                                                                                                                                       | A05, ASVS 1.2.4                          | Not assessed | None     |
| PAY-01   | The order API takes only item and option identifiers and quantities; tampered prices, fees, discounts, quantities, and identifiers never change a total; stale menu prices are not honoured, and the calculated amounts are stored as a snapshot on the order lines | A06, API3, API6                          | Not assessed | None     |
| PAY-02   | Card data never reaches the server, database, or logs; payment uses hosted checkout only                                                                                                                                                                            | A04, PCI SAQ A                           | Not assessed | None     |
| PAY-03   | Amount, currency, and order number of a payment come from the server and are matched before an order is marked paid; an underpayment never is                                                                                                                       | A06, API6                                | Not assessed | None     |
| PAY-04   | Forged, altered, replayed, and duplicate webhooks have no effect                                                                                                                                                                                                    | A08, API10                               | Not assessed | None     |
| PAY-05   | Payment state is confirmed with the gateway from the server; the browser return URL is never trusted                                                                                                                                                                | A06, API10                               | Not assessed | None     |
| PAY-06   | Refund and cancellation need Admin and TOTP, run once, and leave an audit record                                                                                                                                                                                    | A01, A09, API5                           | Not assessed | None     |
| SEC-01   | No live secret exists in the repository, its history, images, logs, or CI output                                                                                                                                                                                    | A02, A04, ASVS 13.3.1                    | Not assessed | None     |
| SEC-02   | Demo and default accounts cannot be created or remain on a real installation                                                                                                                                                                                        | A07, ASVS 6.3.2, 15.2.3                  | Not assessed | None     |
| INF-01   | SQL Server is unreachable from outside the container network in every documented setup                                                                                                                                                                              | A02, V13 Configuration                   | Not assessed | None     |
| SUP-01   | No known critical or high vulnerability is present in shipped libraries and images                                                                                                                                                                                  | A03, ASVS 15.1.1, 15.2.1                 | Not assessed | None     |

### 8.2 P1

| ID       | Verify that                                                                                                | Reference                              | Status       | Evidence |
| -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------ | -------- |
| AUTHZ-05 | Responses and SignalR events carry only the fields and orders each role needs                              | A01, API3, ASVS 8.2.3, 15.3.1          | Not assessed | None     |
| AUTHZ-07 | Delivery-area management allows Manager and Admin only, and validates fee and time                         | A01, API5, ASVS 8.2.1, 2.2.1           | Not assessed | None     |
| AUTHZ-08 | The last active Admin or management account cannot be lost through any action                              | A06, ASVS 2.3.2                        | Not assessed | None     |
| SES-03   | Password rules, temporary passwords, and resets meet the target; admins do not keep knowing them           | A07, ASVS 6.2.4, 6.4.1                 | Not assessed | None     |
| SES-05   | Cookies are Secure, HttpOnly, host-bound, and use the right SameSite value in production                   | A02, ASVS 3.3.1 to 3.3.4               | Not assessed | None     |
| SES-09   | Sign-out makes the old cookie unusable, not only absent from the browser                                   | A07, ASVS 7.4.1                        | Not assessed | None     |
| SES-10   | TOTP codes are single-use, attempts are limited, and seeds are generated and stored safely                 | A07, ASVS 6.5.1, 6.5.3                 | Not assessed | None     |
| SES-11   | TOTP loss and reset use an approved, audited process that is not a bypass                                  | A07, ASVS 6.4.4, 6.5.6 (L3)            | Not assessed | None     |
| SES-12   | Customer and staff sign-in, registration, and long customer sessions resist guessing and account discovery | A07, API2, ASVS 6.3.1, 6.3.8 (L3)      | Not assessed | None     |
| FILE-04  | Import rejects bad numbers, lengths, encodings, and duplicates with nothing partly saved                   | A10, ASVS 2.2.1, 2.3.3                 | Not assessed | None     |
| FILE-05  | Uploaded images have dimension and storage limits and are re-encoded without metadata                      | A06, API4, ASVS 5.2.4 (L3), 5.2.6 (L3) | Not assessed | None     |
| FILE-06  | SVG, HTML, and mixed-format files are refused, and images are served with a fixed safe type                | A05, ASVS 1.3.4, 3.2.1, 5.2.2          | Not assessed | None     |
| FILE-07  | CSV or Excel exports neutralise spreadsheet formulas, including text that came from customers              | A05, ASVS 1.2.10 (L3)                  | Not assessed | None     |
| ORD-06   | Automated ordering, contact messages, and sign-ups are limited without blocking real customers             | A06, API6, ASVS 2.4.1                  | Not assessed | None     |
| NET-02   | Rate limits use the true client address, cannot be avoided, and do not group all users together            | A06, API4, ASVS 15.3.4                 | Not assessed | None     |
| NET-04   | Only configured host names are accepted, on hosted and self-installed setups                               | A02, API8, V13 Configuration           | Not assessed | None     |
| NET-05   | HTTPS and HSTS work behind the documented proxy, for pages, APIs, and WebSockets                           | A04, ASVS 3.4.1, 4.4.1                 | Not assessed | None     |
| WEB-02   | A strict CSP works with Angular, the runtime theme colour, images, and SignalR                             | A05, ASVS 3.4.3                        | Not assessed | None     |
| WEB-03   | `nosniff`, `Referrer-Policy`, and `frame-ancestors` are present on every response type                     | A02, ASVS 3.4.4 to 3.4.6               | Not assessed | None     |
| WEB-04   | CORS stays closed by default, and hub connections check the request origin                                 | A02, API8, ASVS 3.4.2, 4.4.2           | Not assessed | None     |
| WEB-05   | Personal data in browser storage is minimal and cleared when the user expects it                           | A06, V14 Data Protection               | Not assessed | None     |
| SSRF-01  | No user-supplied address makes the server send a request; new integrations use an allowlist                | A01, API7, ASVS 1.3.6                  | Not assessed | None     |
| PAY-07   | A reconciliation report finds every difference between orders and gateway payments                         | A09                                    | Not assessed | None     |
| LOG-01   | Management changes record actor, action, target, before and after, time, and result                        | A09, ASVS 16.2.1, 16.3.3               | Not assessed | None     |
| LOG-02   | Logs contain no passwords, tokens, cookies, TOTP data, or unnecessary customer data                        | A09, ASVS 16.2.5                       | Not assessed | None     |
| LOG-03   | Sign-in success, failure, lockout, and denied access are logged                                            | A09, ASVS 16.3.1, 16.3.2               | Not assessed | None     |
| LOG-04   | Errors return a generic message and fail closed; malformed input never causes a server error               | A10, ASVS 16.5.1, 16.5.3, 16.5.4 (L3)  | Not assessed | None     |
| SEC-03   | Secrets are generated strongly, readable only by the operator, and can be rotated                          | A04, ASVS 13.3.2                       | Not assessed | None     |
| INF-02   | The application uses a least-privileged database login, separate from migrations                           | A02, ASVS 13.2.2                       | Not assessed | None     |
| INF-03   | Containers run without root, extra privileges, or unneeded capabilities, and with resource limits          | A02, V13 Configuration                 | Not assessed | None     |
| INF-04   | Database connections validate the server certificate, or the exception is approved                         | A04, V12 Secure Communication          | Not assessed | None     |
| SUP-02   | CI fails on real dependency problems, and actions and base images are pinned                               | A03, A08, V15 Architecture             | Not assessed | None     |
| SUP-03   | Deployment runs only after required checks, with limited credentials and approved actions                  | A03, A08, V15 Architecture             | Not assessed | None     |

### 8.3 P2

| ID      | Verify that                                                                             | Reference                     | Status       | Evidence |
| ------- | --------------------------------------------------------------------------------------- | ----------------------------- | ------------ | -------- |
| NET-06  | Staff pages send `noindex`; robots rules do not reveal the staff host                   | A02, V13 Configuration        | Not assessed | None     |
| NET-07  | Health and API documentation endpoints expose only what the operator needs              | A02, API9, ASVS 13.4.5        | Not assessed | None     |
| API-01  | `API-CONTRACTS.md` matches the real routes, and unused compatibility routes are removed | API9, V4 API and Web Service  | Not assessed | None     |
| WEB-06  | CSP violations are reported without sending personal data                               | A09, ASVS 3.4.7 (L3)          | Not assessed | None     |
| WEB-07  | Links that open a new tab do not expose the opener                                      | A02, V3 Web Frontend Security | Not assessed | None     |
| SES-13  | Highly sensitive management actions ask for fresh verification                          | A07, ASVS 7.5.3 (L3)          | Not assessed | None     |
| SES-14  | Cookie-protection keys persist, are protected at rest, and survive a restart            | A04, V11 Cryptography         | Not assessed | None     |
| LOG-05  | Logs and audit records have a retention period, limited access, and useful alerts       | A09, ASVS 16.1.1, 16.4.2      | Not assessed | None     |
| DATA-01 | Customer data has a retention and deletion process                                      | A06, V14 Data Protection      | Not assessed | None     |
| INF-05  | Backups are access-controlled, encrypted when moved, and restored in a test             | A08, V14 Data Protection      | Not assessed | None     |
| INF-06  | Security tests also run with production settings, not only Development                  | A02, ASVS 13.4.2              | Not assessed | None     |
| FUZZ-01 | Import parsers survive fuzzing within the agreed time and memory limits                 | A10, ASVS 15.2.2, 15.2.5 (L3) | Not assessed | None     |
| SUP-04  | A software bill of materials is produced for each release                               | A03, ASVS 15.1.2              | Not assessed | None     |

## 9. Approved security tasks, in order

The order is the approved Q01–Q18 list in `PLANS.md`. One task at a time, one commit each, tests green before the next. No security fix has started.

| Task | Scope                                                     | Acceptance summary                                                                                                                                                   | Checklist                                                      | Control status |
| ---- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------- |
| Q16a | Library security updates (pulled forward)                 | Only the affected libraries are updated; audits, tests, and builds pass                                                                                              | SUP-01                                                         | Not assessed   |
| Q09  | Security headers                                          | CSP and other headers present on pages, APIs, files, errors, and 404s; both languages and SignalR still work                                                         | WEB-02, WEB-03                                                 | Not assessed   |
| Q09  | `AllowedHosts`, `ForwardedHeaders`                        | Unknown hosts refused; forwarded values ignored unless sent by the trusted proxy                                                                                     | NET-01, NET-02, NET-04, NET-05                                 | Not assessed   |
| Q10  | Menu import limits                                        | Request, uncompressed, entry, row, and column limits are tested at and above each limit                                                                              | FILE-01, FILE-02, FILE-03                                      | Not assessed   |
| Q11  | Mandatory TOTP for Admin                                  | No Admin session on any sign-in route without a valid second step; enrolment and recovery tested                                                                     | SES-02, SES-10, SES-11                                         | Not assessed   |
| Q11  | Staff session limits                                      | 8 hours sliding and a 12-hour absolute cap, for HTTP and open SignalR connections                                                                                    | SES-04, SES-06, AUTHZ-06                                       | Not assessed   |
| Q12  | Host gate on the server                                   | Customer domain returns 404 for management, kitchen, cashier, and driver routes, APIs, and hubs; separate staff-only domain; `noindex`                               | NET-03, NET-06                                                 | Not assessed   |
| Q13  | Delivery-area management                                  | Endpoint and screen; navigation entry appears only here; Manager and Admin only; fee and time validated on the server                                                | AUTHZ-07                                                       | Not assessed   |
| Q14  | Permission matrix and negative tests                      | The section 7 matrix runs in CI and fails when a route or hub is missing from it; employee management is limited to Admin (D-16), proven by refused Manager requests | AUTHZ-01 to AUTHZ-08                                           | Not assessed   |
| Q14a | Assessment of eight P0 items                              | Each item gets a status with evidence before Q15 starts; confirmed findings follow section 5                                                                         | SES-01, SES-07, SES-08, ORD-02, ORD-04, WEB-01, INJ-01, INF-01 | Not assessed   |
| Q15  | Management audit log                                      | Each management change produces one complete record without secrets                                                                                                  | LOG-01, LOG-02, ORD-05                                         | Not assessed   |
| Q16  | Remaining library vulnerabilities, secrets, demo accounts | Scans cover npm, NuGet, images, and history, and fail on the agreed severity; demo accounts cannot reach a real installation                                         | SUP-01, SUP-02, SEC-01, SEC-02                                 | Not assessed   |
| Q18  | Payment and price integrity                               | Tampering, forged, replayed, and duplicate webhook, and amount-mismatch tests all pass; cash payment is unchanged                                                    | ORD-01, ORD-03, PAY-01 to PAY-07                               | Not assessed   |
| Q17  | Documented release                                        | Every P0 and P1 row has a status with evidence, or a risk accepted by the owner                                                                                      | All                                                            | Not assessed   |

Dependencies:

- Q18 runs after Q15 and Q16 and before Q17: refunds rely on the Admin TOTP from Q11 and the audit log from Q15. Full scope is in `PLANS.md`.
- Q12 decides by host name and relies on the trusted host and proxy handling from Q09.
- Two subdomains of the same registrable domain count as the same site, so `SameSite` cookies alone do not separate the customer and staff domains. Q12 needs CSRF tests across both hosts.
- Q11 must cover the generic sign-in route as well as each portal route.

## 10. Leads

Reading the code produced questions to verify. This repository is public, so they are not listed here; they are kept privately outside the repository (D-01). A lead is not a finding: none is confirmed and none has a severity.

## 11. Open decisions for the owner

| ID   | Decision                                                                                                                                                   | Needed before      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| D-01 | **Decided 2026-12-26:** leads and proofs stay outside this public repository; only the framework and neutral statuses are published here                   | Done               |
| D-02 | The exact customer and staff domain names, and whether they share one registrable domain                                                                   | Q12                |
| D-03 | Which reverse proxy is supported for self-installed setups, and whether local-network use without HTTPS is allowed                                         | Q09, Q12           |
| D-04 | Import limits: maximum file size and uncompressed size                                                                                                     | Q10                |
| D-05 | Audit log: retention period, and who may read it                                                                                                           | Q15                |
| D-06 | Demo data: refuse it in Production entirely, or allow it only on an empty, clearly marked demo installation                                                | Q16                |
| D-07 | TOTP recovery when an Admin loses the device, including an installation with a single Admin                                                                | Q11                |
| D-08 | Level 2 (`v5.0.0-6.3.3`) expects a second factor more widely than Admin. Extend it to Manager and other staff, or accept the difference?                   | Q11                |
| D-09 | How quickly must a disabled employee lose access: immediately, or within a stated number of minutes?                                                       | Q11                |
| D-10 | Whether the 30-day customer session stays as it is. The approved 12-hour cap is for staff only                                                             | SES-12             |
| D-11 | A staging copy for OWASP ZAP: where it runs and who pays for it                                                                                            | DAST               |
| D-12 | Whether a push to `main` should keep deploying automatically, or wait for checks and an approval                                                           | SUP-03             |
| D-13 | Retention period for customer orders, contact messages, and accounts                                                                                       | DATA-01            |
| D-14 | Malware scanning of uploads (`v5.0.0-5.4.3`): add a scanner, or accept re-encoding and strict types instead                                                | FILE-05            |
| D-15 | Payment provider, merchant account, keys, and costs, decided by the owner or the client                                                                    | Q18 (gateway part) |
| D-16 | **Decided 2026-12-26:** employee management is Admin only, as `PRODUCT.md` states. The declared policy differs and is corrected in Q14 with negative tests | Done               |
| D-17 | **Decided 2026-12-26:** SES-01, SES-07, SES-08, ORD-02, ORD-04, WEB-01, INJ-01, and INF-01 are assessed in Q14a, right after Q14 and before Q15            | Done               |

## 12. Sources

- [OWASP ASVS 5.0.0](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en)
- [OWASP Top 10:2025](https://top10.owasp.org/2025)
- [OWASP API Security Top 10:2023](https://api-security.owasp.org/editions/2023/en/0x11-t10)
- [NIST Secure Software Development Framework](https://csrc.nist.gov/projects/ssdf)
- [CVSS v4.0 specification](https://www.first.org/cvss/v4.0/specification-document)
- [ASP.NET Core antiforgery](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-10.0)
- [SignalR authentication and authorization](https://learn.microsoft.com/en-us/aspnet/core/signalr/authn-and-authz?view=aspnetcore-10.0)
- [Gitleaks action licence note](https://github.com/gitleaks/gitleaks-action)
