# Opervia — Multi-Tenant B2B Retail Operations Suite & KOVA D2C Brand Page

Opervia is a multi-tenant B2B retail operations suite (inspired by the Zoho ecosystem) built with Next.js App Router, native MongoDB transactions, NextAuth v5, SCSS + `shadcn/ui`, Framer Motion, and OpenRouter. It connects **Inventory** and **Orders** with atomic, race-safe stock management, strict server-side RBAC, company isolation, an AI operations assistant, persistent light/dark mode, and one public D2C brand showcase (**KOVA Studio** at `/brand`).

## Live Links
- **Live App (Vercel):** https://opervia-5oej.vercel.app/
- **Public D2C Brand Page (KOVA):** https://opervia-5oej.vercel.app/brand
- **GitHub Repository:** https://github.com/ranjan-vaidya/opervia
- **Video Demo (Google Drive):** https://drive.google.com/file/d/1cdFPP9snDkPXeoHjA9YCprJdC5YgzcaT/view?usp=sharing

---

## Test Logins (2 Companies × 3 Roles)

**Password for all 6 demo accounts:** `Opervia@2027`

| Company | Admin | Sales | Warehouse |
| --- | --- | --- | --- |
| **Apex Retail Supply** (`MUM-01`, `BLR-01`) | `admin@apexretail.demo` | `sales@apexretail.demo` | `warehouse@apexretail.demo` |
| **Meridian Goods Co.** (`DEL-01`, `PUN-01`) | `admin@meridiangoods.demo` | `sales@meridiangoods.demo` | `warehouse@meridiangoods.demo` |

Seed volume: **2 companies · 4 warehouses · 6 users · 240 products · 60 retail customers · 2,100 orders**.

---

## Quick Local Setup

```bash
git clone https://github.com/ranjan-vaidya/opervia.git
cd opervia
npm install
cp .env.example .env.local
```

Fill `.env.local`:
- `MONGODB_URI` — MongoDB Atlas M0 connection string (**replica set required** for multi-document transactions)
- `MONGODB_DB_NAME` — defaults to `opervia`
- `AUTH_SECRET` — random string (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)
- `AUTH_TRUST_HOST=true`
- `NEXTAUTH_URL=http://localhost:3000`
- `OPENROUTER_API_KEY` — free key from https://openrouter.ai/keys
- `OPENROUTER_MODEL` — e.g. `nvidia/nemotron-3.5-lightning:free` (fallback: `liquid/lfm-3-1.7b:free`)

Initialize indexes and seed data (idempotent — safe to run repeatedly):
```bash
npm run seed
npm run dev
```

Run checks:
```bash
npm run lint
npm test
npm run build
```

---

## Architecture Overview

```mermaid
flowchart LR
  Browser["Browser (React 19 / JSX + SCSS + shadcn/ui)"] --> Proxy["src/proxy.js (Edge-safe NextAuth redirect)"]
  Browser --> Pages["Next.js App Router Pages"]
  Browser --> API["Route Handlers (/api/*)"]
  API --> Authz["requireSession() / requireRole()"]
  Authz --> Services["Domain Services (src/services/*)"]
  Services --> Txn["runInTransaction() (bounded retries)"]
  Txn --> Mongo["MongoDB Atlas M0 (Replica Set)"]
  API --> AI["OpenRouter Streaming Proxy"]
  AI --> AITools["Fixed Tenant & Role-Scoped Query Tools"]
  AITools --> Mongo
```

### Folder Structure
```text
src/
  auth.config.js          # Edge-safe NextAuth config (no mongodb/bcryptjs)
  auth.js                 # Node.js Credentials provider + JWT callbacks
  proxy.js                # Next.js 16 UX redirect guard
  app/
    (auth)/login/         # Split-screen login UI
    (suite)/              # Protected suite layout + app switcher
      suite/              # Live MongoDB aggregation dashboard
      inventory/          # Catalog, [id] detail, /movements ledger
      orders/             # List, /new builder, [id] timeline & actions
      assistant/          # Streaming OpenRouter AI chat + Admin token logs
    brand/                # Public KOVA Studio D2C landing page (Framer Motion)
    api/                  # REST Route Handlers (withApiHandler + Zod)
  components/             # shadcn/ui (tsx: false), SuiteShell, AuthProvider
  lib/                    # db, indexes, seed-data, transactions, authz, errors, validation
  services/               # inventory, customers, orders, stockEngine, dashboard, ai-tools
scripts/                  # init-indexes.js, seed.js
tests/                    # Vitest + MongoMemoryReplSet suites
```

