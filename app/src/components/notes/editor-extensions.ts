import type { Extensions, JSONContent, NodeViewRenderer } from "@tiptap/core";
import { Mark, mergeAttributes, Node } from "@tiptap/core";
import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import { Heading } from "@tiptap/extension-heading";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { common, createLowlight } from "lowlight";

import { ARTIFACT_NODE } from "@/lib/note-artifacts";

/**
 * One lowlight registry for the whole app. `common` ships the grammars we care
 * about — js/ts (which also cover jsx/tsx), java, python, json, bash, sql, css,
 * xml (html), go, rust — without pulling `highlight.js` in as a direct import,
 * which is only a transitive dependency here.
 */
export const lowlight = createLowlight(common);

/**
 * A code block with no language is still almost always JavaScript in this app,
 * so that is what an untagged block highlights as.
 */
export const DEFAULT_CODE_LANGUAGE = "javascript";

/**
 * The languages offered in the code block's language picker.
 *
 * highlight.js has no separate `jsx`/`tsx` grammars — its `javascript` and
 * `typescript` grammars already parse JSX/TSX — so those labels say so rather
 * than pretending to be distinct modes.
 */
export const CODE_LANGUAGES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "javascript", label: "JavaScript / JSX" },
  { value: "typescript", label: "TypeScript / TSX" },
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
  { value: "json", label: "JSON" },
  { value: "bash", label: "Bash" },
  { value: "sql", label: "SQL" },
  { value: "css", label: "CSS" },
  { value: "xml", label: "HTML" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "markdown", label: "Markdown" },
  { value: "plaintext", label: "Plain text" },
];

/** An empty but schema-valid document, for new notes. */
export const EMPTY_NOTE_DOC: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

/** The attributes an artifact block stores; the HTML itself is a `NoteArtifact` row. */
export type ArtifactAttrs = { artifactId: string; title: string; size: number };

/**
 * A whole HTML page (a Claude artifact) placed in a note. Only its id, title and
 * size live in the document. Without a node view it renders as its title, which
 * is all that plain HTML output or a paste elsewhere needs.
 */
const Artifact = Node.create({
  name: ARTIFACT_NODE,
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      artifactId: { default: "", parseHTML: (el) => el.dataset.artifactId ?? "", renderHTML: (attrs) => ({ "data-artifact-id": attrs.artifactId }) },
      title: { default: "Artifact", parseHTML: (el) => el.textContent?.trim() || "Artifact", renderHTML: () => ({}) },
      size: { default: 0, parseHTML: (el) => Number(el.dataset.size) || 0, renderHTML: (attrs) => ({ "data-size": attrs.size }) },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-artifact-id]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", HTMLAttributes, String(node.attrs.title)];
  },
});

/**
 * The colours a pasted badge or card can take. Names, not colours: each resolves
 * to a theme token in `.note-prose`, so pasted content follows light and dark.
 */
export const CARD_TONES = ["neutral", "info", "success", "warning", "danger", "accent"] as const;
export type CardTone = (typeof CARD_TONES)[number];
const asTone = (value: unknown): CardTone => (CARD_TONES.includes(value as CardTone) ? (value as CardTone) : "neutral");

/**
 * A small coloured label: an HTTP method pill, a status tag. Pasted ones come from
 * `keepRichPaste`; `lead` marks one that starts a row, which lines the row's
 * second line up under the text after it.
 */
const Badge = Mark.create({
  name: "badge",
  // typing after a pill writes plain text, not more pill
  inclusive: false,
  priority: 1100,
  addAttributes() {
    return {
      tone: { default: "neutral", parseHTML: (el) => asTone(el.dataset.badge), renderHTML: (attrs) => ({ "data-badge": asTone(attrs.tone) }) },
      lead: { default: false, parseHTML: (el) => el.hasAttribute("data-lead"), renderHTML: (attrs) => (attrs.lead ? { "data-lead": "" } : {}) },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-badge]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});

const CARD_LAYOUTS = ["stack", "row", "flow"] as const;
const asLayout = (value: unknown) => (CARD_LAYOUTS.includes(value as (typeof CARD_LAYOUTS)[number]) ? (value as string) : "stack");

/**
 * A framed block of other blocks: a pasted card, callout or flow step. `layout:
 * "row"` sets its children side by side (a left-to-right flow), `"flow"` stacks
 * them in a centred column (a top-to-bottom flow, step cards joined by arrows),
 * and `plain` drops the frame, for a row that only arranges the cards inside it.
 */
const Card = Node.create({
  name: "card",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      tone: { default: "neutral", parseHTML: (el) => asTone(el.dataset.card), renderHTML: (attrs) => ({ "data-card": asTone(attrs.tone) }) },
      layout: { default: "stack", parseHTML: (el) => asLayout(el.dataset.layout), renderHTML: (attrs) => ({ "data-layout": asLayout(attrs.layout) }) },
      plain: { default: false, parseHTML: (el) => el.hasAttribute("data-plain"), renderHTML: (attrs) => (attrs.plain ? { "data-plain": "" } : {}) },
      align: { default: null, parseHTML: (el) => (el.dataset.align === "center" ? "center" : null), renderHTML: (attrs) => (attrs.align === "center" ? { "data-align": "center" } : {}) },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-card]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes, 0];
  },
});

