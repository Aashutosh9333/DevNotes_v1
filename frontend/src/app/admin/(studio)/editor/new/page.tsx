import { WritingStudio } from "@/features/editor/writing-studio";

/**
 * New article: renders the studio with no postId. No database row is
 * created until the first save/typing autosave (see WritingStudio).
 */
// Auth-gated admin route: no static shell to prerender.
export const instant = false;

export default function NewArticlePage() {
  return <WritingStudio />;
}
