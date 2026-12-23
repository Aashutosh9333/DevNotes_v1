"use client";

import type { Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, Code, Eraser, Italic, Link2, Strikethrough, X } from "lucide-react";
import { useEffect, useReducer, useState } from "react";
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

/**
 * Floating formatting menu on text selection (Tiptap BubbleMenu from
 * @tiptap/react/menus, which registers the @tiptap/extension-bubble-menu
 * plugin itself). Link editing is a small inline input validated with
 * safeHref — no window.prompt.
 */
export function EditorBubbleMenu({ editor }: { editor: Editor }) {
  const [, forceRender] = useReducer((x: number) => x + 1, 0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  // Keep active states fresh while the menu is up; isolated to this
  // component so selection changes never re-render the whole studio.
  useEffect(() => {
    const onTransaction = () => {
      if (editor.state.selection.empty) setLinkOpen(false);
      forceRender();
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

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
      active: editor.isActive("bold"),
      run: () => chain().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: <Italic className="h-4 w-4" />,
      active: editor.isActive("italic"),
      run: () => chain().toggleItalic().run(),
    },
    {
      label: "Strikethrough",
      icon: <Strikethrough className="h-4 w-4" />,
      active: editor.isActive("strike"),
      run: () => chain().toggleStrike().run(),
    },
    {
      label: "Inline code",
      icon: <Code className="h-4 w-4" />,
      active: editor.isActive("code"),
      run: () => chain().toggleCode().run(),
    },
    {
      label: "Link",
      icon: <Link2 className="h-4 w-4" />,
      active: editor.isActive("link"),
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
      updateDelay={150}
      shouldShow={shouldShowBubbleMenu}
      className="z-50 rounded-xl border border-border bg-surface p-1 shadow-xl"
    >
      {linkOpen ? (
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
