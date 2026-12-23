"use client";

import {
  DragHandlePlugin,
  normalizeNestedOptions,
} from "@tiptap/extension-drag-handle";
import type { Editor } from "@tiptap/react";
import { ChevronDown, ChevronUp, Copy, GripVertical, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

interface TopBlock {
  index: number;
  pos: number;
  size: number;
}

function topBlocks(editor: Editor): TopBlock[] {
  const blocks: TopBlock[] = [];
  editor.state.doc.forEach((node, offset, index) => {
    blocks.push({ index, pos: offset, size: node.nodeSize });
  });
  return blocks;
}

const DRAG_HANDLE_KEY = "devnotesDragHandle";

/**
 * True Notion-style drag handle powered by Tiptap 3's open-source
 * `@tiptap/extension-drag-handle` (`DragHandlePlugin`).
 *
 * Desktop users can smoothly drag-and-drop reorder any top-level block
 * (paragraphs, headings, code blocks, callouts, images, tables, embeds,
 * details, lists) via the grip handle, or click the grip to reveal quick
 * actions (move up/down, duplicate, delete).
 *
 * Mounted into an imperative DOM node owned by `DragHandlePlugin` and
 * rendered via `createPortal` so React 19 never conflicts with ProseMirror's
 * DOM reparenting on mount or cleanup.
 */
export function BlockGutter({ editor }: { editor: Editor }) {
  // Created once per mount (BlockGutter only renders on the client once
  // `editor` is ready); DragHandlePlugin owns attaching/detaching it.
  const [host] = useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const element = document.createElement("div");
    element.className = "hidden items-center md:flex";
    return element;
  });
  const [target, setTarget] = useState<{ index: number; pos: number; size: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const targetRef = useRef(target);
  const menuOpenRef = useRef(menuOpen);

  useEffect(() => {
    targetRef.current = target;
  }, [target]);
  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    if (!host || editor.isDestroyed) return;

    const handle = DragHandlePlugin({
      pluginKey: DRAG_HANDLE_KEY,
      editor,
      element: host,
      nestedOptions: normalizeNestedOptions(false),
      computePositionConfig: {
        placement: "left-start",
        strategy: "absolute",
        middleware: [],
      },
      onNodeChange: ({ pos, node }) => {
        if (!node || pos < 0) {
          if (!menuOpenRef.current) setTarget(null);
          return;
        }
        const blocks = topBlocks(editor);
        const match = blocks.find((block) => block.pos === pos);
        if (!match) {
          if (!menuOpenRef.current) setTarget(null);
          return;
        }
        setTarget((prev) =>
          prev &&
          prev.index === match.index &&
          prev.pos === match.pos &&
          prev.size === match.size
            ? prev
            : match,
        );
      },
      onElementDragStart: () => {
        setDragging(true);
        setMenuOpen(false);
      },
      onElementDragEnd: () => {
        setDragging(false);
      },
    });

    editor.registerPlugin(handle.plugin);

    return () => {
      handle.unbind();
      if (!editor.isDestroyed) {
        editor.unregisterPlugin(DRAG_HANDLE_KEY);
      }
    };
  }, [editor, host]);

  // Close the quick-actions popover on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (host && event.target instanceof Node && !host.contains(event.target)) {
        setMenuOpen(false);
        editor.view.dispatch(editor.state.tr.setMeta("lockDragHandle", false));
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        editor.view.dispatch(editor.state.tr.setMeta("lockDragHandle", false));
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, host, editor]);

  function unlock() {
    setMenuOpen(false);
    editor.view.dispatch(editor.state.tr.setMeta("lockDragHandle", false));
  }

  function dispatch(mutate: (tr: Editor["state"]["tr"]) => void) {
    const tr = editor.state.tr;
    mutate(tr);
    editor.view.dispatch(tr);
    editor.commands.focus();
  }

  function move(dir: -1 | 1) {
    const current = targetRef.current;
    if (!current) return;
    const blocks = topBlocks(editor);
    const block = blocks[current.index];
    const swap = blocks[current.index + dir];
    if (!block || !swap) return;
    const doc = editor.state.doc;
    const node = doc.nodeAt(block.pos);
    const other = doc.nodeAt(swap.pos);
    if (!node || !other) return;
    const from = Math.min(block.pos, swap.pos);
    const to = Math.max(block.pos + block.size, swap.pos + swap.size);
    const ordered = dir === -1 ? [node, other] : [other, node];
    dispatch((tr) => {
      tr.replaceWith(from, to, ordered);
    });
    const newPos = dir === -1 ? from + 1 : from + other.nodeSize + 1;
    editor.commands.setTextSelection(Math.min(newPos, editor.state.doc.content.size));
    unlock();
  }

  function duplicate() {
    const current = targetRef.current;
    if (!current) return;
    const node = editor.state.doc.nodeAt(current.pos);
    if (!node) return;
    const copy = editor.schema.nodeFromJSON(node.toJSON());
    dispatch((tr) => {
      tr.insert(current.pos + current.size, copy);
    });
    unlock();
  }

  function remove() {
    const current = targetRef.current;
    if (!current) return;
    const blocks = topBlocks(editor);
    if (blocks.length === 1) {
      const empty = editor.schema.nodes.paragraph.create();
      dispatch((tr) => {
        tr.replaceWith(current.pos, current.pos + current.size, empty);
      });
    } else {
      dispatch((tr) => {
        tr.delete(current.pos, current.pos + current.size);
      });
    }
    setTarget(null);
    unlock();
  }

  if (!host) return null;

  const totalBlocks = target ? topBlocks(editor).length : 0;
  const menuBtn =
    "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] font-medium text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40";

  return createPortal(
    <div
      data-block-gutter
      className="relative flex items-start pr-1.5 pt-0.5 select-none"
      onMouseDown={(event) => {
        // Allow native dragstart on the grip while keeping editor focus intact
        // on button clicks.
        if (event.target instanceof Element && event.target.closest("[data-action-menu]")) {
          event.preventDefault();
        }
      }}
    >
      <button
        type="button"
        aria-label="Drag to reorder block or click for actions"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        title="Drag to reorder · Click for actions"
        onClick={(event) => {
          event.stopPropagation();
          const next = !menuOpen;
          setMenuOpen(next);
          editor.view.dispatch(editor.state.tr.setMeta("lockDragHandle", next));
        }}
        className={cn(
          "inline-flex h-6 w-6 cursor-grab items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:border-border hover:bg-surface-subtle hover:text-ink active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary",
          (menuOpen || dragging) && "border-border bg-surface-subtle text-ink",
        )}
      >
        <GripVertical className="h-4 w-4" strokeWidth={1.75} />
      </button>

      {menuOpen && target && (
        <div
          data-action-menu
          role="menu"
          aria-label={`Block ${target.index + 1} actions`}
          className="absolute top-7 left-0 z-50 w-36 rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={menuBtn}
            disabled={target.index === 0}
            onClick={() => move(-1)}
          >
            <ChevronUp className="h-3.5 w-3.5 text-muted" /> Move up
          </button>
          <button
            type="button"
            role="menuitem"
            className={menuBtn}
            disabled={target.index >= totalBlocks - 1}
            onClick={() => move(1)}
          >
            <ChevronDown className="h-3.5 w-3.5 text-muted" /> Move down
          </button>
          <button type="button" role="menuitem" className={menuBtn} onClick={duplicate}>
            <Copy className="h-3.5 w-3.5 text-muted" /> Duplicate
          </button>
          <button
            type="button"
            role="menuitem"
            className={cn(menuBtn, "text-error-strong hover:bg-error-soft")}
            onClick={remove}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      )}
    </div>,
    host,
  );
}
