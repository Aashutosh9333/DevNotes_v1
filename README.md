# DEVNOTES

**Ideas. Knowledge. Engineering.**

Single-author knowledge publishing platform / CMS for programming, software
engineering, engineering projects and practical learning.

- **Main technical reference:** `docs/DEVNOTES-Blueprint-v1.0.docx`
- **API contract:** `docs/API-CONTRACT.md`
- **Checked summary, screen→route map, gaps:** `docs/DEVNOTES-REFERENCE.md`
- **Design tokens:** `docs/design-system.md`

## Architecture (confirmed)

| Layer    | Technology                                            |
| -------- | ----------------------------------------------------- |
| Frontend | Next.js + React + TypeScript + Tailwind CSS           |
| Backend  | Node.js + Express.js + TypeScript                     |
| Database | PostgreSQL + Prisma ORM                               |
| Editor   | Tiptap, content stored as JSONB                       |
| Auth     | Express server-side sessions stored in PostgreSQL     |
| Media    | Cloudinary when configured, local disk in development |

**No Supabase** — no Supabase database, Auth or Storage. Modular monolith:
two deployable apps in one monorepo, all API routes under `/api/v1`.

## Status — full MVP built (Phases 1–12)

All 12 core screens are real and wired to the API:

- **Public:** Home, Explore (search/filters/sort/pagination), Article Reader
  (`/articles/[slug]`, TOC, code blocks, callouts, related articles, SEO
  metadata + JSON-LD), About, Projects Showcase
- **Admin Studio (login-protected):** Dashboard (real analytics), Writing
  Studio (Tiptap editor, autosave with version-conflict handling, preview,
  draft/publish/schedule), My Articles, Media Library, SEO Manager,
  Category & Tag Manager, Profile & Settings
- **Backend:** full Prisma schema + migrations, session auth with CSRF
  protection, posts/publishing workflow with revisions and slug redirects,
  taxonomy, media uploads (Sharp → WebP), projects, settings, SEO audit,
  first-party page-view analytics, newsletter capture, scheduled-publishing
  worker, activity logging
- **Tests:** Vitest + Supertest backend suite (`pnpm test`)
- **SEO:** `sitemap.xml` + `robots.txt` generated from published content

Not yet done: actual deployment, custom domain, Cloudinary account and
Google Search Console verification. The internal design-system showcase
is admin-gated at `/admin/design-system` (public `/design-system` 404s).

**v2 (20 Dec 2026)** — expanded audit fixes (Batches A–F): editor save
fixes, backend security/integrity hardening, real article 404s,
Cmd/Ctrl+K search, no draft row until first save, performance and
accessibility fixes, new post indexes. See `docs/CHANGELOG.md`.
Updating from v1: replace code keeping your `.env` files,
`pnpm install`, `pnpm run db:migrate`, restart. No re-seed needed.

**v3 (23 Dec 2026)** — pnpm workspaces migration + Writing Studio upgrade
(slash/bubble menus, zen mode, advanced code blocks with highlighting,
output/callout/details/task blocks, drag-drop/paste image upload, safe
embeds, local crash-recovery, backend content allowlist validation).
Updating from v2.2: unzip over your folder keeping `.env` files, delete
`node_modules` (root/frontend/backend) and `package-lock.json`, run
`corepack enable`, `pnpm install`, restart with `pnpm run dev`.
No database migration or re-seed needed; articles/settings untouched.

## Repository structure

```text
DEVNOTES/
├── frontend/          # Next.js application
│   └── src/
│       ├── app/       # Public (public)/, admin/, sitemap.ts, robots.ts
│       ├── components/  # ui/ design system, layout/ shells
│       ├── features/  # Editor, article renderer, admin/public features
│       ├── services/  # Typed API client (credentials + CSRF)
│       ├── hooks/
│       └── types/
├── backend/           # Express API
│   ├── prisma/        # Schema, migrations, seed.ts
│   ├── src/
│   │   ├── config/    # Environment validation
│   │   ├── routes/    # auth, public, admin modules
│   │   ├── middleware/  # auth, CSRF, errors
│   │   ├── jobs/      # Scheduled publishing worker
│   │   └── lib/       # Prisma client, logger, storage, mappers
│   └── tests/         # Vitest + Supertest
├── docs/              # Blueprint, API contract, reference, design system
├── docker-compose.yml # Local PostgreSQL
└── package.json       # pnpm workspaces + root scripts
```

## Local setup

Prerequisites: Node.js LTS (20+), Docker Desktop (or a local PostgreSQL 16).
Package manager is **pnpm 10.34.10** (pinned in `packageManager`). Enable it once:

```powershell
corepack enable
corepack prepare pnpm@10.34.10 --activate
pnpm -v   # 10.34.10
```

