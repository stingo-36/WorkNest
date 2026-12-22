import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { applyMacCheck, applyWriteUps } from "@/lib/contributions";
import { checkDrupal } from "@/lib/drupal-check";
import { syncGmail } from "@/lib/gmail";
import { markMacChecked, verifyMacToken } from "@/lib/mac-check";
import { parseOrFail } from "@/lib/result";
import { macCheckSchema } from "@/lib/validation";

const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Where the owner's Mac reports its git work (public/mac-check.mjs). The token
 * from Contributions → Connect your Mac says whose it is. It comes every 15 minutes,
 * so it also wakes the Gmail import (2026-12-11), which skips itself for six hours.
 */
export async function POST(request: Request) {
  const userId = await verifyMacToken(request);
  if (!userId) {
    return Response.json({ error: "This token is wrong or has ended. Connect your Mac again on WorkNest's Contributions page." }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  const body = await request.text();
  if (body.length > MAX_BYTES) return Response.json({ error: "The report is too large." }, { status: 413 });

  let input: unknown = null;
  try { input = JSON.parse(body); } catch { /* the schema says what's wrong */ }
  const parsed = parseOrFail(macCheckSchema, input);
  if (!parsed.ok) return Response.json({ error: `The report couldn't be read: ${parsed.error.message}` }, { status: 400 });

  const result = await applyMacCheck(userId, parsed.data.contributions);
  // After the branches: a commit names a new row better than the file does.
  if (parsed.data.writeUps) result.added += await applyWriteUps(userId, parsed.data.writeUps);
  await markMacChecked(userId);
  revalidatePath("/contributions", "layout");
  // The steps the Mac can't see, without making it wait.
  after(async () => {
    try {
      await checkDrupal(userId);
      revalidatePath("/contributions", "layout");
    } catch (error) {
      console.error("drupal.org check failed", error);
    }
  });
  after(async () => {
    try {
      if (await syncGmail(userId, { onlyIfStale: true })) revalidatePath("/resources", "layout");
    } catch (error) {
      // Profile → Gmail shows it too.
      console.error("Gmail check failed", error instanceof Error ? error.message : error);
    }
  });
  return Response.json(result);
}
