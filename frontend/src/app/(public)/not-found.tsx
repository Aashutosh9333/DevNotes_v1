import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function PublicNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center px-4 py-20 text-center sm:px-6">
      <p className="font-display text-[64px] leading-none font-bold tracking-tight text-primary">
        404
      </p>
      <h1 className="mt-4 font-display text-[28px] font-bold tracking-tight text-ink">
        This page could not be found
      </h1>
      <p className="mt-3 max-w-md text-base leading-7 text-muted">
        The article may have been moved, renamed or unpublished. Try exploring the latest notes
        instead.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/explore" className={buttonClasses("primary", "md")}>
          Explore articles
        </Link>
        <Link href="/" className={buttonClasses("outline", "md")}>
          Go home
        </Link>
      </div>
    </main>
  );
}
