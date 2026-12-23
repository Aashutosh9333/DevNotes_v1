"use client";

import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErrorState, LoadingRows, PageHeading } from "@/components/admin/page-heading";
import { useAuth } from "@/components/auth/auth-provider";
import { MediaPicker } from "@/components/media/media-picker";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SafeImage } from "@/components/ui/safe-image";
import { Textarea } from "@/components/ui/textarea";
import { useAsync } from "@/hooks/use-async";
import { api } from "@/services/api";
import type { MediaAsset, Profile, SiteSettings } from "@/types";

export default function SettingsView() {
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function report(message: string) {
    setNotice(message);
    setActionError(null);
  }
  function reportError(err: unknown) {
    setActionError(err instanceof Error ? err.message : "Action failed.");
  }

  return (
    <div>
      <PageHeading
        title="Profile & Settings"
        description="Your author profile, site settings and account security."
      />
      {notice && (
        <p
          role="status"
          className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success-strong"
        >
          {notice}
        </p>
      )}
      {actionError && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error-strong"
        >
          {actionError}
        </p>
      )}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <ProfileCard onSaved={() => report("Profile saved.")} onError={reportError} />
        <SiteSettingsCard onSaved={() => report("Site settings saved.")} onError={reportError} />
        <PasswordCard onSaved={() => report("Password changed.")} onError={reportError} />
        <SessionsCard onDone={report} onError={reportError} />
      </div>
    </div>
  );
}

function ProfileCard({ onSaved, onError }: { onSaved: () => void; onError: (e: unknown) => void }) {
  const { data, loading, error, reload } = useAsync(() => api<Profile>("/admin/settings/profile"));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Author profile</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <LoadingRows rows={4} />
        ) : error || !data ? (
          <ErrorState message={error ?? "Profile not found."} onRetry={reload} />
        ) : (
          <ProfileForm
            key={data.userId}
            initial={data}
            reload={reload}
            onSaved={onSaved}
            onError={onError}
          />
        )}
      </CardContent>
    </Card>
  );
}

function ProfileForm({
  initial,
  reload,
  onSaved,
  onError,
}: {
  initial: Profile;
  reload: () => void;
  onSaved: () => void;
  onError: (e: unknown) => void;
}) {
  const { refresh } = useAuth();
  const [form, setForm] = useState({
    displayName: initial.displayName ?? "",
    authorTitle: initial.authorTitle ?? "",
    bio: initial.bio ?? "",
    avatarMediaId: initial.avatarMediaId,
    avatarUrl: initial.avatarUrl,
    github: initial.socialLinks?.github ?? "",
    linkedin: initial.socialLinks?.linkedin ?? "",
    twitter: initial.socialLinks?.twitter ?? "",
    website: initial.socialLinks?.website ?? "",
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api<Profile>("/admin/settings/profile", {
        method: "PATCH",
        body: {
          displayName: form.displayName.trim(),
          authorTitle: form.authorTitle.trim(),
          bio: form.bio.trim(),
          avatarMediaId: form.avatarMediaId,
          socialLinks: {
            github: form.github.trim() || undefined,
            linkedin: form.linkedin.trim() || undefined,
            twitter: form.twitter.trim() || undefined,
            website: form.website.trim() || undefined,
          },
        },
      });
      await refresh();
      reload();
      onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center gap-4">
          {form.avatarUrl ? (
            <SafeImage
              src={form.avatarUrl}
              alt=""
              className="h-16 w-16 rounded-full border border-border"
            />
          ) : (
            <Avatar name={form.displayName || "Author"} className="h-16 w-16 text-xl" />
          )}
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setPickerOpen(true)}>
              Choose avatar
            </Button>
            {form.avatarMediaId && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setForm({ ...form, avatarMediaId: null, avatarUrl: null })}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-name">Display name</Label>
          <Input
            id="profile-name"
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-title">Author title</Label>
          <Input
            id="profile-title"
            value={form.authorTitle}
            onChange={(e) => setForm({ ...form, authorTitle: e.target.value })}
            placeholder="e.g. Full-stack developer"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-bio">Bio</Label>
          <Textarea
            id="profile-bio"
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="A short introduction shown on the About page."
          />
        </div>
        {(
          [
            ["github", "GitHub URL"],
            ["linkedin", "LinkedIn URL"],
            ["twitter", "Twitter / X URL"],
            ["website", "Website URL"],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={`profile-${key}`}>{label}</Label>
            <Input
              id={`profile-${key}`}
              type="url"
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              placeholder="https://…"
            />
          </div>
        ))}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </Button>
      </form>
      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Choose avatar"
        onSelect={(asset: MediaAsset) =>
          setForm((prev) => ({ ...prev, avatarMediaId: asset.id, avatarUrl: asset.url }))
        }
      />
    </>
  );
}

