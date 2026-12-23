import { Extension, type Editor } from "@tiptap/core";
import FileHandler from "@tiptap/extension-file-handler";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import {
  Embed,
  MediaImage,
  UploadPlaceholderExtension,
  uploadAndInsert,
  type UploadMessage,
} from "@/features/editor/media-blocks";
import {
  createMathExtensions,
  type MathEditTarget,
} from "@/features/editor/math-blocks";
import { MermaidBlock } from "@/features/editor/mermaid-block";
import { slashCommandExtension } from "@/features/editor/slash-menu";
import type { EmbedProvider } from "@/lib/embed";
import {
  Callout,
  CodeGroup,
  CodeOutput,
  Details,
  DetailsSummary,
  DevnotesCodeBlock,
} from "@/features/editor/technical-blocks";
import { safeHref } from "@/lib/content";
import { lowlight } from "@/lib/highlight";

export type { CalloutVariant } from "@/features/editor/technical-blocks";
export { Embed, MediaImage } from "@/features/editor/media-blocks";

/**
 * Writing ergonomics keymap (no new node types):
 * - Tab / Shift-Tab: indent/outdent list items; two-space indent and
 *   line outdent inside code blocks. Outside those, Tab keeps its normal
 *   focus-navigation behaviour (table cell navigation is TableKit's).
 * - Mod-Enter: exit the enclosing code block / blockquote / callout into
 *   a fresh paragraph after it.
 * Markdown input rules (##/###/####, >, -, 1., ---, ```lang) are
 * StarterKit built-ins; `- [ ]` / `- [x]` come from TaskItem. `#` alone
 * intentionally does not convert: the article title is the H1 and stored
 * headings are levels 2–4.
 */
export const EditorKeymap = Extension.create({
  name: "editorKeymap",
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        if (editor.isActive("codeBlock") || editor.isActive("codeOutput")) {
          return editor.chain().focus().insertContent("  ").run();
        }
        return (
          editor.chain().focus().sinkListItem("listItem").run() ||
          editor.chain().focus().sinkListItem("taskItem").run()
        );
      },
      "Shift-Tab": ({ editor }) => {
        if (editor.isActive("codeBlock") || editor.isActive("codeOutput")) {
          const { $from } = editor.state.selection;
          const textBefore = $from.parent.textBetween(0, $from.parentOffset, "\n", "\n");
          const lineStart = textBefore.lastIndexOf("\n") + 1;
          const indent = textBefore.slice(lineStart).match(/^ {1,2}/)?.[0];
          if (!indent) return true;
          const from = $from.pos - ($from.parentOffset - lineStart);
          return editor
            .chain()
            .focus()
            .deleteRange({ from, to: from + indent.length })
            .run();
        }
        return (
          editor.chain().focus().liftListItem("listItem").run() ||
          editor.chain().focus().liftListItem("taskItem").run()
        );
      },
      "Mod-Enter": ({ editor }) => {
        const { $from } = editor.state.selection;
        for (let depth = $from.depth; depth > 0; depth -= 1) {
          const type = $from.node(depth).type.name;
          if (
            type === "codeBlock" ||
            type === "codeOutput" ||
            type === "blockquote" ||
            type === "callout" ||
            type === "details"
          ) {
            const after = $from.after(depth);
            const next = editor.state.doc.nodeAt(after);
            if (next?.type.name === "paragraph" && next.content.size === 0) {
              return editor
                .chain()
                .focus()
                .setTextSelection(after + 1)
                .run();
            }
            return editor
              .chain()
              .focus()
              .insertContentAt(after, { type: "paragraph" })
              .setTextSelection(after + 1)
              .run();
          }
        }
        return false;
      },
    };
  },
});

/**
 * Smart URL paste: pasting a single http(s)/mailto URL onto selected
 * text turns the selection into a link instead of replacing it.
 * Validated with safeHref; anything else pastes normally.
 * Wired via editorProps.handlePaste in the studio.
 */
export function handleSmartUrlPaste(editor: Editor, event: ClipboardEvent): boolean {
  if (
    editor.state.selection.empty ||
    editor.isActive("codeBlock") ||
    editor.isActive("codeOutput")
  )
    return false;
  const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
  if (!text || /\s/.test(text) || !/^(https?:\/\/|mailto:)/i.test(text)) return false;
  const href = safeHref(text);
  if (!href) return false;
  event.preventDefault();
  return editor.chain().focus().setLink({ href }).run();
}

export function editorExtensions(options?: {
  onInsertImage?: () => void;
  onInsertEmbed?: (provider: EmbedProvider) => void;
  onUploadMessage?: UploadMessage;
  onEditMath?: (target: MathEditTarget) => void;
  onInsertMath?: (kind: "inline" | "block") => void;
}) {
  const onUploadMessage: UploadMessage = options?.onUploadMessage ?? (() => {});
  return [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      link: { openOnClick: false, autolink: true },
      underline: false,
      codeBlock: false,
    }),
    DevnotesCodeBlock.configure({ lowlight, defaultLanguage: "plaintext" }),
    CodeGroup,
    CodeOutput,
    MermaidBlock,
    ...createMathExtensions(options?.onEditMath),
    Details,
    DetailsSummary,
    TaskList,
    TaskItem.configure({ nested: true }),
    MediaImage,
    Embed,
    UploadPlaceholderExtension,
    FileHandler.configure({
      consumePasteEvent: true,
      onDrop: (editor, files, pos) => {
        void uploadAndInsert(editor, files, pos, onUploadMessage);
      },
      onPaste: (editor, files) => {
        const { from, to, empty } = editor.state.selection;
        if (!empty) editor.chain().focus().deleteRange({ from, to }).run();
        void uploadAndInsert(editor, files, from, onUploadMessage);
      },
    }),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({
      placeholder: "Start writing your article…  (type / for blocks, ## for a heading)",
    }),
    Callout,
    EditorKeymap,
    slashCommandExtension(
      options?.onInsertImage ?? (() => {}),
      options?.onInsertEmbed ?? (() => {}),
      options?.onInsertMath ?? (() => {}),
    ),
  ];
}
