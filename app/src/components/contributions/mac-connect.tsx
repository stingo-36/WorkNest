"use client";

import { formatDistanceToNow } from "date-fns";
import { Laptop } from "lucide-react";
import { useState, useTransition } from "react";

import { createMacToken, disconnectMac } from "@/actions/contributions";
import { CopyButton } from "@/components/contributions/copy-button";
import type { MacConnectionView } from "@/components/contributions/types";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";

const SCRIPT = "~/.worknest/mac-check.mjs";
const UNINSTALL = `node ${SCRIPT} uninstall`;

/** Safe inside single quotes in a shell command. */
const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * The line above the table that says whether the Mac is reporting, and the popup
 * that sets it up: pick the folder, get one command to run in Terminal. The
 * command holds the token, so it shows once.
 */
export function MacConnect({ connection }: { connection: MacConnectionView | null }) {
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState("");
  const [command, setCommand] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  function create(event: React.FormEvent) {
    event.preventDefault();
    if (!folder.trim()) return;
    startTransition(async () => {
      const result = await createMacToken();
      if (!result.ok) { toast.error("Couldn't make the command. Try again."); return; }
      const { origin } = window.location;
      setCommand(`mkdir -p ~/.worknest && curl -fsSL ${origin}/mac-check.mjs -o ${SCRIPT} && node ${SCRIPT} install --url ${origin} --token ${result.data.token} --folder ${quote(folder.trim())}`);
    });
  }

  async function disconnect() {
    const result = await disconnectMac();
    setConfirming(false);
    if (!result.ok) { toast.error("Couldn't disconnect. Try again."); return; }
    close();
    toast.success("Mac disconnected");
  }

  function close() {
    setOpen(false);
    setCommand(null);
  }

  return (
    <div className="ct-source">
      <Laptop className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 grow basis-48" role="status" suppressHydrationWarning>
        {!connection
          ? "Connect your Mac and WorkNest marks Fixed locally and Pushed for you."
          : connection.lastCheckedAt
            ? `Your Mac last checked ${formatDistanceToNow(new Date(connection.lastCheckedAt), { addSuffix: true })}.`
            : "Waiting for your Mac's first check."}
      </p>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{connection ? "Mac settings" : "Connect your Mac"}</Button>

      <Modal open={open} onClose={close} title={connection && !command ? "Mac settings" : "Connect your Mac"} size="lg" sheetOnPhone>
        {command ? (
          <div className="flex flex-col gap-4 text-md text-text">
            <p>Open Terminal on your Mac, paste this and press Return:</p>
            <div className="flex flex-wrap items-start gap-3 rounded-xl border border-border-strong bg-surface-2 p-3">
              <code className="min-w-0 flex-1 basis-48 font-mono text-sm leading-6 break-all">{command}</code>
              <CopyButton text={command} label="Copy the command" />
            </div>
            <p className="text-text-muted">It checks straight away, then every 15 minutes while your Mac is on. The command holds your private token, so don&apos;t share it. It won&apos;t be shown again.</p>
          </div>
        ) : (
          <form onSubmit={create} className="flex flex-col gap-5">
            <p className="text-md text-text-muted">
              A small script looks for issue branches in one folder and sends their names, your commit message and how far each has got. It also sends the entries in <code className="font-mono text-sm">docs/issues.md</code>, so each fix shows its own write-up. It never sends your code or changes your files. It needs Node and git.
            </p>
            <Field label="Folder to check" htmlFor="mac-folder" hint="The folder that holds your Drupal project.">
              <Input id="mac-folder" value={folder} onChange={(event) => setFolder(event.target.value)} placeholder="~/Work/my-drupal-site" autoComplete="off" spellCheck={false} aria-describedby="mac-folder-hint" required />
            </Field>
            {connection ? <p className="text-sm text-text-muted">A new command replaces the connection your Mac uses now.</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={pending}>{connection ? "Get a new command" : "Get the command"}</Button>
              {connection ? <Button variant="secondary" disabled={pending} onClick={() => setConfirming(true)}>Disconnect</Button> : null}
            </div>
            {connection ? (
              <div className="flex flex-col gap-2 border-t border-border pt-5">
                <p className="text-sm text-text-muted">To take the script off your Mac, run this in Terminal:</p>
                <div className="flex flex-wrap items-center gap-3">
                  <code className="font-mono text-sm break-all text-text">{UNINSTALL}</code>
                  <CopyButton text={UNINSTALL} label="Copy the uninstall command" />
                </div>
              </div>
            ) : null}
          </form>
        )}
      </Modal>

      <ConfirmationDialog
        open={confirming}
        title="Disconnect your Mac?"
        description="WorkNest stops marking steps for you. Your table stays as it is."
        confirmLabel="Disconnect"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={disconnect}
      />
    </div>
  );
}
