"use client";

import { Extension, type Editor, type Range } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import {
  ChevronRight,
  CircleCheck,
  Code2,
  Files,
  GitBranch,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  Info,
  Lightbulb,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Network,
  OctagonAlert,
  Quote,
  Sigma,
  SquarePlay,
  Table as TableIcon,
  Terminal,
  TriangleAlert,
  Type,
  type LucideIcon,
} from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { EmbedProvider } from "@/lib/embed";
import { DEFAULT_MERMAID_CODE } from "@/features/editor/mermaid-block";
import {
  calloutMeta,
  codeGroupNode,
  detailsNode,
  insertCodeOutput,
  type CalloutVariant,
} from "@/features/editor/technical-blocks";

export type SlashGroup = "Basic" | "Technical" | "Media" | "Embeds";

export interface SlashItem {
  id: string;
  group: SlashGroup;
  title: string;
  description: string;
  keywords: string;
  icon: LucideIcon;
  disabledReason?: string;
  run?: (ctx: {
    editor: Editor;
    range: Range;
    onInsertImage: () => void;
    onInsertEmbed: (provider: EmbedProvider) => void;
    onInsertMath: (kind: "inline" | "block") => void;
  }) => void;
}

const GROUP_ORDER: SlashGroup[] = ["Basic", "Technical", "Media", "Embeds"];

function calloutItem(variant: CalloutVariant, title: string, icon: LucideIcon): SlashItem {
  return {
    id: `callout-${variant}`,
    group: "Technical",
    title,
    description: `Insert a ${variant} callout block`,
    keywords: `callout alert note ${variant}`,
    icon,
    run: ({ editor, range }) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: "callout",
          attrs: { variant, title: calloutMeta(variant).label },
          content: [{ type: "paragraph", content: [{ type: "text", text: "Callout text…" }] }],
        })
        .run(),
  };
}

