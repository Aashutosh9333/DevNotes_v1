import { Router } from "express";
import { prisma } from "../lib/prisma";

export const healthRouter = Router();

// GET /api/v1/health — proves the API is up and PostgreSQL is reachable.
healthRouter.get("/", async (_req, res) => {
  let database: "ok" | "unreachable" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "unreachable";
  }

  res.status(database === "ok" ? 200 : 503).json({
    success: database === "ok",
    data: {
      service: "devnotes-api",
      status: database === "ok" ? "ok" : "degraded",
      database,
      timestamp: new Date().toISOString(),
    },
    meta: null,
    error:
      database === "ok"
        ? null
        : { code: "DATABASE_UNREACHABLE", message: "Database is unreachable" },
  });
});
