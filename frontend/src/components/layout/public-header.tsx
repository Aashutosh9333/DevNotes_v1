"use client";

import { Menu, PenLine, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { buttonClasses } from "@/components/ui/button";
import { publicNav } from "@/lib/navigation";
import { cn } from "@/lib/cn";

export function PublicHeader() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Read the category query client-side instead of useSearchParams:
  // useSearchParams would force a Suspense boundary around the header in
  // the public layout, streaming the shell before an article page can
  // return a real HTTP 404 for a missing slug.
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  useEffect(() => {
    const read = () =>
      setActiveCategory(new URLSearchParams(window.location.search).get("category"));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [pathname]);

  // Exactly one nav item is active: query-param items (category links)
  // match only when that category is selected; plain /explore matches
  // only with no category selected.
  function isActive(href: string): boolean {
    const [path, query] = href.split("?");
    if (path === "/") return pathname === "/";
    if (pathname !== path && !pathname.startsWith(`${path}/`)) return false;
    const category = query ? new URLSearchParams(query).get("category") : null;
    if (category) return activeCategory === category;
    if (path === "/explore") return !activeCategory;
    return true;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-4 px-4 sm:px-6">
        <Logo />

        <nav aria-label="Primary" className="ml-6 hidden items-center gap-1 lg:flex">
          {publicNav.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-100",
                  active ? "text-primary" : "text-muted hover:bg-surface-subtle hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Search articles (Ctrl+K)"
            onClick={() => window.dispatchEvent(new Event("devnotes:open-search"))}
            className={cn(buttonClasses("ghost", "icon"), "hidden sm:inline-flex")}
          >
            <Search className="h-5 w-5" strokeWidth={1.5} />
          </button>
          <kbd className="hidden rounded-md border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted xl:block">
            ⌘K
          </kbd>
          <ThemeToggle />
          <Link
            href="/admin/editor/new"
            className={cn(buttonClasses("primary", "md"), "hidden md:inline-flex")}
          >
            <PenLine className="h-4 w-4" strokeWidth={1.5} />
            Write
          </Link>
          <Link
            href="/admin/login"
            className={cn(buttonClasses("outline", "md"), "hidden md:inline-flex")}
          >
            Sign In
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen((value) => !value)}
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? "Close menu" : "Open menu"}
            className={cn(buttonClasses("ghost", "icon"), "lg:hidden")}
          >
            {drawerOpen ? (
              <X className="h-5 w-5" strokeWidth={1.5} />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {drawerOpen && (
        <nav aria-label="Mobile" className="border-t border-border bg-surface px-4 py-3 lg:hidden">
          <ul className="flex flex-col">
            {publicNav.map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={cn(
                    "block rounded-lg px-3 py-2.5 text-[15px] font-medium hover:bg-surface-subtle",
                    isActive(item.href) ? "text-primary" : "text-ink",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="mt-2 flex gap-2 px-1 pb-1">
              <Link
                href="/admin/editor/new"
                className={cn(buttonClasses("primary", "md"), "flex-1")}
              >
                <PenLine className="h-4 w-4" strokeWidth={1.5} />
                Write
              </Link>
              <Link href="/admin/login" className={cn(buttonClasses("outline", "md"), "flex-1")}>
                Sign In
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
