"use client";

import { useEffect, useRef, useTransition } from "react";

import { checkDrupal } from "@/actions/contributions";
import type { DrupalAccountView } from "@/components/contributions/types";
import { toast } from "@/components/ui/toast";

const STALE_MS = 10 * 60 * 1000;

/**
 * Reads drupal.org and shows what changed: with Refresh, and by itself when the
 * page opens and the last check is over 10 minutes old. The page reloads its
 * rows with it, so anything the Mac sent meanwhile shows too. Refresh also turns
 * steps the user unticked back on when drupal.org shows they're done.
 */
export function useDrupalCheck(account: DrupalAccountView | null) {
  const [checking, startCheck] = useTransition();
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const last = account?.checkedAt ? new Date(account.checkedAt).getTime() : 0;
    if (Date.now() - last > STALE_MS) startCheck(async () => { await checkDrupal(); });
  }, [account]);

  function refresh() {
    startCheck(async () => {
      const result = await checkDrupal({ restore: true });
      if (!result.ok) toast.error(result.error.message);
      else if (!result.data.known) toast.error("Add your drupal.org username first, under the list.");
      else toast.success(result.data.changed ? `${result.data.changed} ${result.data.changed === 1 ? "contribution" : "contributions"} updated from drupal.org` : "Nothing new on drupal.org");
    });
  }

  return { checking, refresh };
}
