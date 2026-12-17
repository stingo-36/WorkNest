import { format } from "date-fns";

import { reportOutline } from "@/components/reports/report-format";
import { ReportView } from "@/components/reports/report-view";
import { getAiSettings } from "@/lib/ai-settings";
import { blankReport, earlierSprints, getSprintReport, listReportSprints, resolveSprint } from "@/lib/reports";
import { requireUser } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ sprint?: string }> }) {
  const [{ sprint: sprintParam }, user] = await Promise.all([searchParams, requireUser()]);
  const settings = await getUserSettings(user.id);
  const sprint = resolveSprint(sprintParam, settings.sprint);
  const [sprints, { report, stale }, ai] = await Promise.all([
    listReportSprints(user.id, settings.sprint, sprint.start),
    getSprintReport(user.id, sprint.start, sprint.end),
    getAiSettings(user.id),
  ]);
  const listed = new Set(sprints.map((s) => s.key));

  return (
    <ReportView
      sprintKey={sprint.key}
      sprints={sprints.map((s) => ({
        key: s.key,
        label: sprintLabel(s.start, s.end),
        end: format(s.end, "d MMM"),
        current: s.current,
        logCount: s.logCount,
        outline: s.content ? reportOutline(s.content) : null,
      }))}
      // Offered by New report only; the shelf keeps to sprints with logs or a report.
      earlier={earlierSprints(settings.sprint).filter((s) => !listed.has(s.key)).map((s) => ({
        key: s.key,
        label: sprintLabel(s.start, s.end),
        end: format(s.end, "d MMM"),
        current: false,
        logCount: 0,
        outline: null,
      }))}
      report={report ? { content: report.content, model: report.model, generatedAt: report.generatedAt.toISOString(), editedAt: report.editedAt?.toISOString() ?? null } : null}
      blank={blankReport(settings.name || user.name || user.email || "My", sprint.start, sprint.end)}
      stale={stale}
      aiOn={ai.aiOn}
    />
  );
}

/** "11 – 24 Nov", "28 Oct – 10 Nov"; with the year once it isn't this one. */
function sprintLabel(start: Date, end: Date) {
  const year = end.getFullYear() === new Date().getFullYear() ? "" : ` ${end.getFullYear()}`;
  return `${format(start, start.getMonth() === end.getMonth() ? "d" : "d MMM")} – ${format(end, "d MMM")}${year}`;
}
