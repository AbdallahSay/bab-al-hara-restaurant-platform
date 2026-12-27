# PLANS.md â€” Delivery Plan

## Operating rule

Build production-grade vertical slices. Do not create dozens of disconnected screens first.

## Phase 0 â€” Repository and engineering foundation

Status: COMPLETE â€” 2026-08-13

Delivered:

- Angular 22 strict standalone workspace with routing, runtime Arabic RTL / English LTR switching, self-hosted typography, design tokens, and a minimal accessible component proof
- .NET 10 modular-monolith solution with API, Application, Domain, Infrastructure, architecture tests, and API integration tests
- Microsoft SQL Server 2025 / EF Core 10 foundation with a SQL Server-specific initial reviewed schema migration
- OpenAPI, RFC 7807 global errors, correlation IDs, JSON logs, liveness/readiness health checks, and secure configuration conventions
- locked npm/NuGet dependencies, formatting/linting, warnings-as-errors builds, GitHub Actions CI with live SQL Server readiness validation, local SQL Server Compose, and a non-root API container definition
- architecture decision records and local development/run documentation

Acceptance evidence is recorded in the `chore/project-foundation` implementation commit. No business features or fake operational data were introduced.

The database provider was permanently re-baselined to SQL Server on 2026-08-13 before Phase 2. No product entities, business features, or dual-provider paths were introduced.

## Phase 1 â€” Shared design system + bilingual shell

Status: COMPLETE AS PART OF THE FIRST VERTICAL SLICE â€” 2026-08-13

Deliverables:

- design tokens
- typography/spacing/components
- Arabic RTL / English LTR switching
- responsive customer shell
- operational staff shell patterns
- loading/error/empty/confirm patterns

Acceptance:

- Arabic and English both reviewed
- components meet UX constitution
- no generic dashboard template styling

Delivered by the customer and kitchen surfaces: responsive customer header, operational kitchen shell, form/error/loading/empty patterns, Arabic/English runtime switching, direction-safe logical CSS, accessible status announcements, touch-sized actions, and production menu imagery.

### Figma page-by-page visual calibration — management sign-in

Status: COMPLETE FOR VISUAL REVIEW — 2026-08-24

- audited the connected Figma screen families without deep-loading future pages
- established Figma node `101:2371` as the management authentication calibration reference
- extended the existing semantic token layer with the observed orange primary, information, neutral alias, auth background, radius, glow, and elevation values
- migrated only `/management/sign-in` to the dark split auth composition with the exact downloaded Figma food artwork and Bab Al Hara branding
- preserved the existing management cookie session, antiforgery request, route return, validation, error, loading, and language-switch behavior
- verified Arabic RTL and English LTR at 1280px, 1024px, 768px, and 390px; future screen families remain intentionally unchanged

### Figma page-by-page visual calibration — kitchen operations

Status: COMPLETE FOR VISUAL REVIEW — 2026-08-24

- established Figma node `6:33` (`Kitchen Page`, 1280 × 1923) as the kitchen visual reference
- migrated only `/kitchen` to the light operational header, filter deck, responsive status-card grid, and Figma-derived status hierarchy
- preserved the authenticated staff session, active-order API, exact lifecycle transitions, optimistic-concurrency recovery, SignalR reconciliation, sound alert, fulfillment context, notes, and menu availability controls
- used only repository-owned Bab Al Hara branding and exact eligible Figma utility assets; excluded the reference's third-party FreshBite identity and fictional data
- retained all five real queue states and adapted the reference's three-column composition to two columns on tablet and one column on mobile with direction-safe Arabic RTL and English LTR behavior

### Figma page-by-page visual calibration — cashier operations

Status: COMPLETE FOR VISUAL REVIEW — 2026-08-25