export type NoteExtensionOptions = {
  /** Placeholder text for the empty document. Omitted → no placeholder plugin. */
  placeholder?: string;
  /**
   * Optional node view for the code block. Passed in by the editor so that this
   * module stays free of React imports and can be used from server code.
   */
  codeBlockNodeView?: NodeViewRenderer;
  /** Optional node view for artifacts, passed in for the same reason. */
  artifactNodeView?: NodeViewRenderer;
  /**
   * How many levels to push a page's own headings down when rendering, so they
   * nest under the page around them: the reader's topic title is an h3, so its
   * content headings render from h4 (offset 3); the editor sits under h2s
   * (offset 2). Only the rendered tag changes — stored JSON keeps level 1–3 and
   * `data-level` keeps the visual size. 0 (default) renders h1–h3 as-is.
   */
  headingOffset?: number;
};

/**
 * Builds the note schema. Anything that renders saved JSON must use it too, so the editor and the read-only viewer agree on the schema.
 */
export function buildNoteExtensions({
  placeholder,
  codeBlockNodeView,
  artifactNodeView,
  headingOffset = 0,
}: NoteExtensionOptions = {}): Extensions {
  const NoteHeading = Heading.extend({
    // Pasted/copied headings: trust our own data-level first, then the tag (h4–h6 fold into 3).
    parseHTML() {
      return [
        {
          tag: "h1, h2, h3, h4, h5, h6",
          getAttrs: (element) => ({
            level: Math.min(Number((element as HTMLElement).dataset.level) || Number(element.tagName.slice(1)), 3),
          }),
        },
      ];
    },
    renderHTML({ node, HTMLAttributes }) {
      const level = node.attrs.level as number;
      const tag = `h${Math.min(level + headingOffset, 6)}`;
      return [tag, mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { "data-level": level }), 0];
    },
  }).configure({ levels: [1, 2, 3] });

  const CodeBlock = codeBlockNodeView
    ? CodeBlockLowlight.extend({
        addNodeView: () => codeBlockNodeView,
      })
    : CodeBlockLowlight;

  return [
    StarterKit.configure({
      // replaced by the lowlight code block below
      codeBlock: false,
      // replaced by NoteHeading (same node name, offset-aware tags)
      heading: false,
      // bundled by StarterKit in v3: bold, italic, strike, code, underline,
      // link, lists + listKeymap, blockquote, horizontalRule, hardBreak,
      // dropcursor, gapcursor, trailingNode and undoRedo.
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        HTMLAttributes: {
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      },
    }),
    CodeBlock.configure({
      lowlight,
      defaultLanguage: DEFAULT_CODE_LANGUAGE,
      // Tab indents inside a code block instead of tabbing out of the editor
      enableTabIndentation: true,
      tabSize: 2,
    }),
    artifactNodeView ? Artifact.extend({ addNodeView: () => artifactNodeView }) : Artifact,
    TextStyle,
    Highlight,
    Badge,
    Card,
    NoteHeading,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({
      table: {
        resizable: true,
        // emits the .tableWrapper div in static HTML too, which is what makes
        // wide tables scroll instead of stretching the page
        renderWrapper: true,
      },
    }),
    ...(placeholder
      ? [
          Placeholder.configure({
            placeholder,
            emptyEditorClass: "is-editor-empty",
            emptyNodeClass: "is-empty",
          }),
        ]
      : []),
  ];
}
