import { describe, expect, it } from "vitest";
import { contentJsonSchema } from "../src/lib/content-schema";

// Batch 5: contentJson allowlist (lib/content-schema). Pure unit tests —
// no database. API-level wiring is covered in api.test.ts.

const text = (t: string, marks?: unknown[]) => ({
  type: "text",
  text: t,
  ...(marks ? { marks } : {}),
});
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const link = (href: string) => [{ type: "link", attrs: { href } }];

const accepts = (value: unknown) => contentJsonSchema.safeParse(value).success;

describe("content schema: valid documents", () => {
  it("accepts every editor node and mark type, stripping unknown attrs", () => {
    const result = contentJsonSchema.safeParse(
      doc(
        { type: "heading", attrs: { level: 3 }, content: [text("Heading")] },
        p(
          text("bold", [{ type: "bold" }]),
          text("italic", [{ type: "italic" }]),
          text("strike", [{ type: "strike" }]),
          text("code", [{ type: "code" }]),
          text("link", [
            {
              type: "link",
              attrs: {
                href: "https://example.com/docs",
                target: "_blank",
                rel: "noopener noreferrer",
                class: null,
              },
            },
          ]),
          { type: "hardBreak" },
          text("after break"),
        ),
        { type: "blockquote", content: [p(text("quoted"))] },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [p(text("bullet"))] }],
        },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [p(text("numbered"))] }],
        },
        {
          type: "taskList",
          content: [
            { type: "taskItem", attrs: { checked: true }, content: [p(text("done"))] },
            { type: "taskItem", attrs: { checked: false }, content: [p(text("todo"))] },
          ],
        },
        { type: "horizontalRule" },
        {
          type: "codeBlock",
          attrs: {
            language: "typescript",
            filename: "app.ts",
            wrap: true,
            lineNumbers: true,
            futureAttr: "strip me",
          },
          content: [text("const x = 1;")],
          unknownNodeKey: true,
        },
        {
          type: "codeOutput",
          attrs: { label: "Output", collapsible: true },
          content: [text("1")],
        },
        {
          type: "callout",
          attrs: { variant: "architecture", title: "Design note" },
          content: [p(text("callout body"))],
        },
        {
          type: "details",
          attrs: { open: true },
          content: [
            { type: "detailsSummary", content: [text("Summary")] },
            p(text("details body")),
          ],
        },
        {
          type: "image",
          attrs: {
            src: "https://cdn.example.com/diagram.png",
            alt: "Diagram",
            title: null,
            caption: "Figure 1",
            width: "wide",
            align: "left",
            mediaId: null,
          },
        },
        { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ", title: null } },
        {
          type: "embed",
          attrs: { provider: "codepen", embedId: "someuser/AbCdEfG", title: "Demo" },
        },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableHeader",
                  attrs: { colspan: 1, rowspan: 1, colwidth: null },
                  content: [p(text("Head"))],
                },
                {
                  type: "tableCell",
                  attrs: { colspan: 2, rowspan: 1, colwidth: [120, 80] },
                  content: [p(text("Cell"))],
                },
              ],
            },
          ],
        },
      ),
    );
    expect(result.success).toBe(true);
    if (result.success) {
      const stored = JSON.stringify(result.data);
      expect(stored).not.toContain("futureAttr");
      expect(stored).not.toContain("unknownNodeKey");
    }
  });

  it("accepts legacy docs (seed shape: minimal attrs, 4 callout variants)", () => {
    for (const variant of ["info", "tip", "success", "warning"]) {
      expect(
        accepts(
          doc(
            { type: "heading", attrs: { level: 2 }, content: [text("Legacy")] },
            { type: "codeBlock", attrs: { language: "javascript" }, content: [text("x")] },
            { type: "callout", attrs: { variant }, content: [p(text("note"))] },
            {
              type: "image",
              attrs: {
                src: "https://example.com/old.png",
                alt: "old",
                title: "legacy caption",
                mediaId: null,
              },
            },
            {
              type: "bulletList",
              content: [{ type: "listItem", content: [p(text("item"))] }],
            },
          ),
        ),
      ).toBe(true);
    }
  });

  it("accepts null attrs, omitted attrs and empty blocks (no null->400)", () => {
    expect(
      accepts(
        doc(
          { type: "paragraph" },
          {
            type: "codeBlock",
            attrs: { language: null, filename: null, wrap: false, lineNumbers: false },
            content: [text("plain")],
          },
          { type: "callout", attrs: { variant: "danger", title: null }, content: [p(text("!"))] },
          {
            type: "image",
            attrs: {
              src: "/uploads/diagram.png",
              alt: null,
              title: null,
              caption: null,
              width: null,
              align: null,
              mediaId: null,
            },
          },
          { type: "heading", content: [text("No attrs heading")] },
        ),
      ),
    ).toBe(true);
    expect(accepts({ type: "doc", content: [{ type: "paragraph" }] })).toBe(true);
  });

  it("accepts https, mailto, internal and anchor links", () => {
    for (const href of [
      "https://example.com/a?b=1#frag",
      "http://example.com",
      "mailto:hello@example.com",
      "/articles/some-post",
      "#section-heading",
    ]) {
      expect(accepts(doc(p(text("x", link(href))))), href).toBe(true);
    }
  });

  it("accepts a 3,000+ word article well under the limits", () => {
    const paragraphs = Array.from({ length: 120 }, () =>
      p(text("word ".repeat(30).trim())),
    );
    expect(accepts(doc(...paragraphs))).toBe(true);
  });
});

