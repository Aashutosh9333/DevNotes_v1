import connectPgSimple from "connect-pg-simple";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import session from "express-session";
import helmet from "helmet";
import { Pool } from "pg";
import { env } from "./config/env";
import { uploadsDir } from "./lib/storage";
import { csrfProtection, requireAuth, validateUuidParams } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { adminMediaRouter } from "./routes/adminMedia";
import { adminPostsRouter } from "./routes/adminPosts";
import { adminProjectsRouter } from "./routes/adminProjects";
import {
  adminAnalyticsRouter,
  adminNewsletterRouter,
  adminSeoRouter,
  adminSettingsRouter,
} from "./routes/adminSettings";
import { adminCategoriesRouter, adminTagsRouter } from "./routes/adminTaxonomy";
import { authRouter } from "./routes/auth";
import { healthRouter } from "./routes/health";
import { publicRouter } from "./routes/public";

export const app = express();

// Behind a single trusted proxy (Render/Railway) req.ip must come from
// X-Forwarded-For, otherwise every visitor shares the proxy IP and the
// rate limits below become global. Env-driven; see config/env.ts.
if (env.TRUST_PROXY !== false) {
  app.set("trust proxy", env.TRUST_PROXY);
}

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    // Exact frontend origin only; credentials needed for session cookies.
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    // Health checks and static media must not eat the API budget
    // (uptime monitors poll /health; article pages load many images).
    skip: (req) =>
      req.path === "/api/v1/health" || req.path.startsWith("/uploads/"),
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);

// Sessions in PostgreSQL (table `sessions`, auto-created if missing).
const PgSession = connectPgSimple(session);
const sessionPool = new Pool({ connectionString: env.DATABASE_URL });
app.use(
  session({
    store: new PgSession({
      pool: sessionPool,
      tableName: "sessions",
      createTableIfMissing: true,
    }),
    name: "devnotes.sid",
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: env.COOKIE_SAME_SITE,
      secure: env.COOKIE_SECURE,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    },
  }),
);
app.use(csrfProtection);

/** Close the session-store pool (called from graceful shutdown). */
export async function closeSessionPool(): Promise<void> {
  await sessionPool.end();
}

// Local-disk media (only used when Cloudinary is not configured).
app.use(
  "/uploads",
  express.static(uploadsDir, {
    maxAge: "7d",
    index: false,
    setHeaders: (res) => {
      // Uploaded files (incl. SVG) must never execute as documents on
      // this origin when navigated to directly.
      res.setHeader("Content-Security-Policy", "sandbox");
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  }),
);

// All API routes live under /api/v1 (locked decision, blueprint §6/§8).
app.use("/api/v1/health", healthRouter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/public", publicRouter);

app.use("/api/v1/admin/posts", requireAuth, validateUuidParams, adminPostsRouter);
app.use("/api/v1/admin/categories", requireAuth, validateUuidParams, adminCategoriesRouter);
app.use("/api/v1/admin/tags", requireAuth, validateUuidParams, adminTagsRouter);
app.use("/api/v1/admin/media", requireAuth, validateUuidParams, adminMediaRouter);
app.use("/api/v1/admin/projects", requireAuth, validateUuidParams, adminProjectsRouter);
app.use("/api/v1/admin/settings", requireAuth, validateUuidParams, adminSettingsRouter);
app.use("/api/v1/admin/seo", requireAuth, validateUuidParams, adminSeoRouter);
app.use("/api/v1/admin/analytics", requireAuth, validateUuidParams, adminAnalyticsRouter);
app.use("/api/v1/admin/newsletter", requireAuth, validateUuidParams, adminNewsletterRouter);

app.use(notFoundHandler);
app.use(errorHandler);
