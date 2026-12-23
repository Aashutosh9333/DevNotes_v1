import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env";
import { logActivity } from "../lib/activity";
import { ApiError } from "../lib/errors";
import { ok } from "../lib/http";
import { mapProfile, profileInclude } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { requireAuth, requireSession } from "../middleware/auth";

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      data: null,
      meta: null,
      error: { code: "RATE_LIMITED", message: "Too many login attempts, try again later" },
    }),
});

function issueCsrfToken(req: Request, res: Response): string {
  const token = randomBytes(32).toString("hex");
  req.session.csrfToken = token;
  res.cookie("devnotes.csrf", token, {
    httpOnly: false,
    sameSite: env.COOKIE_SAME_SITE,
    secure: env.COOKIE_SECURE,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

authRouter.get("/csrf-token", (req, res) => {
  ok(res, { csrfToken: issueCsrfToken(req, res) });
});

// Precomputed bcrypt hash (cost 12, of a random throwaway value — not a
// credential). Compared against when the email does not exist so login
// response time does not reveal whether an account exists.
const DUMMY_PASSWORD_HASH =
  "$2b$12$p9M9oWcN7V1uFXuwcEmZvu8O/kgcV.eLrBcThV0sONTnzXQnnJTLe";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    // Generic 401: never reveal whether the email exists — in the message
    // or in response timing, so always run a bcrypt compare.
    const passwordMatches = await bcrypt.compare(
      password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    const valid = Boolean(user && user.isActive && passwordMatches);
    if (!valid || !user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((err) => (err ? reject(err) : resolve())),
    );
    req.session.userId = user.id;
    // Rotate the CSRF token with the new authenticated session; the
    // pre-login token must not remain valid.
    const csrfToken = issueCsrfToken(req, res);
    await new Promise<void>((resolve, reject) =>
      req.session.save((err) => (err ? reject(err) : resolve())),
    );
    await logActivity(user.id, "auth.login", "user", user.id);
    ok(res, { user: { id: user.id, email: user.email, role: user.role }, csrfToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", requireSession, async (req, res, next) => {
  try {
    await new Promise<void>((resolve, reject) =>
      req.session.destroy((err) => (err ? reject(err) : resolve())),
    );
    res.clearCookie("devnotes.sid", {
      httpOnly: true,
      sameSite: env.COOKIE_SAME_SITE,
      secure: env.COOKIE_SECURE,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    });
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
      include: { profile: { include: profileInclude } },
    });
    if (!user || !user.isActive) {
      throw new ApiError(401, "UNAUTHORIZED", "Authentication required");
    }
    ok(res, {
      user: { id: user.id, email: user.email, role: user.role },
      profile: user.profile ? mapProfile(user.profile) : null,
    });
  } catch (err) {
    next(err);
  }
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

authRouter.post("/password/change", requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = passwordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.session.userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Current password is incorrect");
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 12) },
    });
    // Revoke every other session, then rotate this session id + CSRF
    // token so a stolen cookie cannot survive the password change.
    await prisma.$executeRaw`
      DELETE FROM "sessions"
      WHERE sess->>'userId' = ${user.id}
        AND sid <> ${req.sessionID}`;
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((err) => (err ? reject(err) : resolve())),
    );
    req.session.userId = user.id;
    const csrfToken = issueCsrfToken(req, res);
    await new Promise<void>((resolve, reject) =>
      req.session.save((err) => (err ? reject(err) : resolve())),
    );
    await logActivity(user.id, "auth.password_change", "user", user.id);
    ok(res, { ok: true, csrfToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/sessions/revoke", requireAuth, async (req, res, next) => {
  try {
    await prisma.$executeRaw`
      DELETE FROM "sessions"
      WHERE sess->>'userId' = ${req.session.userId}
        AND sid <> ${req.sessionID}`;
    ok(res, { ok: true });
  } catch (err) {
    next(err);
  }
});
