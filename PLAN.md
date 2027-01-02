# Opervia — 2-Day Sprint Blueprint & Execution Roadmap

> [!WARNING]
> **DEADLINE: 2 CALENDAR DAYS — BUILD CORE FUNCTIONALITY FIRST.**
> We are compressing the original 5-day schedule into a realistic 48-hour sprint. Protect backend correctness, multi-tenancy, stock integrity, automated tests, and submission deliverables before visual polish or bonus features.

---

## 1. Project Overview

**Opervia** is a multi-tenant B2B retail operations suite (inspired by the Zoho ecosystem) plus one public D2C brand landing page, built for the Epigroww Senior Full Stack Developer Round 2 Assignment.

### What Must Ship
1. **Suite Home & Access** — Single login (NextAuth v5), app switcher, server-enforced RBAC (`Admin`, `Sales`, `Warehouse`), strict multi-tenancy (2 seeded companies), and a live dashboard with meaningful business metrics.
2. **Inventory App** — Products (SKU, price, reorder level) across ≥2 warehouses per company, separate **available** and **reserved** stock per warehouse, immutable stock history (actor, timestamp, reason, quantity deltas), fast server-side search, filters, and pagination.
3. **Orders App** — Retail store customers, multi-product orders, complete lifecycle (`Draft → Submitted → Approved → Packed → Dispatched → Delivered`), Admin approve/reject, Warehouse pack/dispatch, cancellation support, and order timeline UI.
4. **Stock Management Engine *(Highest-Priority Backend)*** — Transactional, atomic, race-safe, idempotent stock reservation, deduction, release, and audit logging across Inventory and Orders.
5. **AI Assistant (OpenRouter)** — Streaming in-suite chat answering questions from real MongoDB data, strictly scoped to the logged-in user's company and role, with rate-limit/timeout/error handling and per-request token usage logging.
6. **Public D2C Brand Website** — Separate premium D2C brand landing page with Framer Motion or GSAP, ≥1 strong scroll-driven animation, subtle interactions, responsive mobile layout, and `prefers-reduced-motion` support.

### Guiding Sprint Principles
- Reuse components and avoid unnecessary abstractions or overengineering.
- Keep business logic out of UI components (centralized in `src/lib/` and `src/services/`).
- Use centralized server-side authorization and reusable API response/error helpers.
- Build, test, and keep the app deployable incrementally — never generate the entire app in one giant step.
- Verify AI-generated code by running tests and builds, never assuming generated code works.
- Prioritize working, reliable, demonstrable features over decorative charts or excessive animation tweaks.

---

## 2. Priority Levels

| Priority | Meaning | Features |
| --- | --- | --- |
| **P0 — Mandatory** | Core correctness & security; never cut or weaken | Auth (NextAuth v5), server-side RBAC, multi-tenancy, inventory & warehouses, orders & full lifecycle, stock reservation/deduction/cancellation, MongoDB transaction safety & idempotency, core automated tests |
| **P1 — Important** | Required for a complete, gradable submission | Suite dashboard (essential metrics), premium D2C brand page, seed data (200+ products, 2,000+ orders), GitHub Actions CI, `README.md`, `AI_WORKFLOW.md`, `.env.example`, Vercel deployment, demo video |
| **P2 — After Core Completion** | Mandatory assignment item / polish sequenced *after* P0 & core product | OpenRouter AI assistant *(still required by the assignment, not optional — sequenced after core backend)*, richer dashboard analytics, additional UI polish |
| **P3 — Optional** | Strictly parked unless everything above is 100% done & deployed | React Native / Expo warehouse app (+10 pts), Shopify / WooCommerce import (+5 pts) |

---

## 3. Technical Stack

