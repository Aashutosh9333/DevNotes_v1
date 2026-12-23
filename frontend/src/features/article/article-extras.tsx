"use client";

import { Check, Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { HeadingItem } from "@/lib/content";
import { api } from "@/services/api";

/** Fire-and-forget page-view beacon, once per mount. No PII. */
export function PageViewBeacon({ path, postId }: { path: string; postId: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void api("/public/analytics/page-view", {
      method: "POST",
      csrf: false,
      body: { path, postId, referrer: document.referrer || undefined },
    }).catch(() => undefined);
  }, [path, postId]);
  return null;
}

export function ShareLinks({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const links = [
    {
      label: "Share on X",
      href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    },
    {
      label: "Share on LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    { label: "Share on WhatsApp", href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}` },
  ];

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const classes =
    "inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Share this article">
      <span className="text-[13px] font-semibold tracking-wider text-muted uppercase">Share</span>
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className={classes}
        >
          {link.label.replace("Share on ", "")}
        </a>
      ))}
      <button type="button" onClick={copyLink} className={classes}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

/**
 * Table of contents with active-section highlighting. This is the only
 * TOC hydration on the public article page: heading ids come from the
 * shared assigner (extractHeadings on the server, renderer for the
 * anchors), and an IntersectionObserver marks the section currently
 * under the sticky header. Links stay plain anchors, so the TOC works
 * before/without JS.
 */
export function ArticleToc({ headings }: { headings: HeadingItem[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        }
      },
      // Active = heading has crossed just below the sticky header and
      // is still in the top third of the viewport.
      { rootMargin: "-96px 0px -66% 0px" },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [headings]);

  return (
    <nav aria-label="Table of contents" className="sticky top-24">
      <h2 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
        On this page
      </h2>
      <ul className="mt-3 space-y-1.5 border-l border-border">
        {headings.map((heading) => {
          const active = heading.id === activeId;
          return (
            <li key={heading.id}>
              <a
                href={`#${heading.id}`}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "-ml-px block border-l-2 border-transparent py-0.5 text-[13px] leading-5 transition-colors hover:text-primary",
                  heading.level === 2 && "pl-4 font-medium",
                  heading.level === 3 && "pl-7",
                  heading.level >= 4 && "pl-10",
                  active ? "border-primary font-medium text-primary" : "text-muted",
                )}
              >
                {heading.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