- calibrated cashier operational interface (`/cashier` and `/cashier/sign-in`) strictly against local Figma exports (`Cashier Page-3.png` dashboard reference and `Cashier Page-4.png` navigation drawer reference)
- migrated `/cashier/sign-in` to the unified dark split auth composition with Bab Al Hara branding and food artwork
- migrated `/cashier` to the exact Figma header composition (hamburger menu, brand badge, title/subtitle, live clock, date, SignalR status dot, language switcher, staff capsule, and orange Log Out button)
- integrated accessible navigation drawer (`isNavOpen`) with fast drawer backdrop matching `Cashier Page-4.png`
- built top search bar with clear button, quick operations toolbar (sound alerts, refresh queue, expand/collapse all), status filter pills with counts (`All Orders`, `Takeaway`, `Delivery`, `In-Store Payment`), and segmented `ORDER TYPE:` control
- redesigned order cards into high-density 3-column operational grid with dual-row header (status dot + uppercase status on start, `PICKUP` / `DELIVERY` badge on end; order public code, customer name, elapsed time, total EGP, and payment status), progressive item list disclosure, amber customer note box, delivery address card, driver assignment dropdown, and solid action buttons (`MARK AS PICKED UP` orange / `DISPATCH DELIVERY` green)
- added bottom pagination matching `< 1 2 3 ... 8 >`
- replaced all inline emojis with repository-owned SVG utility icons in `frontend/public/icons/cashier/`
- preserved all cashier backend integrations, SignalR realtime events, optimistic-concurrency 409 handling, driver assignment workflow, Takeaway cash handoff confirmation, and audio notifications
- verified direction-safe Arabic RTL and English LTR across 1440px, 1280px, 768px, and 390px viewports; all 9 verification screenshots saved in `visual-verification/cashier-redesign/screenshots/`


## Phase 2 â€” Menu + customer ordering vertical slice

Status: COMPLETE â€” 2026-08-13

Deliverables end-to-end:

- categories/items persistence
- availability
- customer menu
- product details
- cart
- guest checkout
- Delivery/Takeaway
- delivery fee/time lookup
- create order API/domain/persistence
- order code generation
- validation/tests

Acceptance:
A real order submitted in Angular exists in the database and can be queried server-side.

Delivered with SQL Server authoritative pricing/fees/availability, order-item snapshots, guest Cash checkout, deterministic Development seed data, and required automated/live verification.

## Phase 3 â€” Kitchen real-time vertical slice

Status: BACKEND COMPLETE â€” 2026-08-16

- Kitchen active orders screen
- SignalR new-order event
- audible + visual new-order alert
- Start Preparing
- Mark Ready
- item availability toggle with confirmation
- reconnection/re-fetch behavior
- authorization/tests

Delivered Backend Slice:
- Kitchen active orders queue endpoint (`GET /api/kitchen/orders/active`) with optimistic concurrency tokens (`byte[] RowVersion`)
- Order state machine transitions (`Pending -> Confirmed`, `Confirmed -> Preparing`, `Preparing -> Ready`, `Pending -> Preparing`)
- Order status audit trail recording with `OrderStatusHistory` table (actor ID, actor name, actor role, timestamps, notes)
- Strict rejection of illegal or out-of-scope status transitions
- Concurrency conflict detection returning HTTP 409 Conflict with ProblemDetails
- Menu item availability toggling endpoints (`POST /api/kitchen/menu-items/{id}/availability` and `POST /api/menu/items/{id}/availability`) reflecting in public catalog
- SignalR real-time event broadcasting (`NewOrder`, `OrderStatusChanged`, `MenuItemAvailabilityChanged`) on `/hubs/kitchen`
- Role-based authorization for Kitchen, Manager, and Admin
- Comprehensive domain unit tests and API integration test suite covering all transitions, concurrency conflicts, audit logs, and security
- EF Core migration `KitchenOperations`

## Phase 4 â€” Customer live tracking, notifications & repeat ordering

Status: COMPLETE â€” 2026-08-18

- tracking page with SignalR status updates
- resilient reconnect/re-fetch with HttpOnly tracking capability cookie
- customer reorder CTA on Delivered orders
- server-authoritative reorder preview endpoint (`POST /api/orders/track/{publicCode}/reorder-preview`)
- current catalog availability, active status, and price resolution
- accessible cart merge/replace choice modal
- device-local versioned fulfillment preferences (`Takeaway` vs `Delivery`)
- saved delivery address with stale delivery area detection and recovery
- privacy-preserving "Clear saved address" UX
- customer My Orders page (`/orders` â€” Ø·Ù„Ø¨Ø§ØªÙŠ) grouping active vs previous orders
- bounded device-local public order index (`bab-al-hara.recent-orders.v1`) with zero credential exposure
- customer header "Ø·Ù„Ø¨Ø§ØªÙŠ" link and contextual "Ù…ØªØ§Ø¨Ø¹Ø© Ø·Ù„Ø¨Ùƒ" indicator
- comprehensive unit, integration, and security test suites

## Phase 5 â€” Cashier

- ready/current queues
- cash confirmation
- takeaway verification/handoff
- driver availability
- driver assignment
- tests and permission enforcement

## Phase 6 â€” Driver

