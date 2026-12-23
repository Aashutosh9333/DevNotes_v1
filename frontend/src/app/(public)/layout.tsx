import type { ReactNode } from "react";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { SearchModal } from "@/components/layout/search-modal";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* No Suspense around header/footer: a streamed shell here would
          commit HTTP 200 before a missing article can return a real
          404 (soft-404). Header/footer avoid useSearchParams and
          server data fetches for the same reason. */}
      <PublicHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <PublicFooter />
      <SearchModal />
    </>
  );
}
