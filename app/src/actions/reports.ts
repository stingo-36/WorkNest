"use server";

import { revalidatePath } from "next/cache";

import { aiFailureMessage } from "@/lib/ai-summary";
import { generateReport as writeReport, resolveRange, saveReport } from "@/lib/reports";
import { fail, notFound, ok, parseOrFail } from "@/lib/result";
import { requireUser } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";
import { editReportSchema, generateReportSchema } from "@/lib/validation";

/** (Re)generate the "5-15 Report" for some dates. Input: { from, to: "YYYY-MM-DD" } */
export async function generateReport(input: unknown) {
  const user = await requireUser();
  const parsed = parseOrFail(generateReportSchema, input);
  if (!parsed.ok) return parsed;
  const settings = await getUserSettings(user.id);
  const range = resolveRange({ range: `${parsed.data.from}..${parsed.data.to}` }, settings.sprint);
  const result = await writeReport(user.id, {
    start: range.start,
    end: range.end,
    name: settings.name || user.name || user.email || "My",
    ticketsEnabled: settings.ticketsEnabled,
  });
  if (!result.ok) {
    return fail("AI_UNAVAILABLE", result.reason === "empty" ? "No work days logged in these dates yet." : aiFailureMessage({ reason: result.reason, model: result.model }));
  }
  revalidatePath("/reports");
  return ok({ generatedAt: result.generatedAt, model: result.model });
}

/** Save a report: an edit, or a new one typed by hand. Input: { from, to: "YYYY-MM-DD", content } (Markdown, the report's own format). */
export async function editReport(input: unknown) {
  const user = await requireUser();
  const parsed = parseOrFail(editReportSchema, input);
  if (!parsed.ok) return parsed;
  const settings = await getUserSettings(user.id);
  const range = resolveRange({ range: `${parsed.data.from}..${parsed.data.to}` }, settings.sprint);
  const saved = await saveReport(user.id, range.start, range.end, parsed.data.content);
  if (!saved) return notFound("These dates haven't started yet");
  revalidatePath("/reports");
  return ok({ editedAt: new Date().toISOString() });
}
