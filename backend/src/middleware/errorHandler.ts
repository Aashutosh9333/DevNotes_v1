import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { ApiError } from "../lib/errors";
import { logger } from "../lib/logger";

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  res.status(status).json({
    success: false,
    data: null,
    meta: null,
    error: { code, message, ...(details !== undefined ? { details } : {}) },
  });
}

export function notFoundHandler(_req: Request, res: Response): void {
  sendError(res, 404, "NOT_FOUND", "Route not found");
}

// Central error handler (blueprint §6.4): stable envelope, safe messages,
// details logged server-side only.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ApiError) {
    sendError(res, err.status, err.code, err.message, err.details);
    return;
  }
  if (err instanceof ZodError) {
    sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Validation failed",
      err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
    return;
  }
  // Body-parser errors (express.json): malformed JSON is a client error,
  // not a server crash; oversized bodies get 413.
  const bodyErrorType = (err as { type?: unknown })?.type;
  if (bodyErrorType === "entity.parse.failed") {
    sendError(res, 400, "INVALID_JSON", "Request body is not valid JSON");
    return;
  }
  if (bodyErrorType === "entity.too.large") {
    sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds the size limit");
    return;
  }
  if (err instanceof MulterError) {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    sendError(
      res,
      tooLarge ? 413 : 400,
      tooLarge ? "FILE_TOO_LARGE" : "UPLOAD_ERROR",
      tooLarge ? "File exceeds the 10 MB limit" : err.message,
    );
    return;
  }
  // Prisma known errors we can translate safely.
  const prismaCode = (err as { code?: unknown })?.code;
  if (prismaCode === "P2002") {
    sendError(res, 409, "UNIQUE_CONFLICT", "A record with that unique value already exists");
    return;
  }
  if (prismaCode === "P2025") {
    sendError(res, 404, "NOT_FOUND", "Resource not found");
    return;
  }
  if (prismaCode === "P2003") {
    sendError(res, 400, "INVALID_REFERENCE", "Referenced record does not exist");
    return;
  }
  // P2007/P2023: invalid value for a column type — in practice a malformed
  // UUID in a URL/body id (Postgres "invalid input syntax for type uuid";
  // verified live: Prisma 7 surfaces this as P2007).
  if (prismaCode === "P2007" || prismaCode === "P2023") {
    sendError(res, 400, "VALIDATION_ERROR", "Invalid identifier format");
    return;
  }
  logger.error({ err }, "Unhandled API error");
  sendError(res, 500, "INTERNAL_ERROR", "Something went wrong");
}
