import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { DialogDemo } from "@/features/design-system/dialog-demo";

// Internal design-system showcase, gated behind admin login by living
// under /admin (decision 20 Dec 2026). Not linked from the public site.
const swatches = [
  { name: "Canvas", className: "bg-canvas" },
  { name: "Surface", className: "bg-surface" },
  { name: "Subtle", className: "bg-surface-subtle" },
  { name: "Ink", className: "bg-ink" },
  { name: "Muted", className: "bg-muted" },
  { name: "Primary", className: "bg-primary" },
  { name: "Purple", className: "bg-accent-purple" },
  { name: "Cyan", className: "bg-accent-cyan" },
  { name: "Success", className: "bg-success" },
  { name: "Warning", className: "bg-warning" },
  { name: "Error", className: "bg-error" },
  { name: "Border", className: "bg-border" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="font-display text-[22px] font-semibold text-ink">{title}</h2>
      <Separator className="mt-3" />
      <div className="mt-5">{children}</div>
    </section>
  );
}

// Auth-gated admin route: no static shell to prerender.
export const instant = false;

export default function DesignSystemPage() {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <Badge variant="primary">Phase 2</Badge>
      <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink">
        DEVNOTES design system
      </h1>
      <p className="mt-2 max-w-2xl text-muted">
        Shared tokens and components for the public publication and Admin Studio. Toggle the theme
        in the header to review dark mode.
      </p>

      <Section title="Colors">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {swatches.map((swatch) => (
            <div key={swatch.name}>
              <div className={`h-14 rounded-xl border border-border ${swatch.className}`} />
              <p className="mt-1.5 text-[13px] font-medium text-ink">{swatch.name}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <p className="font-display text-5xl font-bold tracking-tight text-ink">
          Display 48 / Jakarta
        </p>
        <p className="mt-3 font-display text-[28px] font-semibold text-ink">
          Headline 28 / Jakarta
        </p>
        <p className="mt-2 max-w-2xl text-base leading-7 text-ink">
          Body 16 / Inter — long-form engineering prose stays calm and legible on desktop and
          mobile, with comfortable line height and no narrow columns.
        </p>
        <p className="mt-2 font-mono text-[13px] text-muted">
          Code 13 / JetBrains Mono — const devnotes = true;
        </p>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large</Button>
          <DialogDemo />
        </div>
      </Section>

      <Section title="Badges & avatar">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Draft</Badge>
          <Badge variant="primary">Admin Studio</Badge>
          <Badge variant="success">Published</Badge>
          <Badge variant="warning">Needs review</Badge>
          <Badge variant="error">Failed</Badge>
          <Badge variant="outline">Archived</Badge>
          <Avatar name="Aashutosh Naikvade" className="ml-2" />
        </div>
      </Section>

      <Section title="Form fields">
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ds-title">Article title</Label>
            <Input id="ds-title" placeholder="JavaScript Closures Explained" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ds-slug">Slug</Label>
            <Input id="ds-slug" placeholder="javascript-closures-explained" aria-invalid="true" />
            <p className="text-[13px] text-error-strong">This slug is already used.</p>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ds-excerpt">Excerpt</Label>
            <Textarea id="ds-excerpt" placeholder="A short summary for cards and metadata…" />
          </div>
        </div>
      </Section>

      <Section title="Cards">
        <div className="grid gap-4 md:grid-cols-3">
          {["PostgreSQL indexing", "React Server Components", "System design basics"].map(
            (title) => (
              <Card key={title}>
                <CardHeader>
                  <Badge variant="primary" className="w-fit">
                    Programming
                  </Badge>
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>
                    Card pattern used for articles, projects and admin stats.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-[13px] text-muted">8 min read · Updated recently</p>
                </CardContent>
              </Card>
            ),
          )}
        </div>
      </Section>

      <Section title="Table">
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Article</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Category</TableHeaderCell>
              <TableHeaderCell>Updated</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium">JavaScript Closures Explained</TableCell>
              <TableCell>
                <Badge variant="success">Published</Badge>
              </TableCell>
              <TableCell>Programming</TableCell>
              <TableCell className="text-muted">Today</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Prisma migrations, safely</TableCell>
              <TableCell>
                <Badge>Draft</Badge>
              </TableCell>
              <TableCell>Engineering</TableCell>
              <TableCell className="text-muted">Yesterday</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Section>

      <Section title="Loading & empty states">
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-5/6" />
            <Skeleton className="mt-5 h-9 w-28" />
          </Card>
          <EmptyState
            title="No drafts match your filters"
            description="Clear the search or create a new article to get started."
            action={<Button variant="outline">Clear filters</Button>}
          />
        </div>
      </Section>
    </main>
  );
}