| Layer | Locked Decision |
| --- | --- |
| **Project Name** | **Opervia** |
| **Language** | **JavaScript (JSX)** — *not* TypeScript. Backed by **Zod** runtime validation, brief JSDoc annotations on core helpers, and automated tests. |
| **Framework** | Latest stable **Next.js (App Router)** for frontend UI and backend API route handlers |
| **Database** | **MongoDB Atlas M0** (replica set — required for multi-document transactions) using **one single data access layer: native `mongodb` Node.js driver** *(do not mix Mongoose and the native driver)* |
| **Authentication** | **NextAuth v5 (Auth.js)** — Credentials Provider, JWT session strategy carrying `userId`, `companyId`, `role` |
| **Password Hashing** | `bcryptjs` |
| **Validation** | `zod` on all API inputs, params, and forms |
| **UI & Styling** | **shadcn/ui** (`tsx: false`, JSX output, Tailwind utilities for shadcn primitives), **SCSS** (`*.module.scss` + global tokens for layout/custom/brand styling), **React Icons** |
| **Animation** | **Framer Motion** *(recommended single library to save time)* or GSAP, respecting `prefers-reduced-motion` |
| **AI** | **OpenRouter** with a free model (streaming responses, token logging) |
| **Testing** | **Vitest** + `mongodb-memory-server` (`MongoMemoryReplSet` for real transaction & concurrency tests) |
| **CI/CD** | **GitHub Actions** (`lint`, `test`, `build` on every PR) |
| **Deployment** | **Vercel** (kept live ≥14 days after submission) |

> **Stack Note (Tailwind + SCSS):** `shadcn/ui` relies on Tailwind utility classes. Keep Tailwind minimal and strictly for `shadcn/ui` primitives while using SCSS modules for custom suite and brand styles so the two do not conflict. Justify extra packages (`mongodb`, `zod`, `bcryptjs`, `vitest`, `mongodb-memory-server`, etc.) in `README.md`.

---

## 4. Domain & Seed Data

| Entity | Seed Plan (Fake Data Only) |
| --- | --- |
| **Company 1 (Tenant A)** | **Apex Retail Supply** — 2 warehouses: *Mumbai Hub*, *Bengaluru Hub* |
| **Company 2 (Tenant B)** | **Meridian Goods Co.** — 2 warehouses: *Delhi Hub*, *Pune Hub* |
| **Test Logins (6 total)** | `Admin`, `Sales`, `Warehouse` for **both** companies (credentials in `README.md` & submission email) |
| **Products** | **200+ total** (e.g., 120 per company) with unique SKU per company, category, price, reorder level |
| **Customers** | Retail store customers across both companies (e.g., 30 per company) |
| **Orders** | **2,000+ total** (e.g., 1,050 per company) spread across all statuses and realistic dates |
| **Stock Balances & History** | One balance doc per `(companyId, productId, warehouseId)` plus baseline `stock_movements` records |
| **Public D2C Brand** | One invented premium D2C brand (choose final identity in Phase 6 — e.g., specialty coffee, architectural lighting, or minimalist cookware) |

### Seed Consistency Rule
- The seed script must be **idempotent** (safe to run twice without duplicating records — use deterministic keys / `bulkWrite` upserts).
- **Important stock invariant for seeded orders:** For every seeded `Approved` or `Packed` order, ensure the corresponding warehouse `stock_balances.reserved` is **≥** the sum of its active reserved order lines (so evaluators can immediately cancel or dispatch seeded orders without triggering a false shortage error). Keep `available >= 0` and `reserved >= 0` everywhere.

---

## 5. Database Architecture & Indexes

Use the **official native `mongodb` driver** exclusively across the entire codebase, with a globally cached `MongoClient` promise safe for Next.js dev HMR and Vercel serverless cold/warm starts.

### Collections (10)
1. `companies` — tenant metadata (`_id`, `name`, `slug`, `createdAt`)
2. `users` — tenant users (`_id`, `companyId`, `name`, `email`, `passwordHash`, `role`, `isActive`, `createdAt`)
3. `warehouses` — warehouses per tenant (`_id`, `companyId`, `name`, `code`, `city`, `isActive`)
4. `products` — catalog (`_id`, `companyId`, `sku`, `name`, `category`, `price`, `reorderLevel`, `isActive`, `createdAt`, `updatedAt`)
5. `stock_balances` — per-warehouse stock (`_id`, `companyId`, `productId`, `warehouseId`, `available`, `reserved`, `updatedAt`)
6. `stock_movements` — immutable ledger (`_id`, `companyId`, `productId`, `warehouseId`, `orderId`, `actorId`, `action`, `reason`, `availableDelta`, `reservedDelta`, `balanceAfterAvailable`, `balanceAfterReserved`, `createdAt`)
7. `customers` — retail store buyers (`_id`, `companyId`, `name`, `contactName`, `email`, `phone`, `city`, `address`, `isActive`)
8. `orders` — multi-item orders (`_id`, `companyId`, `orderNumber`, `customerId`, `status`, `items: [{ productId, warehouseId, sku, name, quantity, unitPrice }]`, `totalAmount`, `statusHistory: [{ status, actorId, note, at }]`, `notes`, `createdBy`, `createdAt`, `updatedAt`)
9. `idempotency_keys` — duplicate-request guard (`_id`, `companyId`, `key`, `action`, `orderId`, `requestHash`, `responseStatus`, `responseBody`, `createdAt`)
10. `ai_usage_logs` — OpenRouter telemetry (`_id`, `companyId`, `userId`, `role`, `model`, `promptSummary`, `toolsUsed`, `promptTokens`, `completionTokens`, `totalTokens`, `usageAvailable`, `status`, `latencyMs`, `errorCode`, `createdAt`)

