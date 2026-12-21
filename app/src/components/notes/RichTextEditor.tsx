"use client";

import dynamic from "next/dynamic";
import type { Editor, JSONContent } from "@tiptap/core";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import {
  EditorContent,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
} from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AppWindow,
  Bold,
  Braces,
  Code,
  Ellipsis,
  Highlighter,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { cn } from "@/components/cn";
import { Input } from "@/components/ui/input";
import { ARTIFACT_NODE } from "@/lib/note-artifacts";

import { ArtifactBlock, ArtifactContext } from "./ArtifactBlock";
// Opened on a click only, so it stays out of the first load.
const ArtifactDialog = dynamic(() => import("./ArtifactDialog").then((m) => m.ArtifactDialog));
import { CodeBlock } from "./CodeBlock";
import { buildNoteExtensions, EMPTY_NOTE_DOC, type ArtifactAttrs } from "./editor-extensions";
import { keepRichPaste } from "./rich-paste";

export type RichTextEditorProps = {
  /** TipTap JSON document. Anything falsy starts an empty note. */
  value: unknown;
  /** Called with the new TipTap JSON on every edit. */
  onChange: (json: unknown) => void;
  placeholder?: string;
  /** Accessible name of the text area. */
  label?: string;
  /** For a narrow panel (the artifact study view): tighter, and no artifacts can be added. */
  compact?: boolean;
  /** Sits between the tools and the text, lined up with it: the page's title. */
  header?: ReactNode;
  className?: string;
};

/* -------------------------------------------------------------------------- */
/* toolbar                                                                     */
/* -------------------------------------------------------------------------- */

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/**
 * One toolbar control. Everything is a real <button> with an aria-label and,
 * for the toggles, an aria-pressed that mirrors `editor.isActive(...)` — the
 * icon alone carries no meaning to a screen reader.
 */
function ToolButton({
  label,
  icon: Icon,
  onClick,
  active,
  disabled,
  pressable = true,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  /** false for one-shot actions (undo, insert table…) which have no on-state */
  pressable?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressable ? Boolean(active) : undefined}
      disabled={disabled}
      // Keep the caret where it is: pressing a tool must not blur the page.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors duration-150 md:size-8 min-[72rem]:size-9 group-data-[compact]/tools:size-9",
        focusRing,
        "disabled:pointer-events-none disabled:opacity-40",
        active ? "bg-primary-subtle text-accent-text" : "text-text-muted hover:bg-surface-2 hover:text-text",
      )}
    >
      <Icon aria-hidden="true" className="size-[1.125rem]" />
    </button>
  );
}

/** A named tool, for the ones an icon wouldn't explain. */
function TextTool({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn("inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-lg px-2.5 text-sm font-semibold whitespace-nowrap text-text-muted transition-colors hover:bg-surface-2 hover:text-text md:min-h-8", focusRing)}
    >
      {children}
    </button>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center px-1.5 not-first:border-l not-first:border-border">{children}</div>;
}

/** A row of extra tools under the main one. */
const extraRow = "flex items-center gap-1 border-t border-border px-2 py-1.5 max-md:overflow-x-auto md:flex-wrap group-data-[compact]/tools:flex-wrap";

/**
 * The link's address, in its own row under the tools instead of `window.prompt` —
 * the browser dialog steals focus out of the document and can't be styled.
 */
function LinkRow({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [href, setHref] = useState(() => (editor.getAttributes("link").href as string) ?? "");
  const [linked] = useState(() => editor.isActive("link"));
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  };
  const apply = () => {
    const url = href.trim();
    if (!url) return remove();
    // a bare "nexa.app" is a URL the user meant, not a relative path
    const normalised = /^[a-z][a-z0-9+.-]*:|^\//i.test(url) ? url : `https://${url}`;
    const link = { href: normalised };
    // Nothing selected and no link there: the address itself becomes the linked text.
    if (editor.state.selection.empty && !linked) editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: link }] }).run();
    else editor.chain().focus().extendMarkRange("link").setLink(link).run();
    onClose();
  };

  return (
    <div
      className={cn(extraRow, "max-md:flex-wrap")}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
        editor.chain().focus().run();
      }}
    >
      <label htmlFor={inputId} className="px-2 text-sm font-semibold text-text-muted">Link</label>
      <Input
        id={inputId}
        ref={inputRef}
        type="url"
        inputMode="url"
        placeholder="https://example.com"
        value={href}
        onChange={(event) => setHref(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          apply();
        }}
        className="min-w-0 flex-[1_1_10rem]"
      />
      <TextTool onClick={apply}>Apply</TextTool>
      {linked ? <TextTool onClick={remove}>Remove link</TextTool> : null}
    </div>
  );
}

