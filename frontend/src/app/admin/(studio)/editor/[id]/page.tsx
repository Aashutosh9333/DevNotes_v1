import { Suspense } from "react";
import { LoadingRows } from "@/components/admin/page-heading";
import { WritingStudio } from "@/features/editor/writing-studio";

// Auth-gated, per-article route: no static shell to prerender.
export const instant = false;

export default function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <EditorLoader params={params} />
    </Suspense>
  );
}

async function EditorLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WritingStudio postId={id} />;
}