### Key Indexes (Created by Index Init / Seed Script)
| Collection | Index | Purpose |
| --- | --- | --- |
| `users` | `{ email: 1 }` (unique) | Fast login lookup (lowercase normalized email) |
| `users` | `{ companyId: 1, role: 1 }` | Tenant user management |
| `warehouses` | `{ companyId: 1, code: 1 }` (unique) | Prevent duplicate warehouse codes per tenant |
| `products` | `{ companyId: 1, sku: 1 }` (unique) | Enforce unique SKU per company |
| `products` | `{ companyId: 1, category: 1, name: 1 }` | Tenant-scoped filtering & sorting |
| `products` | `{ companyId: 1, name: "text", sku: "text" }` *(or normalized lowercase `searchText` field + index)* | Fast catalog search |
| `stock_balances` | `{ companyId: 1, productId: 1, warehouseId: 1 }` (unique) | Atomic balance lookups & duplicate prevention |
| `stock_balances` | `{ companyId: 1, warehouseId: 1, available: 1 }` | Low-stock & warehouse filters |
| `stock_movements` | `{ companyId: 1, productId: 1, createdAt: -1 }` | Fast product stock history pagination |
| `stock_movements` | `{ companyId: 1, createdAt: -1 }` | Recent activity feed & global ledger |
| `customers` | `{ companyId: 1, name: 1 }` | Tenant customer dropdowns & search |
| `orders` | `{ companyId: 1, orderNumber: 1 }` (unique) | Human-readable unique order ID per tenant |
| `orders` | `{ companyId: 1, status: 1, createdAt: -1 }` | Fast status filters & pending order queries |
| `orders` | `{ companyId: 1, customerId: 1, createdAt: -1 }` | Customer order history |
| `orders` | `{ companyId: 1, totalAmount: -1, status: 1 }` | AI queries like "pending orders above 50,000" |
| `idempotency_keys` | `{ companyId: 1, key: 1 }` (unique) | Hard guarantee against duplicate executions |
| `ai_usage_logs` | `{ companyId: 1, createdAt: -1 }` | Token usage tracking & audit |

---

## 6. Architecture & Security Rules

### A. Multi-Tenancy (Zero Cross-Tenant Leaks)
- Every private API route and server loader calls centralized guards (`requireSession()`, `requireRole(allowedRoles)`).
- `companyId` is **always read from the authenticated server session** — never accepted from request body, URL params, or query strings.
- Every MongoDB read/write filter **must** include `companyId: session.companyId` (stored consistently as `ObjectId`).
- Any lookup by ID that belongs to another company returns `404 Not Found` (never leaking whether the ID exists in another tenant).
- Treat Next.js middleware only as a UX redirect — **enforce authentication and RBAC inside every server Route Handler / Server Action**.

### B. Server-Side RBAC Matrix

| Action | Admin | Sales | Warehouse |
| --- | :---: | :---: | :---: |
| View suite dashboard | ✅ | ✅ | ✅ |
| View inventory & stock history | ✅ | ✅ | ✅ |
| Create / edit products & warehouses | ✅ | ❌ | ❌ |
| Manual stock adjustment | ✅ | ❌ | ✅ |
| Create / edit / submit order (`Draft → Submitted`) | ✅ | ✅ | ❌ |
| Approve / reject order (`Submitted → Approved/Rejected`) | ✅ | ❌ | ❌ |
| Cancel order (`Approved/Packed → Cancelled`) | ✅ | ❌ | ❌ |
| Pack order (`Approved → Packed`) | ✅ | ❌ | ✅ |
| Dispatch order (`Packed → Dispatched`) | ✅ | ❌ | ✅ |
| Deliver order (`Dispatched → Delivered`) | ✅ | ❌ | ✅ |
| AI assistant chat | Full tenant scope | Orders & catalog scope | Inventory & fulfillment scope |
| View AI token usage summary | ✅ | ❌ | ❌ |

