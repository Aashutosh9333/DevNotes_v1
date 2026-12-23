# DEVNOTES API Contract (v1)

Base: `/api/v1`. All responses use the envelope:
`{ "success": boolean, "data": T|null, "meta": object|null, "error": { "code": string, "message": string, "details"?: unknown }|null }`
List endpoints: `meta = { page, pageSize, total, totalPages }`.
Field names are camelCase. Dates are ISO strings. IDs are UUIDs.

## Auth & CSRF

- Session cookie `devnotes.sid` (httpOnly, SameSite=Lax, Secure in production).
- `GET /auth/csrf-token` → `{ csrfToken }`, also sets non-httpOnly cookie `devnotes.csrf`.
  Every mutation (POST/PATCH/PUT/DELETE) EXCEPT `POST /public/newsletter/subscribe` and
  `POST /public/analytics/page-view` must send header `x-csrf-token` equal to that cookie value.
  Login also requires it (fetch token first).
- `POST /auth/login` `{ email, password }` → `{ user: { id, email, role } }`; 401 generic on failure; rate-limited.
- `POST /auth/logout` → `{ ok: true }`
- `GET /auth/me` → `{ user: { id, email, role }, profile: Profile|null }`; 401 when logged out.
- `POST /auth/password/change` `{ currentPassword, newPassword }` → `{ ok: true }`
- `POST /auth/sessions/revoke` → `{ ok: true }` (revokes other sessions, keeps current)

## Objects

Post (admin/full): `{ id, title, slug, excerpt, contentJson, status: "draft"|"published"|"scheduled"|"archived"|"trashed",
authorId, coverMediaId, coverMedia: MediaAsset|null, isFeatured, version, readingTimeMinutes,
seoTitle, metaDescription, canonicalUrl, robotsIndex, robotsFollow,
publishedAt, scheduledAt, deletedAt, createdAt, updatedAt,
categories: Category[], tags: Tag[], viewCount }`
Post (public list item): same minus contentJson, plus `author: { displayName, avatarUrl }`.
Category: `{ id, name, slug, parentId, description, color, icon, sortOrder, seoTitle, metaDescription, postCount, children?: Category[] }`
Tag: `{ id, name, slug, description, postCount }`
MediaAsset: `{ id, folderId, filename, originalName, provider, url, mimeType, sizeBytes, width, height, altText, createdAt, usageCount }`
MediaFolder: `{ id, name, parentId, createdAt }`
Project: `{ id, title, slug, summary, description, difficulty, techStack: string[], coverMediaId, coverMedia, relatedPostId, relatedPost: {id,title,slug}|null, repoUrl, liveUrl, sortOrder, isPublished, createdAt, updatedAt }`
Profile: `{ userId, displayName, authorTitle, bio, avatarMediaId, avatarUrl, socialLinks: { github?, linkedin?, twitter?, website? } }`
SiteSettings: `{ siteName, tagline, description, timezone, dateFormat, defaultSeoTitle, defaultMetaDescription, newsletterEnabled }`
Revision: `{ id, postId, version, title, createdAt }` (list); restore returns the Post.
Redirect: `{ id, fromPath, toPath, statusCode, createdAt }`
Subscriber: `{ id, email, status, consentAt, unsubscribedAt, createdAt }`

## Public endpoints

- `GET /health` → `{ service, status, database, timestamp }`
- `GET /public/posts?search=&category=<slug>&tag=<slug>&sort=recent|popular&page=&pageSize=&featured=true`
  → Post list items (published and due only).
- `GET /public/posts/:slug` → full Post + `related: PostListItem[]` + `author`. If no published post
  matches but a redirect exists for `/articles/:slug`, respond 200 with data `{ redirectTo: "/articles/<new-slug>" }`;
  the frontend checks `data.redirectTo` and redirects. Otherwise 404.
- `GET /public/categories` → Category[] (with postCount, nested children)
- `GET /public/tags` → Tag[]
- `GET /public/projects?search=&tech=&difficulty=` → Project[] (published only)
- `GET /public/projects/:slug` → Project
- `GET /public/settings` → `{ settings: SiteSettings, profile: Profile|null }`
- `POST /public/newsletter/subscribe` `{ email }` → `{ ok: true, alreadySubscribed: boolean }` (no CSRF)
- `POST /public/analytics/page-view` `{ path, postId?, referrer? }` → `{ ok: true }` (no CSRF, no PII stored)

## Admin endpoints (all require auth + CSRF on mutations)

Posts:

