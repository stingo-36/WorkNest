"use client";

import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { CodeXml, GripVertical, Maximize2, Play, RefreshCw, Trash2 } from "lucide-react";
import { createContext, useContext } from "react";

import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { artifactUrl, formatBytes } from "@/lib/note-artifacts";

import type { ArtifactAttrs } from "./editor-extensions";

export type OpenArtifact = (artifact: ArtifactAttrs, options: { fullscreen: boolean }) => void;

/**
 * What the blocks in one document can ask of the screen around them. Node views
 * are portals inside `EditorContent`, so context set around it reaches them.
 */
export const ArtifactContext = createContext<{
  /** Reading: open the artifact beside the page's notes. */
  onOpen?: OpenArtifact;
  /** Editing: pick another file, then call `apply` with it. */
  onReplace?: (current: ArtifactAttrs, apply: (next: ArtifactAttrs) => void) => void;
}>({});

/** Where artifacts are loaded from: the owner's address, or the public link's (NoteReader). */
export const ArtifactUrlContext = createContext<(id: string) => string>(artifactUrl);

/**
 * An artifact inside a note page: a compact bar while editing (the page is never
 * run there), a cover card with a still preview while reading.
 */
export function ArtifactBlock({ node, editor, selected, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const artifact = node.attrs as ArtifactAttrs;
  const { onOpen, onReplace } = useContext(ArtifactContext);
  const urlOf = useContext(ArtifactUrlContext);

  if (editor.isEditable) {
    return (
      <NodeViewWrapper className="my-4" contentEditable={false}>
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card-tint px-3 py-2.5 transition-colors",
            selected ? "border-primary" : "border-border-strong",
          )}
        >
          <span data-drag-handle title="Drag to move" className="grid h-8 cursor-grab place-items-center text-text-subtle active:cursor-grabbing">
            <GripVertical aria-hidden="true" className="size-4" />
          </span>
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary">
            <CodeXml className="size-4" />
          </span>
          <span className="flex min-w-36 flex-1 flex-col">
            <span className="truncate text-base font-semibold text-text">{artifact.title}</span>
            <span className="text-xs text-text-muted">Artifact · {formatBytes(artifact.size)}</span>
          </span>
          <span className="flex items-center gap-1.5">
            {onReplace ? (
              <Button size="sm" variant="secondary" onClick={() => onReplace(artifact, updateAttributes)}>
                <RefreshCw aria-hidden="true" /> Replace file
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" iconOnly aria-label={`Remove ${artifact.title}`} title="Remove" onClick={deleteNode}>
              <Trash2 aria-hidden="true" />
            </Button>
          </span>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper className="my-5 first:mt-0">
      <div className="grid overflow-hidden rounded-2xl border border-border bg-surface md:grid-cols-[18.75rem_minmax(0,1fr)]">
        {/* A still of the real page: no scripts, not reachable by keyboard. */}
        <div aria-hidden="true" className="relative h-47 overflow-hidden border-b border-border bg-surface-2 md:border-r md:border-b-0">
          <iframe
            src={urlOf(artifact.artifactId)}
            sandbox=""
            loading="lazy"
            tabIndex={-1}
            title=""
            className="pointer-events-none absolute top-0 left-0 h-[34rem] w-[54rem] origin-top-left scale-[0.42] border-0 bg-surface md:scale-[0.348]"
          />
        </div>
        <div className="flex flex-col items-start justify-center gap-1 px-5 py-5 md:px-6">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-text">
            <CodeXml aria-hidden="true" className="size-3.5" /> Artifact
          </span>
          <span className="text-xl leading-snug font-semibold tracking-[-0.01em] text-balance text-text">{artifact.title}</span>
          <span className="text-sm text-text-muted">Saved in WorkNest · {formatBytes(artifact.size)}</span>
          {onOpen ? (
            <span className="mt-3 flex flex-wrap gap-2">
              <Button data-artifact-open={artifact.artifactId} onClick={() => onOpen(artifact, { fullscreen: false })} aria-label={`Open ${artifact.title}`}>
                <Play aria-hidden="true" /> Open
              </Button>
              <Button variant="secondary" onClick={() => onOpen(artifact, { fullscreen: true })} aria-label={`Open ${artifact.title} full screen`}>
                <Maximize2 aria-hidden="true" /> Full screen
              </Button>
            </span>
          ) : null}
        </div>
      </div>
    </NodeViewWrapper>
  );
}