/** Slash menu catalogue (all groups live as of Batch 3). */
export const SLASH_ITEMS: SlashItem[] = [
  {
    id: "text",
    group: "Basic",
    title: "Text",
    description: "Plain paragraph",
    keywords: "paragraph body plain",
    icon: Type,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setParagraph().run(),
  },
  {
    id: "heading-2",
    group: "Basic",
    title: "Heading 2",
    description: "Section heading",
    keywords: "h2 title section",
    icon: Heading2,
    run: ({ editor, range }) =>
      editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run(),
  },
  {
    id: "heading-3",
    group: "Basic",
    title: "Heading 3",
    description: "Sub-section heading",
    keywords: "h3 subtitle",
    icon: Heading3,
    run: ({ editor, range }) =>
      editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run(),
  },
  {
    id: "heading-4",
    group: "Basic",
    title: "Heading 4",
    description: "Small heading",
    keywords: "h4",
    icon: Heading4,
    run: ({ editor, range }) =>
      editor.chain().focus().deleteRange(range).setHeading({ level: 4 }).run(),
  },
  {
    id: "bullet-list",
    group: "Basic",
    title: "Bullet list",
    description: "Unordered list",
    keywords: "ul bullets points",
    icon: List,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    id: "ordered-list",
    group: "Basic",
    title: "Numbered list",
    description: "Ordered list",
    keywords: "ol numbers steps",
    icon: ListOrdered,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    id: "quote",
    group: "Basic",
    title: "Quote",
    description: "Blockquote",
    keywords: "blockquote citation",
    icon: Quote,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    id: "divider",
    group: "Basic",
    title: "Divider",
    description: "Horizontal rule",
    keywords: "hr separator line rule",
    icon: Minus,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
  {
    id: "code-block",
    group: "Technical",
    title: "Code block",
    description: "Monospaced code with language",
    keywords: "code snippet pre programming",
    icon: Code2,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setCodeBlock().run(),
  },
  {
    id: "table",
    group: "Technical",
    title: "Table",
    description: "3 × 3 table with header row",
    keywords: "table grid rows columns",
    icon: TableIcon,
    run: ({ editor, range }) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  calloutItem("info", "Info callout", Info),
  calloutItem("tip", "Tip callout", Lightbulb),
  calloutItem("warning", "Warning callout", TriangleAlert),
  calloutItem("success", "Success callout", CircleCheck),
  calloutItem("danger", "Danger callout", OctagonAlert),
  calloutItem("architecture", "Architecture callout", Network),
  {
    id: "task-list",
    group: "Technical",
    title: "Task list",
    description: "Checklist with checkboxes",
    keywords: "task todo checklist checkbox",
    icon: ListTodo,
    run: ({ editor, range }) =>
      editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    id: "details",
    group: "Technical",
    title: "Details / accordion",
    description: "Collapsible section",
    keywords: "details accordion collapse toggle",
    icon: ChevronRight,
    run: ({ editor, range }) =>
      editor.chain().focus().deleteRange(range).insertContent(detailsNode()).run(),
  },
  {
    id: "code-output",
    group: "Technical",
    title: "Code output",
    description: "Terminal / program output block",
    keywords: "output terminal console result",
    icon: Terminal,
    run: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).run();
      insertCodeOutput(editor);
    },
  },
  {
    id: "code-group",
    group: "Technical",
    title: "Code group (tabs)",
    description: "Multi-file tabbed code blocks (2–6)",
    keywords: "codegroup tabs multi file snippet",
    icon: Files,
    run: ({ editor, range }) =>
      editor.chain().focus().deleteRange(range).insertContent(codeGroupNode()).run(),
  },
  {
    id: "mermaid",
    group: "Technical",
    title: "Architecture Diagram",
    description: "Live Mermaid flowchart, sequence, or ERD",
    keywords: "mermaid diagram flowchart sequence erd architecture",
    icon: GitBranch,
    run: ({ editor, range }) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: "mermaidBlock",
          attrs: { code: DEFAULT_MERMAID_CODE, caption: null, height: null },
        })
        .run(),
  },
  {
    id: "block-math",
    group: "Technical",
    title: "Block Math (KaTeX)",
    description: "Centered LaTeX equation block ($$...$$)",
    keywords: "math latex katex formula equation block",
    icon: Sigma,
    run: ({ editor, range, onInsertMath }) => {
      editor.chain().focus().deleteRange(range).run();
      onInsertMath("block");
    },
  },
  {
    id: "inline-math",
    group: "Technical",
    title: "Inline Math (KaTeX)",
    description: "Inline LaTeX expression ($...$)",
    keywords: "math latex katex formula inline",
    icon: Sigma,
    run: ({ editor, range, onInsertMath }) => {
      editor.chain().focus().deleteRange(range).run();
      onInsertMath("inline");
    },
  },
  {
    id: "image",
    group: "Media",
    title: "Image",
    description: "Insert from the media library",
    keywords: "image picture photo media upload",
    icon: ImagePlus,
    run: ({ editor, range, onInsertImage }) => {
      editor.chain().focus().deleteRange(range).run();
      onInsertImage();
    },
  },
  {
    id: "video-embed",
    group: "Embeds",
    title: "Video embed",
    description: "YouTube video",
    keywords: "youtube video embed",
    icon: SquarePlay,
    run: ({ editor, range, onInsertEmbed }) => {
      editor.chain().focus().deleteRange(range).run();
      onInsertEmbed("youtube");
    },
  },
  {
    id: "codepen-embed",
    group: "Embeds",
    title: "CodePen embed",
    description: "Interactive CodePen demo",
    keywords: "codepen demo embed playground",
    icon: Code2,
    run: ({ editor, range, onInsertEmbed }) => {
      editor.chain().focus().deleteRange(range).run();
      onInsertEmbed("codepen");
    },
  },
];

export function filterSlashItems(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_ITEMS;
  const matches = SLASH_ITEMS.filter((item) =>
    `${item.title} ${item.keywords} ${item.group}`.toLowerCase().includes(q),
  );
  // Title-prefix matches first, catalogue order otherwise.
  return matches.sort((a, b) => {
    const aRank = a.title.toLowerCase().startsWith(q) ? 0 : 1;
    const bRank = b.title.toLowerCase().startsWith(q) ? 0 : 1;
    return aRank - bRank;
  });
}

interface SlashMenuListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

const SlashMenuList = forwardRef<
  SlashMenuListHandle,
  { items: SlashItem[]; command: (item: SlashItem) => void }
