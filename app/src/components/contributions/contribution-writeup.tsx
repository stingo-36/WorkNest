import { CircleDot, ClipboardList, FileText, Folder, GitBranch, GitCommitHorizontal, GitPullRequest, ListChecks, MessageSquare, NotebookPen, type LucideIcon } from "lucide-react";
import { createElement } from "react";

import { CopyButton } from "@/components/contributions/copy-button";
import { MarkdownText } from "@/components/tracker/markdown-text";
import type { WriteUpField, WriteUpSection } from "@/lib/contribution-writeup";

/** The labels docs/issues.md and this page use. Any other gets a plain icon. */
const ICONS: Array<[RegExp, LucideIcon]> = [
  [/^issue$/i, CircleDot],
  [/branch/i, GitBranch],
  [/^commit/i, GitCommitHorizontal],
  [/^status$/i, ClipboardList],
  [/check|to ?do/i, ListChecks],
  [/comment/i, MessageSquare],
  [/^(?:pr|merge request|mr)\b/i, GitPullRequest],
  [/folder/i, Folder],
  [/notes/i, NotebookPen],
];
const labelIcon = (label: string) => createElement(ICONS.find(([pattern]) => pattern.test(label))?.[1] ?? FileText, { "aria-hidden": true });

/** "pushed to the fork." after a label reads as its own sentence here. A lone word (a branch, a hash) stays as written. */
const sentence = (text: string) => text.replace(/^[a-z]+(?= )/, (word) => word[0].toUpperCase() + word.slice(1));

/** Labelled facts as boxes on the cover. "Still to check" is the dark one: it's what's left to do. */
export function Facts({ facts }: { facts: WriteUpField[] }) {
  if (!facts.length) return null;
  return (
    <dl className="cd-facts">
      {facts.map(({ label, value }, at) => (
        <div key={at} data-open={/^still\b/i.test(label) || undefined}>
          <dt>{labelIcon(label)}{label}</dt>
          <dd><MarkdownText text={sentence(value)} /></dd>
        </div>
      ))}
    </dl>
  );
}

/** One thing to read or paste: an ice panel with Copy, and its text on white paper. `raw` is shown as typed. */
export function SectionPanel({ section: { title, fields, body, parts }, raw = false, copy = true }: { section: WriteUpSection; raw?: boolean; copy?: boolean }) {
  return (
    <section className="cd-panel">
      <header>
        <span>{labelIcon(title)}</span>
        <h2>{title}</h2>
        {copy && body ? <CopyButton text={body} label={`Copy: ${title}`} /> : null}
      </header>
      {fields.map(({ label, value }, at) => (
        <div key={at} className="cd-paper cd-line">
          <p><span>{label}</span>{value}</p>
          <CopyButton text={value} label={`Copy: ${label}`} />
        </div>
      ))}
      {raw ? <div className="cd-paper"><code className="cd-raw">{body}</code></div> : parts.length ? (
        <div className="cd-paper">
          {parts.map(({ heading, text }, at) => (
            <div key={at}>
              {heading ? <h3>{heading}</h3> : null}
              {text ? <MarkdownText text={text} /> : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
