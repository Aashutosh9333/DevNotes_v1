"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, Code, Eraser, Italic, Link2, Strikethrough, X } from "lucide-react";
import { useState } from "react";
import { safeHref } from "@/lib/content";
import { cn } from "@/lib/cn";

const shouldShowBubbleMenu = ({
  editor: instance,
  from,
  to,
}: {
  editor: Editor;
  from: number;
  to: number;
}) =>
  from !== to &&
  instance.isEditable &&
  !instance.isActive("codeBlock") &&
  !instance.isActive("codeOutput");

const bubbleOptions = {
  placement: "top" as const,
  strategy: "fixed" as const,
};

/**
 * Floating formatting menu on text selection (Tiptap BubbleMenu from
 * @tiptap/react/menus powered by Floating UI). Active formatting marks are
 * read via granular `useEditorState` selectors so cursor movements never
 * re-render the parent Writing Studio tree.
 */
export function EditorBubbleMenu({ editor }: { editor: Editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const active = useEditorState({
    editor,
    selector: ({ editor: instance }) => ({
      empty: instance.state.selection.empty,
      bold: instance.isActive("bold"),
      italic: instance.isActive("italic"),
      strike: instance.isActive("strike"),
      code: instance.isActive("code"),
      link: instance.isActive("link"),
    }),
  });

  // Hide the inline link editor cleanly when selection collapses.
  const showLinkEditor = linkOpen && !active.empty;

  const btn = (active: boolean) =>
    cn(
      "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-primary",
      active && "bg-pill text-primary",
    );
  const chain = () => editor.chain().focus();

  function openLinkEditor() {
    const previous = editor.getAttributes("link").href as string | undefined;
    setLinkValue(previous ?? "https://");
    setLinkError(null);
    setLinkOpen(true);
  }

  function applyLink() {
    const value = linkValue.trim();
    if (!value) {
      chain().extendMarkRange("link").unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const href = safeHref(value);
    if (!href) {
      setLinkError("Only http(s), mailto and internal links are allowed.");
      return;
    }
    chain().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false);
  }

  const items = [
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
      label: "Link",
      icon: <Link2 className="h-4 w-4" />,
      active: active.link,
      run: openLinkEditor,
    },
    {
      label: "Clear formatting",
      icon: <Eraser className="h-4 w-4" />,
      active: false,
      run: () => chain().unsetAllMarks().run(),
    },
  ];

  return (
    <BubbleMenu
      editor={editor}
      updateDelay={120}
      options={bubbleOptions}
      shouldShow={shouldShowBubbleMenu}
      className="z-50 max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-surface p-1 shadow-xl"
    >
      {showLinkEditor ? (
        <div className="w-72 p-1">
          <label htmlFor="bubble-link-url" className="sr-only">
            Link URL
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="bubble-link-url"
              type="url"
              value={linkValue}
              autoFocus
              onChange={(event) => setLinkValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyLink();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setLinkOpen(false);
                  editor.commands.focus();
                }
              }}
              placeholder="https://… (empty removes link)"
              className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-[13px] text-ink focus:outline-2 focus:outline-primary"
            />
            <button
              type="button"
              onClick={applyLink}
              className="h-8 shrink-0 rounded-md bg-primary-filled px-2.5 text-[13px] font-medium text-white hover:bg-primary-strong"
            >
              Apply
            </button>
            <button
              type="button"
              aria-label="Cancel link editing"
              onClick={() => {
                setLinkOpen(false);
                editor.commands.focus();
              }}
              className={btn(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {linkError && (
            <p role="alert" className="mt-1.5 text-[12px] text-error">
              {linkError}
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-0.5" role="toolbar" aria-label="Selection formatting">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={item.active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={item.run}
              className={btn(item.active)}
            >
              {item.icon}
            </button>
          ))}
        </div>
      )}
    </BubbleMenu>
  );
}
