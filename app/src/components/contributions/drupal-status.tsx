"use client";

import { formatDistanceToNow } from "date-fns";
import { Globe } from "lucide-react";
import { useState, useTransition } from "react";

import { saveDrupalAccount } from "@/actions/contributions";
import type { DrupalAccountView } from "@/components/contributions/types";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

/**
 * The drupal.org line under the list: when it was last read (use-drupal-check.ts
 * does the reading) and whose account it is. The username is worked out from the user's branches, so the popup is only for
 * when that isn't possible, or wrong.
 */
export function DrupalStatus({ account, checking }: { account: DrupalAccountView | null; checking: boolean }) {
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string>();
  const [saving, startSave] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    startSave(async () => {
      const result = await saveDrupalAccount({ username });
      if (result.ok) setEditing(false);
      else setError(result.error.fields?.username ?? result.error.message);
    });
  }

  function edit() {
    setUsername(account?.username ?? "");
    setError(undefined);
    setEditing(true);
  }

  return (
    <div className="ct-source">
      <Globe className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 grow basis-48" role="status" suppressHydrationWarning>
        {checking
          ? "Checking drupal.org…"
          : !account
            ? "Add your drupal.org username and WorkNest finds your merge requests and comments."
            : account.checkedAt
              ? `drupal.org last checked ${formatDistanceToNow(new Date(account.checkedAt), { addSuffix: true })}, as ${account.username}.`
              : `Waiting for drupal.org, as ${account.username}.`}
      </p>
      <Button variant={account ? "ghost" : "secondary"} size="sm" onClick={edit}>{account ? "Change account" : "Add username"}</Button>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Your drupal.org account"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" form="drupal-account" loading={saving}>Save</Button>
          </>
        }
      >
        <form id="drupal-account" onSubmit={save} noValidate className="flex flex-col gap-4">
          <p className="text-md text-text-muted">WorkNest reads your public merge requests and comments. It never signs in or posts anything.</p>
          <Field label="Username" htmlFor="drupal-username" error={error} hint="The last part of git.drupalcode.org/your-name.">
            <Input id="drupal-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby={error ? "drupal-username-error" : "drupal-username-hint"} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
