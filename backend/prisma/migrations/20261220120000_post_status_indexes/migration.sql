-- CreateIndex
CREATE INDEX "posts_status_is_featured_published_at_idx" ON "posts"("status", "is_featured", "published_at");

-- CreateIndex
CREATE INDEX "posts_status_scheduled_at_idx" ON "posts"("status", "scheduled_at");
