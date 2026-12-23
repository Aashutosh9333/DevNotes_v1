import { logActivity } from "../lib/activity";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";

/**
 * Scheduled publishing worker.
 *
 * Every 60s, posts whose scheduledAt has passed flip to published with
 * publishedAt = scheduledAt (so the public timestamp matches the plan).
 * The conditional updateMany makes it idempotent: a post already published
 * (by an earlier tick or manually) never matches again, and concurrent
 * ticks cannot double-publish. Started from index.ts only — never in tests.
 */
export async function publishDuePosts(now = new Date()): Promise<number> {
  const due = await prisma.post.findMany({
    where: { status: "scheduled", scheduledAt: { lte: now } },
    select: { id: true, title: true, authorId: true, scheduledAt: true },
  });
  let published = 0;
  for (const post of due) {
    const { count } = await prisma.post.updateMany({
      where: { id: post.id, status: "scheduled", scheduledAt: { lte: now } },
      data: {
        status: "published",
        publishedAt: post.scheduledAt,
        scheduledAt: null,
        version: { increment: 1 },
      },
    });
    if (count === 1) {
      published += 1;
      await logActivity(post.authorId, "post.publish", "post", post.id, {
        title: post.title,
        via: "scheduler",
      });
    }
  }
  return published;
}

export function startScheduledPublishingJob(): NodeJS.Timeout {
  const tick = () => {
    publishDuePosts().catch((err) => logger.error({ err }, "Scheduled publishing tick failed"));
  };
  tick();
  const timer = setInterval(tick, 60_000);
  timer.unref();
  return timer;
}
