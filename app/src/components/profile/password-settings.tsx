"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { changePassword } from "@/actions/profile";
import { PasswordMatch, PasswordStrength } from "@/components/auth/password-strength";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import type { ActionError } from "@/lib/result";

export function PasswordSettings() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const fields = error?.fields ?? {};

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await changePassword({ currentPassword, newPassword, confirmPassword });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // authVersion changed, so this JWT is intentionally no longer valid.
      router.replace("/login?passwordChanged=1");
    });
  }

  return (
      <form onSubmit={submit} noValidate className="grid gap-5 md:grid-cols-3">
        {error && !error.fields ? <div className="md:col-span-3"><FormError>{error.message}</FormError></div> : null}
        <Field label="Current password" htmlFor="current-password" error={fields.currentPassword} required>
          <PasswordField
            id="current-password"
            fieldLabel="current password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            aria-invalid={Boolean(fields.currentPassword) || undefined}
            aria-describedby={fields.currentPassword ? "current-password-error" : undefined}
            required
          />
        </Field>
        <Field label="New password" htmlFor="new-password" error={fields.newPassword} hint="At least 8 characters." required>
          <PasswordField
            id="new-password"
            fieldLabel="new password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            aria-invalid={Boolean(fields.newPassword) || undefined}
            aria-describedby={fields.newPassword ? "new-password-error" : "new-password-hint"}
            required
          />
          <PasswordStrength value={newPassword} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm-password" error={fields.confirmPassword} required>
          <PasswordField
            id="confirm-password"
            fieldLabel="new password confirmation"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            onBlur={() => setConfirmTouched(true)}
            aria-invalid={Boolean(fields.confirmPassword) || undefined}
            aria-describedby={fields.confirmPassword ? "confirm-password-error" : undefined}
            required
          />
          <PasswordMatch password={newPassword} confirmation={confirmPassword} touched={confirmTouched} />
        </Field>
        <div className="md:col-span-3">
          <Button type="submit" size="lg" loading={pending} disabled={!currentPassword || !newPassword || !confirmPassword}>
            Change password
          </Button>
        </div>
      </form>
  );
}
