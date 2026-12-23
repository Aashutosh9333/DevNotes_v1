import MediaLibraryView from "@/features/admin/media-view";

// Auth-gated admin route: client view behind AuthGuard, no static shell
// to prerender. instant=false opts out of instant-navigation validation
// (the segment is dropped while the guard blocks rendering in dev).
export const instant = false;

export default function MediaLibraryPage() {
  return <MediaLibraryView />;
}
