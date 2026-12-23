import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type BadgeVariant = "default" | "primary" | "success" | "warning" | "error" | "outline";

const variantClasses: Record<BadgeVariant, string> = {
  default: "bg-surface-subtle text-muted",
  primary: "bg-pill text-primary-strong",
  success: "bg-success-soft text-success-strong",
  warning: "bg-warning-soft text-warning-strong",
  error: "bg-error-soft text-error-strong",
  outline: "border border-border text-muted",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = "default", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
