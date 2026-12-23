import { app, closeSessionPool } from "./app";
import { env } from "./config/env";
import { startScheduledPublishingJob } from "./jobs/scheduledPublishing";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";

const server = app.listen(env.PORT, () => {
  logger.info(`DEVNOTES API listening on http://localhost:${env.PORT}/api/v1`);
});

// Scheduled-publishing worker (60s tick; see jobs/scheduledPublishing.ts).
const scheduler = startScheduledPublishingJob();

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`);
  clearInterval(scheduler);
  // Force-exit if connections hang so deploys never wedge on shutdown.
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await prisma.$disconnect();
    await closeSessionPool();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
