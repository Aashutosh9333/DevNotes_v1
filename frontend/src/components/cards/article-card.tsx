import { Clock } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SafeImage } from "@/components/ui/safe-image";
import { formatDate } from "@/lib/format";
import type { PostListItem } from "@/types";

export function ArticleCard({ post }: { post: PostListItem }) {
  const category = post.categories[0];
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_3px_rgba(23,25,35,0.04)] transition-shadow hover:shadow-md">
      {post.coverMedia && (
        <Link href={`/articles/${post.slug}`} aria-hidden tabIndex={-1}>
          <SafeImage
            src={post.coverMedia.url}
            alt={post.coverMedia.altText ?? ""}
            className="aspect-[16/9] w-full"
          />
        </Link>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          {category && <Badge variant="primary">{category.name}</Badge>}
          {post.isFeatured && <Badge variant="warning">Featured</Badge>}
        </div>
        <h3 className="mt-3 font-display text-lg leading-snug font-semibold text-ink">
          <Link
            href={`/articles/${post.slug}`}
            className="transition-colors group-hover:text-primary"
          >
            {post.title}
          </Link>
        </h3>
        {post.excerpt && (
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{post.excerpt}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-4 text-[13px] text-muted">
          {post.author && <Avatar name={post.author.displayName} className="h-6 w-6 text-[10px]" />}
          <span className="max-w-[10rem] truncate">{post.author?.displayName ?? "DEVNOTES"}</span>
          <span aria-hidden>·</span>
          <time className="whitespace-nowrap" dateTime={post.publishedAt ?? post.createdAt}>
            {formatDate(post.publishedAt ?? post.createdAt)}
          </time>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
            {post.readingTimeMinutes} min
          </span>
        </div>
      </div>
    </article>
  );
}
