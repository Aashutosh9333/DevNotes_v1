import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArticleCard } from "@/components/cards/article-card";
import { ProjectCard } from "@/components/cards/project-card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE_URL } from "@/lib/format";
import { queryString, serverFetch, serverFetchList } from "@/services/api";
import type { Category, PostListItem, Project } from "@/types";

export const metadata: Metadata = {
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: {
    type: "website",
    siteName: "DEVNOTES",
    title: "DEVNOTES — Ideas. Knowledge. Engineering.",
    description:
      "Programming tutorials, software engineering notes, project walkthroughs and practical lessons.",
    url: `${SITE_URL}/`,
  },
};

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 sm:px-6">
      <section className="py-14 text-center sm:py-20">
        <Badge variant="primary">A personal knowledge platform</Badge>
        <h1 className="mx-auto mt-5 max-w-3xl font-display text-4xl font-bold tracking-tight text-ink sm:text-[56px] sm:leading-[1.1]">
          Ideas. Knowledge.{" "}
          <span className="bg-gradient-to-r from-primary to-accent-purple bg-clip-text text-transparent">
            Engineering.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted">
          Programming tutorials, software engineering notes, project walkthroughs and practical
          lessons — written from real building, not theory alone.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Link href="/explore" className={buttonClasses("primary", "lg")}>
            Explore articles <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <Link href="/projects" className={buttonClasses("outline", "lg")}>
            View projects
          </Link>
        </div>
      </section>

      <Suspense fallback={<SectionSkeleton title="Featured articles" />}>
        <FeaturedSection />
      </Suspense>
      <Suspense fallback={<SectionSkeleton title="Explore by category" />}>
        <CategorySection />
      </Suspense>
      <Suspense fallback={<SectionSkeleton title="Latest articles" />}>
        <LatestSection />
      </Suspense>
      <Suspense fallback={<SectionSkeleton title="Selected projects" />}>
        <ProjectsSection />
      </Suspense>
      <div className="pb-16" />
    </main>
  );
}

function SectionSkeleton({ title }: { title: string }) {
  return (
    <section aria-label={`Loading ${title}`} className="py-8">
      <h2 className="font-display text-[26px] font-bold tracking-tight text-ink">{title}</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-56" />
        ))}
      </div>
    </section>
  );
}

function SectionHeading({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 className="font-display text-[26px] font-bold tracking-tight text-ink">{title}</h2>
      <Link
        href={href}
        className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        {linkLabel} <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
      </Link>
    </div>
  );
}

async function FeaturedSection() {
  const { items } = await serverFetchList<PostListItem>(
    `/public/posts${queryString({ featured: true, pageSize: 3 })}`,
  );
  if (items.length === 0) return null;
  return (
    <section className="py-8">
      <SectionHeading title="Featured articles" href="/explore" linkLabel="All articles" />
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((post) => (
          <ArticleCard key={post.id} post={post} />
        ))}
      </div>
    </section>
  );
}

async function CategorySection() {
  const categories = await serverFetch<Category[]>("/public/categories");
  if (!categories || categories.length === 0) return null;
  return (
    <section className="py-8">
      <SectionHeading title="Explore by category" href="/explore" linkLabel="Browse all" />
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              href={`/explore?category=${encodeURIComponent(category.slug)}`}
              className="block h-full rounded-xl border border-border bg-surface p-5 transition-shadow hover:shadow-md"
            >
              <span
                aria-hidden
                className="block h-1.5 w-10 rounded-full"
                style={{ backgroundColor: category.color || "var(--primary)" }}
              />
              <span className="mt-3 block font-display text-base font-semibold text-ink">
                {category.name}
              </span>
              {category.description && (
                <span className="mt-1 line-clamp-2 block text-sm text-muted">
                  {category.description}
                </span>
              )}
              <span className="mt-3 block text-[13px] font-medium text-primary">
                {category.postCount} {category.postCount === 1 ? "article" : "articles"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function LatestSection() {
  const { items } = await serverFetchList<PostListItem>(
    `/public/posts${queryString({ sort: "recent", pageSize: 6 })}`,
  );
  return (
    <section className="py-8">
      <SectionHeading title="Latest articles" href="/explore" linkLabel="All articles" />
      {items.length === 0 ? (
        <EmptyState
          className="mt-5"
          title="No articles published yet"
          description="The first DEVNOTES articles are on their way. Check back soon."
        />
      ) : (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((post) => (
            <ArticleCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </section>
  );
}

async function ProjectsSection() {
  const projects = await serverFetch<Project[]>("/public/projects");
  if (!projects || projects.length === 0) return null;
  return (
    <section className="py-8">
      <SectionHeading title="Selected projects" href="/projects" linkLabel="All projects" />
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {projects.slice(0, 3).map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </div>
    </section>
  );
}
