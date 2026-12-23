"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { ProjectCard } from "@/components/cards/project-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Project } from "@/types";

const selectClasses =
  "h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

export function ProjectsBrowser({ projects }: { projects: Project[] }) {
  const [search, setSearch] = useState("");
  const [tech, setTech] = useState("");
  const [difficulty, setDifficulty] = useState("");

  const techOptions = useMemo(
    () => Array.from(new Set(projects.flatMap((p) => p.techStack))).sort(),
    [projects],
  );
  const difficultyOptions = useMemo(
    () =>
      Array.from(
        new Set(projects.map((p) => p.difficulty).filter((d): d is string => Boolean(d))),
      ).sort(),
    [projects],
  );

  const hasFilters = Boolean(search.trim() || tech || difficulty);
  const filtered = projects.filter((project) => {
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      project.title.toLowerCase().includes(term) ||
      (project.summary ?? "").toLowerCase().includes(term);
    const matchesTech = !tech || project.techStack.includes(tech);
    const matchesDifficulty = !difficulty || project.difficulty === difficulty;
    return matchesSearch && matchesTech && matchesDifficulty;
  });

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <Label htmlFor="project-search" className="sr-only">
            Search projects
          </Label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            strokeWidth={1.5}
          />
          <Input
            id="project-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search projects…"
            className="pl-9"
          />
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="project-tech" className="text-[12px] text-muted">
              Technology
            </Label>
            <select
              id="project-tech"
              value={tech}
              onChange={(event) => setTech(event.target.value)}
              className={selectClasses}
            >
              <option value="">All tech</option>
              {techOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="project-difficulty" className="text-[12px] text-muted">
              Difficulty
            </Label>
            <select
              id="project-difficulty"
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value)}
              className={selectClasses}
            >
              <option value="">All levels</option>
              {difficultyOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>
        {hasFilters && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSearch("");
              setTech("");
              setDifficulty("");
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          className="mt-8"
          title="No projects found"
          description={
            projects.length === 0
              ? "No projects have been published yet. Check back soon."
              : "Nothing matches those filters. Try clearing the search."
          }
        />
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
