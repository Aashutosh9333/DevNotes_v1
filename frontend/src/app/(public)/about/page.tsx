import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SafeImage } from "@/components/ui/safe-image";
import { Skeleton } from "@/components/ui/skeleton";
import { serverFetch } from "@/services/api";
import type { Profile, SiteSettings } from "@/types";
import { safeHref } from "@/lib/content";
import { SITE_URL } from "@/lib/format";

export const metadata: Metadata = {
  title: "About — DEVNOTES",
  description: "About DEVNOTES and its author: programming, engineering and practical learning.",
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: {
    type: "website",
    siteName: "DEVNOTES",
    title: "About — DEVNOTES",
    description: "About DEVNOTES and its author: programming, engineering and practical learning.",
    url: `${SITE_URL}/about`,
  },
};

const pillars = [
  {
    title: "Programming",
    text: "Languages, frameworks and tools explained through working code — JavaScript, React, Node.js and the modern web stack.",
  },
  {
    title: "Engineering",
    text: "System design, databases, APIs and the trade-offs behind real products, written the way they are actually built.",
  },
  {
    title: "Projects",
    text: "Full build walkthroughs of shipped products: decisions, mistakes, fixes and what would change next time.",
  },
  {
    title: "Life Lessons",
    text: "Career notes, study systems and practical lessons from learning in public as an early-career engineer.",
  },
];

export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-[900px] flex-1 px-4 py-12 sm:px-6">
      <Badge variant="primary">About DEVNOTES</Badge>
      <h1 className="mt-4 font-display text-[36px] leading-tight font-bold tracking-tight text-ink">
        Notes from building real software.
      </h1>
      <Suspense
        fallback={
          <div className="mt-8 space-y-3" aria-label="Loading profile">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        }
      >
        <ProfileSection />
      </Suspense>

      <section className="mt-12">
        <h2 className="font-display text-[26px] font-bold tracking-tight text-ink">
          What you will find here
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {pillars.map((pillar) => (
            <Card key={pillar.title} className="p-5">
              <h3 className="font-display text-base font-semibold text-ink">{pillar.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted">{pillar.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-2xl border border-border bg-surface p-6 text-center">
        <h2 className="font-display text-xl font-semibold text-ink">Start reading</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          Browse the latest articles or jump into a project walkthrough.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/explore" className={buttonClasses("primary", "md")}>
            Explore articles
          </Link>
          <Link href="/projects" className={buttonClasses("outline", "md")}>
            View projects
          </Link>
        </div>
      </section>
    </main>
  );
}

async function ProfileSection() {
  const data = await serverFetch<{ settings: SiteSettings; profile: Profile | null }>(
    "/public/settings",
  );
  const profile = data?.profile;
  const settings = data?.settings;
  const socials = profile?.socialLinks ?? {};
  const socialEntries = (
    [
      ["GitHub", socials.github],
      ["LinkedIn", socials.linkedin],
      ["Twitter / X", socials.twitter],
      ["Website", socials.website],
    ] as const
  ).flatMap(([label, url]) => { const href = safeHref(url); return href ? [[label, href] as const] : []; });

  return (
    <div className="mt-8">
      {settings?.description && (
        <p className="text-base leading-7 text-ink/90">{settings.description}</p>
      )}
      {profile ? (
        <Card className="mt-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-start">
          {profile.avatarUrl ? (
            <SafeImage
              src={profile.avatarUrl}
              alt={profile.displayName}
              className="h-20 w-20 shrink-0 rounded-full border border-border"
            />
          ) : (
            <Avatar name={profile.displayName} className="h-20 w-20 shrink-0 text-2xl" />
          )}
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-ink">{profile.displayName}</h2>
            {profile.authorTitle && (
              <p className="text-sm font-medium text-primary">{profile.authorTitle}</p>
            )}
            {profile.bio && <p className="mt-2 text-sm leading-6 text-muted">{profile.bio}</p>}
            {socialEntries.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {socialEntries.map(([label, url]) => (
                  <li key={label}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClasses("outline", "sm")}
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      ) : (
        <p className="mt-4 leading-7 text-muted">
          DEVNOTES is a single-author publication. The author profile will appear here once it is
          set up in Admin Studio.
        </p>
      )}
    </div>
  );
}
