import {
  ChartNoAxesColumn,
  FileText,
  Images,
  LayoutDashboard,
  PenLine,
  Settings,
  Tags,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
}

export const publicNav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Explore", href: "/explore" },
  { label: "Programming", href: "/explore?category=programming" },
  { label: "Engineering", href: "/explore?category=engineering" },
  { label: "Projects", href: "/projects" },
  { label: "Life Lessons", href: "/explore?category=life-lessons" },
];

export interface AdminNavItem extends NavItem {
  icon: LucideIcon;
}

export const adminNav: AdminNavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Writing Studio", href: "/admin/editor/new", icon: PenLine },
  { label: "My Articles", href: "/admin/articles", icon: FileText },
  { label: "Media Library", href: "/admin/media", icon: Images },
  { label: "SEO Manager", href: "/admin/seo", icon: ChartNoAxesColumn },
  { label: "Categories & Tags", href: "/admin/taxonomy", icon: Tags },
  { label: "Profile & Settings", href: "/admin/settings", icon: Settings },
];
