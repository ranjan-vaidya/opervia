# Opervia — Agent & Contributor Rules

Read `PLAN.md` before implementing any phase. Keep changes scoped to the active phase/PR.

## Core Conventions
- **Language:** JavaScript (JSX), **not** TypeScript. Do not introduce `.ts`/`.tsx` files.
- **Framework:** Next.js App Router (`src/app/`), path alias `@/*` → `./src/*`.
- **Styling:** `shadcn/ui` (`tsx: false`, Tailwind utilities for primitives) + **SCSS modules** (`*.module.scss`) for suite layouts, tokens, and D2C brand styles. Icons from `react-icons`.
- **Database:** Use the **native `mongodb` Node.js driver** exclusively via `src/lib/db.js`. Do **not** install or use Mongoose.
- **Validation:** Validate all incoming API payloads, query params, and IDs with **Zod** (`src/lib/validation.js`).
- **Serialization:** Store MongoDB IDs as `ObjectId` in the DB; serialize IDs to strings and dates to ISO strings before returning JSON.

## Non-Negotiable Security & Backend Rules
1. **Multi-tenancy:** Always obtain `companyId` from the authenticated server session (`requireSession()`). Never accept `companyId` from request body, URL params, or query strings. Scope every MongoDB filter with `companyId`. Return `404` when an ID belongs to another tenant.
2. **Server-side RBAC:** Every protected Route Handler and Server Action must call `requireSession()` or `requireRole([...])`. UI hiding is never a security boundary.
3. **Edge-safe Auth Split:** Keep `src/auth.config.js` Edge-compatible (no `mongodb`, no `bcryptjs`). Keep the full Credentials provider in `src/auth.js` (Node.js runtime).
4. **Stock Engine (Section D):**
   - `totalStock = available + reserved`; never allow negative `available` or `reserved`.
   - Use MongoDB transactions with conditional atomic updates (`available: { $gte: qty }` on reserve, `reserved: { $gte: qty }` on dispatch/cancel).
   - Guard order status transitions atomically (`{ _id, companyId, status: expectedStatus }`).
   - Enforce per-company `Idempotency-Key` with `requestHash`, returning the cached response on retries and `409` on key/payload mismatch.
   - Sort line items canonically by `(productId, warehouseId)` before stock updates.
   - Record every stock change in `stock_movements` inside the same transaction.
   - Bound transaction retries to transient errors (`TransientTransactionError` / `WriteConflict`).
5. **AI Assistant:** Never let OpenRouter generate raw MongoDB queries or choose `companyId`. Use fixed, tenant- and role-scoped server query functions. Handle missing keys, `429`, timeouts, and omitted streaming `usage` metadata gracefully.

## Workflow & Verification
- Work on feature branches matching `PLAN.md` PRs (5 meaningful PRs into `main`).
- Never commit `.env*` secrets or `Epigroww_Senior_Full_Stack_Developer_Assignment.pdf`.
- Keep PRs clean: incremental commits, clear PR description (what changed + how tested), green CI (`lint`, `test`, `build`).
- Run relevant tests and `npm run build` before finishing a phase. Only check off `PLAN.md` boxes once verified.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
