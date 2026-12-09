"use client";

import { format, formatDistanceToNow } from "date-fns";
import { Check, Copy, Plug } from "lucide-react";
import { useState, useTransition } from "react";

import { createClaudeToken, disconnectClaude } from "@/actions/claude";
import { ListCard } from "@/components/profile/list-editors";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "@/components/ui/toast";

/** Mirror of lib/claude-connection.ts ClaudeConnectionView (that module is server-only). */
export type ClaudeConnectionView = { createdAt: string; lastUsedAt: string | null };

const REMOVE_COMMAND = "claude mcp remove --scope user worknest";

/**
 * Profile → Claude. Makes the token Claude Code uses to save artifacts into
 * Notes. The command holding it shows once, right after it's made.
 */
export function ClaudeSettingsCard({ initial }: { initial: ClaudeConnectionView | null }) {
  const [connection, setConnection] = useState(initial);
  const [fresh, setFresh] = useState<{ command: string; replaced: boolean } | null>(null);
  const [confirm, setConfirm] = useState<"replace" | "disconnect" | null>(null);
  const [pending, startTransition] = useTransition();

  function create() {
    setConfirm(null);
    startTransition(async () => {
      const result = await createClaudeToken();
      if (!result.ok) { toast.error(result.error.message); return; }
      setFresh({
        command: `claude mcp add --transport http --scope user worknest ${window.location.origin}/api/mcp --header "Authorization: Bearer ${result.data.token}"`,
        replaced: connection !== null,
      });
      setConnection(result.data.connection);
    });
  }

  function disconnect() {
    setConfirm(null);
    startTransition(async () => {
      const result = await disconnectClaude();
      if (!result.ok) { toast.error(result.error.message); return; }
      setConnection(null);
      setFresh(null);
      toast.success("Claude disconnected");
    });
  }

  return (
    <ListCard
      title="Claude"
      icon={<Plug className="size-5" />}
      description="Let Claude Code save artifacts straight into your notebooks. It sees the names of your notebooks and sections, and can add or update artifacts. It can't delete anything or read the rest of WorkNest."
    >
      {connection ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border-strong bg-surface-2 p-4">
          <Plug className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-48" role="status">
            <p className="text-sm font-semibold text-text">{connection.lastUsedAt ? "Claude Code is connected" : "Waiting for Claude Code"}</p>
            <p className="mt-0.5 text-sm text-text-muted">
              Token made {format(new Date(connection.createdAt), "d MMM yyyy")}. {connection.lastUsedAt ? `Last used ${formatDistanceToNow(new Date(connection.lastUsedAt), { addSuffix: true })}.` : "Not used yet."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={pending} onClick={() => setConfirm("replace")}>New token</Button>
            <Button variant="secondary" size="sm" disabled={pending} onClick={() => setConfirm("disconnect")}>Disconnect</Button>
          </div>
        </div>
      ) : (
        <div>
          <Button size="lg" loading={pending} onClick={create}>
            <Plug aria-hidden="true" />
            Connect Claude Code
          </Button>
        </div>
      )}

      {fresh ? (
        <ol className="flex list-decimal flex-col gap-5 pl-5 text-md text-text marker:font-semibold">
          {fresh.replaced ? (
            <li className="pl-1">
              <p>Remove the old connection. Run this in your terminal:</p>
              <CommandBox label="remove command" command={REMOVE_COMMAND} />
            </li>
          ) : null}
          <li className="pl-1">
            <p>{fresh.replaced ? "Then add the new one:" : "Run this in your terminal:"}</p>
            <CommandBox label="connect command" command={fresh.command} />
            <p className="mt-2 text-sm text-text-muted">It holds your private token, so don&apos;t share it. It won&apos;t be shown again after you leave this page.</p>
          </li>
          <li className="pl-1">
            <p>Start a new Claude Code session and ask, for example: “Save this artifact to WorkNest, in AI Agents, section Lectures.”</p>
          </li>
        </ol>
      ) : null}

      <ConfirmationDialog
        open={confirm === "replace"}
        title="Make a new token?"
        description="The one Claude Code uses now stops working until you add the new one."
        confirmLabel="Make new token"
        onCancel={() => setConfirm(null)}
        onConfirm={create}
      />
      <ConfirmationDialog
        open={confirm === "disconnect"}
        title="Disconnect Claude?"
        description="Claude can no longer save to your notebooks. Everything it saved stays."
        confirmLabel="Disconnect"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={disconnect}
      />
    </ListCard>
  );
}

function CommandBox({ label, command }: { label: string; command: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the command and copy it yourself.");
    }
  }

  return (
    <div className="mt-2 flex flex-wrap items-start gap-3 rounded-xl border border-border-strong bg-surface-2 p-3">
      <code className="min-w-0 flex-1 basis-48 font-mono text-sm leading-6 break-all text-text">{command}</code>
      <Button size="sm" variant="secondary" aria-label={`Copy the ${label}`} onClick={() => void copy()}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
