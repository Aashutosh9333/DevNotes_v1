"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  ChevronRight,
  Code,
  Code2,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Redo2,
  SquarePlay,
  Strikethrough,
  Table as TableIcon,
  Terminal,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { memo, type ReactNode } from "react";
import type { CalloutVariant } from "@/features/editor/extensions";
import { calloutMeta, detailsNode, insertCodeOutput } from "@/features/editor/technical-blocks";
import { cn } from "@/lib/cn";
import { safeHref } from "@/lib/content";

/**
 * Memoized formatting toolbar subscribed via granular `useEditorState`
 * selectors — cursor movements and typing never re-render the parent
 * Writing Studio tree, and the bar only updates when an active state flips.
 * Horizontally scrollable as a single compact sticky row on mobile (375px)
 * so it never widens the page.
 */
export const EditorToolbar = memo(function EditorToolbar({
  editor,
  onInsertImage,
  onInsertEmbed,
}: {
  editor: Editor;
  onInsertImage: () => void;
  onInsertEmbed: () => void;
}) {
  const active = useEditorState({
    editor,
    selector: ({ editor: instance }) => ({
      h2: instance.isActive("heading", { level: 2 }),
      h3: instance.isActive("heading", { level: 3 }),
      h4: instance.isActive("heading", { level: 4 }),
      bold: instance.isActive("bold"),
      italic: instance.isActive("italic"),
      strike: instance.isActive("strike"),
      code: instance.isActive("code"),
      bulletList: instance.isActive("bulletList"),
      orderedList: instance.isActive("orderedList"),
      blockquote: instance.isActive("blockquote"),
      codeBlock: instance.isActive("codeBlock"),
      codeOutput: instance.isActive("codeOutput"),
      taskList: instance.isActive("taskList"),
      details: instance.isActive("details"),
      link: instance.isActive("link"),
      embed: instance.isActive("embed"),
      table: instance.isActive("table"),
      calloutInfo: instance.isActive("callout", { variant: "info" }),
      calloutWarning: instance.isActive("callout", { variant: "warning" }),
      canUndo: instance.can().undo(),
      canRedo: instance.can().redo(),
    }),
  });

  const btn = (isActive: boolean) =>
    cn(
      "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary",
      isActive && "bg-pill text-primary",
    );
  const chain = () => editor.chain().focus();

  function insertCallout(variant: CalloutVariant) {
    chain()
      .insertContent({
        type: "callout",
        attrs: { variant, title: calloutMeta(variant).label },
        content: [{ type: "paragraph", content: [{ type: "text", text: "Callout text…" }] }],
      })
      .run();
  }

  function setLink() {
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", previous ?? "https://");
    if (url === null) return;
    if (url === "") {
      chain().unsetLink().run();
      return;
    }
    const href = safeHref(url);
    if (!href) {
      window.alert("Only http(s), mailto and internal links are allowed.");
      return;
    }
    chain().extendMarkRange("link").setLink({ href }).run();
  }

  const items: {
    label: string;
    icon: ReactNode;
    active: boolean;
    disabled?: boolean;
    run: () => void;
  }[] = [
    {
      label: "Heading 2",
      icon: <Heading2 className="h-4 w-4" />,
      active: active.h2,
      run: () => chain().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Heading 3",
      icon: <Heading3 className="h-4 w-4" />,
      active: active.h3,
      run: () => chain().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "Heading 4",
      icon: <Heading4 className="h-4 w-4" />,
      active: active.h4,
      run: () => chain().toggleHeading({ level: 4 }).run(),
    },
    {
      label: "Bold",
      icon: <Bold className="h-4 w-4" />,
      active: active.bold,
      run: () => chain().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: <Italic className="h-4 w-4" />,
      active: active.italic,
      run: () => chain().toggleItalic().run(),
    },
    {
      label: "Strikethrough",
      icon: <Strikethrough className="h-4 w-4" />,
      active: active.strike,
      run: () => chain().toggleStrike().run(),
    },
    {
      label: "Inline code",
      icon: <Code className="h-4 w-4" />,
      active: active.code,
      run: () => chain().toggleCode().run(),
    },
    {
      label: "Bullet list",
      icon: <List className="h-4 w-4" />,
      active: active.bulletList,
      run: () => chain().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: <ListOrdered className="h-4 w-4" />,
      active: active.orderedList,
      run: () => chain().toggleOrderedList().run(),
    },
    {
      label: "Blockquote",
      icon: <Quote className="h-4 w-4" />,
      active: active.blockquote,
      run: () => chain().toggleBlockquote().run(),
    },
    {
      label: "Code block",
      icon: <Code2 className="h-4 w-4" />,
      active: active.codeBlock,
      run: () => chain().toggleCodeBlock().run(),
    },
    {
      label: "Code output (below code block)",
      icon: <Terminal className="h-4 w-4" />,
      active: active.codeOutput,
      run: () => insertCodeOutput(editor),
    },
    {
      label: "Task list",
      icon: <ListTodo className="h-4 w-4" />,
      active: active.taskList,
      run: () => chain().toggleTaskList().run(),
    },
    {
      label: "Details / accordion",
      icon: <ChevronRight className="h-4 w-4" />,
      active: active.details,
      run: () => chain().insertContent(detailsNode()).run(),
    },
    {
      label: "Horizontal rule",
      icon: <Minus className="h-4 w-4" />,
      active: false,
      run: () => chain().setHorizontalRule().run(),
    },
    {
      label: "Link",
      icon: <Link2 className="h-4 w-4" />,
      active: active.link,
      run: setLink,
    },
    {
      label: "Insert image",
      icon: <ImagePlus className="h-4 w-4" />,
      active: false,
      run: onInsertImage,
    },
    {
      label: "Insert embed (YouTube / CodePen)",
      icon: <SquarePlay className="h-4 w-4" />,
      active: active.embed,
      run: onInsertEmbed,
    },
    {
      label: "Insert table",
      icon: <TableIcon className="h-4 w-4" />,
      active: active.table,
      run: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      label: "Info callout",
      icon: <Info className="h-4 w-4" />,
      active: active.calloutInfo,
      run: () => insertCallout("info"),
    },
    {
      label: "Warning callout",
      icon: <TriangleAlert className="h-4 w-4" />,
      active: active.calloutWarning,
      run: () => insertCallout("warning"),
    },
    {
      label: "Undo",
      icon: <Undo2 className="h-4 w-4" />,
      active: false,
      disabled: !active.canUndo,
      run: () => chain().undo().run(),
    },
    {
      label: "Redo",
      icon: <Redo2 className="h-4 w-4" />,
      active: false,
      disabled: !active.canRedo,
      run: () => chain().redo().run(),
    },
  ];

  return (
    <div
      className="devnotes-toolbar-scroll sticky top-[60px] z-20 flex flex-nowrap items-center gap-0.5 overflow-x-auto border-b border-border bg-surface/95 px-3 py-2 backdrop-blur md:static md:flex-wrap md:overflow-visible md:bg-surface-subtle/50"
      role="toolbar"
      aria-label="Formatting"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          title={item.label}
          aria-label={item.label}
          aria-pressed={item.active}
          disabled={item.disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={item.run}
          className={btn(item.active)}
        >
          {item.icon}
        </button>
      ))}
      <select
        aria-label="Callout variant"
        className="ml-1 h-8 shrink-0 rounded-md border border-border bg-surface px-2 text-[13px] text-muted"
        defaultValue=""
        onChange={(event) => {
          if (event.target.value) insertCallout(event.target.value as CalloutVariant);
          event.target.value = "";
        }}
      >
        <option value="">Callout…</option>
        <option value="info">Info</option>
        <option value="note">Note</option>
        <option value="tip">Tip</option>
        <option value="success">Success</option>
        <option value="warning">Warning</option>
        <option value="danger">Danger</option>
        <option value="architecture">Architecture</option>
      </select>
    </div>
  );
});