*(All unauthorized role calls return `403 Forbidden` with a consistent JSON error envelope.)*

### C. Safe AI Assistant Rules
- **Never** let OpenRouter generate raw MongoDB queries or choose `companyId`.
- Implement fixed, server-side, tenant- and role-scoped query functions (e.g., `getLowStockProducts`, `getPendingOrdersAbove`, `getTopProducts`, `getWarehouseStockSummary`, `getRecentStockMovements`).
- Enforce role restrictions inside those tool functions (e.g., Warehouse cannot access company-wide revenue metrics if restricted; Sales sees order/catalog data).
- Stream responses back to the UI; request usage metadata (`stream_options: { include_usage: true }` where supported) and gracefully set `usageAvailable: false` if a free model omits token counts.
- Handle missing API key, `429` rate limits, timeouts, and upstream errors cleanly without crashing or exposing secrets.
- Always log the attempt and token usage in `ai_usage_logs`.

### D. Reusable API Patterns
- Single error envelope: `{ error: { code, message, details? } }`.
- Central `withApiHandler` / error mapper converting Zod errors → `400`, auth errors → `401`/`403`, invalid ID/missing tenant doc → `404`, stock/status/idempotency conflicts → `409`, rate limit → `429`, unexpected errors → `500` (without leaking stack traces).

---

## 7. Stock Management Rules (Core Backend Invariants)

### Stock Accounting Model
```text
totalStock = available + reserved
```
Invariants that must **always** hold for every `(companyId, productId, warehouseId)` document:
- `available >= 0`
- `reserved >= 0`
- `totalStock >= 0`

### Order Lifecycle & Stock Transitions

| Transition | Allowed From | Role | Stock Effect (per line item) | Physical `totalStock` |
| --- | --- | --- | --- | --- |
| **Submit** | `Draft` | Admin, Sales | None | Unchanged |
| **Approve** | `Submitted` | Admin | `available -= qty`, `reserved += qty` | Unchanged |
| **Reject** | `Submitted` | Admin | None | Unchanged |
| **Pack** | `Approved` | Admin, Warehouse | None *(already reserved)* | Unchanged |
| **Dispatch** | `Packed` | Admin, Warehouse | `reserved -= qty` | **Decreases by `qty`** |
| **Deliver** | `Dispatched` | Admin, Warehouse | None *(already deducted)* | Unchanged |
| **Cancel** | `Approved` or `Packed` | Admin | `available += qty`, `reserved -= qty` | Unchanged |

*(Optional: Draft/Submitted cancellation if desired performs zero stock mutation and only transitions status.)*

### Conditional Atomic Updates (Inside a Single MongoDB Transaction)
**Approval (Reserve):**
```js
const res = await stockBalances.updateOne(
  {
    companyId,
    productId,
    warehouseId,
    available: { $gte: quantity },
  },
  {
    $inc: { available: -quantity, reserved: quantity },
    $set: { updatedAt: now },
  },
  { session }
);
if (res.modifiedCount !== 1) {
  throw new ConflictError("Insufficient available stock"); // triggers transaction abort → HTTP 409
}
```

**Dispatch (Deduct Reserved):**
```js
const res = await stockBalances.updateOne(
  {
    companyId,
    productId,
    warehouseId,
    reserved: { $gte: quantity },
  },
  {
    $inc: { reserved: -quantity },
    $set: { updatedAt: now },
  },
  { session }
);
if (res.modifiedCount !== 1) {
  throw new ConflictError("Insufficient reserved stock to dispatch");
}
```

**Cancellation Before Dispatch (Release Reserved):**
```js
const res = await stockBalances.updateOne(
  {
    companyId,
    productId,
    warehouseId,
    reserved: { $gte: quantity },
  },
  {
    $inc: { available: quantity, reserved: -quantity },
    $set: { updatedAt: now },
  },
  { session }
);
if (res.modifiedCount !== 1) {
  throw new ConflictError("Reserved stock mismatch during cancellation");
}
```

