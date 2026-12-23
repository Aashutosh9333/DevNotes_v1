import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { parseCookieSameSite, parseTrustProxy } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { escapeLikeSearch } from "../src/lib/search";

const runId = Date.now().toString(36);
const testEmail = `test-admin-${runId}@devnotes.local`;
// Test-only password for a throwaway account created and deleted by this
// suite; not a shipped credential or default for any real account.
const testPassword = `test-only-${runId}-password`;
const newsletterEmail = `reader-${runId}@example.com`;

let userId: string;
const createdPostIds: string[] = [];

const agent = request.agent(app);
let csrf = "";

async function fetchCsrf() {
  const res = await agent.get("/api/v1/auth/csrf-token");
  expect(res.status).toBe(200);
  csrf = res.body.data.csrfToken;
  return csrf;
}

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      email: testEmail,
      passwordHash: await bcrypt.hash(testPassword, 10),
      role: "ADMIN",
    },
  });
  userId = user.id;
  await prisma.profile.create({
    data: { userId, displayName: "Test Admin" },
  });
});

afterAll(async () => {
  await prisma.post.deleteMany({ where: { id: { in: createdPostIds } } });
  await prisma.newsletterSubscriber.deleteMany({ where: { email: newsletterEmail } });
  await prisma.activityLog.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
  await prisma.$disconnect();
});

describe("health", () => {
  it("reports ok with database reachable", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe("ok");
  });
});

describe("auth guard + login", () => {
  it("rejects unauthenticated admin access with 401", async () => {
    const res = await request(app).get("/api/v1/admin/posts");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects wrong password with generic 401", async () => {
    await fetchCsrf();
    const res = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: testEmail, password: "definitely-wrong" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("logs in and /me returns the user", async () => {
    await fetchCsrf();
    const login = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: testEmail, password: testPassword });
    expect(login.status).toBe(200);
    expect(login.body.data.user.email).toBe(testEmail);

    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.user.id).toBe(userId);
    expect(me.body.data.profile.displayName).toBe("Test Admin");
  });

  it("blocks mutations without CSRF token (403)", async () => {
    const res = await agent.post("/api/v1/admin/posts").send({ title: "No CSRF" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_FAILED");
  });
});

describe("publish flow", () => {
  let postId = "";
  let slug = "";
  let version = 1;

  it("creates a draft that stays out of the public list", async () => {
    await fetchCsrf();
    const title = `Test Article ${runId}`;
    const res = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({
        title,
        excerpt: "A test excerpt",
        contentJson: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Hello from the test suite." }],
            },
          ],
        },
      });
    expect(res.status).toBe(201);
    postId = res.body.data.id;
    slug = res.body.data.slug;
    version = res.body.data.version;
    createdPostIds.push(postId);
    expect(res.body.data.status).toBe("draft");

    const pub = await request(app).get(`/api/v1/public/posts?search=${runId}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.find((p: { id: string }) => p.id === postId)).toBeUndefined();
  });

  it("publishes and the post appears publicly", async () => {
    const res = await agent.post(`/api/v1/admin/posts/${postId}/publish`).set("x-csrf-token", csrf);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("published");
    version = res.body.data.version;

    const pub = await request(app).get(`/api/v1/public/posts/${slug}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.id).toBe(postId);
    expect(pub.body.data.contentJson.type).toBe("doc");
  });

  it("rejects stale-version PATCH with 409 VERSION_CONFLICT", async () => {
    const res = await agent
      .patch(`/api/v1/admin/posts/${postId}`)
      .set("x-csrf-token", csrf)
      .send({ version: version - 1, excerpt: "stale write" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("VERSION_CONFLICT");
  });

  it("slug change on published post creates a public redirect", async () => {
    const newSlug = `${slug}-renamed`;
    const res = await agent
      .patch(`/api/v1/admin/posts/${postId}`)
      .set("x-csrf-token", csrf)
      .send({ version, slug: newSlug });
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe(newSlug);
    version = res.body.data.version;

    const old = await request(app).get(`/api/v1/public/posts/${slug}`);
    expect(old.status).toBe(200);
    expect(old.body.data.redirectTo).toBe(`/articles/${newSlug}`);

    await prisma.redirect.deleteMany({ where: { fromPath: `/articles/${slug}` } });
  });
});

