import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AuthGuard, AuthProvider } from "@/components/auth/auth-provider";
import { AdminShell } from "@/components/layout/admin-shell";
import { Skeleton } from "@/components/ui/skeleton";

// Auth-gated studio: routes render at request time, no static shell.
export const instant = false;

/**
 * Dynamic marker (Next 16 cache-components): the auth guard blocks the
 * page body during prerender, so the marker must live in the layout,
 * outside the guard, for dynamic admin routes to build.
 */
async function Connection() {
  await connection();
  return null;
}

export default function AdminStudioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <Connection />
      </Suspense>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
            <Skeleton className="h-8 w-48" />
          </div>
        }
      >
        <AuthProvider>
          <AuthGuard>
            <AdminShell>{children}</AdminShell>
          </AuthGuard>
        </AuthProvider>
      </Suspense>
    </>
  );
}
