import { prisma } from "./prisma";

export interface SiteSettings {
  siteName: string;
  tagline: string;
  description: string;
  timezone: string;
  dateFormat: string;
  defaultSeoTitle: string;
  defaultMetaDescription: string;
  newsletterEnabled: boolean;
}

export const siteSettingsDefaults: SiteSettings = {
  siteName: "DEVNOTES",
  tagline: "Notes on building software, one article at a time.",
  description: "A single-author knowledge base on programming, engineering and real projects.",
  timezone: "Asia/Kolkata",
  dateFormat: "dd MMM yyyy",
  defaultSeoTitle: "DEVNOTES",
  defaultMetaDescription: "Articles on programming, engineering and building real products.",
  newsletterEnabled: true,
};

export const siteSettingKeys = Object.keys(siteSettingsDefaults) as (keyof SiteSettings)[];

// Short-TTL in-process cache: settings are read on public requests
// (footer/newsletter) but change rarely; updateSiteSettings invalidates.
let settingsCache: { value: SiteSettings; expiresAt: number } | null = null;
const SETTINGS_TTL_MS = 30_000;

export async function getSiteSettings(): Promise<SiteSettings> {
  if (settingsCache && settingsCache.expiresAt > Date.now()) {
    return settingsCache.value;
  }
  const rows = await prisma.siteSetting.findMany({
    where: { key: { in: siteSettingKeys as string[] } },
  });
  const result = { ...siteSettingsDefaults };
  for (const row of rows) {
    const key = row.key as keyof SiteSettings;
    if (key in result && typeof row.valueJson === typeof result[key]) {
      (result as Record<string, unknown>)[key] = row.valueJson;
    }
  }
  settingsCache = { value: result, expiresAt: Date.now() + SETTINGS_TTL_MS };
  return result;
}

export async function updateSiteSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const entries = Object.entries(patch).filter(
    ([k, v]) => siteSettingKeys.includes(k as keyof SiteSettings) && v !== undefined,
  );
  settingsCache = null;
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.siteSetting.upsert({
        where: { key },
        create: { key, valueJson: value as string | boolean },
        update: { valueJson: value as string | boolean },
      }),
    ),
  );
  return getSiteSettings();
}
