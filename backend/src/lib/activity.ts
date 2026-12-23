import { prisma } from "./prisma";
import { logger } from "./logger";

/** Fire-and-forget audit trail. Never pass secrets in metadata. */
export async function logActivity(
  userId: string | null,
  action: string,
  entityType: string,
  entityId?: string | null,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        userId,
        action,
        entityType,
        entityId: entityId ?? null,
        metadata: metadata ? (metadata as never) : undefined,
      },
    });
  } catch (err) {
    logger.warn({ err, action }, "Failed to write activity log");
  }
}
