import { Code2, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { SafeImage } from "@/components/ui/safe-image";
import { safeHref } from "@/lib/content";
import type { Project } from "@/types";

export function ProjectCard({ project }: { project: Project }) {
  const repoUrl = safeHref(project.repoUrl);
  const liveUrl = safeHref(project.liveUrl);
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_3px_rgba(23,25,35,0.04)]">
      {project.coverMedia && (
        <SafeImage
          src={project.coverMedia.url}
          alt={project.coverMedia.altText ?? ""}
          className="aspect-[16/9] w-full"
        />
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          {project.difficulty && <Badge variant="primary">{project.difficulty}</Badge>}
        </div>
        <h3 className="mt-3 font-display text-lg font-semibold text-ink">{project.title}</h3>
        {project.summary && (
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{project.summary}</p>
        )}
        {project.techStack.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tech stack">
            {project.techStack.map((tech) => (
              <li key={tech}>
                <Badge variant="outline" className="normal-case">
                  {tech}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-4 pt-4 text-sm font-medium">
          {project.relatedPost && (
            <Link
              href={`/articles/${project.relatedPost.slug}`}
              className="text-primary hover:underline"
            >
              Read the build notes
            </Link>
          )}
          {repoUrl && (
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
            >
              <Code2 className="h-4 w-4" strokeWidth={1.5} /> Code
            </a>
          )}
          {liveUrl && (
            <a
              href={liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.5} /> Live
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