describe("content schema: rejected documents", () => {
  it("rejects unknown node types anywhere in the tree", () => {
    expect(accepts(doc({ type: "script", content: [text("alert(1)")] }))).toBe(false);
    expect(
      accepts(doc({ type: "blockquote", content: [{ type: "iframe", attrs: {} }] })),
    ).toBe(false);
    // Real types in impossible positions reject too.
    expect(accepts(doc(text("loose text")))).toBe(false);
    expect(accepts(doc({ type: "detailsSummary", content: [text("orphan")] }))).toBe(false);
    expect(accepts({ type: "paragraph", content: [text("not a doc")] })).toBe(false);
  });

  it("rejects unknown marks, including underline (disabled in the editor)", () => {
    expect(accepts(doc(p(text("x", [{ type: "underline" }]))))).toBe(false);
    expect(accepts(doc(p(text("x", [{ type: "highlight", attrs: { color: "red" } }]))))).toBe(
      false,
    );
  });

  it("rejects javascript:, data:, vbscript: and protocol-relative links", () => {
    for (const href of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "vbscript:msgbox(1)",
      "//evil.example.com/phish",
      "/\\evil.example.com",
      "https://user:password@example.com/",
      "not a url",
    ]) {
      expect(accepts(doc(p(text("x", link(href))))), href).toBe(false);
    }
  });

  it("rejects data:, blob: and protocol-relative image srcs", () => {
    const image = (src: string) => doc({ type: "image", attrs: { src } });
    for (const src of [
      "data:image/png;base64,iVBORw0KGgo=",
      "blob:https://example.com/9f2c",
      "//evil.example.com/tracker.png",
      "/uploads/../secret.png",
      "javascript:alert(1)",
    ]) {
      expect(accepts(image(src)), src).toBe(false);
    }
    expect(accepts(image("/uploads/photo.webp"))).toBe(true);
    expect(accepts(image("https://cdn.example.com/photo.webp"))).toBe(true);
  });

  it("rejects invalid embed providers and ids, accepts strict ids", () => {
    const embed = (provider: string, embedId: string) =>
      doc({ type: "embed", attrs: { provider, embedId, title: null } });
    expect(accepts(embed("vimeo", "123456789"))).toBe(false);
    expect(accepts(embed("youtube", "https://youtube.com/watch?v=dQw4w9WgXcQ"))).toBe(false);
    expect(accepts(embed("youtube", "tooShort"))).toBe(false);
    expect(accepts(embed("youtube", "dQw4w9WgXcQextra"))).toBe(false);
    expect(accepts(embed("codepen", "user/pen/extra"))).toBe(false);
    expect(accepts(embed("codepen", "user/pen_id"))).toBe(false);
    expect(accepts(embed("codepen", "/AbCdEfG"))).toBe(false);
    expect(accepts(embed("youtube", "dQw4w9WgXcQ"))).toBe(true);
    expect(accepts(embed("codepen", "some-user/AbCdEfG"))).toBe(true);
  });

  it("rejects wrong-typed or out-of-range attrs", () => {
    expect(
      accepts(doc({ type: "heading", attrs: { level: "2" }, content: [text("H")] })),
    ).toBe(false);
    expect(
      accepts(doc({ type: "heading", attrs: { level: 9 }, content: [text("H")] })),
    ).toBe(false);
    expect(
      accepts(doc({ type: "callout", attrs: { variant: "neon" }, content: [p(text("x"))] })),
    ).toBe(false);
    expect(
      accepts(
        doc({
          type: "taskList",
          content: [
            { type: "taskItem", attrs: { checked: "yes" }, content: [p(text("x"))] },
          ],
        }),
      ),
    ).toBe(false);
    expect(
      accepts(
        doc({
          type: "image",
          attrs: { src: "https://example.com/a.png", width: "huge" },
        }),
      ),
    ).toBe(false);
    expect(accepts(doc(p({ type: "text" })))).toBe(false);
  });

  it("rejects documents over the depth, node and text limits", () => {
    let deep: unknown = p(text("bottom"));
    for (let i = 0; i < 30; i += 1) deep = { type: "blockquote", content: [deep] };
    expect(accepts(doc(deep))).toBe(false);

    const many = Array.from({ length: 6000 }, () => p(text("x")));
    expect(accepts(doc(...many))).toBe(false);

    const hugeText = doc(p(text("a".repeat(1_000_001))));
    expect(accepts(hugeText)).toBe(false);
  });

  it("rejects malformed highlightLines, unknown languages, and invalid codeGroup sizes", () => {
    expect(
      accepts(
        doc({
          type: "codeBlock",
          attrs: { language: "typescript", highlightLines: "1,3-5;alert(1)" },
          content: [text("x")],
        }),
      ),
    ).toBe(false);
    expect(
      accepts(
        doc({
          type: "codeBlock",
          attrs: { language: "brainfuck" },
          content: [text("+++")],
        }),
      ),
    ).toBe(false);
    // codeGroup requires 2–6 codeBlock children
    expect(
      accepts(
        doc({
          type: "codeGroup",
          content: [{ type: "codeBlock", attrs: { language: "ts" }, content: [text("1")] }],
        }),
      ),
    ).toBe(false);
    expect(
      accepts(
        doc({
          type: "codeGroup",
          content: Array.from({ length: 7 }, () => ({
            type: "codeBlock",
            attrs: { language: "typescript" },
            content: [text("1")],
          })),
        }),
      ),
    ).toBe(false);
    expect(
      accepts(doc({ type: "codeGroup", content: [p(text("not a codeBlock")), p(text("no"))] })),
    ).toBe(false);
  });

  it("rejects XSS/HTML injection and oversized payloads in mermaidBlock and math nodes", () => {
    expect(
      accepts(
        doc({
          type: "mermaidBlock",
          attrs: { code: "graph TD\nA[<script>alert(1)</script>]-->B" },
        }),
      ),
    ).toBe(false);
    expect(
      accepts(
        doc({
          type: "mermaidBlock",
          attrs: { code: 'flowchart LR\nclick A "javascript:alert(1)"' },
        }),
      ),
    ).toBe(false);
    expect(
      accepts(
        doc({
          type: "mermaidBlock",
          attrs: { code: 'flowchart LR\nA["<img src=x onerror=alert(1)>"]-->B' },
        }),
      ),
    ).toBe(false);
    expect(
      accepts(doc({ type: "mermaidBlock", attrs: { code: "A".repeat(15_001) } })),
    ).toBe(false);
    expect(
      accepts(doc(p({ type: "inlineMath", attrs: { latex: "x".repeat(1_001) } }))),
    ).toBe(false);
    expect(
      accepts(doc({ type: "blockMath", attrs: { latex: "x".repeat(4_001) } })),
    ).toBe(false);
    expect(
      accepts(doc({ type: "safeEmbed", attrs: { provider: "vimeo", embedId: "123456" } })),
    ).toBe(false);
  });
});

