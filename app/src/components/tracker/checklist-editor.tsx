"use client";

import type { JSONContent } from "@tiptap/core";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";

import { cn } from "@/components/cn";
import { formatChecklist, looksLikeMarkdown, markdownBody, parseChecklist, pastedItems, type ChecklistBlock } from "@/lib/checklist";

/**
 * The body of a personal to-do (2026-12-11). Enter turns the line into a checkbox and
 * starts the next one; pasted lines become a checkbox each (2026-12-17); Shift+Enter is a
 * new line in the same item; Enter on an empty checkbox goes back to plain text. Saving is the form's button, never Enter. Plain
 * text in and out (`lib/checklist.ts`), so there is no formatting here on purpose: Markdown is
 * typed or pasted as text and rendered once saved (`markdown-text.tsx`, 2026-12-18).
 */

const extensions = (placeholder: string) => [
  StarterKit.configure({
    blockquote: false, bold: false, bulletList: false, code: false, codeBlock: false, heading: false, horizontalRule: false,
    italic: false, link: false, listItem: false, listKeymap: false, orderedList: false, strike: false, underline: false, trailingNode: false,
  }),
  TaskList,
  // Only Enter: the default Shift+Tab pulls the item out of the list, which traps the keyboard in the box.
  TaskItem.extend({ addKeyboardShortcuts() { return { Enter: () => this.editor.commands.splitListItem(this.name) }; } }).configure({ nested: false }),
  Placeholder.configure({ placeholder, emptyEditorClass: "is-editor-empty" }),
];

function paragraph(text: string): JSONContent {
  const content = text.split("\n").flatMap((line, index): JSONContent[] => [
    ...(index ? [{ type: "hardBreak" }] : []),
    ...(line ? [{ type: "text", text: line }] : []),
  ]);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

function toDoc(body: string): JSONContent {
  const content: JSONContent[] = [];
  for (const { checked, text } of parseChecklist(body)) {
    if (checked === null) { content.push(paragraph(text)); continue; }
    const item = { type: "taskItem", attrs: { checked }, content: [paragraph(text)] };
    const last = content.at(-1);
    if (last?.type === "taskList") last.content!.push(item);
    else content.push({ type: "taskList", content: [item] });
  }
  return { type: "doc", content };
}

const textOf = (node: JSONContent): string => (node.content ?? []).map((child) => (child.type === "hardBreak" ? "\n" : child.text ?? "")).join("");

function toBody(doc: JSONContent): string {
  const blocks: ChecklistBlock[] = [];
  for (const node of doc.content ?? []) {
    if (node.type === "taskList") for (const item of node.content ?? []) blocks.push({ checked: Boolean(item.attrs?.checked), text: (item.content ?? []).map(textOf).join("\n") });
    else blocks.push({ checked: null, text: textOf(node) });
  }
  return formatChecklist(blocks);
}

/** `initial` is read once; give it a new `key` to start over. */
export function ChecklistEditor({ id, label, initial, placeholder, onChange, onSubmit, autoFocus = false, invalid = false, describedBy, className }: {
  id: string;
  label: string;
  initial: string;
  placeholder: string;
  onChange: (body: string) => void;
  /** ⌘/Ctrl+Enter. */
  onSubmit: () => void;
  autoFocus?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  const submit = useRef(onSubmit);
  useEffect(() => { submit.current = onSubmit; }, [onSubmit]);
  const editor = useEditor({
    extensions: extensions(placeholder),
    content: toDoc(initial),
    immediatelyRender: false,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { id, role: "textbox", "aria-label": label, "aria-multiline": "true", class: cn("todo-body", className) },
      handleKeyDown: (view, event) => {
        if (event.key !== "Enter" || event.isComposing) return false;
        if (event.metaKey || event.ctrlKey) { event.preventDefault(); submit.current(); return true; }
        return !event.shiftKey && makeItem.current(view.state.selection.$from.parent.textContent, view.state.selection.$from.depth);
      },
      handlePaste: (_view, event) => pasteItems.current(event.clipboardData?.getData("text/plain") ?? ""),
    },
    onUpdate: ({ editor: current }) => onChange(toBody(current.getJSON())),
  });
  /** Enter on a written plain line (depth 1, so not in an item yet). */
  const makeItem = useRef<(text: string, depth: number) => boolean>(() => false);
  /** Two lines or more: a checkbox for each. One line pastes as plain text. Markdown pastes as written. */
  const pasteItems = useRef<(text: string) => boolean>(() => false);
  useEffect(() => {
    pasteItems.current = (text) => {
      if (editor && text.includes("\n") && looksLikeMarkdown(text)) {
        editor.chain().deleteSelection().insertContent(toDoc(markdownBody(text)).content ?? []).run();
        return true;
      }
      const items = pastedItems(text);
      if (!editor || items.length < 2) return false;
      const chain = editor.chain().deleteSelection();
      if (!editor.isActive("taskItem")) chain.toggleTaskList();
      items.forEach((item, index) => {
        if (index) chain.splitListItem("taskItem");
        chain.insertContent({ type: "text", text: item.text });
        if (item.checked) chain.updateAttributes("taskItem", { checked: true });
      });
      chain.run();
      // Handled either way: `run` can say false after doing the work, and the raw text would be pasted too.
      return true;
    };
  }, [editor]);
  useEffect(() => {
    makeItem.current = (text, depth) => Boolean(editor && depth === 1 && text.trim() && editor.chain().toggleTaskList().splitListItem("taskItem").run());
    const field = editor?.view.dom;
    if (!field) return;
    if (invalid) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    if (describedBy) field.setAttribute("aria-describedby", describedBy); else field.removeAttribute("aria-describedby");
  }, [editor, invalid, describedBy]);
  return <EditorContent editor={editor} />;
}
