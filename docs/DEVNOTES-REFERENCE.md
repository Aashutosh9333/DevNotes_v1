# DEVNOTES — Working Reference (checked 14 Dec 2026)

Source of truth: `docs/DEVNOTES.docx` (Blueprint v1.0, prepared 12 Dec 2026, 20 sections, 46 tables).
Designs: `designs-stitch/stitch_devnotes_knowledge_platform/` — Stitch export, verified below.
This file is Muse's checked summary + gaps found. Where this file and the DOCX disagree, the DOCX wins unless Aashutosh decides otherwise.

## Confirmed architecture (locked)

- Frontend: Next.js + React + TypeScript (public site + Admin Studio, one app)
- Backend: Node.js + Express.js + TypeScript (separate deployable, modular monolith)
- Database: PostgreSQL + Prisma ORM (migrations in Git)
- **No Supabase** — no Supabase DB, Auth or Storage
- Editor: Tiptap, content stored as JSONB
- Auth: Express server-side sessions (express-session + PostgreSQL session store), CSRF, rate-limited login
- Media: Multer + Sharp → Cloudinary (preferred) or S3-compatible storage; metadata in PostgreSQL
- Styling: Tailwind CSS + shadcn/ui, Lucide icons, React Hook Form + Zod
- Tests: Vitest, Supertest, React Testing Library, Playwright, Lighthouse
- Hosting (planned): Vercel frontend, Render/Railway API, managed PostgreSQL; www + api subdomains of one parent domain for cookies
- Local: Next.js :3000, Express :5000, PostgreSQL :5432 (Docker)
- Repo shape: monorepo `frontend/` + `backend/` + `docs/`

## MVP definition

One administrator can log in, write a formatted article, upload images, assign categories/tags,
set SEO metadata, save draft, preview, publish, and see it live; readers discover it via Explore
and open its canonical slug URL. Multi-author, paid memberships, courses, full newsletter
campaigns, affiliate payouts and native apps are explicitly out of MVP.

## 12 core screens → proposed routes

Public (5):

1. Home → `/`
2. Explore Articles → `/explore`
3. Blog Details / Article Reader → `/articles/[slug]`
4. About DEVNOTES → `/about`
5. Projects Showcase → `/projects`

Admin Studio (7): 6. Writing Studio → `/admin/editor/new`, `/admin/editor/[id]` 7. Admin Dashboard → `/admin` 8. Profile & Settings → `/admin/settings` 9. My Articles → `/admin/articles` 10. Media Library → `/admin/media` 11. SEO Manager → `/admin/seo` 12. Category & Tag Manager → `/admin/taxonomy`

Supporting (not counted in the 12): `/admin/login`, 404/unauthorized/loading/empty/error states.

## Stitch export — verification result

- 24 `code.html` files: 12 screens × desktop 1440 + mobile 375, plus `devnotes_design_system.md`.
- Present: Homepage, Explore, Article Reader, About, Projects, Writing Studio, Admin Dashboard,
  Profile & Settings, My Articles, Media Library, SEO Manager, **Sign In**.
- **Missing: Category & Tag Manager design** (core screen #12). Sign In is a supporting route,
  so the export has 11 of 12 core screens + login. Taxonomy UI will be built from the design
  system + My Articles/SEO patterns, or designed in Stitch first — Aashutosh's choice.
- No PNG screenshots in the ZIP; review from `code.html`.
- Several files are ~1.3 MB due to embedded base64 images — extract/replace with real media
  assets during build; do not ship base64 blobs in components.
- Design tokens match the blueprint: canvas `#FAFAFC`, surface `#FFFFFF`, text `#171923`,
  muted `#697386`, primary `#5665F5`, purple `#9166EE`, cyan `#22B8CF`, border `#E7E9F0`;
  Plus Jakarta Sans (display) + Inter (UI/body) + JetBrains Mono (code); 240px admin sidebar,
  1200px public container, 64px public navbar, dark tokens included.
- Blueprint text mentions "Nano Banana screens" / Figma references — superseded by this Stitch
  export as the visual reference.

## Gaps / decisions to lock before or during Phase 1–3

1. **API prefix:** endpoint tables list `/auth/...`, `/public/...`, `/admin/...` but the LLD
   example uses `POST /api/v1/admin/posts`. Recommend locking `/api/v1` everywhere.
2. **Projects admin UI:** API has `POST/PATCH /admin/projects` but no admin screen in the 12.
   Decide: seed-only for MVP, small form inside Settings, or a 13th screen later.
3. **Posts fields to add** (implied by features, absent from the field table):
   `is_featured` (Home featured), `version` (autosave conflict check), `reading_time_minutes`
   (or derive), plain-text/search vector for PostgreSQL full-text search over Tiptap JSON.
4. **Redirects table:** slug-change workflow needs it; not in the entity list. Add `redirects`.
5. **Password hashing:** Argon2id or bcrypt — pick one in Phase 3 (bcrypt is simpler on Windows).
6. **Media provider account:** Cloudinary preferred "subject to cost and account choice" —
   confirm before Phase 7; local-disk fallback only for development.
7. **Domain name** not yet chosen — needed by Phase 10–12 (canonical URLs, cookies, Search Console).
8. **Newsletter:** capture + `newsletter_subscribers` table in MVP; no admin screen — subscribers
   viewable only via DB until v1.1. Accept or add a simple list later.
9. Comments are mentioned as optional on Blog Details but have no entities — treat as out of MVP.

## 12 implementation phases (from blueprint §14)

1. Project initialization — monorepo, Next.js + Express TS, Docker PostgreSQL, Prisma, health check
2. Shared design system — tokens, public header/footer, admin shell, shared components
3. Database and authentication — Prisma schema/migrations, admin seed, sessions, CSRF, rate limits
4. Core backend modules — posts/categories/tags/settings services, validation, public-only rules
5. Admin foundation — dashboard shell, summary metrics, states, logout
6. Writing Studio and publishing — Tiptap, autosave + version checks, preview, revisions
7. Articles and media — My Articles actions, uploads, folders, usage tracking, safe delete
8. Taxonomy and settings — category hierarchy, tag merge, profile/site settings
9. Public website — Home, Explore search/filters, Blog Details, About, Projects
10. SEO and analytics — metadata, sitemap/robots, redirects, page-view metrics, Search Console
11. Test and harden — unit/integration/E2E, accessibility, performance, security
12. Deploy and launch — production DB/API/frontend, domain/HTTPS/cookies, backups, initial content

Rule from blueprint: build vertical slices (DB/API → UI → tests); a screen is not done because
the UI exists. Dashboard/SEO numbers must be real tracked data or visibly marked sample.

## Phase 1 ready checklist (prepared, not started)

- [ ] Decide build mode: step-by-step on Aashutosh's laptop (like FarmWork) or Muse builds repo ZIP
- [ ] GitHub repo name (suggest `devnotes`) under github.com/Aashutosh9333
- [ ] Monorepo scaffold: `frontend/` (Next.js TS + Tailwind), `backend/` (Express TS), root scripts
- [ ] Docker PostgreSQL + `.env.example` files (no secrets in Git)
- [ ] Prisma init + first migration (users/sessions minimum) + `GET /api/v1/health`
- [ ] Frontend calls health endpoint; both apps run locally; first commit + push
