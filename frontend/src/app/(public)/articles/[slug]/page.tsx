import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ArticleCard } from "@/components/cards/article-card";
import { ArticleStaticContent } from "@/components/content/article-static-content";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SafeImage } from "@/components/ui/safe-image";
import { ArticleToc, PageViewBeacon, ShareLinks } from "@/features/article/article-extras";
import { extractHeadings, extractPlainText, safeHref } from "@/lib/content";
import { SITE_URL, formatDate } from "@/lib/format";
import { serverFetch } from "@/services/api";
import type { Post } from "@/types";

type Params = Promise<{ slug: string }>;

// Article metadata/content come from the API at request time.
export const instant = false;

type ArticleResponse = Post & { redirectTo?: string };

// cache(): generateMetadata and the page body share one API fetch.
const fetchArticle = cache(async (slug: string): Promise<ArticleResponse | null> => {
  return serverFetch<ArticleResponse>(`/public/posts/${encodeURIComponent(slug)}`);
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchArticle(slug);
  // notFound() here, before any shell streams, so a missing slug returns
  // a real HTTP 404 instead of a soft-404 (200 + themed page).
  if (!post) notFound();
  if (post.redirectTo) {
    return { title: "Article — DEVNOTES" };
  }
  const title = post.seoTitle || post.title;
  const fallbackDescription = extractPlainText(post.contentJson, 155);
  const description = post.metaDescription || post.excerpt || fallbackDescription || undefined;
  const canonical =
    safeHref(post.canonicalUrl)?.startsWith("http")
      ? (safeHref(post.canonicalUrl) as string)
      : `${SITE_URL}/articles/${post.slug}`;
  return {
    title: `${title} — DEVNOTES`,
    description,
    alternates: { canonical },
    robots: { index: post.robotsIndex, follow: post.robotsFollow },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      publishedTime: post.publishedAt ?? undefined,
      modifiedTime: post.updatedAt,
      authors: post.author ? [post.author.displayName] : undefined,
      images: post.coverMedia ? [{ url: post.coverMedia.url }] : undefined,
    },
    twitter: {
      card: post.coverMedia ? "summary_large_image" : "summary",
      title,
      description,
      images: post.coverMedia ? [post.coverMedia.url] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const post = await fetchArticle(slug);
  if (post?.redirectTo) redirect(post.redirectTo);
  if (!post) notFound();

  const headings = extractHeadings(post.contentJson);
  const articleUrl = `${SITE_URL}/articles/${post.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.metaDescription || post.excerpt || undefined,
    image: post.coverMedia ? [post.coverMedia.url] : undefined,
    datePublished: post.publishedAt ?? undefined,
    dateModified: post.updatedAt,
    author: post.author
      ? { "@type": "Person", name: post.author.displayName }
      : { "@type": "Organization", name: "DEVNOTES" },
    mainEntityOfPage: articleUrl,
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <PageViewBeacon path={`/articles/${post.slug}`} postId={post.id} />

      <div className="mx-auto max-w-[760px]">
        <div className="flex flex-wrap gap-2">
          {post.categories.map((category) => (
            <Link key={category.id} href={`/explore?category=${encodeURIComponent(category.slug)}`}>
              <Badge variant="primary">{category.name}</Badge>
            </Link>
          ))}
          {post.isFeatured && <Badge variant="warning">Featured</Badge>}
        </div>
        <h1 className="mt-4 font-display text-[34px] leading-tight font-bold tracking-tight text-ink sm:text-[42px]">
          {post.title}
        </h1>
        {post.excerpt && <p className="mt-3 text-lg leading-8 text-muted">{post.excerpt}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-3 border-y border-border py-4 text-sm text-muted">
          {post.author?.avatarUrl ? (
            <SafeImage src={post.author.avatarUrl} alt="" className="h-10 w-10 rounded-full" />
          ) : (
            <Avatar name={post.author?.displayName ?? "DEVNOTES"} className="h-10 w-10" />
          )}
          <div className="leading-tight">
            <p className="font-semibold text-ink">{post.author?.displayName ?? "DEVNOTES"}</p>
            <p>
              <time dateTime={post.publishedAt ?? post.createdAt}>
                {formatDate(post.publishedAt ?? post.createdAt)}
              </time>
            </p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4" strokeWidth={1.5} />
            {post.readingTimeMinutes} min read
          </span>
        </div>

        {post.coverMedia && (
          <figure className="mt-8">
            <SafeImage
              src={post.coverMedia.url}
              alt={post.coverMedia.altText ?? ""}
              priority
              width={post.coverMedia.width ?? undefined}
              height={post.coverMedia.height ?? undefined}
              className="w-full rounded-2xl border border-border"
            />
            {post.coverMedia.altText && (
              <figcaption className="mt-2 text-center text-[13px] text-muted">
                {post.coverMedia.altText}
              </figcaption>
            )}
          </figure>
        )}
      </div>

      <div className="mx-auto mt-4 grid max-w-[1020px] gap-10 lg:grid-cols-[minmax(0,760px)_220px]">
        <article className="min-w-0">
          <ArticleStaticContent doc={post.contentJson} />

          {post.tags.length > 0 && (
            <ul className="mt-10 flex flex-wrap gap-2" aria-label="Tags">
              {post.tags.map((tag) => (
                <li key={tag.id}>
                  <Link href={`/explore?tag=${encodeURIComponent(tag.slug)}`}>
                    <Badge variant="outline" className="px-3 py-1 text-[12px] normal-case">
                      #{tag.name}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 border-t border-border pt-6">
            <ShareLinks url={articleUrl} title={post.title} />
          </div>

          {post.author && (
            <section
              className="mt-8 flex items-start gap-4 rounded-2xl border border-border bg-surface p-6"
              aria-label="About the author"
            >
              {post.author.avatarUrl ? (
                <SafeImage
                  src={post.author.avatarUrl}
                  alt=""
                  className="h-14 w-14 shrink-0 rounded-full"
                />
              ) : (
                <Avatar name={post.author.displayName} className="h-14 w-14 shrink-0 text-lg" />
              )}
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                  Written by
                </p>
                <h2 className="font-display text-lg font-semibold text-ink">
                  {post.author.displayName}
                </h2>
                <Link href="/about" className="text-sm font-medium text-primary hover:underline">
                  More about the author
                </Link>
              </div>
            </section>
          )}
        </article>

        {headings.length > 1 && (
          <aside className="hidden lg:block">
            <ArticleToc headings={headings} />
          </aside>
        )}
      </div>

      {post.related && post.related.length > 0 && (
        <section className="mx-auto mt-16 max-w-[1020px]">
          <h2 className="font-display text-[26px] font-bold tracking-tight text-ink">
            Related articles
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {post.related.map((related) => (
              <ArticleCard key={related.id} post={related} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