- assigned orders mobile UI
- call/map actions
- start delivery
- mark delivered
- customer status update
- tests

## Phase 7 â€” Management/Admin

### Vertical Slice: Management Menu & Restaurant Control
Status: COMPLETE â€” 2026-08-17

Delivered:
- **Management Catalog Backend Slice:**
  - Full CRUD endpoints for Categories and Menu Items (`/api/management/categories`, `/api/management/menu-items`)
  - Server-side optimistic concurrency enforcement using `byte[] RowVersion` (returning 409 Conflict with ProblemDetails `stale_conflict`)
  - Fast status toggle (Active/Archived) for categories and items (`PATCH /api/management/categories/{id}/status`, `PATCH /api/management/menu-items/{id}/status`)
  - Fast 1-click availability toggle (`PATCH /api/management/menu-items/{id}/availability`) reflecting across customer menu and kitchen
  - Non-negative display order, bilingual AR/EN validation, preparation minutes (1-240 min)
  - Protected under `Management` authorization policy (Manager / Admin) with CSRF protection
- **Restaurant Control Backend Slice:**
  - Singleton `RestaurantControl` entity with EF Core migration
  - Public status endpoint `GET /api/restaurant/status` (Anonymous)
  - Management endpoint `PUT /api/management/restaurant/status` with optimistic concurrency token
  - Server-authoritative order placement gate: `OrderApplicationService` rejects checkout when `AcceptingOrders == false` with HTTP 409 `restaurant_not_accepting_orders`
- **Customer Restaurant Status Integration Frontend:**
  - Integrated `RestaurantStatusService` polling / querying operational status
  - Clear, non-alarming bilingual `RestaurantPausedBanner` across Menu and Cart
  - Cart items preserved when paused (customer cart is not wiped)
  - Checkout submit button disabled with explanation when paused; 409 conflict handled gracefully with retry prompt without wiping cart
- **Management Frontend:**
  - Routes `/management`, `/management/menu`, `/management/sign-in` protected by `managementAuthGuard`
  - `RestaurantStatusCard` component for instant order acceptance toggle, AR/EN pause message editor with 300 char counter, and optimistic concurrency error recovery
  - Management Hub with live catalog statistics (active categories, available/sold-out/archived items) and quick links
  - Menu Management screen with tabs for Categories and Menu Items, category pills filter, live search, 1-click availability toggle, 1-click active/archived toggle, create/edit modals with validation
  - Full bilingual Arabic RTL & English LTR support, responsive touch-first design, comprehensive Vitest specs
### Vertical Slice: Employee Accounts Lifecycle & Session Revocation Security
Status: COMPLETE â€” 2026-08-20

Delivered:
- **Employee Management Backend Slice:**
  - Full CRUD endpoints (`/api/management/employees`) for staff accounts across all 5 operational roles (`Kitchen`, `Cashier`, `Driver`, `Manager`, `Admin`)
  - Server-enforced role authorization matrix: Manager can manage only Kitchen, Cashier, and Driver; Admin can manage all roles
  - Self-protection & last-active-management-account guardrails (cannot disable self or final active manager/admin)
  - EF Core migration `AddEmployeeIsActiveField` adding non-destructive `IsActive` column to `StaffUsers` (default `true`)
  - Optimistic concurrency control using `ConcurrencyStamp` (returning 409 Conflict with `stale_conflict`)
  - Zero exposure of internal credentials, PasswordHash, SecurityStamp, or Normalized fields in API contracts
  - All mutating endpoints protected by `X-XSRF-TOKEN` antiforgery tokens
- **Staff Session Revocation & Security Validation Slice:**
  - Per-user session revocation: updating SecurityStamp on account disable, role change, or password reset immediately invalidates that user's sessions without global cookie rotation or affecting other users
  - Multi-portal principal validation: `StaffPrincipalValidator` wired into `OnValidatePrincipal` across all 4 custom cookie schemes (`Kitchen`, `Cashier`, `Driver`, `Management`) and legacy scheme
  - Real-time and API authorization gates: inactive accounts and stale principals rejected across all portals and SignalR hubs (`/hubs/kitchen`, `/hubs/cashier`, `/hubs/driver`, `/hubs/operations`)
  - Comprehensive integration test suite covering role matrix, self-protection, last-account protection, concurrency, password reset, and multi-user isolation