/** Takes the innermost card around the caret away, keeping everything that was in it. */
function unwrapCard(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name !== "card") continue;
    // select the card's whole content, so lifting takes every block out, not just this one
    editor.chain().focus().setTextSelection({ from: $from.start(depth) + 1, to: $from.end(depth) - 1 }).lift("card").run();
    return;
  }
}

const STYLES = [["p", "Text"], ["1", "Heading 1"], ["2", "Heading 2"], ["3", "Heading 3"]] as const;

/**
 * One row of the tools used all the time; links and the rest open in a row of
 * their own under it, and a table brings its row and column tools while the caret
 * is inside one. Phones scroll the row sideways instead of stacking it.
 */
function Toolbar({ editor, compact, onAddArtifact }: { editor: Editor; compact?: boolean; onAddArtifact: () => void }) {
  const [extra, setExtra] = useState<"link" | "more" | null>(null);

  // One subscription for the whole toolbar rather than a re-render per button.
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      style: String([1, 2, 3].find((level) => e.isActive("heading", { level })) ?? "p"),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      highlight: e.isActive("highlight"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      taskList: e.isActive("taskList"),
      blockquote: e.isActive("blockquote"),
      code: e.isActive("code"),
      codeBlock: e.isActive("codeBlock"),
      link: e.isActive("link"),
      inTable: e.isActive("table"),
      inCard: e.isActive("card"),
      badge: e.isActive("badge"),
      alignCenter: e.isActive({ textAlign: "center" }),
      alignRight: e.isActive({ textAlign: "right" }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  if (!s) return null;

  const chain = () => editor.chain().focus();
  const toggle = (row: "link" | "more") => setExtra((open) => (open === row ? null : row));

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      aria-orientation="horizontal"
      data-compact={compact ? "" : undefined}
      // Sticks under whatever the page keeps at the top (--note-bar-bottom), so the
      // tools stay in reach on a long page.
      className="group/tools sticky top-[var(--note-bar-bottom,0px)] z-20 min-w-0 rounded-t-[inherit] border-b border-border bg-surface"
    >
      <div className={cn("flex items-center gap-y-1 px-2 py-2", compact ? "flex-wrap" : "max-md:overflow-x-auto md:flex-wrap")}>
        <Group>
          <select
            aria-label="Text style"
            value={s.style}
            onChange={(event) => {
              const level = Number(event.target.value);
              if (level) chain().setHeading({ level: level as 1 | 2 | 3 }).run();
              else chain().setParagraph().run();
            }}
            className={cn("h-11 cursor-pointer rounded-lg border border-border bg-surface px-2.5 text-base font-semibold text-text hover:border-border-strong max-md:text-lg md:h-9", focusRing)}
          >
            {STYLES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </Group>
        <Group>
          <ToolButton label="Bold" active={s.bold} icon={Bold} onClick={() => chain().toggleBold().run()} />
          <ToolButton label="Italic" active={s.italic} icon={Italic} onClick={() => chain().toggleItalic().run()} />
          <ToolButton label="Underline" active={s.underline} icon={Underline} onClick={() => chain().toggleUnderline().run()} />
          <ToolButton label="Strikethrough" active={s.strike} icon={Strikethrough} onClick={() => chain().toggleStrike().run()} />
          <ToolButton label="Highlight" active={s.highlight} icon={Highlighter} onClick={() => chain().toggleHighlight().run()} />
        </Group>
        <Group>
          <ToolButton label="Bullet list" active={s.bulletList} icon={List} onClick={() => chain().toggleBulletList().run()} />
          <ToolButton label="Numbered list" active={s.orderedList} icon={ListOrdered} onClick={() => chain().toggleOrderedList().run()} />
          <ToolButton label="Checklist" active={s.taskList} icon={ListChecks} onClick={() => chain().toggleTaskList().run()} />
          <ToolButton label="Quote" active={s.blockquote} icon={Quote} onClick={() => chain().toggleBlockquote().run()} />
        </Group>
        <Group>
          <ToolButton label={s.link ? "Edit link" : "Add link"} active={s.link || extra === "link"} icon={Link2} onClick={() => toggle("link")} />
          <ToolButton label="Code block" active={s.codeBlock} icon={Braces} onClick={() => chain().toggleCodeBlock().run()} />
          <ToolButton label="Insert table" pressable={false} icon={TableIcon} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
          <ToolButton label="Divider line" pressable={false} icon={Minus} onClick={() => chain().setHorizontalRule().run()} />
          {compact ? null : <ToolButton label="Add Claude artifact" pressable={false} icon={AppWindow} onClick={onAddArtifact} />}
        </Group>
        <Group>
          <ToolButton label="Undo" pressable={false} disabled={!s.canUndo} icon={Undo2} onClick={() => chain().undo().run()} />
          <ToolButton label="Redo" pressable={false} disabled={!s.canRedo} icon={Redo2} onClick={() => chain().redo().run()} />
          <ToolButton label="More tools" active={extra === "more"} icon={Ellipsis} onClick={() => toggle("more")} />
        </Group>
      </div>

      {extra === "link" ? <LinkRow editor={editor} onClose={() => setExtra(null)} /> : null}
      {extra === "more" ? (
        <div className={extraRow}>
          <ToolButton label="Align left" active={!s.alignCenter && !s.alignRight} icon={AlignLeft} onClick={() => chain().setTextAlign("left").run()} />
          <ToolButton label="Align center" active={s.alignCenter} icon={AlignCenter} onClick={() => chain().setTextAlign("center").run()} />
          <ToolButton label="Align right" active={s.alignRight} icon={AlignRight} onClick={() => chain().setTextAlign("right").run()} />
          <ToolButton label="Inline code" active={s.code} icon={Code} onClick={() => chain().toggleCode().run()} />
          <TextTool onClick={() => chain().unsetAllMarks().clearNodes().run()}>Clear formatting</TextTool>
          {/* pasted badges and cards have no button to make them, only to undo them */}
          {s.badge ? <TextTool onClick={() => chain().extendMarkRange("badge").unsetMark("badge").run()}>Remove badge</TextTool> : null}
          {s.inCard ? <TextTool onClick={() => unwrapCard(editor)}>Remove box</TextTool> : null}
        </div>
      ) : null}
      {s.inTable ? (
        <div className={extraRow} role="group" aria-label="Table">
          <TextTool onClick={() => chain().addRowAfter().run()}>Add row</TextTool>
          <TextTool onClick={() => chain().addColumnAfter().run()}>Add column</TextTool>
          <TextTool onClick={() => chain().deleteRow().run()}>Delete row</TextTool>
          <TextTool onClick={() => chain().deleteColumn().run()}>Delete column</TextTool>
          <TextTool onClick={() => chain().deleteTable().run()}>Delete table</TextTool>
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* editor                                                                      */
/* -------------------------------------------------------------------------- */

/** The white sheet's side margins, the same as the reader's `.nt-sheet`. */
const SHEET = "px-[clamp(1.125rem,4vw,4rem)]";

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Start writing… markdown works: # heading, - list, > quote, ``` code",
  label = "Note body",
  compact,
  header,
  className,
}: RichTextEditorProps) {
  // onChange changes identity on most parents; keep it in a ref so the editor
  // is created once instead of on every render of the page around it.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  /** The last JSON this editor emitted, so echoed props don't reset the doc. */
  const lastEmitted = useRef<string | null>(null);

  const extensions = useMemo(
    () =>
      buildNoteExtensions({
        placeholder,
        codeBlockNodeView: ReactNodeViewRenderer(CodeBlock),
        artifactNodeView: ReactNodeViewRenderer(ArtifactBlock),
        // the editor sits under the notebook's h1 and the page's title
        headingOffset: 2,
      }),
    [placeholder],
  );

  const editor = useEditor({
    extensions,
    content: (value as JSONContent) ?? EMPTY_NOTE_DOC,
    // React 19 / Next.js renders this on the server first; rendering the editor
    // synchronously there produces markup the client cannot match.
    immediatelyRender: false,
    editorProps: {
      // ChatGPT / Claude answers: keep their pills, cards and flows (rich-paste.ts)
      transformPastedHTML: keepRichPaste,
      attributes: {
        class: "note-prose note-editor-body",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
      },
    },
    // Start at the top, in text: a page that begins with an artifact opens with it
    // selected, and the first toolbar press would replace it.
    onCreate: ({ editor: e }) => {
      const { doc } = e.state;
      let start = Selection.atStart(doc);
      if (start instanceof NodeSelection) start = Selection.findFrom(doc.resolve(start.to), 1, true) ?? start;
      if (!(start instanceof NodeSelection)) e.commands.setTextSelection(start.from);
    },
    onUpdate: ({ editor: e }) => {
      const json = e.getJSON();
      lastEmitted.current = JSON.stringify(json);
      onChangeRef.current(json);
    },
  });

  // Accept content pushed in from outside (a note loaded after mount, an undo
  // upstream) without clobbering what the user is currently typing.
  useEffect(() => {
    if (!editor) return;
    const incoming = JSON.stringify(value ?? EMPTY_NOTE_DOC);
    if (incoming === lastEmitted.current) return;
    if (incoming === JSON.stringify(editor.getJSON())) return;
    lastEmitted.current = incoming;
    editor.commands.setContent((value as JSONContent) ?? EMPTY_NOTE_DOC, {
      emitUpdate: false,
    });
  }, [editor, value]);

  /** The open "Add artifact" / "Replace file" popup and where its file goes. */
  const [picking, setPicking] = useState<{ replacing?: ArtifactAttrs; apply: (artifact: ArtifactAttrs) => void } | null>(null);

  const addArtifact = () =>
    setPicking({
      apply: (artifact) => {
        if (!editor) return;
        const { selection } = editor.state;
        const content = { type: ARTIFACT_NODE, attrs: artifact };
        // After a selected block, never in place of it.
        if (selection instanceof NodeSelection) editor.chain().focus().insertContentAt(selection.to, content).run();
        else editor.chain().focus().insertContent(content).run();
      },
    });
  const artifacts = useMemo(
    () => ({
      onReplace: (replacing: ArtifactAttrs, apply: (next: ArtifactAttrs) => void) => setPicking({ replacing, apply }),
    }),
    [],
  );

  return (
    <div
      className={cn(
        "min-w-0 rounded-[14px] bg-surface border border-border",
        "transition-colors duration-150",
        "[&:hover:not(:focus-within)]:border-border-strong focus-within:border-border-strong",
        className,
      )}
    >
      {editor ? <Toolbar editor={editor} compact={compact} onAddArtifact={addArtifact} /> : <div className="h-[3.25rem] border-b border-border" />}
      {header ? <div className={cn(SHEET, "pt-6 md:pt-7")}>{header}</div> : null}
      <ArtifactContext.Provider value={artifacts}>
        <EditorContent
          editor={editor}
          // clicking the padding below the last block should land the caret in it
          onClick={(event) => {
            if (!(event.target as Element).closest("button")) editor?.chain().focus().run();
          }}
          className={cn(
            "cursor-text",
            compact ? "min-h-40 px-4 py-4" : cn(SHEET, "min-h-80 pt-3 pb-12"),
            // `.note-prose` caps itself at 72ch for the read-only viewer; while
            // editing the box is the measure, so the body fills the width it was
            // given — tables and code blocks are the ones that need it
            "[&_.note-prose]:max-w-none",
          )}
        />
      </ArtifactContext.Provider>
      {picking ? (
        <ArtifactDialog
          replacing={picking.replacing}
          onClose={() => setPicking(null)}
          onAdded={(artifact) => {
            picking.apply(artifact);
            setPicking(null);
          }}
        />
      ) : null}
    </div>
  );
}

export default RichTextEditor;
