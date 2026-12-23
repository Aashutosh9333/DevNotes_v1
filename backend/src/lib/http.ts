import type { Response } from "express";
import { z } from "zod";

export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data, meta: null, error: null });
}

export function okList<T>(
  res: Response,
  data: T[],
  page: number,
  pageSize: number,
  total: number,
): void {
  res.status(200).json({
    success: true,
    data,
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    error: null,
  });
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export function pageArgs(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
