# AI Workflow — How Opervia Was Built

I used AI coding tools to move quickly within a compressed **2-day sprint** while retaining full ownership of architecture, invariants, security boundaries, and verification.

---

## 1. Tools Used & Scope

| Tool | Used For |
| --- | --- |
| **Antigravity (Gemini)** | Architecture blueprint (`PLAN.md`), scaffolding Next.js JSX/SCSS, implementing MongoDB indexes/seed/services/APIs/UI, writing `MongoMemoryReplSet` tests, debugging build/lint/test issues, and drafting docs |
| **GitHub Actions** | Automated verification (`lint`, `test`, `build`) on every PR into `main` |
| **MongoDB Atlas M0** | Live replica-set database for seeding verification and runtime testing |

---

## 2. How I Planned, Gave Context & Verified Output

1. **Blueprint first (`PLAN.md`):** Before writing code, I locked down the tech stack (JavaScript/JSX, native `mongodb` driver, NextAuth v5 Edge-safe split, 10 collections + 17 indexes), strict P0–P3 priorities, the Section D stock accounting model, and a **5-PR branch plan**.
2. **Persistent rules file (`AGENTS.md`):** Every implementation step followed strict written invariants: never trust client `companyId`, always call `requireSession()`/`requireRole()`, never mix Mongoose with native `mongodb`, sort order line items canonically by `(productId, warehouseId)`, and never let OpenRouter write raw DB queries.
3. **Incremental PRs, never one giant dump:** Work was split into 5 focused feature branches merged via GitHub PRs (`feat/foundation-auth`, `feat/database-inventory`, `feat/orders-stock-engine`, `feat/dashboard-brand`, `feat/ai-assistant-docs`).
4. **Verification after every phase (never trusting generated code blindly):**
   - `npm run lint` (ESLint 9 + React 19 rules)
   - `npm test` (Vitest + real `MongoMemoryReplSet` testing concurrency races, mid-order rollbacks, idempotency replay/mismatch, RBAC `403`, and cross-tenant `404`)
   - `next build --webpack` (full production compilation)
   - Live MongoDB Atlas M0 seed check (`240` products, `2,100` orders, idempotent rerun)

---

## 3. Most Helpful Prompts & Rules Files

1. **`AGENTS.md` (persistent architectural contract):** Defining the non-negotiable security & stock engine rules (Edge-safe auth split, `available >= qty` / `reserved >= qty`, `requestHash` idempotency, canonical lock sorting, no LLM-generated queries) prevented drift across all 5 PRs.
2. **2-Day Sprint Re-planning Prompt:** Tightening `PLAN.md` from 5 days to 2 calendar days with explicit P0/P1/P2/P3 priorities, deterministic explicit warehouse allocation, and the `reserved >= active Approved+Packed orders` seed invariant prevented overengineering and last-minute bugs.
3. **Phase-scoped implementation loop:** Implementing one PR at a time, running lint + replica-set tests + production build before committing, and updating `PLAN.md` checkboxes *only* once verified kept every mergeable branch green.

---

## 4. Real Mistakes Caught & Fixed

1. **Node `20.14.0` vs. latest npm package versions:**
   - *What happened:* `create-next-app@latest` and unpinned `npm install` pulled `mongodb@8.0.0`, `eslint@10.17.0`, and `vitest@5.1.2` (requiring Node `22+`), causing `vitest` startup to crash with a missing `@rolldown/binding-wasm32-wasi` binding.
   - *How I caught & fixed it:* Read the `EBADENGINE` warnings and startup stack trace, pinned `mongodb@^6.15.0`, `eslint@^9.25.0`, and `vitest@^3.2.4`.
2. **`npm install framer-motion` silently bumped `vitest` back to `5.1.2`:**
   - *What happened:* During PR #4, installing `framer-motion` re-resolved `vitest` to `5.x` because `package.json` had reverted during an earlier branch reset.
   - *How I caught & fixed it:* Audited the npm install log, inspected `package.json`, and immediately re-pinned `vitest@^3.2.4` before running tests.
3. **React 19 ESLint `react-hooks/set-state-in-effect` errors:**
   - *What happened:* Calling async loaders directly inside `useEffect` in Inventory and Stock History triggered cascading-render lint errors.
   - *How I caught & fixed it:* Deferred invocations cleanly with `AbortController` cleanup so stale fetches cannot race or trigger synchronous setState lint violations.
4. **Vitest + `next-auth` v5 extensionless `next/server` import:**
   - *What happened:* Importing backend services that indirectly imported `@/auth` caused Vitest to fail collecting suites (`Cannot find module '.../next/server'`).
   - *How I caught & fixed it:* Added a shared `tests/setup.js` mocking `@/auth` globally for backend service tests while keeping full runtime auth intact in Next.js.
5. **Global Git author mismatch on initial pushes:**
   - *What happened:* The machine's global Git config used another email address, so initial commits attributed to the wrong GitHub account.
   - *How I caught & fixed it:* Configured repo-local `user.name` / `user.email`, rewrote all commits across all branches via `git commit-tree` + `git update-ref`, verified a single unique author across all branches, and force-pushed with `--force-with-lease`.
6. **Deprecated free OpenRouter model & slow reasoning trace latency:**
   - *What happened:* `meta-llama/llama-3.3-70b-instruct:free` returned `404` live, and switching to `nvidia/nemotron-3.5-lightning:free` initially took ~20.4s because it emitted hidden reasoning tokens before visible text.
   - *How I caught & fixed it:* Benchmarked active `:free` streaming models directly; set `reasoning: { enabled: false }` for Nemotron models (cutting response time from **20.4s → ~1.8–4.6s** while keeping real `usage` token counts) and added a concise local greeting router so `"hi"` no longer dumped raw DB tables.
7. **New Order picker `limit: 100` cap & narrow mobile grid overflow:**
   - *What happened:* `/orders/new` stopped at `APX-0100` (hiding `#101–#120` and newly created SKUs), `/suite` overflowed at `270px` due to CSS Grid `min-width: auto` on cards, and the KOVA mobile footer input collapsed under `flex-direction: column`.
   - *How I caught & fixed it:* Raised the Server Component product query limit to `500` with `force-dynamic`, added `min-w-0 max-w-full` on `Card` and `minmax(0, 1fr)` on suite grids, and locked KOVA’s mobile input/button to `48px` height (`flex: none; width: 100%`).
8. **Production latency tuning (Vercel ↔ Atlas region mismatch):**
   - *What happened:* Live Vercel pages felt slower than local because Vercel defaulted functions to `iad1` (US East) while MongoDB Atlas M0 ran in Asia Pacific.
   - *How I caught & fixed it:* Switched Vercel’s Function Region to **`bom1` (Mumbai)** and redeployed to cut cross-ocean roundtrips.
