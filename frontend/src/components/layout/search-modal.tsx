"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/services/api";
import type { PostListItem } from "@/types";
import { cn } from "@/lib/cn";

/**
 * Lightweight Cmd/Ctrl+K search over published articles (existing
 * public API). Esc closes, ↑/↓ move, Enter opens the highlighted result.
 */
export function SearchModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PostListItem[]>([]);
  const [highlight, setHighlight] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    setHighlight(0);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("devnotes:open-search", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("devnotes:open-search", onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (!term) return;
    const seq = ++seqRef.current;
    const timer = window.setTimeout(() => {
      setLoading(true);
      api<PostListItem[]>(`/public/posts?search=${encodeURIComponent(term)}&pageSize=8`)
        .then((items) => {
          if (seqRef.current !== seq) return;
          setResults(items);
          setHighlight(0);
        })
        .catch(() => {
          if (seqRef.current === seq) setResults([]);
        })
        .finally(() => {
          if (seqRef.current === seq) setLoading(false);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  function go(post: PostListItem) {
    close();
    router.push(`/articles/${post.slug}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-[12vh]"
      role="presentation"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search articles"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setHighlight((h) => Math.min(h + 1, results.length - 1));
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          }
          if (event.key === "Enter" && results[highlight]) {
            event.preventDefault();
            go(results[highlight]);
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-5 w-5 shrink-0 text-muted" strokeWidth={1.5} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search articles…"
            aria-label="Search articles"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-autocomplete="list"
            className="h-14 w-full bg-transparent text-base text-ink placeholder:text-muted focus:outline-none"
          />
          <kbd className="shrink-0 rounded-md border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted">
            Esc
          </kbd>
        </div>
        <div id="search-results" role="listbox" aria-label="Search results" className="max-h-[50vh] overflow-y-auto p-2">
          {loading && <p className="px-3 py-4 text-sm text-muted">Searching…</p>}
          {!loading && query.trim() && results.length === 0 && (
            <p className="px-3 py-4 text-sm text-muted">No articles match “{query.trim()}”.</p>
          )}
          {!loading && !query.trim() && (
            <p className="px-3 py-4 text-sm text-muted">Type to search published articles.</p>
          )}
          {query.trim() &&
            results.map((post, index) => (
            <button
              key={post.id}
              type="button"
              role="option"
              aria-selected={index === highlight}
              onMouseEnter={() => setHighlight(index)}
              onClick={() => go(post)}
              className={cn(
                "block w-full rounded-lg px-3 py-2.5 text-left",
                index === highlight ? "bg-pill" : "hover:bg-surface-subtle",
              )}
            >
              <span className="block truncate text-sm font-medium text-ink">{post.title}</span>
              {post.excerpt && (
                <span className="mt-0.5 block truncate text-[13px] text-muted">{post.excerpt}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