### Warehouse Allocation & Partial Shortage Strategy
- **Deterministic explicit warehouse allocation:** Every order line item binds to one explicit `warehouseId` selected when creating the order (the picker displays live `available` stock per warehouse). Multi-warehouse auto-splitting is intentionally out of scope for this 2-day sprint and will be documented in `README.md` as a design decision.
- **No duplicate `(productId, warehouseId)` lines:** Validate uniqueness (or merge quantities) before persisting an order.
- **All-or-nothing approval (no partial shortages):** If *any* line item in a multi-product order lacks sufficient `available` stock in its assigned warehouse, the entire transaction aborts with `409 Conflict`, identifying the exact short SKU, warehouse, requested qty, and available qty. Zero items are reserved and the order remains `Submitted`.
- **Canonical lock ordering:** Sort line items deterministically by `(productId, warehouseId)` before applying stock updates inside a transaction to minimize write conflicts and deadlocks across concurrent multi-item orders.

### Atomic Order Transitions, Idempotency & Bounded Retries
1. **Atomic order status guard:** Update the order with `{ _id: orderId, companyId, status: expectedStatus }` inside the same transaction. If `matchedCount !== 1`, abort and return `409 Conflict` (stale state / already transitioned).
2. **Idempotency keys (unique per company):**
   - Frontend generates a unique `Idempotency-Key` per user action and reuses it on network retry / double-click suppression.
   - Inside the transaction, check/insert `{ companyId, key, action, orderId, requestHash, responseStatus, responseBody, createdAt }` into `idempotency_keys`.
   - If the key already exists with the **same `requestHash`**, return the stored `responseStatus` and `responseBody` without re-executing stock changes.
   - If the key already exists with a **different `requestHash`**, return `409 Conflict` (key reuse mismatch).
   - If two concurrent requests race with the *same* key and one hits `E11000` / write conflict, re-read the committed record after abort/retry and return the original response (or `409` if still unresolved).
3. **Single atomic transaction per action:** Order status update + `statusHistory` push + all `stock_balances` updates + all `stock_movements` entries + `idempotency_keys` insert commit or roll back together.
4. **Bounded retries:** Wrap `session.withTransaction(...)` (or manual retry loop) with a strict max retry count (e.g., 3 attempts) **only** for `TransientTransactionError` / `WriteConflict`, ensuring zero side effects escape failed attempts.
5. **Immutable ledger:** Every stock change (including manual adjustments, which also guard `available >= abs(delta)` when decrementing) appends a `stock_movements` record inside the same transaction.

---

## 8. 2-Day Development Roadmap (48-Hour Sprint)

### DAY 1 — Foundation & Core Backend *(Goal: P0 Backend Complete + Tested)*

#### Phase 0: Project Setup *(P0/P1 · PR #1 · ~1.5 hrs)*
- [x] Create Next.js (latest stable, App Router) project with **JavaScript/JSX**
- [x] Configure **SCSS** support, **shadcn/ui** (`tsx: false`), and **React Icons**
- [x] Set up cached native `mongodb` driver connection (`src/lib/db.js`) + env validator
- [x] Create `.env.example` (never commit real secrets) and add `AGENTS.md` coding rules
- [ ] Initialize public **GitHub repo** + **GitHub Actions CI** workflow (`lint`, `test`, `build`) *(CI workflow created; GitHub repo pending user)*
- [ ] Connect **Vercel** project early (configure env vars so deploys work continuously) *(pending user)*
- [x] Establish clean folder structure (`src/app`, `src/components`, `src/lib`, `src/services`, `scripts`, `tests`)
- **Done when:** App boots locally, connects to MongoDB Atlas M0, lint/build succeed, Vercel preview is wired.

