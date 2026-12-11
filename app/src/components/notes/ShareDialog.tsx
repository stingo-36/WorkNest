"use client";

import { Check, Copy, ExternalLink, Globe, Lock } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { setNoteShared } from "@/actions/notes";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";

/** Share a notebook: private until its public link is turned on, and private again when it is turned off. */
export function ShareDialog({ note, token, onChange, onClose }: { note: { id: string; title: string }; token: string | null; onChange: (token: string | null) => void; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [confirmOff, setConfirmOff] = useState(false);
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  // Only ever drawn after a press, so `window` is there.
  const url = token ? `${window.location.origin}/share/${token}` : "";

  function turn(shared: boolean) {
    setConfirmOff(false);
    startTransition(async () => {
      try {
        const result = await setNoteShared({ noteId: note.id, shared });
        if (!result.ok) { toast.error(result.error.message); return; }
        onChange(result.data.token);
        setCopied(false);
        toast.success(shared ? "Public link is on" : "Link turned off. This notebook is private.");
      } catch {
        toast.error("Couldn't reach the server. Nothing changed.");
      }
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      field.current?.select();
      toast.error("Couldn't copy. The link is selected, so copy it yourself.");
    }
  }

  return (
    <>
      <Modal open onClose={onClose} title="Share this notebook" eyebrow={note.title}>
        <div className="flex gap-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-text">
            {token ? <Globe className="size-5" /> : <Lock className="size-5" />}
          </span>
          <div className="min-w-0">
            <p role="status" className="text-lg font-semibold text-text">{token ? "Public" : "Private"}</p>
            <p className="text-base text-text-muted">
              {token
                ? "Anyone with the link can read every page in this notebook. They don't need an account and can't change anything. Your later edits show there too."
                : "Only you can open this notebook. Make it public to get a link anyone can read, without an account."}
            </p>
          </div>
        </div>
        {token ? (
          <>
            <div className="mt-5 flex flex-wrap gap-2">
              <label className="min-w-0 flex-[1_1_14rem]">
                <span className="sr-only">Public link</span>
                <input ref={field} readOnly value={url} onFocus={(event) => event.target.select()} className="min-h-11 md:min-h-10 w-full truncate rounded-xl border border-border-strong bg-surface px-3 text-base text-text max-md:text-[1rem]" />
              </label>
              <Button size="lg" className="max-md:flex-1" onClick={() => void copy()}>
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? "Copied" : "Copy link"}
              </Button>
              <a href={url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary", size: "lg", className: "max-md:flex-1" })}>
                <ExternalLink aria-hidden="true" /> Open
              </a>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-base text-text-muted">Don&apos;t want to share it any more?</p>
              <Button size="lg" variant="secondary" loading={pending} onClick={() => setConfirmOff(true)}><Lock aria-hidden="true" /> Make private</Button>
            </div>
          </>
        ) : (
          <Button size="lg" className="mt-5 max-md:w-full" loading={pending} onClick={() => turn(true)}><Globe aria-hidden="true" /> Make public</Button>
        )}
      </Modal>
      <ConfirmationDialog
        open={confirmOff}
        title="Make this notebook private?"
        description="The link stops working for everyone who has it. If you share again later, you get a new link."
        confirmLabel="Make private"
        onCancel={() => setConfirmOff(false)}
        onConfirm={() => turn(false)}
      />
    </>
  );
}
