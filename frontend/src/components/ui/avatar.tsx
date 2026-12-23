import { cn } from "@/lib/cn";

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      aria-label={name}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-full bg-pill text-[13px] font-semibold text-primary",
        className,
      )}
    >
      {initials}
    </span>
  );
}
