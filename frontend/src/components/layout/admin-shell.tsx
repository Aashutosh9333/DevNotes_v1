"use client";

import { Eye, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useState, type ReactNode } from "react";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

/**
 * Admin Studio shell (blueprint §4.3): fixed 240px sidebar on desktop,
 * collapsible drawer on mobile, 60px top bar, scrollable workspace.
 * Rendered inside AuthProvider + AuthGuard (see admin/(studio)/layout).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const router = useRouter();
  const { user, profile } = useAuth();

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-surface lg:block">
        <AdminSidebar />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-ink/40"
          />
          <aside className="absolute inset-y-0 left-0 w-64 bg-surface shadow-xl">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setDrawerOpen(false)}
              className={cn(buttonClasses("ghost", "icon"), "absolute top-3 right-3")}
            >
              <X className="h-5 w-5" strokeWidth={1.5} />
            </button>
            <AdminSidebar onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[60px] items-center gap-2 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            className={cn(buttonClasses("ghost", "icon"), "lg:hidden")}
          >
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          </button>

          <div className="relative hidden max-w-xs flex-1 sm:block">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
              strokeWidth={1.5}
            />
            <form
              onSubmit={(event) => {
                event.preventDefault();
                router.push(
                  search.trim()
                    ? `/admin/articles?search=${encodeURIComponent(search.trim())}`
                    : "/admin/articles",
                );
              }}
            >
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search articles…"
                aria-label="Search articles"
                className="pl-9"
              />
            </form>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <ThemeToggle />
            <Link href="/" className={cn(buttonClasses("outline", "md"), "hidden md:inline-flex")}>
              <Eye className="h-4 w-4" strokeWidth={1.5} />
              View Website
            </Link>
            <Avatar name={profile?.displayName ?? user?.email ?? "Admin"} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
