"use client";

import type { Editor } from "@tiptap/react";
import { ChevronDown, ChevronUp, Copy, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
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

/**
 * Hover gutter for top-level blocks: move up/down, duplicate, delete.
 * Rendered as an overlay inside the (relative) editor wrapper; the
 * hovered block is found from the mouse target's top-level ancestor and
 * matched against `view.nodeDOM(pos)` for each top-level node, so no
 * NodeViews are needed and stored content is untouched.
 */
export function BlockGutter({
  editor,
  containerRef,
}: {
  editor: Editor;
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  const [hover, setHover] = useState<{ index: number; top: number } | null>(null);
  const frameRef = useRef<number | null>(null);
  const hoverRef = useRef(hover);
  useEffect(() => {
    hoverRef.current = hover;
  }, [hover]);

  const locate = useCallback(
    (index: number): { index: number; top: number } | null => {
      const blocks = topBlocks(editor);
      const block = blocks[index];
      if (!block) return null;
      const dom = editor.view.nodeDOM(block.pos);
      const wrapper = containerRef.current;
      if (!(dom instanceof HTMLElement) || !wrapper) return null;
      const top = dom.getBoundingClientRect().top - wrapper.getBoundingClientRect().top;
      return { index, top };
    },
    [editor, containerRef],
  );

  useEffect(() => {
    const dom = editor.view.dom;
    const container = containerRef.current;
    if (!container) return;
    const onMouseMove = (event: MouseEvent) => {
      // Moving onto the gutter itself must not clear the hover.
      if (event.target instanceof HTMLElement && event.target.closest("[data-block-gutter]")) {
        return;
      }
      if (frameRef.current !== null) return;
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null;
        let el: HTMLElement | null = event.target instanceof HTMLElement ? event.target : null;
        while (el && el.parentElement !== dom) el = el.parentElement;
        if (!el) {
          setHover(null);
          return;
        }
        const blocks = topBlocks(editor);
        const match = blocks.find((block) => editor.view.nodeDOM(block.pos) === el);
        if (!match) {
          setHover(null);
          return;
        }
        const located = locate(match.index);
        setHover((prev) =>
          prev && located && prev.index === located.index && Math.abs(prev.top - located.top) < 1
            ? prev
            : located,
        );
      });
    };
    const onMouseLeave = () => setHover(null);
    // After edits, keep the gutter glued to its block (or drop it).
    const onTransaction = () => {
      const current = hoverRef.current;
      if (!current) return;
      const located = locate(Math.min(current.index, topBlocks(editor).length - 1));
      setHover((prev) =>
        prev && located && prev.index === located.index && Math.abs(prev.top - located.top) < 1
          ? prev
          : located,
      );
    };
    container.addEventListener("mousemove", onMouseMove);
    container.addEventListener("mouseleave", onMouseLeave);
    editor.on("transaction", onTransaction);
    return () => {
      container.removeEventListener("mousemove", onMouseMove);
      container.removeEventListener("mouseleave", onMouseLeave);
      editor.off("transaction", onTransaction);
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    };
  }, [editor, locate, containerRef]);

  if (!hover) return null;
  const blocks = topBlocks(editor);
  const block = blocks[hover.index];
  if (!block) return null;

  function dispatch(mutate: (tr: Editor["state"]["tr"]) => void) {
    const tr = editor.state.tr;
    mutate(tr);
    editor.view.dispatch(tr);
    editor.commands.focus();
  }

  function move(dir: -1 | 1) {
    const target = blocks[hover!.index + dir];
    if (!target) return;
    const doc = editor.state.doc;
    const node = doc.nodeAt(block.pos);
    const other = doc.nodeAt(target.pos);
    if (!node || !other) return;
    const from = Math.min(block.pos, target.pos);
    const to = Math.max(block.pos + block.size, target.pos + target.size);
    const ordered = dir === -1 ? [node, other] : [other, node];
    dispatch((tr) => {
      tr.replaceWith(from, to, ordered);
    });
    const newPos = dir === -1 ? from + 1 : from + other.nodeSize + 1;
    editor.commands.setTextSelection(Math.min(newPos, editor.state.doc.content.size));
    setHover(locate(hover!.index + dir));
  }

  function duplicate() {
    const node = editor.state.doc.nodeAt(block.pos);
    if (!node) return;
    const copy = editor.schema.nodeFromJSON(node.toJSON());
    dispatch((tr) => {
      tr.insert(block.pos + block.size, copy);
    });
    setHover(locate(hover!.index + 1));
  }

  function remove() {
    if (blocks.length === 1) {
      // Doc must keep at least one block: reset to an empty paragraph.
      const empty = editor.schema.nodes.paragraph.create();
      dispatch((tr) => {
        tr.replaceWith(block.pos, block.pos + block.size, empty);
      });
    } else {
      dispatch((tr) => {
        tr.delete(block.pos, block.pos + block.size);
      });
    }
    setHover(null);
  }

  const btn =
    "inline-flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <div
      data-block-gutter
      className="absolute left-1 z-10 hidden flex-col rounded-lg border border-border bg-surface/95 p-0.5 shadow-sm md:flex"
      style={{ top: hover.top }}
      role="toolbar"
      aria-label={`Block ${hover.index + 1} actions`}
      onMouseDown={(event) => event.preventDefault()}
    >
      <button
        type="button"
        className={btn}
        title="Move block up"
        aria-label="Move block up"
        disabled={hover.index === 0}
        onClick={() => move(-1)}
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className={btn}
        title="Move block down"
        aria-label="Move block down"
        disabled={hover.index === blocks.length - 1}
        onClick={() => move(1)}
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className={cn(btn)}
        title="Duplicate block"
        aria-label="Duplicate block"
        onClick={duplicate}
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className={cn(btn, "hover:text-error")}
        title="Delete block"
        aria-label="Delete block"
        onClick={remove}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