- `GET /admin/posts?status=&search=&categoryId=&tagId=&page=&pageSize=` → Post list (no contentJson)
- `POST /admin/posts` `{ title?, ... }` → creates draft Post (title defaults "Untitled article")
- `GET /admin/posts/:id` → full Post
- `PATCH /admin/posts/:id` `{ version, title?, slug?, excerpt?, contentJson?, coverMediaId?, isFeatured?,
categoryIds?, tagIds?, seoTitle?, metaDescription?, canonicalUrl?, robotsIndex?, robotsFollow? }`
  → Post with version+1. Stale version → 409 `VERSION_CONFLICT`. Slug change creates a redirect.
  Server derives contentText + readingTimeMinutes from contentJson.
- `POST /admin/posts/:id/publish` → Post (validates title/slug/content; snapshots revision)
- `POST /admin/posts/:id/schedule` `{ scheduledAt }` → Post (status scheduled)
- `POST /admin/posts/:id/unpublish` → Post (back to draft)
- `POST /admin/posts/:id/archive` → Post; `POST /admin/posts/:id/restore` → Post (from archived/trashed → draft)
- `POST /admin/posts/:id/duplicate` → new draft Post
- `DELETE /admin/posts/:id` → soft-delete `{ ok: true }`
- `GET /admin/posts/:id/revisions` → Revision[]; `POST /admin/posts/:id/revisions/:revisionId/restore` → Post

Taxonomy:

- `GET /admin/categories` → Category[] nested; `POST /admin/categories` `{ name, slug?, parentId?, description?, color?, icon?, seoTitle?, metaDescription? }`
- `PATCH /admin/categories/:id` same fields; `DELETE /admin/categories/:id` (children reparented to its parent; post links removed)
- `PATCH /admin/categories/reorder` `{ items: [{ id, sortOrder, parentId }] }` → Category[]
- `GET /admin/tags`; `POST /admin/tags` `{ name, slug?, description? }`; `PATCH /admin/tags/:id`; `DELETE /admin/tags/:id`
- `POST /admin/tags/merge` `{ sourceId, targetId }` → target Tag (transactional)

Media:

- `GET /admin/media?search=&folderId=&type=image|document&page=&pageSize=` → MediaAsset[]
- `POST /admin/media/upload` multipart field `file`, optional field `folderId`, optional `altText` → MediaAsset (201)
- `PATCH /admin/media/:id` `{ altText?, folderId?, filename? }` → MediaAsset
- `DELETE /admin/media/:id` → 409 `MEDIA_IN_USE` with details `{ usageCount }` when referenced; `?force=true` deletes anyway
- `GET /admin/media/folders` → MediaFolder[]; `POST /admin/media/folders` `{ name, parentId? }`;
  `PATCH /admin/media/folders/:id` `{ name?, parentId? }`; `DELETE /admin/media/folders/:id` (assets move to root)
  NOTE: register `/folders` routes before `/:id`.

Projects:

- `GET /admin/projects` → Project[] (all); `POST /admin/projects` fields as object; `PATCH /admin/projects/:id`; `DELETE /admin/projects/:id`

Settings & profile:

- `GET /admin/settings/profile` → Profile; `PATCH /admin/settings/profile` `{ displayName?, authorTitle?, bio?, avatarMediaId?, socialLinks? }`
- `GET /admin/settings/site` → SiteSettings; `PATCH /admin/settings/site` partial SiteSettings

SEO & analytics:

- `GET /admin/seo/issues` → `{ issues: [{ postId, title, slug, problems: string[] }], summary: { totalPosts, postsWithIssues } }`
- `GET /admin/seo/redirects` → Redirect[]; `POST /admin/seo/redirects` `{ fromPath, toPath, statusCode? }`; `DELETE /admin/seo/redirects/:id`
- `GET /admin/analytics/overview` → `{ totals: { published, drafts, scheduled, archived, trashed, media, subscribers, views },
viewsByDay: [{ date: "YYYY-MM-DD", views }], topPosts: [{ id, title, slug, views }],
recentPosts: PostListItem[], recentActivity: [{ id, action, entityType, entityId, createdAt }] }`
- `GET /admin/newsletter/subscribers?page=&pageSize=` → Subscriber[]

## Tiptap content JSON

Standard Tiptap doc: `{ type:"doc", content:[...] }`. Supported nodes: paragraph, heading (attrs.level 2-4),
bulletList, orderedList, listItem, blockquote, codeBlock (attrs.language), horizontalRule, image
(attrs: src, alt, title=caption, mediaId?), table/tableRow/tableHeader/tableCell, callout (attrs.variant:
info|warning|success|tip). Marks: bold, italic, strike, code, link (attrs.href). Renderer is allowlisted.