#### Phase 1: Authentication & Multi-Tenancy *(P0 · PR #1 · ~2.5 hrs)*
- [x] Configure **NextAuth v5** Credentials Provider with `bcryptjs` verification and JWT strategy
- [x] Include `userId`, `companyId`, and `role` in JWT & session callbacks
- [x] Build login and logout UI + authenticated route shell with placeholder app switcher
- [x] Implement centralized server helpers: `requireSession()`, `requireRole()`, tenant filter helper, Zod validation & API error wrapper
- [x] Write initial checks proving unauthenticated → `401`, wrong role → `403`, cross-company → `404` *(unit tests pass; live DB cross-company tests added in PR #2/#3)*
- **Done when:** PR #1 (`feat/foundation-auth`) passes CI and merges to `main`.

#### Phase 2: Database Models, Indexes & Seed Data *(P0/P1 · PR #2 · ~2 hrs)*
- [x] Define collection constants & shared Zod schemas for all 10 collections
- [x] Implement idempotent index setup helper (`scripts/init-indexes.js`) matching Section 5
- [x] Implement idempotent seed script (`scripts/seed.js`) creating:
  - 2 companies, 4 warehouses (2 per company), 6 test users (`Admin`, `Sales`, `Warehouse` × 2)
  - 200+ products, retail store customers, 2,000+ orders across all statuses
  - Consistent `stock_balances` (`reserved >= active reserved order lines`) + baseline `stock_movements`
- [x] Verify running seed script twice produces exact same counts (zero duplicates) *(verified on `MongoMemoryReplSet` and seeded live on Atlas M0 in 11.17s)*
- **Done when:** Atlas M0 contains 200+ products and 2,000+ orders; indexes verified. ✅

#### Phase 3: Inventory Application *(P0 · PR #2 · ~3 hrs)*
- [x] Products CRUD (`Admin`) with unique SKU per company & Zod validation
- [x] Warehouses listing/management (`Admin`)
- [x] Inventory API & UI showing **available** and **reserved** stock separately per warehouse
- [x] Manual stock adjustments (`Admin` / `Warehouse`) in a transaction with non-negative guard + `stock_movements` entry
- [x] Immutable **stock history** ledger view (actor, timestamp, reason, deltas)
- [x] Fast server-side search, filters (warehouse, category, low stock), and pagination
- **Done when:** Fast on seeded data; cross-tenant read/write blocked; PR #2 (`feat/database-inventory`) passes CI and merges.

#### Phase 4: Orders & Stock Engine *(P0 — MOST IMPORTANT · PR #3 · ~6 hrs)*
- [x] Retail store customers CRUD + search
- [x] Multi-product order creation (`Draft`) with explicit `warehouseId` per line & live available stock display
- [x] Order submission (`Draft → Submitted`) by Sales/Admin
- [x] Transactional stock engine (`src/services/stockEngine.js` & `src/services/orders.js`):
  - Approve (`Submitted → Approved`, reserves stock)
  - Reject (`Submitted → Rejected`, no stock change)
  - Pack (`Approved → Packed`, no stock change)
  - Dispatch (`Packed → Dispatched`, deducts reserved stock)
  - Deliver (`Dispatched → Delivered`, no stock change)
  - Cancel (`Approved/Packed → Cancelled`, releases reserved stock)
- [x] Idempotency key handling (backend replay + frontend button locking & unique key per action)
- [x] Orders list (search, status filter, pagination) + Order detail page with **visual timeline**
- [x] Comprehensive **Vitest + `MongoMemoryReplSet`** tests (full lifecycle, reject, cancel, negative-stock abort, rollback on mid-order failure, **concurrent double-approval race**, duplicate idempotency replay & mismatch, RBAC, tenant isolation)
- **Done when:** All P0 tests pass locally & in GitHub Actions; PR #3 (`feat/orders-stock-engine`) merges to `main`.
- **Day 1 Exit Gate:** ✅ **All Section D stock rules implemented and passing automated replica-set tests.**

---

### DAY 2 — Frontend, AI, Testing & Submission *(Goal: Polished, Live & Submitted)*

#### Phase 5: Suite Dashboard & Navigation *(P1 · PR #4 · ~2.5 hrs)*
- [x] Tenant-scoped MongoDB aggregation endpoints for:
  - Total order value (non-cancelled/rejected) & pending orders count/value
  - Low-stock alerts (`available <= reorderLevel`)
  - Top-selling products
  - Recent orders & stock movements feed
- [x] Clean, responsive suite home dashboard UI
- [x] Polished **app switcher** (Suite Home, Inventory, Orders, AI Assistant, Brand Page link) & mobile-friendly sidebar/header
- **Done when:** Dashboard numbers update immediately after approving/dispatching an order. ✅

#### Phase 6: Premium D2C Brand Website *(P1 · PR #4 · ~3.5 hrs)*
- [x] Finalize invented D2C brand identity, copy, color palette, typography, and high-res imagery *(KOVA — Architectural Coffee & Ritual Goods)*
- [x] Build public landing page route (`/brand`, plus clear entry from login/home or `/` routing cleanly)
- [x] Implement **≥1 strong scroll-driven animation** (Framer Motion `useScroll`/`useTransform` or GSAP ScrollTrigger) + refined micro-interactions
- [x] Optimize image sizing, mobile layout, and full `prefers-reduced-motion` support
- **Done when:** Smooth on desktop & mobile, respects reduced motion; PR #4 (`feat/dashboard-brand`) passes CI and merges. ✅

#### Phase 7: AI Assistant — OpenRouter *(P2, Required · PR #5 · ~3.5 hrs)*
- [x] Connect OpenRouter API (free model configurable via env var `OPENROUTER_MODEL`)
- [x] Implement fixed, tenant- and role-scoped server query functions (low-stock forecast, pending orders above threshold, top products, warehouse stock summary, recent movements)
- [x] Build streaming chat API route + in-suite chat UI with suggested starter prompts
- [x] Handle `429` rate limits, timeouts, missing API key, and upstream errors gracefully
- [x] Log token usage per request in `ai_usage_logs` (with simple Admin usage summary)
- **Done when:** Assistant answers accurately from live MongoDB data, streams smoothly, enforces tenant & role limits, and logs tokens. ✅ *(add `OPENROUTER_API_KEY` in `.env.local` & Vercel to test live streaming)*

#### Phase 8: Final Testing, Docs & Delivery *(P1 · PR #5 + Final Release · ~4.5 hrs buffer)*
- [x] Run `npm run lint`, `npm test`, and `npm run build` *(28/28 tests passed, 0 lint errors, 26 routes built)*
- [x] Complete `README.md` (setup, architecture diagram, DB schema diagram, design decisions, extra packages justification, known gaps, all 6 test logins)
- [x] Complete `AI_WORKFLOW.md` (tools used, planning/context/verification process, 2–3 best prompts/rules, ≥1 real AI mistake caught & fixed)
- [x] Verify `.env.example` matches all required env vars and zero secrets exist in Git history
- [x] Merge PR #5 (`feat/ai-assistant-docs`) and deploy final `main` to **Vercel** + run seed on production DB *(PR #5 & PR #6 merged; live at `https://opervia-5oej.vercel.app/`)*
- [x] Smoke test **live Vercel URL**: auth, all 3 roles, both companies, full order lifecycle with stock updates, concurrency/duplicate action sanity check, AI chat, brand page (desktop + mobile + reduced motion)
- [x] Record **10–15 min Google Drive video** (screen + voice, camera preferred; set to *"Anyone with the link"* and verify in incognito) *(uploaded: verify incognito access before sending)*
- [ ] Send submission email to `hr@epigrowwglobal.com` (CC: `arkalal@epigrowwglobal.com`) with subject `"Senior Full Stack Developer Assignment - Your Name"`
- **Done when:** Email sent, live URL stays running ≥14 days.

---

## 9. Testing Strategy

| Layer | Tool | What We Verify |
| --- | --- | --- |
| **Stock Engine & Transactions (P0)** | Vitest + `MongoMemoryReplSet` | Full lifecycle (`Draft → Delivered`), approve reserves, reject reserves nothing, dispatch deducts reserved, cancel (`Approved`/`Packed`) releases reserved, `totalStock = available + reserved` invariant |
| **Concurrency & Idempotency (P0)** | Vitest (`Promise.all`) | Two simultaneous approvals for last units → exactly **1 succeeds (`200`)** and **1 fails (`409`)**, stock never negative; duplicate `Idempotency-Key` returns original result without double reserve/deduct; reused key with different body returns `409`; mid-order shortage rolls back earlier items |
| **Auth, RBAC & Multi-Tenancy (P0)** | Vitest | Unauthenticated → `401`, wrong role → `403` (e.g., Sales cannot approve, Warehouse cannot approve/create orders), cross-company read/mutate → `404` |
| **Validation & API Helpers** | Vitest | Invalid ObjectId, negative/zero qty, duplicate line items, invalid status transitions |
| **Build & Static Checks** | GitHub Actions | `npm run lint`, `npm test`, `npm run build` on every PR |
| **Live Manual Smoke Test** | Browser on Vercel | End-to-end role-switching walkthrough, AI streaming + error fallback, brand page scroll & mobile & reduced motion |

> **CI Note:** Boot `MongoMemoryReplSet.create({ replSet: { count: 1 } })` once per test suite with a 30s setup timeout so GitHub Actions stays fast and deterministic.

---

## 10. GitHub Workflow (5 Meaningful PRs)

Work on feature branches and merge into `main` via PRs with incremental, meaningful commits (never one giant commit at the end).

| PR # | Branch Name | Covers |
| --- | --- | --- |
| **PR 1** | `feat/foundation-auth` | Phases 0 & 1: Next.js JSX/SCSS/shadcn setup, MongoDB client, NextAuth v5, RBAC/tenant guards, CI, Vercel wiring |
| **PR 2** | `feat/database-inventory` | Phases 2 & 3: Indexes, idempotent seed script (200+ products, 2,000+ orders), Inventory app, warehouses, stock ledger |
| **PR 3** | `feat/orders-stock-engine` | Phase 4: Customers, multi-product orders, timeline, transactional stock engine, idempotency, concurrency & RBAC tests |
| **PR 4** | `feat/dashboard-brand` | Phases 5 & 6: Live suite dashboard, polished app switcher, public D2C brand landing page with scroll motion |
| **PR 5** | `feat/ai-assistant-docs` | Phases 7 & 8: Streaming OpenRouter assistant, token logging, `README.md`, `AI_WORKFLOW.md`, final verification |

**Every PR must include:**
- Clear description of **what changed** (and any design decisions).
- Exact summary of **how it was tested** (automated test output + manual verification).
- Passing GitHub Actions checks (`lint`, `test`, `build`).

---

## 11. Fallback Plan (If Time Runs Short)

If Day 2 slips, cut scope **from the bottom up** and document anything incomplete honestly in `README.md` (never pretend an unfinished feature works):

1. Working authentication, RBAC, and tenant isolation *(never cut)*
2. Working inventory and warehouse management *(never cut)*
3. Complete order lifecycle and correct transactional stock operations + tests *(never cut)*
4. Essential suite dashboard (keep simple KPI cards & lists if charts take too long)
5. Premium D2C brand page (keep clean hero + 1 strong scroll section + mobile layout)
6. AI assistant (keep 3–4 rock-solid real DB query tools + clean streaming + error/rate-limit handling)
7. Documentation, deployment, and demo video — **reserve the final 3–4 hours minimum for these; never leave Vercel deployment or the video to the last minutes.**

---

## 12. Execution Strategy for Antigravity

When implementing this project, follow this loop strictly:
1. **Inspect first:** Check existing files, `package.json`, and installed dependencies before editing.
2. **Read context:** Review `PLAN.md` and `AGENTS.md` before starting each phase.
3. **One phase at a time:** Implement only the active phase/PR; do not refactor unrelated working modules.
4. **Verify every step:** Run relevant automated tests after each phase and run `npm run build` regularly. Fix errors before advancing.
5. **Prove invariants:** Explicitly verify tenant isolation, server-side RBAC, and stock invariants after backend changes — never assume generated code works.
6. **Track truthfully:** Update `PLAN.md` checkboxes *only* after features are actually implemented and verified. Never mark an unimplemented feature as done.

---

## 13. Final Submission Checklist

- [ ] **Live Vercel link** tested end-to-end (kept running ≥14 days post-submission)
- [ ] **All 6 test logins** (`Admin`, `Sales`, `Warehouse` × 2 companies) verified on live link
- [ ] **Public GitHub repo** with ≥5 meaningful PRs merged to `main` and green GitHub Actions CI
- [ ] **`README.md`** complete (setup steps, architecture diagram, DB design, key decisions, package justifications, known gaps)
- [ ] **`AI_WORKFLOW.md`** complete (tools used, planning/context/verification flow, 2–3 best prompts/rules, ≥1 AI mistake caught & fixed)
- [ ] **`.env.example`** complete; zero secrets committed
- [ ] **10–15 min Google Drive video** (screen + voice, camera preferred; *"Anyone with the link"* verified in incognito):
  - Product walkthrough (order `Draft → Delivered` switching roles + stock changing + AI + brand page)
  - Code walkthrough (folder structure, DB/indexes, auth/RBAC/tenancy, concurrency & transaction code)
  - Process (planning, branches/PRs, CI, AI workflow & verification)
  - Retrospective (1-week improvements + what breaks first at 100× data)
- [ ] **Submission email** sent to `hr@epigrowwglobal.com` (CC: `arkalal@epigrowwglobal.com`) with subject `"Senior Full Stack Developer Assignment - Your Name"`, live link + test logins, GitHub URL, Drive video URL, and rough total hours spent.
