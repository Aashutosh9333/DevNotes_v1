// Response mappers: Prisma rows -> exact API contract shapes.
// Structural types (not generated-client types) keep these decoupled.

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  description: string;
  color: string;
  icon: string;
  sortOrder: number;
  seoTitle: string;
  metaDescription: string;
  _count?: { posts: number };
}

export interface TagRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  _count?: { posts: number };
}

export interface MediaRow {
  id: string;
  folderId: string | null;
  filename: string;
  originalName: string;
  provider: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string;
  createdAt: Date;
}

export function mapCategory(c: CategoryRow, children?: unknown[]) {
  const base = {
    id: c.id,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId,
    description: c.description,
    color: c.color,
    icon: c.icon,
    sortOrder: c.sortOrder,
    seoTitle: c.seoTitle,
    metaDescription: c.metaDescription,
    postCount: c._count?.posts ?? 0,
  };
  return children ? { ...base, children } : base;
}

/** Build nested category tree from a flat list (roots have parentId null). */
export function categoryTree(rows: CategoryRow[]): unknown[] {
  const byParent = new Map<string | null, CategoryRow[]>();
  for (const r of rows) {
    const list = byParent.get(r.parentId) ?? [];
    list.push(r);
    byParent.set(r.parentId, list);
  }
  const build = (parentId: string | null): unknown[] =>
    (byParent.get(parentId) ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((r) => mapCategory(r, build(r.id)));
  return build(null);
}

export function mapTag(t: TagRow) {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    description: t.description,
    postCount: t._count?.posts ?? 0,
  };
}

export function mapMedia(m: MediaRow, usageCount = 0) {
  return {
    id: m.id,
    folderId: m.folderId,
    filename: m.filename,
    originalName: m.originalName,
    provider: m.provider,
    url: m.url,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    width: m.width,
    height: m.height,
    altText: m.altText,
    createdAt: m.createdAt.toISOString(),
    usageCount,
  };
}

export interface PostRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  contentJson?: unknown;
  status: string;
  authorId: string;
  coverMediaId: string | null;
  coverMedia: MediaRow | null;
  isFeatured: boolean;
  version: number;
  readingTimeMinutes: number;
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  robotsIndex: boolean;
  robotsFollow: boolean;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  categories: { category: CategoryRow }[];
  tags: { tag: TagRow }[];
  _count?: { pageViews: number };
  author?: {
    profile: {
      displayName: string;
      avatarMedia: { url: string } | null;
    } | null;
  };
}

export const postInclude = {
  coverMedia: true,
  categories: { include: { category: { include: { _count: { select: { posts: true } } } } } },
  tags: { include: { tag: { include: { _count: { select: { posts: true } } } } } },
  _count: { select: { pageViews: true } },
  author: {
    select: {
      profile: {
        select: { displayName: true, avatarMedia: { select: { url: true } } },
      },
    },
  },
} as const;

/**
 * List/overview select: every field mapPost needs EXCEPT the heavy
 * contentJson/contentText columns, so list endpoints never load article
 * bodies from Postgres just to render cards/tables.
 */
export const postListSelect = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  status: true,
  authorId: true,
  coverMediaId: true,
  coverMedia: true,
  isFeatured: true,
  version: true,
  readingTimeMinutes: true,
  seoTitle: true,
  metaDescription: true,
  canonicalUrl: true,
  robotsIndex: true,
  robotsFollow: true,
  publishedAt: true,
  scheduledAt: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  categories: { include: { category: { include: { _count: { select: { posts: true } } } } } },
  tags: { include: { tag: { include: { _count: { select: { posts: true } } } } } },
  _count: { select: { pageViews: true } },
  author: {
    select: {
      profile: {
        select: { displayName: true, avatarMedia: { select: { url: true } } },
      },
    },
  },
} as const;

export function mapPost(p: PostRow, opts: { full?: boolean; withAuthor?: boolean } = {}) {
  const base: Record<string, unknown> = {
    id: p.id,
    title: p.title,
    slug: p.slug,
    excerpt: p.excerpt,
    status: p.status,
    authorId: p.authorId,
    coverMediaId: p.coverMediaId,
    coverMedia: p.coverMedia ? mapMedia(p.coverMedia) : null,
    isFeatured: p.isFeatured,
    version: p.version,
    readingTimeMinutes: p.readingTimeMinutes,
    seoTitle: p.seoTitle,
    metaDescription: p.metaDescription,
    canonicalUrl: p.canonicalUrl,
    robotsIndex: p.robotsIndex,
    robotsFollow: p.robotsFollow,
    publishedAt: p.publishedAt?.toISOString() ?? null,
    scheduledAt: p.scheduledAt?.toISOString() ?? null,
    deletedAt: p.deletedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    categories: p.categories.map((c) => mapCategory(c.category)),
    tags: p.tags.map((t) => mapTag(t.tag)),
    viewCount: p._count?.pageViews ?? 0,
  };
  if (opts.full) base.contentJson = p.contentJson;
  if (opts.withAuthor) {
    base.author = {
      displayName: p.author?.profile?.displayName ?? "",
      avatarUrl: p.author?.profile?.avatarMedia?.url ?? null,
    };
  }
  return base;
}

export interface ProjectRow {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  difficulty: string;
  techStack: string[];
  coverMediaId: string | null;
  coverMedia: MediaRow | null;
  relatedPostId: string | null;
  relatedPost: { id: string; title: string; slug: string } | null;
  repoUrl: string;
  liveUrl: string;
  sortOrder: number;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const projectInclude = {
  coverMedia: true,
  relatedPost: { select: { id: true, title: true, slug: true } },
} as const;

export function mapProject(p: ProjectRow) {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    summary: p.summary,
    description: p.description,
    difficulty: p.difficulty,
    techStack: p.techStack,
    coverMediaId: p.coverMediaId,
    coverMedia: p.coverMedia ? mapMedia(p.coverMedia) : null,
    relatedPostId: p.relatedPostId,
    relatedPost: p.relatedPost,
    repoUrl: p.repoUrl,
    liveUrl: p.liveUrl,
    sortOrder: p.sortOrder,
    isPublished: p.isPublished,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export interface ProfileRow {
  userId: string;
  displayName: string;
  authorTitle: string;
  bio: string;
  avatarMediaId: string | null;
  avatarMedia: { url: string } | null;
  socialLinks: unknown;
}

export const profileInclude = { avatarMedia: { select: { url: true } } } as const;

export function mapProfile(p: ProfileRow) {
  const links =
    typeof p.socialLinks === "object" && p.socialLinks !== null
      ? (p.socialLinks as Record<string, unknown>)
      : {};
  return {
    userId: p.userId,
    displayName: p.displayName,
    authorTitle: p.authorTitle,
    bio: p.bio,
    avatarMediaId: p.avatarMediaId,
    avatarUrl: p.avatarMedia?.url ?? null,
    socialLinks: {
      ...(typeof links.github === "string" ? { github: links.github } : {}),
      ...(typeof links.linkedin === "string" ? { linkedin: links.linkedin } : {}),
      ...(typeof links.twitter === "string" ? { twitter: links.twitter } : {}),
      ...(typeof links.website === "string" ? { website: links.website } : {}),
    },
  };
}
