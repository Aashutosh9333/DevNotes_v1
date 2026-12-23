import { Badge, type BadgeVariant } from "@/components/ui/badge";
import type { PostStatus } from "@/types";

const variants: Record<PostStatus, BadgeVariant> = {
  published: "success",
  draft: "default",
  scheduled: "warning",
  archived: "outline",
  trashed: "error",
};

export function StatusBadge({ status }: { status: PostStatus }) {
  return <Badge variant={variants[status]}>{status}</Badge>;
}
