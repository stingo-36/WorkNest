import { format } from "date-fns";

import { reportOutline } from "@/components/reports/report-format";
import { ReportView } from "@/components/reports/report-view";
import { getAiSettings } from "@/lib/ai-settings";
import { blankReport, getReport, listReportPages, resolveRange } from "@/lib/reports";
import { requireUser } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";

export const metadata = { title: "Reports" };

/** `?range=from..to` opens a report's dates; `?sprint=` (any day in it) still opens a sprint. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; sprint?: string }> }) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  const settings = await getUserSettings(user.id);
  const range = resolveRange(params, settings.sprint);
  const [{ pages, logDays }, { report, stale }, ai] = await Promise.all([
    listReportPages(user.id, settings.sprint, range),
    getReport(user.id, range.start, range.end),
    getAiSettings(user.id),
  ]);

  return (
    <ReportView
      range={{ key: range.key, from: format(range.start, "yyyy-MM-dd"), to: format(range.end, "yyyy-MM-dd"), label: rangeLabel(range.start, range.end) }}
      pages={pages.map((page) => ({
        key: page.key,
        label: rangeLabel(page.start, page.end),
        end: format(page.end, "d MMM"),
        current: page.current,
        logCount: page.logCount,
        outline: page.content ? reportOutline(page.content) : null,
      }))}
      logDays={logDays}
      today={format(new Date(), "yyyy-MM-dd")}
      report={report ? { content: report.content, model: report.model, generatedAt: report.generatedAt.toISOString(), editedAt: report.editedAt?.toISOString() ?? null } : null}
      blank={blankReport(settings.name || user.name || user.email || "My", range.start, range.end)}
      stale={stale}
      aiOn={ai.aiOn}
    />
  );
}

/** "11 – 24 Nov", "28 Oct – 10 Nov", "3 Dec" for one day; with the year once it isn't this one. */
function rangeLabel(start: Date, end: Date) {
  const year = end.getFullYear() === new Date().getFullYear() ? "" : ` ${end.getFullYear()}`;
  if (format(start, "yyyy-MM-dd") === format(end, "yyyy-MM-dd")) return `${format(end, "d MMM")}${year}`;
  const startYear = start.getFullYear() === end.getFullYear() ? "" : ` ${start.getFullYear()}`;
  return `${format(start, start.getMonth() === end.getMonth() && !startYear ? "d" : "d MMM")}${startYear} – ${format(end, "d MMM")}${year}`;
}
