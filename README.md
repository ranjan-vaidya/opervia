# Opervia — Multi-Tenant B2B Retail Operations Suite

Opervia is a multi-tenant B2B retail operations suite paired with a public D2C brand landing page, built for the Epigroww Senior Full Stack Developer Round 2 Assignment.

> **Status:** In active 2-day sprint development. See [PLAN.md](./PLAN.md) for the full roadmap and [AGENTS.md](./AGENTS.md) for architecture rules.

## Stack
- **Language:** JavaScript (JSX)
- **Framework:** Next.js App Router
- **Database:** MongoDB Atlas M0 (native `mongodb` driver, replica set transactions)
- **Auth:** NextAuth v5 (Credentials + JWT, Edge-safe split)
- **Validation & Security:** Zod, `bcryptjs`, server-side RBAC, session-derived multi-tenancy
- **UI:** `shadcn/ui` (`tsx: false`), SCSS modules, `react-icons`
- **Testing & CI:** Vitest, `mongodb-memory-server` (`MongoMemoryReplSet`), GitHub Actions

## Local Setup
```bash
cp .env.example .env.local
# Fill in MONGODB_URI, AUTH_SECRET, and OPENROUTER_API_KEY
npm install
npm run dev
```

## Scripts
- `npm run dev` — Start local development server
- `npm run lint` — Run ESLint
- `npm test` — Run automated Vitest suite
- `npm run build` — Production build