Note: pnpm uses symlinked `node_modules`; if the project lives inside OneDrive and sync/locking problems appear, move it outside OneDrive (e.g. `C:\dev\DEVNOTES`).

```powershell
# 1. Environment files
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

Then edit:

- Root `.env` + `backend\.env`: set the **same** database password in both.
- `backend\.env`: set `SESSION_SECRET` to a long random value (32+ chars),
  and `ADMIN_EMAIL` / `ADMIN_PASSWORD` to your admin login. If the password
  contains `#`, wrap it in double quotes: `ADMIN_PASSWORD="my#password"`.
  These are read only by the seed script — never hardcode them in code.

```powershell
# 2. Start PostgreSQL
docker compose up -d

# 3. Install all dependencies (frontend + backend, one command)
pnpm install

# 4. Generate Prisma client, apply migrations, seed admin + starter content
pnpm run db:generate
pnpm run db:migrate
pnpm run db:seed

# 5. Run frontend (:3000) and backend (:5000) together
pnpm run dev
```

Then open:

- Website: http://localhost:3000
- Admin login: http://localhost:3000/admin/login (your `ADMIN_EMAIL` /
  `ADMIN_PASSWORD`)
- API health: http://localhost:5000/api/v1/health

The seed creates the admin user, profile, 4 categories, starter tags, site
settings, 3 project entries (FarmWork, MS MART, Dairy Smart Register) and
2 sample articles **as drafts** — review them in My Articles and publish
when ready. The seed is idempotent; running it again never overwrites edits.

No Docker? Create a local PostgreSQL database named `devnotes`, set
`DATABASE_URL` in `backend\.env` to match, and skip step 2.

## Scripts (run from repo root)

| Command                                | What it does                            |
| -------------------------------------- | --------------------------------------- |
| `pnpm run dev`                          | Frontend + backend together             |
| `pnpm run dev:frontend` / `dev:backend` | One app only                            |
| `pnpm run build`                        | Production build, backend then frontend |
| `pnpm run lint`                         | ESLint, both apps                       |
| `pnpm run typecheck`                    | TypeScript check, both apps             |
| `pnpm test`                             | Backend Vitest + Supertest suite        |
| `pnpm run db:generate`                  | Regenerate Prisma client                |
| `pnpm run db:migrate`                   | Create/apply a dev migration            |
| `pnpm run db:seed`                      | Seed admin + starter content            |
| `pnpm run db:studio`                    | Prisma Studio (database GUI)            |

## Deployment (Phase 12 — ready, not deployed)

Recommended topology from the blueprint: one parent domain so session
cookies stay first-party.

1. **Database:** managed PostgreSQL (Neon/Render/Railway). Run
   `pnpm --filter backend db:deploy` (migrate deploy) against it,
   then `pnpm run db:seed` once with production `ADMIN_*` values.
2. **API:** Render/Railway web service from `backend/`
   (Root Directory: empty / monorepo root. Build: `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm run db:generate && pnpm --filter backend build`,
   start: `pnpm --filter backend db:deploy && pnpm --filter backend start`). Env: `NODE_ENV=production`,
   `DATABASE_URL`, `SESSION_SECRET`, `FRONTEND_ORIGIN=https://www.<domain>`,
   `COOKIE_DOMAIN=.<domain>`, `API_PUBLIC_URL=https://api.<domain>`,
   `TRUST_PROXY=1` (single Render/Railway proxy hop; defaults to 1 in
   production when unset — set `false` only if traffic reaches the API
   directly), `CLOUDINARY_*` (required in production — local disk does
   not persist).
3. **Frontend:** Vercel from `frontend/` (pnpm auto-detected from `pnpm-lock.yaml` + `packageManager`; installs from workspace root). Env:
   `NEXT_PUBLIC_API_BASE_URL=https://api.<domain>/api/v1`,
   `NEXT_PUBLIC_SITE_URL=https://www.<domain>`.
4. **Domain/HTTPS:** `www.<domain>` → Vercel, `api.<domain>` → API host.
   Session cookie is `Secure` + `SameSite=Lax` automatically in production;
   CORS allows only the exact `FRONTEND_ORIGIN`.
5. **Before launch:** publish real initial articles, verify
   `sitemap.xml` in Google Search Console, enable database backups,
   and set up error monitoring/logs. (The design-system showcase is
   already admin-gated at `/admin/design-system`.)

## Rules

- Never commit `.env` files or secrets; only `.env.example` placeholders.
- Database migrations are reviewed and committed with the code that needs them.
- Dashboard/SEO numbers come from real tracked data — never invent metrics.
- Sample content stays in drafts until the author publishes it.
#   D e v N o t e s _ v 1  
 