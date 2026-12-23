/** Types mirroring docs/API-CONTRACT.md exactly. */

export type PostStatus = "draft" | "published" | "scheduled" | "archived" | "trashed";

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  description: string | null;
  color: string | null;
  icon: string | null;
  sortOrder: number;
  seoTitle: string | null;
  metaDescription: string | null;
  postCount: number;
  children?: Category[];
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  postCount: number;
}

export interface MediaAsset {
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
  altText: string | null;
  createdAt: string;
  usageCount: number;
}

export interface MediaFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export interface PostAuthor {
  displayName: string;
  avatarUrl: string | null;
}

export interface PostListItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  status: PostStatus;
  authorId: string;
  coverMediaId: string | null;
  coverMedia: MediaAsset | null;
  isFeatured: boolean;
  version: number;
  readingTimeMinutes: number;
  seoTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  robotsIndex: boolean;
  robotsFollow: boolean;
  publishedAt: string | null;
  scheduledAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  categories: Category[];
  tags: Tag[];
  viewCount: number;
  author?: PostAuthor;
}

export interface Post extends PostListItem {
  contentJson: TiptapNode | null;
  related?: PostListItem[];
  author?: PostAuthor;
}

export interface Project {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  description: string | null;
  difficulty: string | null;
  techStack: string[];
  coverMediaId: string | null;
  coverMedia: MediaAsset | null;
  relatedPostId: string | null;
  relatedPost: { id: string; title: string; slug: string } | null;
  repoUrl: string | null;
  liveUrl: string | null;
  sortOrder: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SocialLinks {
  github?: string;
  linkedin?: string;
  twitter?: string;
  website?: string;
}

export interface Profile {
  userId: string;
  displayName: string;
  authorTitle: string | null;
  bio: string | null;
  avatarMediaId: string | null;
  avatarUrl: string | null;
  socialLinks: SocialLinks;
}

export interface SiteSettings {
  siteName: string;
  tagline: string | null;
  description: string | null;
  timezone: string;
  dateFormat: string;
  defaultSeoTitle: string | null;
  defaultMetaDescription: string | null;
  newsletterEnabled: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

export interface Revision {
  id: string;
  postId: string;
  version: number;
  title: string;
  createdAt: string;
}

export interface RedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  createdAt: string;
}

export interface Subscriber {
  id: string;
  email: string;
  status: string;
  consentAt: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AnalyticsOverview {
  totals: {
    published: number;
    drafts: number;
    scheduled: number;
    archived: number;
    trashed: number;
    media: number;
    subscribers: number;
    views: number;
  };
  viewsByDay: { date: string; views: number }[];
  topPosts: { id: string; title: string; slug: string; views: number }[];
  recentPosts: PostListItem[];
  recentActivity: {
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }[];
}

export interface SeoIssues {
  issues: { postId: string; title: string; slug: string; problems: string[] }[];
  summary: { totalPosts: number; postsWithIssues: number };
}
