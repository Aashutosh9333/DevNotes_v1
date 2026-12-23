import Link from "next/link";
import { cn } from "@/lib/cn";

/** DEVNOTES wordmark: blue-to-purple angle brackets + bold uppercase name. */
export function Logo({
  href = "/",
  subtitle = true,
  className,
}: {
  href?: string;
  subtitle?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2.5", className)}
      aria-label="DEVNOTES home"
    >
      <span
        aria-hidden
        className="bg-gradient-to-br from-primary to-accent-purple bg-clip-text font-mono text-xl font-bold text-transparent"
      >
        &lt;&gt;
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-bold tracking-wide text-ink">DEVNOTES</span>
        {subtitle && (
          <span className="mt-0.5 text-[10px] text-muted">Ideas. Knowledge. Engineering.</span>
        )}
      </span>
    </Link>
  );
}
