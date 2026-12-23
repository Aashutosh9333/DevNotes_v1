"use client";

import type { Editor } from "@tiptap/react";
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns3,
  Merge,
  Rows3,
  Split,
  TableProperties,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useReducer } from "react";
import { cn } from "@/lib/cn";

/**
 * Contextual table toolbar: a fixed bar directly above the editor
 * canvas, shown only while the cursor/selection is inside a table.
 * (A floating bubble would fight the text-selection bubble menu and
 * the mobile bottom sheets; a fixed bar is predictable on both.)
 * Buttons disable via editor.can() — e.g. Merge needs a multi-cell
 * selection, Split needs a merged cell.
 */
export function TableToolbar({ editor }: { editor: Editor }) {
  const [, forceRender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const onTransaction = () => forceRender();
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  if (!editor.isActive("table")) return null;

  const chain = () => editor.chain().focus();
  const items: {
    label: string;
    icon: LucideIcon;
    run: () => void;
    disabled: boolean;
    danger?: boolean;
  }[] = [
    {
      label: "Row above",
      icon: ArrowUpToLine,
      run: () => chain().addRowBefore().run(),
      disabled: !editor.can().addRowBefore(),
    },
    {
      label: "Row below",
      icon: ArrowDownToLine,
      run: () => chain().addRowAfter().run(),
      disabled: !editor.can().addRowAfter(),
    },
    {
      label: "Delete row",
      icon: Rows3,
      run: () => chain().deleteRow().run(),
      disabled: !editor.can().deleteRow(),
    },
    {
      label: "Column left",
      icon: ArrowLeftToLine,
      run: () => chain().addColumnBefore().run(),
      disabled: !editor.can().addColumnBefore(),
    },
    {
      label: "Column right",
      icon: ArrowRightToLine,
      run: () => chain().addColumnAfter().run(),
      disabled: !editor.can().addColumnAfter(),
    },
    {
      label: "Delete column",
      icon: Columns3,
      run: () => chain().deleteColumn().run(),
      disabled: !editor.can().deleteColumn(),
    },
    {
      label: "Header row",
      icon: TableProperties,
      run: () => chain().toggleHeaderRow().run(),
      disabled: !editor.can().toggleHeaderRow(),
    },
    {
      label: "Merge cells",
      icon: Merge,
      run: () => chain().mergeCells().run(),
      disabled: !editor.can().mergeCells(),
    },
    {
      label: "Split cell",
      icon: Split,
      run: () => chain().splitCell().run(),
      disabled: !editor.can().splitCell(),
    },
    {
      label: "Delete table",
      icon: Trash2,
      run: () => chain().deleteTable().run(),
      disabled: !editor.can().deleteTable(),
      danger: true,
    },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Table"
      className="flex flex-wrap items-center gap-0.5 border-b border-border bg-pill/60 px-3 py-1.5"
    >
      <span className="px-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
        Table
      </span>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          title={item.label}
          aria-label={item.label}
          disabled={item.disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={item.run}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
            item.danger && "hover:bg-error-soft hover:text-error-strong",
          )}
        >
          <item.icon className="h-4 w-4" strokeWidth={1.5} />
          <span className="hidden lg:inline">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
