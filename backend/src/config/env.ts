import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Load backend/.env regardless of the working directory the process
// was started from (repo root vs backend/).
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v : undefined));

/**
 * TRUST_PROXY: number of trusted reverse-proxy hops in front of the API
 * (Render/Railway = 1), or "false"/"0" when the API is reached directly.
 * Unset defaults to 1 in production (single-proxy hosts) and false in
 * development/test. Never use `true`: clients could spoof X-Forwarded-For
 * and bypass IP rate limits.
 */
export function parseTrustProxy(
  raw: string | undefined,
  nodeEnv: string,
): number | false {
  if (raw === undefined || raw.trim() === "") {
    return nodeEnv === "production" ? 1 : false;
  }
  const value = raw.trim().toLowerCase();
  if (value === "false" || value === "0") return false;
  const hops = Number(value);
  if (Number.isInteger(hops) && hops > 0) return hops;
  throw new Error(
    'TRUST_PROXY must be "false", "0", or a positive integer number of proxy hops',
  );
}


export type CookieSameSite = "lax" | "none" | "strict";

/**
 * COOKIE_SAME_SITE: SameSite attribute for the session + CSRF cookies.
 * Cross-site deployments (frontend on *.vercel.app, API on
 * *.onrender.com) need "none" or browsers will not send the cookies on
 * fetch/XHR requests and admin login fails. Same-site deployments
 * (localhost, or custom subdomains like devnotes.in + api.devnotes.in
 * with COOKIE_DOMAIN set) should stay "lax".
 * Unset defaults to "none" in production when no COOKIE_DOMAIN is set,
 * otherwise "lax". "none" requires Secure cookies, so it is rejected
 * outside production (fail fast instead of silently broken login).
 */
export function parseCookieSameSite(
  raw: string | undefined,
  nodeEnv: string,
  cookieDomain: string | undefined,
): CookieSameSite {
  if (raw === undefined || raw.trim() === "") {
    return nodeEnv === "production" && !cookieDomain ? "none" : "lax";
  }
  const value = raw.trim().toLowerCase();
  if (value !== "lax" && value !== "none" && value !== "strict") {
    throw new Error('COOKIE_SAME_SITE must be "lax", "none", or "strict"');
  }
  if (value === "none" && nodeEnv !== "production") {
    throw new Error(
      'COOKIE_SAME_SITE=none requires NODE_ENV=production (SameSite=None cookies must be Secure, which needs HTTPS)',
    );
  }
  return value;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (see backend/.env.example)"),
  // Required always (no fallback secret): generate a long random value,
  // see backend/.env.example. A missing secret must fail loudly, never
  // silently sign sessions with a known default.
  SESSION_SECRET: z
    .string()
    .min(
      32,
      "SESSION_SECRET is required and must be at least 32 characters (see backend/.env.example)",
    ),
  COOKIE_DOMAIN: optionalString,
  COOKIE_SAME_SITE: z
    .string()
    .trim()
    .regex(/^(lax|none|strict)?$/i, 'COOKIE_SAME_SITE must be "lax", "none", or "strict"')
    .optional()
    .transform((v) => (v && v !== "" ? v : undefined)),
  TRUST_PROXY: z
    .string()
    .trim()
    .regex(
      /^(false|0|[1-9]\d*)?$/i,
      'TRUST_PROXY must be "false", "0", or a positive integer number of proxy hops',
    )
    .optional()
    .transform((v) => (v && v !== "" ? v : undefined)),
  API_PUBLIC_URL: z.string().url().default("http://localhost:5000"),
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  ADMIN_EMAIL: optionalString,
  ADMIN_PASSWORD: optionalString,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid backend environment variables:");
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

const cookieSameSite = parseCookieSameSite(
  parsed.data.COOKIE_SAME_SITE,
  parsed.data.NODE_ENV,
  parsed.data.COOKIE_DOMAIN,
);

export const env = {
  ...parsed.data,
  TRUST_PROXY: parseTrustProxy(parsed.data.TRUST_PROXY, parsed.data.NODE_ENV),
  COOKIE_SAME_SITE: cookieSameSite,
  // SameSite=None cookies are only accepted by browsers when Secure.
  COOKIE_SECURE: parsed.data.NODE_ENV === "production" || cookieSameSite === "none",
};