---

## Database Design (10 Collections)

```mermaid
erDiagram
  COMPANIES ||--o{ USERS : employs
  COMPANIES ||--o{ WAREHOUSES : owns
  COMPANIES ||--o{ PRODUCTS : catalogs
  COMPANIES ||--o{ CUSTOMERS : serves
  COMPANIES ||--o{ ORDERS : receives
  PRODUCTS ||--o{ STOCK_BALANCES : tracked_in
  WAREHOUSES ||--o{ STOCK_BALANCES : stores
  PRODUCTS ||--o{ STOCK_MOVEMENTS : audits
  WAREHOUSES ||--o{ STOCK_MOVEMENTS : records
  ORDERS ||--o{ STOCK_MOVEMENTS : triggers
  CUSTOMERS ||--o{ ORDERS : places
  COMPANIES ||--o{ IDEMPOTENCY_KEYS : scopes
  COMPANIES ||--o{ AI_USAGE_LOGS : logs
```

### Key Indexes
- `companies`: unique `{ slug: 1 }`
- `users`: unique `{ email: 1 }`, `{ companyId: 1, role: 1 }`
- `warehouses`: unique `{ companyId: 1, code: 1 }`
- `products`: unique `{ companyId: 1, sku: 1 }`, `{ companyId: 1, category: 1, name: 1 }`, `{ companyId: 1, searchText: 1 }`
- `stock_balances`: unique `{ companyId: 1, productId: 1, warehouseId: 1 }`, `{ companyId: 1, warehouseId: 1, available: 1 }`
- `stock_movements`: `{ companyId: 1, productId: 1, createdAt: -1 }`, `{ companyId: 1, createdAt: -1 }`
- `customers`: `{ companyId: 1, name: 1 }`, `{ companyId: 1, email: 1 }`
- `orders`: unique `{ companyId: 1, orderNumber: 1 }`, `{ companyId: 1, status: 1, createdAt: -1 }`, `{ companyId: 1, customerId: 1, createdAt: -1 }`, `{ companyId: 1, totalAmount: -1, status: 1 }`
- `idempotency_keys`: unique `{ companyId: 1, key: 1 }`
- `ai_usage_logs`: `{ companyId: 1, createdAt: -1 }`

---

## Key Design Decisions

1. **Native `mongodb` driver exclusively** — Avoids dual schema drift with Zod, gives exact `findOneAndUpdate` / `modifiedCount` semantics inside transactions, and seeds 2,100+ orders in ~11 seconds via `bulkWrite`.
2. **JavaScript (JSX) + Zod + `MongoMemoryReplSet` tests** — Explicitly permitted by the assignment and maximizes fluency for live code walkthroughs, while Zod provides strict runtime validation and replica-set tests prove backend invariants.
3. **Edge-safe NextAuth v5 split** — `src/auth.config.js` stays Edge-safe for `src/proxy.js` redirects; `src/auth.js` handles `mongodb` + `bcryptjs` in the Node.js runtime. Every Route Handler and Server Component still calls `requireSession()` / `requireRole()` independently.
4. **Stock Engine invariants (`totalStock = available + reserved`):**
   - **Approve:** `available >= qty` → `available -= qty, reserved += qty`
   - **Reject:** no stock change
   - **Pack:** no stock change (already reserved)
   - **Dispatch:** `reserved >= qty` → `reserved -= qty` (physical stock drops)
   - **Cancel (`Approved`/`Packed`):** `reserved >= qty` → `available += qty, reserved -= qty`
   - **Deterministic explicit warehouse allocation:** each order line binds to one `warehouseId` (multi-warehouse auto-splitting is intentionally out of scope).
   - **All-or-nothing rollback + canonical lock sorting:** line items are sorted by `(productId, warehouseId)` inside a single transaction; any shortage aborts with `409 Conflict` listing the exact SKU/warehouse/available/requested.
   - **Idempotency replay:** `idempotency_keys` stores `{ companyId, key, requestHash, responseStatus, responseBody }` inside the same transaction. Retries return the cached result (`X-Idempotency-Replayed: true`); key reuse with a different payload returns `409`; concurrent `E11000` races recover by reading the committed record outside the aborted transaction.
   - **Bounded retries:** `runInTransaction` retries at most 3 times strictly on `TransientTransactionError` / `WriteConflict`.
