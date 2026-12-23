import { cn } from "@/lib/cn";

/**
 * Plain <img> for API-served media: URLs come from the backend
 * (local disk in dev, Cloudinary in production), so next/image's
 * remote-pattern allowlist cannot be fixed ahead of time.
 * width/height reserve layout space (no CLS); priority marks the
 * LCP image eager with high fetch priority instead of lazy.
 */
export function SafeImage({
  src,
  alt,
  className,
  priority = false,
  width,
  height,
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  width?: number;
  height?: number;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      className={cn("object-cover", className)}
    />
  );
}
