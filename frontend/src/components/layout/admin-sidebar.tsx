"use client";

import { Eye, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Logo } from "@/components/layout/logo";
import { Badge } from "@/components/ui/badge";
import { adminNav } from "@/lib/navigation";
import { cn } from "@/lib/cn";

export function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, profile, logout } = useAuth();

  async function handleLogout() {
    await logout();
    onNavigate?.();
    window.location.replace("/admin/login");
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-5 py-4">
        <Logo href="/admin" subtitle={false} />
        <Badge variant="primary" className="mt-2.5 text-[9px]">
          Admin Studio
        </Badge>
      </div>

      <nav aria-label="Admin Studio" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {adminNav.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : item.href === "/admin/editor/new"
                  ? pathname.startsWith("/admin/editor/")
                  : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-100",
                    active
                      ? "bg-pill text-primary-strong"
                      : "text-muted hover:bg-surface-subtle hover:text-ink",
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.5} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-border px-3 py-3">
        {(profile?.displayName || user?.email) && (
          <p className="truncate px-3 pb-2 text-[13px] text-muted">
            {profile?.displayName ?? user?.email}
          </p>
        )}
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-ink"
        >
          <Eye className="h-[18px] w-[18px]" strokeWidth={1.5} />
          View Website
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-ink"
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={1.5} />
          Log out
        </button>
      </div>
    </div>
  );
}