- **Employee Management Frontend:**
  - Route `/management/employees` protected by `managementAuthGuard` and linked in Management Hub navigation
  - Responsive desktop table and mobile card layout with search by name/email, role filter pills, and active/disabled status filter
  - Slide-out create/edit drawer with client-side validation, cryptographic temporary password generation (`crypto.getRandomValues`), 1-click clipboard copy, and show/hide toggle
  - Dedicated confirmation modals for account disable/re-enable and role change
  - Complete Arabic RTL and English LTR translations with accessibility roles and keyboard navigation
  - 100% passing Vitest unit test suite

- **Remaining Management Scope (Future phases):**
  - Delivery areas management
  - Order history/filtering and advanced audit views

## Phase 8 â€” Paymob

- provider integration
- server-side payment workflow
- verified/idempotent webhooks
- payment state UI
- failed payment handling
- refund flow with authorization/audit

## Phase 9 â€” Reports

- daily/monthly sales
- best-selling items
- peak times
- driver performance
- Excel export
- query performance review

## Phase 10 â€” Production hardening

- security review
- accessibility review
- load/performance profiling for operational endpoints
- concurrency testing on order transitions
- recovery/reconnect testing
- observability
- backup/restore plan for database hosting
- deployment runbook
- release checklist

## Phase 11 â€” Future branch-readiness review

Verify the architecture does not block future multi-branch support. Do not add branch UX/features unless approved.

## Single-client sellable finish — white-label, setup, demo, install (2026-12-05)

Status: COMPLETE (local) — the product is packaged as a one-time install for ONE restaurant. Multi-tenancy, subscription billing, and online payment gateways are explicitly out of scope; cash guest checkout remains the payment flow.

Delivered:

- **Reports completion**: orders-by-status breakdown (all six lifecycle statuses) and cash revenue (delivered cash orders) added to the management reports API and screen, with a printable report view. Existing daily trends, fulfillment breakdown, best sellers, operational timing, and hourly distribution were already implemented; the frontend models for best sellers / timing / hourly were aligned to the actual API contract.
- **White-label restaurant profile**: singleton `RestaurantProfile` (migration `20261205064921_AddRestaurantProfile`) with public `GET /api/restaurant/profile` and management `GET/PUT /api/management/restaurant/profile` + logo upload/remove. Name (AR/EN), taglines, logo, primary color (applied at runtime as CSS variables, page titles via a custom TitleStrategy), phone/WhatsApp, address, working hours, about text, receipt footer, and display-only VAT/service percentages (default 0, never change totals). The running product ships with neutral defaults ("المطعم" / "Restaurant"); every hard-coded restaurant brand string was removed from UI copy, routes/titles, seed data, and the public order-code prefix (`BH-` -> `ORD-`).
- **Guided first-run setup**: the management Settings screen is the one-stop setup form; the management hub shows a setup prompt until the profile is first saved. Menu import (CSV/XLSX, Arabic per-row errors, all-or-nothing) lives on the management Menu screen with a downloadable sample template.
- **Cashier receipt**: printable receipt (profile identity, priced items, totals, order code, date/time, receipt footer) from the cashier order details via the browser print pipeline; cashier order items now expose unit price and line total.
- **Install package**: `infra/compose.yaml` + multi-stage `infra/Dockerfile` (Angular build copied into the API wwwroot, mirroring the MonsterASP workflow), one-off `migrate` and `seed-admin` services, `infra/install.sh` / `infra/install.ps1` one-command installers with generated secrets, extended `.env.example`, and the bilingual `infra/DEPLOY.md`.
- **Bootstrap & demo**: `--seed-admin` creates roles + the first administrator from `Seed:AdminEmail`/`Seed:AdminPassword` only when no staff user exists (any environment). `--seed-demo` (explicit opt-in) loads a demo restaurant: configured demo identity, 5 categories / 15 items, 3 delivery areas, 5 demo staff accounts, and 7 orders across the lifecycle.

## Management redesign and security hardening — approved order Q01–Q18 (2026-12-26)

Status: IN PROGRESS on `feature/admin-redesign-security`. The owner approved this order; do not reorder, skip, or merge tasks without the owner's decision.

Rules for every task:

- one dedicated agent (Opus, medium effort) with a limited scope, named files, and pass/fail acceptance criteria
- for fixes, a failing test first
- evidence recorded: exact passed/failed test counts, real screenshots for UI work (desktop, tablet, mobile; Arabic RTL and English LTR), and a re-run of the original proof for security fixes
- an independent QA gate, at most three fix rounds, then escalation to the owner
- code changes are integrated one task at a time; only read-only reviews run in parallel
- one commit per task, pushed to `feature/admin-redesign-security`; nobody merges into `main` without the owner
- no change to business logic, prices, or order states; no new features beyond this list; no SaaS, multi-branch, or hard-coded restaurant name; no online payment except the hosted-gateway scope approved in Q18