5. **Safe AI Assistant (OpenRouter)** — Fixed, tenant- and role-scoped server query functions execute against MongoDB first; OpenRouter only narrates the JSON snapshot via streaming. `Warehouse` users are blocked server-side from financial order-value/revenue queries. Missing API keys, `429` rate limits, timeouts, and omitted free-model `usage` metadata are handled and logged cleanly in `ai_usage_logs`.
6. **Public D2C Brand Page (`/brand` — KOVA Studio)** — Features 5 cohesive low-key studio photographs (`public/brand/`), obsidian & warm titanium palette, `Cormorant Garamond` + `Inter`, spring-damped 3-act Scroll Camera (Form → Exploded Anatomy → Sunset Pour), Manifesto, Precision Anatomy, Bento Editions (`layoutId` tab pill glide + liquid heart), Atelier Pillars, button-to-progress dispatch signup, mobile layout, and `<MotionConfig reducedMotion="user">`.
7. **Suite UX Polish (PR #6)** — Custom geometric Opervia logo & matching SVG favicon (`src/app/icon.svg`), persistent zero-flash Light/Dark theme switcher (`ThemeProvider`, scoped so `/brand` keeps its curated palette), Zoho-style contextual sidebar + upgraded `Apps` switcher (active state, outside-click & `Escape` close), connected 6-step order timeline, semantic dashboard pipeline bars, and concise instant AI greeting routing.
8. **Seed Consistency Invariant** — `scripts/seed.js` computes exact active `Approved`/`Packed` reserved quantities and seeds `stock_balances.reserved >= requiredReserved`, so seeded orders can be cancelled or dispatched immediately.

---

## Extra Packages & Justification

| Package | Why |
| --- | --- |
| `mongodb` (`^6.15.0`) | Official MongoDB driver for transactions, conditional atomic updates, and `bulkWrite` seeding |
| `next-auth` (`v5 beta`) | Required Auth.js v5 Credentials + JWT sessions |
| `bcryptjs` | Password hashing without native C++ build requirements on Windows/Vercel |
| `zod` | Runtime validation for all API payloads, query params, ObjectIds, and headers |
| `sass` | Required SCSS modules (`*.module.scss`) support |
| `clsx`, `tailwind-merge`, `class-variance-authority` | Standard `shadcn/ui` class composition helpers |
| `react-icons` | Required icon library |
| `framer-motion` | Scroll-driven storytelling and micro-interactions on `/brand` |
| `dotenv` | Loads `.env.local` in standalone CLI scripts (`seed.js`, `init-indexes.js`) |
| `vitest`, `mongodb-memory-server` | Automated tests against a real single-node MongoDB replica set |

---

## Known Gaps & What Breaks First at 100× Scale

- **AI query routing is deterministic keyword matching** rather than LLM tool-calling — covers core supply-chain questions reliably and safely on free models, but phrased edge cases outside known patterns fall back to general low-stock + overview context.
- **Regex search on `products.searchText` and `orders`** works fast at 240 / 2,100 documents; at **100× scale** (24k+ products, 210k+ orders), unanchored regexes become collection/index scans and should move to MongoDB Atlas Search.
- **Offset pagination (`$skip`) & unbounded dashboard aggregations** (`$unwind "$items"` across all non-cancelled orders) would degrade at 210k+ orders; next step would be cursor pagination + pre-aggregated daily/SKU summary collections updated asynchronously.
- **Multi-warehouse auto-splitting** and **editing existing Draft orders** are not yet implemented (orders can be created, submitted, approved, rejected, packed, dispatched, delivered, and cancelled).
- **Single-SKU write contention** under extreme burst traffic (hundreds of simultaneous approvals on the exact same SKU) would trigger retry limits on `WriteConflict`; sharded inventory buckets or queued approval workers would solve it at hyper-scale.
- **Optional P3 extras** (React Native warehouse app, Shopify/WooCommerce sync) were intentionally skipped to prioritize core correctness and polish.
- **Note on AI-generated imagery:** The 5 studio product images in `public/brand/` were generated specifically for the fictional KOVA showcase using Nano Banana.

---

## Credits
Built from scratch for the Epigroww Senior Full Stack Developer Round 2 Assignment. UI primitives follow `shadcn/ui` conventions (`tsx: false`). Fictional company names (*Apex Retail Supply*, *Meridian Goods Co.*) and D2C brand (*KOVA Studio*) were invented for this project.