describe("content schema: Milestone 2 super-blocks", () => {
  it("accepts codeGroup, upgraded codeBlock, codeOutput, mermaidBlock, inlineMath, blockMath, note callout, and safeEmbed", () => {
    const rich = doc(
      {
        type: "codeGroup",
        content: [
          {
            type: "codeBlock",
            attrs: {
              language: "prisma",
              filename: "schema.prisma",
              highlightLines: "2, 4-5",
              showLineNumbers: true,
              wrapLines: false,
            },
            content: [text("model Post {\n  id String @id\n}")],
          },
          {
            type: "codeBlock",
            attrs: {
              language: "typescript",
              filename: "posts.service.ts",
              highlightLines: "1",
              showLineNumbers: false,
              wrapLines: true,
            },
            content: [text("export const ok = true;")],
          },
        ],
      },
      {
        type: "codeOutput",
        attrs: { label: "Terminal", collapsed: true },
        content: [text("PASS 48/48")],
      },
      {
        type: "mermaidBlock",
        attrs: {
          code: "sequenceDiagram\n  Client->>API: POST /posts\n  API-->>Client: 201 Created",
          caption: "Publish sequence",
          height: 360,
        },
      },
      p(
        text("Time complexity: "),
        { type: "inlineMath", attrs: { latex: "O(n \\log n)" } },
      ),
      {
        type: "blockMath",
        attrs: { latex: "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}" },
      },
      {
        type: "callout",
        attrs: { variant: "note", title: "Note" },
        content: [p(text("Backwards-compatible note variant."))],
      },
      {
        type: "safeEmbed",
        attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ", title: "Walkthrough" },
      },
    );
    expect(accepts(rich)).toBe(true);
  });
});
