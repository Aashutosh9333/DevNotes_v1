# DEVNOTES Changelog

## v2.2 — Cross-site cookie fix for Vercel + Render deployment (21 Dec 2026)

Session and CSRF cookies are now environment-driven via the optional
`COOKIE_SAME_SITE` variable (`lax` | `none` | `strict`, see
`backend/.env.example`). Unset defaults: production with no
`COOKIE_DOMAIN` (frontend on `*.vercel.app`, API on `*.onrender.com`,
cross-site) uses `SameSite=None; Secure` so browsers send the cookies
on fetch calls and admin login works; local development and custom
subdomains (`devnotes.in` + `api.devnotes.in` with
`COOKIE_DOMAIN=.devnotes.in`, same-site) keep `SameSite=Lax`.
`COOKIE_SAME_SITE=none` outside production fails fast at startup
(SameSite=None requires Secure/HTTPS). No API, schema, or dependency
changes. Updating from v2.1: replace code from the ZIP keeping your
`.env` files and restart — `npm install` and `db:migrate` NOT needed.

## v2.1 — Admin instant-navigation dev error fix (21 Dec 2026)

Fixes the Next.js 16 dev overlay error on `/admin` ("Could not validate
instant navigation — dropped segment `(studio)/page.tsx`"). Every admin
page is now a server-component wrapper exporting `instant = false` that
renders its client view from `frontend/src/features/admin/*-view.tsx`
(dashboard, articles, media, SEO, settings, taxonomy, login);
design-system and editor/new pages also export `instant = false`.
No behavior, API, schema, or dependency changes. Updating from v2:
replace code from the ZIP keeping your `.env` files and restart
`npm run dev` — `npm install` and `db:migrate` are NOT needed.

## v2 — Expanded audit fixes, Batches A–F (20 Dec 2026)

Full audit-fix release. Updating from v1: replace code from the ZIP keeping
your existing `.env` files, run `npm install`, then `npm run db:migrate`
(new post indexes, Batch F), then restart. **No re-seed needed** and no
existing content is touched.

### Batch A — Critical form/save/editor fixes
- Empty optional fields (excerpt, SEO title, meta description, canonical
  URL, category/tag descriptions, profile author title/bio, site tagline/
  description/default SEO fields) now save correctly instead of failing
  with HTTP 400 (frontend no longer sends `null` for string fields).
- Writing Studio autosave no longer retries a failed save every 1.5 s
  forever; it retries on the next edit or manual Save.
- Publish/Schedule/Archive abort if the preceding save failed or hit a
  version conflict (previously they acted on stale state).
- Reload-from-server and revision restore now show the restored content.
- Dialog save errors (taxonomy, SEO) appear inside the dialog; schedule
  dialog rejects invalid/past dates; archive does not navigate on
  failure; unsaved-changes warning on tab close; editor link dialog
  only accepts http(s)/mailto/internal links.

### Batch B — Backend security & data integrity
- Invalid UUIDs return 400 (param validation middleware + Prisma
  P2007/P2023 mapping), malformed JSON 400, oversized body 413,
  corrupt image upload 400 — previously 500s.
- Category and media-folder parent cycles rejected, including reorder.
- CSRF: header/cookie pair alone is no longer accepted when a session
  token exists; token rotates on login and password change.
- Deactivated users lose admin access immediately (`isActive` checked
  per request); password change revokes other sessions.
- SVG uploads blocked entirely; uploads verified by magic bytes (not
  client MIME); Sharp pixel limit; stored file cleaned up if the DB
  write fails; `/uploads` served with sandbox CSP + nosniff.
- `javascript:` and other non-http(s) URLs rejected for canonical URL,
  project repo/live URLs and social links; frontend link sanitiser
  blocks protocol-relative URLs.
- `TRUST_PROXY` env var (defaults to 1 in production, off in dev);
  session pool closed on shutdown; health/uploads excluded from the
  global rate limit; login timing equalised with a dummy bcrypt compare.
- Public category/tag counts include published-due posts only;
  newsletter subscribe respects the `newsletterEnabled` setting and is
  rate-limited (20/15 min/IP); page-view ingest rate-limited
  (300/15 min/IP) and only counts published posts.
- Empty slug PATCH rejected instead of silently renaming; trashed
  posts cannot be published directly; social links merge instead of
  replacing; search escapes LIKE wildcards (`%`, `_`); sitemap pages
  through all published posts (was capped at 100).

### Batch C — Routing, SEO, search
- Missing article slug returns a real HTTP 404 with a themed not-found
  page (Proxy existence check before rendering; slug redirects are
  real HTTP 308s). JSON-LD escapes `<`; canonical URL validated.
- Header nav highlights exactly one item (category-aware); Explore
  search box stays in sync with the URL.
- **New article no longer creates a database row on opening the
  editor** — the draft is created on first save/autosave, so abandoned
  editors stop leaving orphan "Untitled" drafts. Existing local drafts
  are untouched; delete them manually in My Articles if unwanted.
- SEO Manager paginates; dashboard card links fixed; top posts list
  only published articles.
- Design-system showcase moved behind admin login at
  `/admin/design-system`; public `/design-system` returns 404 and the
  footer link is removed. Footer newsletter respects the
  `newsletterEnabled` setting.
- Cmd/Ctrl+K search modal (also the header search button): searches
  published articles, arrow keys + Enter, Esc closes.

### Batch D — Performance
- Media usage counts batched into grouped queries (was 5 queries per
  asset); list endpoints no longer load article body JSON; analytics
  views-by-day aggregated in SQL in the site timezone; article fetch
  deduplicated between metadata and body; Writing Studio toolbar no
  longer re-renders the whole editor per keystroke; Sharp single-pass
  processing; article cover image loads eagerly with dimensions; site
  settings cached for 30 s (invalidated on update).

### Batch E — Accessibility, UX, cleanup, tests
- WCAG AA contrast fixes for primary/destructive buttons, primary
  badge, newsletter messages and SEO warnings (brand colours kept,
  filled/text variants added).
- Category colour fallback; in-flight row actions disabled (articles,
  category reorder); Projects "Clear filters"; Media Library root
  filter, folder rename/delete UI, file-picker accept list and 10 MB
  hint; admin search uses client navigation; sidebar highlights
  Writing Studio on editor routes; dashboard activity labels formatted;
  related articles = 3; article tables use proper `<thead>`; auth
  context memoised; new-password fields require 8+ characters.
- Removed redundant `@types/bcryptjs` (bcryptjs v3 ships its own
  types); Vitest config renamed to `.mts` to silence the ESM warning.
- Backend test suite expanded 11 → 32 tests covering the fixed bugs.
- Dependency note: `npm audit` flags an advisory in a Prisma
  transitive dependency (`effect`). Do **not** downgrade Prisma to
  silence it; wait for a Prisma patch release. No dependency bumps
  were made in this release beyond the `@types/bcryptjs` removal.

### Batch F — Database indexes
- New migration `20261220120000_post_status_indexes` adds
  `posts(status, is_featured, published_at)` and
  `posts(status, scheduled_at)` indexes. Run `npm run db:migrate`
  after updating. Verified with `migrate deploy` + `migrate status`
  on a fresh database.

## v1 — Full application (14 Dec 2026)

Initial full build: public site (Home, Explore, Article Reader, About,
Projects), Admin Studio (Writing Studio, Dashboard, My Articles, Media
Library, SEO Manager, Category & Tag Manager, Profile & Settings),
Express + Prisma + PostgreSQL API under `/api/v1`, session auth + CSRF,
scheduled publishing, newsletter capture, first-party analytics.