| Task | Scope | Status |
| --- | --- | --- |
| Q01 | One management shell: identity, navigation, restaurant status with pause/resume, language, sign out, customer site link; the six screens move inside it | Complete — 2026-12-26: 354 frontend tests pass, 0 fail; independent QA passed after one fix round |
| Q02 | `SECURITY-ASSESSMENT.md`: framework, threat model, and P0/P1/P2 checklist (runs in parallel with Q01; no assessment or fixes yet) | Complete — 2026-12-26, commit `086cbf0` |
| Q16a | Pulled forward from Q16 by the owner: library security updates only, right after Q01 and Q02, in its own commit, so backend tests and CI can prove later tasks | Complete — 2026-12-26, commit `bbb4a73`: CI green, 192 backend and 354 frontend tests pass, 0 known vulnerable packages |
| Q03 | Redesign: sign-in (light instead of dark) and Home | Complete — 2026-12-27: 398 frontend tests pass, 0 fail; independent QA passed after two fix rounds |
| Q04 | Redesign: Operations | Complete — 2026-12-28: 461 frontend tests pass, 0 fail; independent QA passed after one fix round |
| Q05 | Redesign: Menu | In progress |
| Q06 | Redesign: Employees | Planned |
| Q07 | Redesign: Reports | Planned |
| Q08 | Redesign: Settings | Planned |
| Q08a | Restaurant identity is fully configurable, with a guided first setup (details below) | Planned |
| Q09 | Security headers, `AllowedHosts`, and `ForwardedHeaders` | Planned |
| Q10 | Menu import limits (request, file, and expanded size) | Planned |
| Q11 | Mandatory TOTP two-step verification for Admin; staff session 8 hours sliding with a 12-hour absolute cap | Planned |
| Q12 | Host gate on the server: the customer domain returns 404 for management, kitchen, cashier, and driver routes and APIs; separate staff-only domain; `noindex` | Planned |
| Q13 | Delivery-area management: endpoint and screen; its navigation entry appears only here | Planned |
| Q14 | Permission matrix (roles × endpoints × objects, including SignalR) and negative permission tests; employee management becomes Admin only, as `PRODUCT.md` states | Planned |
| Q14a | Assess eight P0 checklist items before Q15: SES-01, SES-07, SES-08, ORD-02, ORD-04, WEB-01, INJ-01, INF-01 | Planned |
| Q15 | Management audit log | Planned |
| Q16 | Remaining library vulnerability work, secrets, and demo accounts | Planned |
| Q18 | Payment and price integrity (details below) | Planned |
| Q17 | Documented release: full test results, screenshots, and deployment checklist with later live verification | Planned |

Notes and assumptions:

- The owner fixed Q01, Q02, and Q09–Q17 by name and placed the screen redesigns between them. The split of the seven screens over Q03–Q08 is an assumption.
- "Delivery areas" must not appear in the management navigation in any form before Q13.
- Security work (Q09 onward) starts only after Q01 is finished and reported.
- The owner placed Q18 after Q14 and before Q17. It runs after Q15 and Q16 because refunds need the Admin TOTP from Q11 and the audit log from Q15.
- Q03 decisions: every pause is confirmed once; pause messages can be written only while pausing or paused, because the server keeps them only then; the setup prompt stays above the order status until the identity is configured.
- Owner instruction (2026-12-27): continue through the approved plan without waiting between tasks. Small reversible choices are made and recorded here; money, deployment, keys, deletion, and software installation stay with the owner.
- For Q17, from the Q16a review: the Alpine runtime images use globalization-invariant mode, which the SQL Server client does not support, so the container deployment must be corrected and tested before it is offered. The hosting server also needs ASP.NET Core 10.0.16 or later, because the published app uses the shared runtime of the server.
- Q04 decisions: an expired session on Operations returns to sign-in like the other pages; status counts stay totals while the pickup or delivery filter is on. Known and left unchanged: search does not match Arabic digits, and "time in this status" restarts when a driver is assigned, because the server adds a history row.
- To check later: the kitchen live connection does not retry when its very first attempt fails; the cashier and driver ones were not checked.
- For Q11, from the Q04 review: when a session expires while the Operations live connection is dropped, automatic reconnect keeps trying and the page keeps saying so until Refresh is pressed.
- Owner decision (2026-12-26): employee management is Admin only. Q14 corrects the server policy with failing negative tests first, and the management navigation follows the same rule. This replaces the Manager role matrix recorded in the 2026-08-20 employee slice.
- Owner decision (2026-12-26): the eight P0 items above are assessed right after Q14 and before Q15.