describe("newsletter", () => {
  it("subscribes duplicate-safely without CSRF", async () => {
    const first = await request(app)
      .post("/api/v1/public/newsletter/subscribe")
      .send({ email: newsletterEmail });
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ ok: true, alreadySubscribed: false });

    const second = await request(app)
      .post("/api/v1/public/newsletter/subscribe")
      .send({ email: newsletterEmail });
    expect(second.status).toBe(200);
    expect(second.body.data).toEqual({ ok: true, alreadySubscribed: true });
  });

  it("rejects invalid email with 400", async () => {
    const res = await request(app)
      .post("/api/v1/public/newsletter/subscribe")
      .send({ email: "not-an-email" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

// ---- Audit Batch 1 (error handling) + Batch 2 (hardening) regressions ----

describe("error handling (H-1, H-2, H-4)", () => {
  it("invalid UUID in admin URL returns 400, not 500 (H-1)", async () => {
    const res = await agent.get("/api/v1/admin/posts/not-a-uuid");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("malformed JSON body returns 400 INVALID_JSON, not 500 (H-2)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("content-type", "application/json")
      .send("{bad json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("oversized JSON body returns 413, not 500 (H-2)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("content-type", "application/json")
      .send(JSON.stringify({ email: "a".repeat(2_200_000), password: "x" }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("corrupt image upload returns 400, not 500 (H-4)", async () => {
    await fetchCsrf();
    const res = await agent
      .post("/api/v1/admin/media/upload")
      .set("x-csrf-token", csrf)
      .attach("file", Buffer.from("this is not really a png"), {
        filename: "corrupt.png",
        contentType: "image/png",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");
  });
});

describe("category cycle guard (H-3)", () => {
  it("rejects parent cycles via PATCH and reorder, tree stays intact", async () => {
    await fetchCsrf();
    const mk = async (name: string, parentId?: string) => {
      const res = await agent
        .post("/api/v1/admin/categories")
        .set("x-csrf-token", csrf)
        .send({ name, ...(parentId ? { parentId } : {}) });
      expect(res.status).toBe(201);
      return res.body.data.id as string;
    };
    const aId = await mk(`Cycle A ${runId}`);
    const bId = await mk(`Cycle B ${runId}`, aId);
    try {
      // PATCH A under its own child B would create A -> B -> A.
      const patch = await agent
        .patch(`/api/v1/admin/categories/${aId}`)
        .set("x-csrf-token", csrf)
        .send({ parentId: bId });
      expect(patch.status).toBe(400);

      // Same cycle attempted through reorder.
      const reorder = await agent
        .patch("/api/v1/admin/categories/reorder")
        .set("x-csrf-token", csrf)
        .send({
          items: [
            { id: aId, sortOrder: 0, parentId: bId },
            { id: bId, sortOrder: 0, parentId: aId },
          ],
        });
      expect(reorder.status).toBe(400);

      // Both categories are still visible in the admin tree.
      const tree = await agent.get("/api/v1/admin/categories");
      expect(tree.status).toBe(200);
      const flat = JSON.stringify(tree.body.data);
      expect(flat).toContain(aId);
      expect(flat).toContain(bId);
    } finally {
      await fetchCsrf();
      await agent.delete(`/api/v1/admin/categories/${bId}`).set("x-csrf-token", csrf);
      await agent.delete(`/api/v1/admin/categories/${aId}`).set("x-csrf-token", csrf);
    }
  });
});

describe("production hardening (Batch 2)", () => {
  it("unknown email gets the same generic 401 as wrong password (W-2)", async () => {
    await fetchCsrf();
    const res = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: `nobody-${runId}@devnotes.local`, password: "whatever-123" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("parseCookieSameSite defaults for cross-site production (v2.2)", () => {
    // Vercel frontend + Render API, no custom domain: cross-site.
    expect(parseCookieSameSite(undefined, "production", undefined)).toBe("none");
    // Custom subdomains with COOKIE_DOMAIN: same-site.
    expect(parseCookieSameSite(undefined, "production", ".devnotes.in")).toBe("lax");
    // Local development.
    expect(parseCookieSameSite(undefined, "development", undefined)).toBe("lax");
    expect(parseCookieSameSite(undefined, "test", undefined)).toBe("lax");
    // Explicit overrides.
    expect(parseCookieSameSite("strict", "production", undefined)).toBe("strict");
    expect(parseCookieSameSite("lax", "production", undefined)).toBe("lax");
    expect(parseCookieSameSite("none", "production", ".devnotes.in")).toBe("none");
    // SameSite=None without Secure/HTTPS must fail fast.
    expect(() => parseCookieSameSite("none", "development", undefined)).toThrow(
      /requires NODE_ENV=production/,
    );
    expect(() => parseCookieSameSite("bogus", "production", undefined)).toThrow(
      /must be "lax", "none", or "strict"/,
    );
  });

  it("parseTrustProxy defaults and explicit values (W-1)", () => {
    expect(parseTrustProxy(undefined, "production")).toBe(1);
    expect(parseTrustProxy(undefined, "development")).toBe(false);
    expect(parseTrustProxy("false", "production")).toBe(false);
    expect(parseTrustProxy("0", "production")).toBe(false);
    expect(parseTrustProxy("1", "development")).toBe(1);
    expect(parseTrustProxy("2", "production")).toBe(2);
  });

  it("escapeLikeSearch escapes %, _ and backslash (W-4)", () => {
    expect(escapeLikeSearch("50%_done\\x")).toBe("50\\%\\_done\\\\x");
    expect(escapeLikeSearch("plain text")).toBe("plain text");
  });

  it("search treats % literally instead of matching everything (W-4)", async () => {
    await fetchCsrf();
    const mkPublished = async (title: string) => {
      const created = await agent
        .post("/api/v1/admin/posts")
        .set("x-csrf-token", csrf)
        .send({
          title,
          excerpt: "wildcard probe",
          contentJson: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Wildcard search probe body." }],
              },
            ],
          },
        });
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;
      createdPostIds.push(id);
      const published = await agent
        .post(`/api/v1/admin/posts/${id}/publish`)
        .set("x-csrf-token", csrf);
      expect(published.status).toBe(200);
      return id;
    };
    const withPercent = await mkPublished(`Wildcard ${runId} 50% done`);
    const control = await mkPublished(`Wildcard ${runId} plain`);

    const literal = await request(app).get(
      `/api/v1/public/posts?search=${encodeURIComponent(`${runId} 50%`)}`,
    );
    expect(literal.status).toBe(200);
    const literalIds = literal.body.data.map((p: { id: string }) => p.id);
    expect(literalIds).toContain(withPercent);
    expect(literalIds).not.toContain(control);

    const bare = await request(app).get(
      `/api/v1/public/posts?search=${encodeURIComponent("%")}&pageSize=100`,
    );
    expect(bare.status).toBe(200);
    const bareIds = bare.body.data.map((p: { id: string }) => p.id);
    expect(bareIds).not.toContain(control);
  });

});

describe("backend security/integrity (Batch B)", () => {
  it("CSRF header/cookie pair that differs from session token is rejected", async () => {
    await fetchCsrf();
    const planted = "f".repeat(64);
    const res = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", planted)
      .set("Cookie", `devnotes.csrf=${planted}`)
      .send({ title: "CSRF probe" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_FAILED");
  });

  it("deactivated user session loses admin access immediately", async () => {
    await prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    try {
      const res = await agent.get("/api/v1/admin/posts");
      expect(res.status).toBe(401);
    } finally {
      await prisma.user.update({ where: { id: userId }, data: { isActive: true } });
    }
    const okRes = await agent.get("/api/v1/admin/posts");
    expect(okRes.status).toBe(200);
  });

  it("SVG upload is blocked and MIME/content mismatch is rejected", async () => {
    await fetchCsrf();
    const svg = await agent
      .post("/api/v1/admin/media/upload")
      .set("x-csrf-token", csrf)
      .attach("file", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), {
        filename: "evil.svg",
        contentType: "image/svg+xml",
      });
    expect(svg.status).toBe(400);

    const png1x1 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAE0lEQVQImWP4z8DwnwGM/zMwAAAf7gP9qS/A4gAAAABJRU5ErkJggg==",
      "base64",
    );
    const mismatch = await agent
      .post("/api/v1/admin/media/upload")
      .set("x-csrf-token", csrf)
      .attach("file", png1x1, { filename: "fake.jpg", contentType: "image/jpeg" });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");

    const valid = await agent
      .post("/api/v1/admin/media/upload")
      .set("x-csrf-token", csrf)
      .attach("file", png1x1, { filename: "dot.png", contentType: "image/png" });
    expect(valid.status).toBe(201);
    await fetchCsrf();
    const del = await agent
      .delete(`/api/v1/admin/media/${valid.body.data.id}`)
      .set("x-csrf-token", csrf);
    expect(del.status).toBe(200);
  });

  it("javascript: URLs are rejected in project, post and social fields", async () => {
    await fetchCsrf();
    const project = await agent
      .post("/api/v1/admin/projects")
      .set("x-csrf-token", csrf)
      .send({ title: `URL probe ${runId}`, repoUrl: "javascript:alert(1)" });
    expect(project.status).toBe(400);

    const post = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({ title: `URL probe ${runId}`, canonicalUrl: "javascript:alert(1)" });
    expect(post.status).toBe(400);

    const profile = await agent
      .patch("/api/v1/admin/settings/profile")
      .set("x-csrf-token", csrf)
      .send({ socialLinks: { github: "//evil.example.com" } });
    expect(profile.status).toBe(400);
  });

  it("media folder parent cycle is rejected", async () => {
    await fetchCsrf();
    const mk = async (name: string, parentId?: string) => {
      const res = await agent
        .post("/api/v1/admin/media/folders")
        .set("x-csrf-token", csrf)
        .send({ name, ...(parentId ? { parentId } : {}) });
      expect(res.status).toBe(201);
      return res.body.data.id as string;
    };
    const aId = await mk(`Folder A ${runId}`);
    const bId = await mk(`Folder B ${runId}`, aId);
    try {
      const res = await agent
        .patch(`/api/v1/admin/media/folders/${aId}`)
        .set("x-csrf-token", csrf)
        .send({ parentId: bId });
      expect(res.status).toBe(400);
    } finally {
      await fetchCsrf();
      await agent.delete(`/api/v1/admin/media/folders/${bId}`).set("x-csrf-token", csrf);
      await agent.delete(`/api/v1/admin/media/folders/${aId}`).set("x-csrf-token", csrf);
    }
  });

  it("trashed post cannot be published; empty slug patch is rejected", async () => {
    await fetchCsrf();
    const created = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({
        title: `Trash probe ${runId}`,
        contentJson: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "body" }] }],
        },
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    createdPostIds.push(id);

    const emptySlug = await agent
      .patch(`/api/v1/admin/posts/${id}`)
      .set("x-csrf-token", csrf)
      .send({ version: created.body.data.version, slug: "" });
    expect(emptySlug.status).toBe(400);

    const trashed = await agent.delete(`/api/v1/admin/posts/${id}`).set("x-csrf-token", csrf);
    expect(trashed.status).toBe(200);
    const publish = await agent.post(`/api/v1/admin/posts/${id}/publish`).set("x-csrf-token", csrf);
    expect(publish.status).toBe(400);
    const restore = await agent.post(`/api/v1/admin/posts/${id}/restore`).set("x-csrf-token", csrf);
    expect(restore.status).toBe(200);
    expect(restore.body.data.status).toBe("draft");
  });

  it("empty-string optional fields save fine; null is still a contract error", async () => {
    await fetchCsrf();
    const okRes = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({ title: `Empty fields ${runId}`, excerpt: "", seoTitle: "", canonicalUrl: "" });
    expect(okRes.status).toBe(201);
    createdPostIds.push(okRes.body.data.id);

    const nullRes = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({ title: `Null fields ${runId}`, excerpt: null });
    expect(nullRes.status).toBe(400);
  });

  it("public category counts exclude drafts; page-view ignores draft postId", async () => {
    await fetchCsrf();
    const cat = await agent
      .post("/api/v1/admin/categories")
      .set("x-csrf-token", csrf)
      .send({ name: `Count probe ${runId}` });
    expect(cat.status).toBe(201);
    const catId = cat.body.data.id as string;
    const draft = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({ title: `Count draft ${runId}`, categoryIds: [catId] });
    expect(draft.status).toBe(201);
    const draftId = draft.body.data.id as string;
    createdPostIds.push(draftId);
    try {
      const pub = await request(app).get("/api/v1/public/categories");
      expect(pub.status).toBe(200);
      const flat = JSON.stringify(pub.body.data);
      expect(flat).toContain(catId);
      const find = (nodes: Array<Record<string, unknown>>): Record<string, unknown> | undefined => {
        for (const n of nodes) {
          if (n.id === catId) return n;
          const hit = find((n.children as Array<Record<string, unknown>>) ?? []);
          if (hit) return hit;
        }
        return undefined;
      };
      expect(find(pub.body.data)?.postCount).toBe(0);

      const path = `/draft-view-${runId}`;
      const view = await request(app)
        .post("/api/v1/public/analytics/page-view")
        .send({ path, postId: draftId });
      expect(view.status).toBe(200);
      const row = await prisma.pageView.findFirst({ where: { path } });
      expect(row?.postId).toBeNull();
      await prisma.pageView.deleteMany({ where: { path } });
    } finally {
      await prisma.post.delete({ where: { id: draftId } }).catch(() => undefined);
      await fetchCsrf();
      await agent.delete(`/api/v1/admin/categories/${catId}`).set("x-csrf-token", csrf);
    }
  });

  it("newsletter subscribe respects newsletterEnabled=false", async () => {
    await fetchCsrf();
    const off = await agent
      .patch("/api/v1/admin/settings/site")
      .set("x-csrf-token", csrf)
      .send({ newsletterEnabled: false });
    expect(off.status).toBe(200);
    try {
      const res = await request(app)
        .post("/api/v1/public/newsletter/subscribe")
        .send({ email: `disabled-${runId}@example.com` });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("NEWSLETTER_DISABLED");
    } finally {
      await fetchCsrf();
      await agent
        .patch("/api/v1/admin/settings/site")
        .set("x-csrf-token", csrf)
        .send({ newsletterEnabled: true });
    }
  });

  it("socialLinks updates merge instead of replacing", async () => {
    await fetchCsrf();
    const first = await agent
      .patch("/api/v1/admin/settings/profile")
      .set("x-csrf-token", csrf)
      .send({ socialLinks: { github: "https://github.com/example" } });
    expect(first.status).toBe(200);
    const second = await agent
      .patch("/api/v1/admin/settings/profile")
      .set("x-csrf-token", csrf)
      .send({ socialLinks: { linkedin: "https://linkedin.com/in/example" } });
    expect(second.status).toBe(200);
    expect(second.body.data.socialLinks.github).toBe("https://github.com/example");
    expect(second.body.data.socialLinks.linkedin).toBe("https://linkedin.com/in/example");
    await agent
      .patch("/api/v1/admin/settings/profile")
      .set("x-csrf-token", csrf)
      .send({ socialLinks: { github: "", linkedin: "" } });
  });

  it("password change revokes other sessions and keeps current working", async () => {
    const other = request.agent(app);
    const otherCsrf = (await other.get("/api/v1/auth/csrf-token")).body.data.csrfToken;
    const otherLogin = await other
      .post("/api/v1/auth/login")
      .set("x-csrf-token", otherCsrf)
      .send({ email: testEmail, password: testPassword });
    expect(otherLogin.status).toBe(200);
    expect((await other.get("/api/v1/auth/me")).status).toBe(200);

    await fetchCsrf();
    const newPassword = `${testPassword}-rotated`;
    const change = await agent
      .post("/api/v1/auth/password/change")
      .set("x-csrf-token", csrf)
      .send({ currentPassword: testPassword, newPassword });
    expect(change.status).toBe(200);

    expect((await other.get("/api/v1/auth/me")).status).toBe(401);
    expect((await agent.get("/api/v1/auth/me")).status).toBe(200);

    await fetchCsrf();
    const back = await agent
      .post("/api/v1/auth/password/change")
      .set("x-csrf-token", csrf)
      .send({ currentPassword: newPassword, newPassword: testPassword });
    expect(back.status).toBe(200);
  });
});

describe("content schema hardening (Batch 5)", () => {
  const richDoc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Rich" }] },
      {
        type: "codeBlock",
        attrs: { language: "typescript", filename: "app.ts", wrap: true, lineNumbers: true },
        content: [{ type: "text", text: "const x = 1;" }],
      },
      {
        type: "codeOutput",
        attrs: { label: "Output", collapsible: false },
        content: [{ type: "text", text: "1" }],
      },
      {
        type: "callout",
        attrs: { variant: "architecture", title: "Note", futureAttr: "strip me" },
        content: [{ type: "paragraph", content: [{ type: "text", text: "body" }] }],
      },
      {
        type: "details",
        attrs: { open: false },
        content: [
          { type: "detailsSummary", content: [{ type: "text", text: "More" }] },
          { type: "paragraph", content: [{ type: "text", text: "hidden" }] },
        ],
      },
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: true },
            content: [{ type: "paragraph", content: [{ type: "text", text: "done" }] }],
          },
        ],
      },
      {
        type: "image",
        attrs: {
          src: "/uploads/diagram.png",
          alt: null,
          title: null,
          caption: "Figure",
          width: "full",
          align: null,
          mediaId: null,
        },
      },
      { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ", title: null } },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              {
                type: "tableCell",
                attrs: { colspan: 1, rowspan: 1, colwidth: null },
                content: [{ type: "paragraph", content: [{ type: "text", text: "cell" }] }],
              },
            ],
          },
        ],
      },
    ],
  };

  it("creates a post with every new node type; unknown attrs are stripped", async () => {
    await fetchCsrf();
    const res = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({ title: `Rich blocks ${runId}`, excerpt: "", seoTitle: "", contentJson: richDoc });
    expect(res.status).toBe(201);
    createdPostIds.push(res.body.data.id);
    const stored = JSON.stringify(res.body.data.contentJson);
    expect(stored).toContain("codeOutput");
    expect(stored).toContain("architecture");
    expect(stored).not.toContain("futureAttr");
  });

  it("rejects unknown nodes/marks and unsafe URLs with 400 on create", async () => {
    await fetchCsrf();
    const badDocs: Array<[string, unknown]> = [
      ["unknown node", { type: "doc", content: [{ type: "script", content: [] }] }],
      [
        "underline mark",
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "x", marks: [{ type: "underline" }] }],
            },
          ],
        },
      ],
      [
        "javascript link",
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "x",
                  marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
                },
              ],
            },
          ],
        },
      ],
      [
        "data link",
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "x",
                  marks: [{ type: "link", attrs: { href: "data:text/html;base64,AAAA" } }],
                },
              ],
            },
          ],
        },
      ],
      [
        "data image",
        {
          type: "doc",
          content: [{ type: "image", attrs: { src: "data:image/png;base64,AAAA" } }],
        },
      ],
      [
        "bad embed provider",
        {
          type: "doc",
          content: [{ type: "embed", attrs: { provider: "vimeo", embedId: "123", title: null } }],
        },
      ],
      [
        "bad embed id",
        {
          type: "doc",
          content: [
            {
              type: "embed",
              attrs: {
                provider: "youtube",
                embedId: "https://youtube.com/watch?v=dQw4w9WgXcQ",
                title: null,
              },
            },
          ],
        },
      ],
    ];
    for (const [name, contentJson] of badDocs) {
      const res = await agent
        .post("/api/v1/admin/posts")
        .set("x-csrf-token", csrf)
        .send({ title: `Bad doc ${name} ${runId}`, contentJson });
      expect(res.status, name).toBe(400);
      expect(res.body.error.code, name).toBe("VALIDATION_ERROR");
    }
  });

  it("PATCH rejects invalid contentJson but accepts a legacy doc", async () => {
    await fetchCsrf();
    const created = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({ title: `Legacy patch ${runId}`, excerpt: "" });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    createdPostIds.push(id);

    const bad = await agent
      .patch(`/api/v1/admin/posts/${id}`)
      .set("x-csrf-token", csrf)
      .send({
        version: created.body.data.version,
        contentJson: { type: "doc", content: [{ type: "unknownBlock" }] },
      });
    expect(bad.status).toBe(400);

    const legacy = await agent
      .patch(`/api/v1/admin/posts/${id}`)
      .set("x-csrf-token", csrf)
      .send({
        version: created.body.data.version,
        excerpt: "",
        metaDescription: "",
        contentJson: {
          type: "doc",
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Old" }] },
            {
              type: "codeBlock",
              attrs: { language: "javascript" },
              content: [{ type: "text", text: "legacy();" }],
            },
            {
              type: "callout",
              attrs: { variant: "tip" },
              content: [
                { type: "paragraph", content: [{ type: "text", text: "legacy note" }] },
              ],
            },
          ],
        },
      });
    expect(legacy.status).toBe(200);
    expect(JSON.stringify(legacy.body.data.contentJson)).toContain("legacy note");
  });

  it("round-trips Milestone 2 super-blocks (codeGroup, codeOutput, mermaidBlock, inlineMath, blockMath, safeEmbed) and rejects XSS payloads", async () => {
    await fetchCsrf();
    const created = await agent
      .post("/api/v1/admin/posts")
      .set("x-csrf-token", csrf)
      .send({
        title: `M2 Super Blocks ${runId}`,
        contentJson: {
          type: "doc",
          content: [
            {
              type: "codeGroup",
              content: [
                {
                  type: "codeBlock",
                  attrs: {
                    language: "prisma",
                    filename: "schema.prisma",
                    highlightLines: "1,3-4",
                    showLineNumbers: true,
                    wrapLines: false,
                  },
                  content: [{ type: "text", text: "model Post {\n  id String @id\n}" }],
                },
                {
                  type: "codeBlock",
                  attrs: {
                    language: "typescript",
                    filename: "route.ts",
                    highlightLines: "1",
                    showLineNumbers: false,
                    wrapLines: true,
                  },
                  content: [{ type: "text", text: "export const ok = true;" }],
                },
              ],
            },
            {
              type: "codeOutput",
              attrs: { label: "Terminal", collapsed: false },
              content: [{ type: "text", text: "All tests passed" }],
            },
            {
              type: "mermaidBlock",
              attrs: {
                code: "sequenceDiagram\n  Client->>Server: Request\n  Server-->>Client: 200 OK",
                caption: "Request flow",
              },
            },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Complexity " },
                { type: "inlineMath", attrs: { latex: "O(n \\log n)" } },
              ],
            },
            {
              type: "blockMath",
              attrs: { latex: "\\sum_{i=1}^n i = \\frac{n(n+1)}{2}" },
            },
            {
              type: "safeEmbed",
              attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ", title: "Demo" },
            },
          ],
        },
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    const slug = created.body.data.slug as string;

    try {
      const pub = await agent
        .post(`/api/v1/admin/posts/${id}/publish`)
        .set("x-csrf-token", csrf);
      expect(pub.status).toBe(200);

      const fetched = await request(app).get(`/api/v1/public/posts/${slug}`);
      expect(fetched.status).toBe(200);
      const jsonStr = JSON.stringify(fetched.body.data.contentJson);
      expect(jsonStr).toContain("codeGroup");
      expect(jsonStr).toContain("mermaidBlock");
      expect(jsonStr).toContain("inlineMath");
      expect(jsonStr).toContain("blockMath");
      expect(jsonStr).toContain("safeEmbed");

      // Reject XSS in mermaidBlock via API
      const badMermaid = await agent
        .patch(`/api/v1/admin/posts/${id}`)
        .set("x-csrf-token", csrf)
        .send({
          version: pub.body.data.version,
          contentJson: {
            type: "doc",
            content: [
              {
                type: "mermaidBlock",
                attrs: { code: 'graph TD\nA[<script>alert(1)</script>]-->B' },
              },
            ],
          },
        });
      expect(badMermaid.status).toBe(400);

      // Reject malformed highlightLines via API
      const badLines = await agent
        .patch(`/api/v1/admin/posts/${id}`)
        .set("x-csrf-token", csrf)
        .send({
          version: pub.body.data.version,
          contentJson: {
            type: "doc",
            content: [
              {
                type: "codeBlock",
                attrs: { language: "typescript", highlightLines: "drop table" },
                content: [{ type: "text", text: "x" }],
              },
            ],
          },
        });
      expect(badLines.status).toBe(400);

      // Reject non-allowlisted embed domain/provider via API
      const badEmbed = await agent
        .patch(`/api/v1/admin/posts/${id}`)
        .set("x-csrf-token", csrf)
        .send({
          version: pub.body.data.version,
          contentJson: {
            type: "doc",
            content: [
              {
                type: "safeEmbed",
                attrs: { provider: "youtube", embedId: "https://evil.example.com/embed" },
              },
            ],
          },
        });
      expect(badEmbed.status).toBe(400);
    } finally {
      await fetchCsrf();
      await prisma.post.delete({ where: { id } });
    }
  });
});

describe("rate limits (W-3, runs last)", () => {
  it("public POST endpoints carry dedicated rate limits (W-3)", async () => {
    const pageView = await request(app)
      .post("/api/v1/public/analytics/page-view")
      .send({ path: `/audit-probe-${runId}` });
    expect(pageView.status).toBe(200);
    expect(String(pageView.headers["ratelimit"] ?? "")).toContain('"300-in-15min"');
    await prisma.pageView.deleteMany({ where: { path: `/audit-probe-${runId}` } });

    // Newsletter limit is 20/15min per IP: earlier tests used a few, so
    // repeated subscribes must eventually hit 429 RATE_LIMITED.
    let saw429 = false;
    for (let i = 0; i < 25 && !saw429; i += 1) {
      const res = await request(app)
        .post("/api/v1/public/newsletter/subscribe")
        .send({ email: newsletterEmail });
      if (res.status === 429) {
        saw429 = true;
        expect(res.body.error.code).toBe("RATE_LIMITED");
      } else {
        expect(res.status).toBe(200);
        expect(String(res.headers["ratelimit"] ?? "")).toContain('"20-in-15min"');
      }
    }
    expect(saw429).toBe(true);
  });

});