>(function SlashMenuList({ items, command }, ref) {
  const firstEnabled = items.findIndex((item) => !item.disabledReason);
  const [selected, setSelected] = useState(firstEnabled);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());

  // Reset highlight to the first enabled item whenever the filter changes.
  useEffect(() => {
    setSelected(items.findIndex((item) => !item.disabledReason));
  }, [items]);

  useEffect(() => {
    const item = items[selected];
    if (item) itemRefs.current.get(item.id)?.scrollIntoView({ block: "nearest" });
  }, [items, selected]);

  useImperativeHandle(ref, () => ({
    onKeyDown(event: KeyboardEvent): boolean {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const dir = event.key === "ArrowDown" ? 1 : -1;
        setSelected((prev) => {
          let next = prev;
          for (let step = 0; step < items.length; step += 1) {
            next = (next + dir + items.length) % items.length;
            if (!items[next].disabledReason) return next;
          }
          return prev;
        });
        return true;
      }
      if (event.key === "Enter") {
        const item = items[selected];
        if (item && !item.disabledReason) {
          command(item);
          return true;
        }
        return items.length > 0;
      }
      // Escape is handled by the suggestion plugin itself (dismiss).
      return false;
    },
  }));

  if (items.length === 0) {
    return (
      <div className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-4 text-sm text-muted shadow-xl">
        No blocks match. Press Esc to dismiss.
      </div>
    );
  }

  return (
    <div
      role="listbox"
      aria-label="Insert block"
      className="max-h-[min(20rem,45vh)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-border bg-surface p-1.5 shadow-xl"
    >
      {GROUP_ORDER.map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group}>
            <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
              {group}
            </p>
            {groupItems.map((item) => {
              const index = items.indexOf(item);
              const Icon = item.icon;
              const disabled = Boolean(item.disabledReason);
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    if (el) itemRefs.current.set(item.id, el);
                    else itemRefs.current.delete(item.id);
                  }}
                  type="button"
                  role="option"
                  aria-selected={index === selected}
                  aria-disabled={disabled}
                  disabled={disabled}
                  title={item.disabledReason}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => {
                    if (!disabled) setSelected(index);
                  }}
                  onClick={() => {
                    if (!disabled) command(item);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left",
                    index === selected && !disabled && "bg-pill",
                    disabled && "cursor-not-allowed opacity-50",
                  )}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle text-muted">
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">
                      {item.title}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      {item.disabledReason ?? item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
      <p className="border-t border-border px-2.5 py-1.5 text-[11px] text-muted">
        ↑↓ navigate · Enter insert · Esc dismiss
      </p>
    </div>
  );
});

/**
 * `/` slash command menu. Custom Suggestion-based extension with a custom
 * positioned React div (the suggestion plugin's managed `mount()` handles
 * positioning via Floating UI — no tippy).
 */
export function slashCommandExtension(
  onInsertImage: () => void,
  onInsertEmbed: (provider: EmbedProvider) => void = () => {},
  onInsertMath: (kind: "inline" | "block") => void = () => {},
) {
  return Extension.create({
    name: "slashCommand",
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashItem, SlashItem>({
          editor: this.editor,
          char: "/",
          // Only at the start of a block's text, so typing URLs or paths
          // mid-sentence never opens the menu.
          startOfLine: true,
          allowSpaces: false,
          allow: ({ state, range }) => {
            const $from = state.doc.resolve(range.from);
            for (let depth = $from.depth; depth > 0; depth -= 1) {
              const type = $from.node(depth).type.name;
              if (type === "codeBlock" || type === "codeOutput" || type === "table")
                return false;
            }
            return true;
          },
          items: ({ query }) => filterSlashItems(query),
          command: ({ editor, range, props }) => {
            props.run?.({ editor, range, onInsertImage, onInsertEmbed, onInsertMath });
          },
          render: () => {
            let component: ReactRenderer<SlashMenuListHandle> | null = null;
            let unmount: (() => void) | null = null;
            return {
              onStart: (props: SuggestionProps<SlashItem, SlashItem>) => {
                component = new ReactRenderer(SlashMenuList, {
                  props: { items: props.items, command: props.command },
                  editor: props.editor,
                });
                component.element.style.zIndex = "60";
                unmount = props.mount(component.element);
              },
              onUpdate: (props: SuggestionProps<SlashItem, SlashItem>) => {
                component?.updateProps({ items: props.items, command: props.command });
              },
              onKeyDown: ({ event }) => component?.ref?.onKeyDown(event) ?? false,
              onExit: () => {
                unmount?.();
                component?.destroy();
                component = null;
                unmount = null;
              },
            };
          },
        }),
      ];
    },
  });
}
