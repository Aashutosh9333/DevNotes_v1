import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectsBrowser } from "@/features/projects/projects-browser";
import { SITE_URL } from "@/lib/format";
import { serverFetch } from "@/services/api";
import type { Project } from "@/types";

export const metadata: Metadata = {
  title: "Projects — DEVNOTES",
  description: "Shipped products and build walkthroughs from DEVNOTES.",
  alternates: { canonical: `${SITE_URL}/projects` },
  openGraph: {
    type: "website",
    siteName: "DEVNOTES",
    title: "Projects — DEVNOTES",
    description: "Shipped products and build walkthroughs from DEVNOTES.",
    url: `${SITE_URL}/projects`,
  },
};

export default function ProjectsPage() {
  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-10 sm:px-6">
      <h1 className="font-display text-[32px] font-bold tracking-tight text-ink">Projects</h1>
      <p className="mt-1 text-muted">
        Real products, built end to end — with the notes to prove it.
      </p>
      <div className="mt-8">
        <Suspense
          fallback={
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading projects">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-64" />
              ))}
            </div>
          }
        >
          <ProjectsSection />
        </Suspense>
      </div>
    </main>
  );
}

async function ProjectsSection() {
  const projects = await serverFetch<Project[]>("/public/projects");
  return <ProjectsBrowser projects={projects ?? []} />;
}