function SiteSettingsCard({
  onSaved,
  onError,
}: {
  onSaved: () => void;
  onError: (e: unknown) => void;
}) {
  const { data, loading, error, reload } = useAsync(() =>
    api<SiteSettings>("/admin/settings/site"),
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Site settings</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <LoadingRows rows={4} />
        ) : error || !data ? (
          <ErrorState message={error ?? "Settings not found."} onRetry={reload} />
        ) : (
          <SiteSettingsForm initial={data} reload={reload} onSaved={onSaved} onError={onError} />
        )}
      </CardContent>
    </Card>
  );
}

function SiteSettingsForm({
  initial,
  reload,
  onSaved,
  onError,
}: {
  initial: SiteSettings;
  reload: () => void;
  onSaved: () => void;
  onError: (e: unknown) => void;
}) {
  const [form, setForm] = useState({
    siteName: initial.siteName ?? "",
    tagline: initial.tagline ?? "",
    description: initial.description ?? "",
    timezone: initial.timezone ?? "",
    dateFormat: initial.dateFormat ?? "",
    defaultSeoTitle: initial.defaultSeoTitle ?? "",
    defaultMetaDescription: initial.defaultMetaDescription ?? "",
    newsletterEnabled: initial.newsletterEnabled,
  });
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api<SiteSettings>("/admin/settings/site", {
        method: "PATCH",
        body: {
          siteName: form.siteName.trim(),
          tagline: form.tagline.trim(),
          description: form.description.trim(),
          timezone: form.timezone.trim(),
          dateFormat: form.dateFormat.trim(),
          defaultSeoTitle: form.defaultSeoTitle.trim(),
          defaultMetaDescription: form.defaultMetaDescription.trim(),
          newsletterEnabled: form.newsletterEnabled,
        },
      });
      reload();
      onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="site-name">Site name</Label>
        <Input
          id="site-name"
          value={form.siteName}
          onChange={(e) => setForm({ ...form, siteName: e.target.value })}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="site-tagline">Tagline</Label>
        <Input
          id="site-tagline"
          value={form.tagline}
          onChange={(e) => setForm({ ...form, tagline: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="site-description">Description</Label>
        <Textarea
          id="site-description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="min-h-20"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="site-timezone">Timezone</Label>
          <Input
            id="site-timezone"
            value={form.timezone}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            placeholder="Asia/Kolkata"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="site-date-format">Date format</Label>
          <Input
            id="site-date-format"
            value={form.dateFormat}
            onChange={(e) => setForm({ ...form, dateFormat: e.target.value })}
            placeholder="DD MMM YYYY"
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="site-seo-title">Default SEO title</Label>
        <Input
          id="site-seo-title"
          value={form.defaultSeoTitle}
          onChange={(e) => setForm({ ...form, defaultSeoTitle: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="site-meta-description">Default meta description</Label>
        <Textarea
          id="site-meta-description"
          value={form.defaultMetaDescription}
          onChange={(e) => setForm({ ...form, defaultMetaDescription: e.target.value })}
          className="min-h-20"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={form.newsletterEnabled}
          onChange={(e) => setForm({ ...form, newsletterEnabled: e.target.checked })}
          className="h-4 w-4 accent-[var(--primary)]"
        />
        Newsletter signup enabled
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save site settings"}
      </Button>
    </form>
  );
}

function PasswordCard({
  onSaved,
  onError,
}: {
  onSaved: () => void;
  onError: (e: unknown) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      onError(new Error("New password and confirmation do not match."));
      return;
    }
    setBusy(true);
    try {
      await api("/auth/password/change", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Change password</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            <KeyRound className="h-4 w-4" strokeWidth={1.5} />
            {busy ? "Changing…" : "Change password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function SessionsCard({
  onDone,
  onError,
}: {
  onDone: (m: string) => void;
  onError: (e: unknown) => void;
}) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sessions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted">
          Signed in as <span className="font-medium text-ink">{user?.email}</span>. Revoking other
          sessions signs out every other browser and device; this session stays active.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/auth/sessions/revoke", { method: "POST", body: {} });
                onDone("Other sessions revoked.");
              } catch (err) {
                onError(err);
              } finally {
                setBusy(false);
              }
            }}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
            {busy ? "Revoking…" : "Revoke other sessions"}
          </Button>
          <Button
            variant="ghost"
            className="text-error hover:bg-error-soft hover:text-error"
            onClick={async () => {
              await logout();
              router.replace("/admin/login");
            }}
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} /> Log out
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
