"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CopyrightYear } from "@/components/layout/copyright-year";
import { Logo } from "@/components/layout/logo";
import { NewsletterForm } from "@/components/newsletter-form";
import { api } from "@/services/api";
import type { SiteSettings } from "@/types";

const columns: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Explore",
    links: [
      { label: "All articles", href: "/explore" },
      { label: "Programming", href: "/explore?category=programming" },
      { label: "Engineering", href: "/explore?category=engineering" },
      { label: "Projects", href: "/projects" },
    ],
  },
  {
    title: "Publication",
    links: [
      { label: "About DEVNOTES", href: "/about" },
      { label: "Life Lessons", href: "/explore?category=life-lessons" },
    ],
  },
  {
    title: "Creator",
    links: [
      { label: "Sign In", href: "/admin/login" },
      { label: "Admin Studio", href: "/admin" },
      { label: "Write", href: "/admin/editor/new" },
    ],
  },
];

export function PublicFooter() {
  // Client-side settings read: an async server footer in the public
  // layout would need a Suspense boundary, whose streamed shell turns
  // missing-article 404s into soft-404s (HTTP 200). Newsletter block
  // renders only once we know it is enabled, so a disabled newsletter
  // never flashes.
  const [newsletterEnabled, setNewsletterEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    api<{ settings: SiteSettings }>("/public/settings", { csrf: false })
      .then((data) => {
        if (!cancelled) setNewsletterEnabled(data.settings.newsletterEnabled ?? true);
      })
      .catch(() => {
        if (!cancelled) setNewsletterEnabled(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <footer className="mt-auto">
      {newsletterEnabled && (
      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
        <section
          aria-label="Newsletter"
          className="rounded-2xl border border-border bg-surface px-6 py-8 text-center shadow-[0_1px_3px_rgba(23,25,35,0.04)]"
        >
          <h2 className="font-display text-[22px] font-semibold text-ink">
            Engineering notes, worth your inbox
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            New tutorials, project walkthroughs and practical lessons. No spam, unsubscribe anytime.
          </p>
          <div className="mt-5">
            <NewsletterForm id="footer-newsletter-email" />
          </div>
        </section>
      </div>
      )}

      <div className="mt-12 border-t border-border bg-surface">
        <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted">
              A personal knowledge platform for programming, software engineering, projects and
              practical learning.
            </p>
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {column.title}
              </h3>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted transition-colors hover:text-ink"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="border-t border-border">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center justify-between gap-2 px-4 py-5 text-[13px] text-muted sm:flex-row sm:px-6">
            <p>
              © <CopyrightYear /> DEVNOTES. Ideas. Knowledge. Engineering.
            </p>
            <p>Built with Next.js, Express and PostgreSQL.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
