"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { SafeImage } from "@/components/ui/safe-image";
import { cn } from "@/lib/cn";

/** Tiny click-to-zoom lightbox leaf island for published article images. */
export function ImageLightbox({
  src,
  alt,
  caption = null,
  className,
}: {
  src: string;
  alt: string;
  caption?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={alt ? `Zoom image: ${alt}` : "Zoom image"}
        className="block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-primary"
      >
        <SafeImage src={src} alt={alt} className={cn("rounded-xl border border-border", className)} />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={caption || alt || "Image preview"}
        className="max-w-5xl"
      >
        <div className="flex max-h-[80vh] items-center justify-center overflow-auto">
          <SafeImage src={src} alt={alt} className="max-h-[75vh] w-auto rounded-lg" />
        </div>
      </Dialog>
    </>
  );
}
