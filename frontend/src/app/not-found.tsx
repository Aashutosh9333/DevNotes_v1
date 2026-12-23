import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center px-4 py-20 text-center sm:px-6">
      <p className="font-display text-[64px] leading-none font-bold tracking-tight text-primary">
        404
      </p>
      <h1 className="mt-4 font-display text-[28px] font-bold tracking-tight text-ink">
        This page could not be found
      </h1>
      <p className="mt-3 max-w-md text-base leading-7 text-muted">
        The page you are looking for does not exist or may have been moved.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className={buttonClasses("primary", "md")}>
          Go home
        </Link>
        <Link href="/explore" className={buttonClasses("outline", "md")}>
          Explore articles
        </Link>
      </div>
    </main>
  );
}