### Q08a — Configurable restaurant identity

Approved by the owner on 2026-12-26. Runs after Q08, because it builds on the redesigned Settings screen, and before Q09. "Bab Al Hara" is the temporary name of the current product and client, not part of the system. The name (Arabic and English), logo, colours, and contact details are edited in management or the first setup, with no code change or redeployment.

Acceptance:

1. No fixed restaurant name or identity appears in the customer or management screens, receipts and printing, notifications, page titles, or SEO metadata. An automated check in CI fails if one returns.
2. A name change in Settings appears immediately in all of those places. Live test: change the name to a trial name, confirm it in the customer site, management, receipt, and page title in Arabic and English, then restore the original.
3. The first setup of a new restaurant is a short guided flow for the name and identity.
4. Independent QA, one commit, and a push, as for every task.

Initial read-only search (2026-12-26). "Bab Al Hara" does not appear in any screen text. Most screens read the name from the restaurant profile, but not all. Items to fix or decide in this task:

| Item | Place |
| --- | --- |
| Fixed word "المطعم" / "Restaurant" shown instead of the configured name | `customer-auth-page.html:5` and `:30`, `kitchen-page.html:7`, `customer-header.html:33` (navigation label), from `brand.name` in `translations.ts` |
| Page title is built only on navigation, so it may keep the old or neutral name until the next navigation (to confirm). It also reads only the root route, so section titles such as "Employees" never appear | `frontend/src/app/core/restaurant/restaurant-title-strategy.ts` |
| Fixed letter "ب" used as the logo; the configured logo is not shown | `frontend/src/app/features/customer-ordering/auth/customer-auth-page.html:29` |
| Fixed neutral title, description, and theme colour in the served page, before the profile loads and for search engines and link previews | `frontend/src/index.html` |
| Fixed icon in the browser tab | `frontend/public/favicon.svg` |
| Without a logo, the initial comes from the Arabic name in English too | `frontend/src/app/core/restaurant/restaurant-profile.service.ts` |
| The host name of the current client is the default allowed host (handled with Q09) | `backend/src/BabAlHara.Api/appsettings.json` |
| The deployment workflow names the current client and address; a new installation needs its own values | `.github/workflows/deploy-monster.yml` |

This list is a starting point; the task repeats the search, including fixed food photos and pages that are already open when the name changes.

Intentional exceptions, not shown to people using the product: repository and solution names, `BabAlHara.*` namespaces and policy names, package names, database and container names, browser storage keys (`bab-al-hara.*`) and cookie names (`BabAlHara-*`), local development accounts, tests, and internal documents. Renaming storage keys or cookies would clear carts and sign people out, so it needs a separate owner decision.

### Q18 — Payment and price integrity

Dedicated security and access agent (Opus, medium effort). Failing tests first.

1. **The server is the only price source.** The order API accepts only item identifiers, quantities, and option identifiers. Unit prices, discounts, delivery fees, taxes, and the total are calculated on the server from the database at order time and stored as a snapshot on the order lines. A price or total sent by the client is ignored or rejected. Tests cover negative, zero, and huge quantities, tampered identifiers, stale menu prices, coupon abuse, delivery-fee manipulation, and direct API tampering (changed displayed number, DOM, or payload).
2. **Hosted gateway checkout only, behind a provider-independent abstraction.**
   - Card data never touches the server, database, or logs (PCI SAQ A).
   - The amount and currency come from the server-calculated order total, and the payment intent is bound to the order number.
   - Webhook signature/HMAC is verified, with replay protection and idempotency keys.
   - Payment state changes are verified with the gateway from the server; the browser return URL is never trusted.
   - Refund and cancellation are Admin only, with TOTP and an audit record.
   - A reconciliation report is provided. Cash payment stays as it is.
3. **Evidence.** Exact counts for the tampering test suite, forged and replayed webhook tests, an amount-mismatch test (paying less than the total never marks the order as paid), and a duplicate-webhook test.

Limits and open points:

- The provider, merchant account, keys, and any cost are the owner's or client's decision. No credentials are invented and no cost is accepted.
- The product has no coupons, discounts, or item options today, and the configured tax and service percentages are display-only. Q18 tests that such fields cannot influence a total; it does not add those features or change how totals are calculated without a separate owner decision.
