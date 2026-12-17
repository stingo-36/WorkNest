"use client";

import { formatDistanceToNow } from "date-fns";
import { ExternalLink, FolderGit2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { connectGithub, disconnectGithub } from "@/actions/github";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { GITHUB_PROBLEMS, needsNewToken, type GithubProblem } from "@/lib/github-problems";

/** Mirror of lib/github.ts GithubConnectionView (that module is server-only). */
export type GithubConnectionView = {
  id: string;
  owner: string;
  checkedAt: string | null;
  problem: GithubProblem | null;
  partial: boolean;
  repoCount: number;
  privateCount: number;
};

/** GitHub's own form with the name, the length and the two read permissions filled in. */
const NEW_TOKEN = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: "WorkNest",
  description: "Lets WorkNest list my repositories and read their READMEs. Read only.",
  expires_in: "366",
  metadata: "read",
  contents: "read",
})}`;

/**
 * Profile → GitHub. The user makes a read-only token on GitHub and pastes it here;
 * it goes to the server once, is stored encrypted and never comes back. GitHub
 * limits such a token to one owner, so an organisation needs its own.
 */
export function GithubSettingsPanel({ connections, onChange: setConnections, onSaved }: { connections: GithubConnectionView[]; onChange: (next: GithubConnectionView[]) => void; onSaved?: () => void }) {
  const [token, setToken] = useState("");
  const [owner, setOwner] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [leaving, setLeaving] = useState<GithubConnectionView | null>(null);
  const [pending, startTransition] = useTransition();

  function connect() {
    setErrors({});
    startTransition(async () => {
      const result = await connectGithub({ token, owner });
      if (!result.ok) { setErrors(result.error.fields ?? { token: result.error.message }); return; }
      setConnections(result.data);
      setToken("");
      setOwner("");
      toast.success("GitHub connected");
      onSaved?.();
    });
  }

  function disconnect(connection: GithubConnectionView) {
    setLeaving(null);
    startTransition(async () => {
      const result = await disconnectGithub({ id: connection.id });
      if (!result.ok) { toast.error(result.error.message); return; }
      setConnections(result.data);
      toast.success(`${connection.owner} disconnected`);
    });
  }

  return (
    <>
      <p className="max-w-[70ch] text-md">Shows all your public and private repositories in WorkNest. WorkNest reads the list and each README, to say what a project is about. It can&apos;t change anything.</p>

      {connections.map((connection) => (
        <div key={connection.id} className="pb-status flex-wrap items-center">
          <FolderGit2 className="size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-semibold break-words text-text">{connection.owner}</p>
            <p className="mt-0.5 text-sm text-text-muted" suppressHydrationWarning>
              {connection.repoCount - connection.privateCount} public, {connection.privateCount} private.{connection.checkedAt ? ` Checked ${formatDistanceToNow(new Date(connection.checkedAt), { addSuffix: true })}.` : ""}
            </p>
            {connection.problem ? <p className="mt-1 text-sm text-danger">{GITHUB_PROBLEMS[connection.problem]}{needsNewToken(connection.problem) ? " Add a new one below." : ""}</p>
            : connection.privateCount === 0 ? <p className="mt-1 text-sm text-text-muted">Missing your private ones? Make a new token and choose “All repositories”.</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/repositories" className="pb-btn">See them</Link>
            <Button variant="secondary" size="lg" className="md:min-h-11" disabled={pending} aria-label={`Disconnect ${connection.owner}`} onClick={() => setLeaving(connection)}>Disconnect</Button>
          </div>
        </div>
      ))}

      <div>
        <h3 className="text-lg font-semibold">{connections.length ? "Add an organisation, or replace a token" : "Connect in three steps"}</h3>
        <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5 text-md marker:font-semibold">
          <li className="pl-1">
            <a href={NEW_TOKEN} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4">
              Open GitHub&apos;s token page<ExternalLink className="size-4 shrink-0" aria-hidden="true" />
            </a>
            <p>The name and the read-only permissions are filled in for you.</p>
          </li>
          <li className="pl-1">Under “Repository access”, choose <b>All repositories</b>. Then press <b>Generate token</b> and copy it.</li>
          <li className="pl-1">Paste it here.</li>
        </ol>
      </div>

      <form className="grid min-w-0 gap-4 lg:grid-cols-2" onSubmit={(event) => { event.preventDefault(); connect(); }}>
        <Field label="GitHub token" htmlFor="github-token" error={errors.token} hint="Stored encrypted. It is never shown again.">
          <Input id="github-token" className="min-h-11" type="password" autoComplete="off" spellCheck={false} value={token} maxLength={400} placeholder="github_pat_…" onChange={(event) => setToken(event.target.value)} />
        </Field>
        <Field label="Organisation (optional)" htmlFor="github-owner" error={errors.owner} hint="Only for a token made for an organisation. One token covers one owner.">
          <Input id="github-owner" className="min-h-11" autoComplete="off" autoCapitalize="none" spellCheck={false} value={owner} maxLength={64} onChange={(event) => setOwner(event.target.value)} />
        </Field>
        <div>
          <Button type="submit" size="lg" className="md:min-h-11" loading={pending} disabled={!token.trim()}>Connect GitHub</Button>
        </div>
      </form>

      <ConfirmationDialog
        open={leaving !== null}
        title={`Disconnect ${leaving?.owner ?? ""}?`}
        description="WorkNest forgets the token and this list. Nothing changes on GitHub. To end the token too, delete it in your GitHub settings."
        confirmLabel="Disconnect"
        destructive
        onCancel={() => setLeaving(null)}
        onConfirm={() => { if (leaving) disconnect(leaving); }}
      />
    </>
  );
}
