"use client";

import { useEditorState, type Editor } from "@tiptap/react";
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
import { cn } from "@/lib/cn";

/**
 * Contextual table toolbar: a fixed bar directly above the editor
 * canvas, shown only while the cursor/selection is inside a table.
 * Subscribes via granular `useEditorState` so only table state changes
 * trigger a re-render.
 */
export function TableToolbar({ editor }: { editor: Editor }) {
  const tableState = useEditorState({
    editor,
    selector: ({ editor: instance }) => {
      const inTable = instance.isActive("table");
      if (!inTable) {
        return {
          inTable: false,
          canRowBefore: false,
          canRowAfter: false,
          canDeleteRow: false,
          canColBefore: false,
          canColAfter: false,
          canDeleteCol: false,
          canToggleHeader: false,
          canMerge: false,
          canSplit: false,
          canDeleteTable: false,
        };
      }
      return {
        inTable: true,
        canRowBefore: instance.can().addRowBefore(),
        canRowAfter: instance.can().addRowAfter(),
        canDeleteRow: instance.can().deleteRow(),
        canColBefore: instance.can().addColumnBefore(),
        canColAfter: instance.can().addColumnAfter(),
        canDeleteCol: instance.can().deleteColumn(),
        canToggleHeader: instance.can().toggleHeaderRow(),
        canMerge: instance.can().mergeCells(),
        canSplit: instance.can().splitCell(),
        canDeleteTable: instance.can().deleteTable(),
      };
    },
  });

  if (!tableState.inTable) return null;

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
      disabled: !tableState.canRowBefore,
    },
    {
      label: "Row below",
      icon: ArrowDownToLine,
      run: () => chain().addRowAfter().run(),
      disabled: !tableState.canRowAfter,
    },
    {
      label: "Delete row",
      icon: Rows3,
      run: () => chain().deleteRow().run(),
      disabled: !tableState.canDeleteRow,
    },
    {
      label: "Column left",
      icon: ArrowLeftToLine,
      run: () => chain().addColumnBefore().run(),
      disabled: !tableState.canColBefore,
    },
    {
      label: "Column right",
      icon: ArrowRightToLine,
      run: () => chain().addColumnAfter().run(),
      disabled: !tableState.canColAfter,
    },
    {
      label: "Delete column",
      icon: Columns3,
      run: () => chain().deleteColumn().run(),
      disabled: !tableState.canDeleteCol,
    },
    {
      label: "Header row",
      icon: TableProperties,
      run: () => chain().toggleHeaderRow().run(),
      disabled: !tableState.canToggleHeader,
    },
    {
      label: "Merge cells",
      icon: Merge,
      run: () => chain().mergeCells().run(),
      disabled: !tableState.canMerge,
    },
    {
      label: "Split cell",
      icon: Split,
      run: () => chain().splitCell().run(),
      disabled: !tableState.canSplit,
    },
    {
      label: "Delete table",
      icon: Trash2,
      run: () => chain().deleteTable().run(),
      disabled: !tableState.canDeleteTable,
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
