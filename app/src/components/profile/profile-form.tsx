"use client";

import { addDays, format, isSameDay, isWeekend, startOfDay } from "date-fns";
import { X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { updateProfile } from "@/actions/profile";
import { AiSettingsPanel, type AiSettingsView } from "@/components/profile/ai-settings";
import { ClaudeSettingsPanel, type ClaudeConnectionView } from "@/components/profile/claude-settings";
import { GithubSettingsPanel, type GithubConnectionView } from "@/components/profile/github-settings";
import { GmailSettingsPanel, type GmailStatusView } from "@/components/profile/gmail-settings";
import { OrderedListEditor, PeopleListEditor, ProjectListEditor, TagListEditor, type PersonOption, type ProjectOption, type TagUsage } from "@/components/profile/list-editors";
import { PasswordSettings } from "@/components/profile/password-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { GITHUB_PROBLEMS, needsNewToken } from "@/lib/github-problems";
import { typeMeta } from "@/lib/resource-types";
import { getSprint } from "@/lib/sprint";

type ProfileValues = {
  name: string;
  sprintStartDate: string;
  sprintLengthDays: number;
  ticketsEnabled: boolean;
};

type OrderedState = { values: string[]; customized: boolean };

export type ProfileLists = {
  channels: OrderedState;
  resourceTypes: OrderedState;
  /** type → picked icon ("library:Name") */
  resourceTypeIcons: Record<string, string>;
  meetings: OrderedState;
  projects: ProjectOption[];
  people: PersonOption[];
  noteTags: TagUsage[];
  resourceTags: TagUsage[];
};

const LENGTHS = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 21, label: "3 weeks" },
  { days: 28, label: "4 weeks" },
];

/** The parts that open in place; every other `?section=` is a block on the page to scroll to. */
const PANELS = { password: "Change password", gmail: "Gmail", ai: "OpenRouter", groq: "Groq", claude: "Claude Code", github: "GitHub" } as const;
type Panel = keyof typeof PANELS;

type Connection = { panel: Panel; name: string; state: string; text: string; ok: boolean; action: string; href?: string };

function connectionsOf(ai: AiSettingsView, gmail: GmailStatusView, claude: ClaudeConnectionView | null, github: GithubConnectionView[]): Connection[] {
  const importsTo = `Turns emails labelled ${gmail.label} into ${typeMeta(gmail.resourceType).plural} resources.`;
  const stopped = github.find((item) => needsNewToken(item.problem));
  const repos = github.reduce((sum, item) => sum + item.repoCount, 0);
  return [
    !gmail.configured ? { panel: "gmail", name: "Gmail", state: "Not set up", text: "This server has no Google sign-in yet.", ok: true, action: "Details" }
    : !gmail.email ? { panel: "gmail", name: "Gmail", state: "Not connected", text: importsTo, ok: true, action: "Connect" }
    : gmail.lastSyncError ? { panel: "gmail", name: "Gmail", state: "Stopped", text: gmail.lastSyncError, ok: false, action: "Connect again", href: "/api/gmail/connect" }
    : { panel: "gmail", name: "Gmail", state: "Connected", text: importsTo, ok: true, action: "Settings" },
    ai.keyUnreadable ? { panel: "ai", name: "OpenRouter", state: ai.keySource ? "Shared key" : "Off", text: "Your own key can’t be read any more. Add it again.", ok: false, action: "Add my key" }
    : ai.keySource === "user" ? { panel: "ai", name: "OpenRouter", state: "Your key", text: "Writes your summaries and reports.", ok: true, action: "Settings" }
    : ai.keySource === "server" ? { panel: "ai", name: "OpenRouter", state: "Shared key", text: "Writes your summaries and reports. Add your own key to use it instead.", ok: true, action: "Settings" }
    : { panel: "ai", name: "OpenRouter", state: "Off", text: ai.groqSource ? "Groq answers everything." : "No summaries or reports are written.", ok: Boolean(ai.groqSource), action: "Add my key" },
    ai.groqUnreadable ? { panel: "groq", name: "Groq", state: ai.groqSource ? "Shared key" : "Off", text: "Your own backup key can’t be read any more. Add it again.", ok: false, action: "Add my key" }
    : ai.groqSource ? { panel: "groq", name: "Groq", state: ai.groqSource === "user" ? "Your key" : "Shared key", text: "The backup. It answers when OpenRouter can’t.", ok: true, action: "Settings" }
    : { panel: "groq", name: "Groq", state: "Off", text: "A free backup for when OpenRouter is busy.", ok: true, action: "Add a key" },
    claude ? { panel: "claude", name: "Claude Code", state: claude.lastUsedAt ? "Connected" : "Waiting", text: "Saves artifacts into your notebooks.", ok: true, action: "Settings" }
    : { panel: "claude", name: "Claude Code", state: "Not connected", text: "Saves artifacts into your notebooks.", ok: true, action: "Connect" },
    stopped?.problem ? { panel: "github", name: "GitHub", state: "Stopped", text: `${stopped.owner}: ${GITHUB_PROBLEMS[stopped.problem]}`, ok: false, action: "Add a new token" }
    : github.length ? { panel: "github", name: "GitHub", state: "Connected", text: `Lists ${repos} ${repos === 1 ? "repository" : "repositories"} from ${github.map((item) => item.owner).join(", ")}.`, ok: true, action: "Settings" }
    : { panel: "github", name: "GitHub", state: "Not connected", text: "Shows all your public and private repositories.", ok: true, action: "Connect" },
  ];
}

/**
 * Profile as one board (2026-12-10): who you are and the sprint, the five
 * connections, then every list in its own colour. Two ways of saving:
 *  - name, sprint and tickets → together, with the bar that appears once something changes;
 *  - connections, lists and tags → each change on its own, at once.
 */
export function ProfileForm({ email, initial, lists, ai: initialAi, gmail: initialGmail, claude: initialClaude, github: initialGithub }: { email: string; initial: ProfileValues; lists: ProfileLists; ai: AiSettingsView; gmail: GmailStatusView; claude: ClaudeConnectionView | null; github: GithubConnectionView[] }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [ai, setAi] = useState(initialAi);
  const [gmail, setGmail] = useState(initialGmail);
  const [claude, setClaude] = useState(initialClaude);
  const [github, setGithub] = useState(initialGithub);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  // The URL holds the open part, so links to one (AI errors, the sidebar's Claude) work from here too.
  const asked = useSearchParams().get("section") ?? "";
  const panel = asked in PANELS ? (asked as Panel) : null;
  useEffect(() => {
    if (asked) document.getElementById(`profile-${asked}`)?.scrollIntoView({ block: "center" });
  }, [asked]);
  const open = (next: Panel | null) => window.history.replaceState(null, "", next ? `/profile?section=${next}` : "/profile");
  const set = <K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) => setValues((current) => ({ ...current, [key]: value }));

  const today = startOfDay(new Date());
  const anchor = values.sprintStartDate ? new Date(`${values.sprintStartDate}T00:00:00`) : null;
  const sprint = anchor ? getSprint(today, { anchor, days: values.sprintLengthDays }) : null;
  const days = sprint ? Array.from({ length: values.sprintLengthDays }, (_, index) => addDays(sprint.start, index)) : [];

  const connections = connectionsOf(ai, gmail, claude, github);
  const broken = connections.filter((item) => !item.ok).length;

  function save() {
    setError(undefined);
    startTransition(async () => {
      const result = await updateProfile({
        name: values.name,
        sprintStartDate: values.sprintStartDate || null,
        sprintLengthDays: values.sprintLengthDays,
        ticketsEnabled: values.ticketsEnabled,
      });
      if (!result.ok) { setError(result.error.message); return; }
      toast.success("Profile saved");
      router.refresh();
    });
  }

  return (
    <div className="pb tk-focus">
      <h1 className="sr-only">Profile &amp; settings</h1>

      <div className="pb-top">
        <section aria-label="You" data-tone="2" className="pb-me">
          <label htmlFor="profile-name" className="sr-only">Your name</label>
          <input id="profile-name" value={values.name} maxLength={80} placeholder="Your name" autoComplete="name" onChange={(event) => set("name", event.target.value)} />
          <p>{email}<br />Your name goes on every 5-15 report.</p>
          <Button size="lg" aria-expanded={panel === "password"} onClick={() => open(panel === "password" ? null : "password")}>Change password</Button>
        </section>

        <section aria-label="Sprint" id="profile-sprint" data-tone="4" className="pb-sprint">
          <div className="pb-sprint-head">
            <h2>{sprint ? `${format(sprint.start, "d MMM")} – ${format(sprint.end, "d MMM")}` : "Choose a start date"}</h2>
            {sprint ? <p>Day {days.findIndex((day) => isSameDay(day, today)) + 1} of {days.length}. The next sprint starts on {format(addDays(sprint.end, 1), "d MMM")}.</p> : null}
          </div>
          <ol className="pb-days" data-days={days.length} aria-label="Days in this sprint">
            {days.map((day) => (
              <li key={day.getTime()} data-when={isSameDay(day, today) ? "today" : day < today ? "past" : isWeekend(day) ? "weekend" : undefined} aria-current={isSameDay(day, today) ? "date" : undefined}>
                <span>{format(day, "EEEEE")}</span><b>{format(day, "d")}</b>
              </li>
            ))}
          </ol>
          <div className="pb-sprint-set">
            <div role="group" aria-label="Sprint length" className="pb-seg">
              {LENGTHS.map(({ days: length, label }) => (
                <button key={length} type="button" aria-pressed={values.sprintLengthDays === length} onClick={() => set("sprintLengthDays", length)}>{label}</button>
              ))}
            </div>
            <label htmlFor="profile-sprint-start" className="pb-from">
              Counted from
              <Input id="profile-sprint-start" type="date" value={values.sprintStartDate} onChange={(event) => set("sprintStartDate", event.target.value)} />
            </label>
          </div>
        </section>
      </div>

      {panel === "password" ? (
        <OpenPanel panel={panel} tone={2} onClose={() => open(null)}>
          <p className="text-md">After saving, every signed-in device must sign in again.</p>
          <PasswordSettings />
        </OpenPanel>
      ) : null}

      <section aria-labelledby="profile-connections">
        <div className="pb-title">
          <h2 id="profile-connections">Connections</h2>
          <p>{broken ? `${broken} ${broken === 1 ? "needs" : "need"} you.` : "Everything works."}</p>
        </div>
        <ul className="pb-cons">
          {connections.map((item) => (
            <li key={item.panel} data-tone={item.ok ? 1 : 3} data-broken={item.ok ? undefined : true}>
              <h3>{item.name}</h3>
              <strong>{item.state}</strong>
              <p>{item.text}</p>
              <div>
                {item.href ? <a href={item.href} className="pb-btn">{item.action}</a> : null}
                <button type="button" className="pb-btn" data-quiet={item.href ? true : undefined} aria-expanded={panel === item.panel} aria-label={`${item.name}: ${item.href ? "Settings" : item.action}`} onClick={() => open(panel === item.panel ? null : item.panel)}>
                  {item.href ? "Settings" : item.action}
                </button>
              </div>
            </li>
          ))}
        </ul>
        {panel && panel !== "password" ? (
          <OpenPanel key={panel} panel={panel} tone={connections.find((item) => item.panel === panel)?.ok ? 1 : 3} onClose={() => open(null)}>
            {panel === "gmail" ? <GmailSettingsPanel status={gmail} onChange={setGmail} resourceTypes={lists.resourceTypes.values} /> : null}
            {panel === "ai" ? <AiSettingsPanel provider="openrouter" settings={ai} onChange={setAi} /> : null}
            {panel === "groq" ? <AiSettingsPanel provider="groq" settings={ai} onChange={setAi} /> : null}
            {panel === "claude" ? <ClaudeSettingsPanel connection={claude} onChange={setClaude} /> : null}
            {panel === "github" ? <GithubSettingsPanel connections={github} onChange={setGithub} /> : null}
          </OpenPanel>
        ) : null}
      </section>

      <section aria-labelledby="profile-lists">
        <div className="pb-title">
          <h2 id="profile-lists">Your lists</h2>
          <p>These fill the dropdowns. Removing a tag takes it off everything. The others only leave the dropdown.</p>
          <button type="button" role="switch" id="profile-work-logs" aria-checked={values.ticketsEnabled} title="Shows the Tickets page and the ticket part of each work log. Turning it off deletes nothing." className="pb-switch" onClick={() => set("ticketsEnabled", !values.ticketsEnabled)}>
            Tickets<i aria-hidden="true" />
          </button>
        </div>
        <div className="pb-lists">
          <div className="pb-col">
            <PeopleListEditor initial={lists.people} />
            <OrderedListEditor kind="DefaultMeeting" tone={2} title="Default meetings" initial={lists.meetings.values} customized={lists.meetings.customized} addPlaceholder="Add a meeting" />
            <TagListEditor kind="NoteTag" title="Note tags" tone={6} noun={{ one: "note", many: "notes" }} initial={lists.noteTags} />
          </div>
          <div className="pb-col pb-pair">
            <OrderedListEditor kind="FollowUpChannel" tone={5} title="Follow-up channels" initial={lists.channels.values} customized={lists.channels.customized} addPlaceholder="Add a channel" />
            <ProjectListEditor initial={lists.projects} />
          </div>
          <div className="pb-col pb-pair">
            <OrderedListEditor kind="ResourceType" tone={4} title="Resource types" initial={lists.resourceTypes.values} icons={lists.resourceTypeIcons} customized={lists.resourceTypes.customized} addPlaceholder="Add a type" />
            <TagListEditor kind="ResourceTag" title="Resource tags" tone={1} noun={{ one: "resource", many: "resources" }} initial={lists.resourceTags} />
          </div>
        </div>
      </section>

      {/* Name, sprint and tickets: only once something changed. */}
      {dirty ? (
        <div className="pb-save">
          <p>{error ? <span role="alert">{error}</span> : "You have unsaved changes"}</p>
          <button type="button" disabled={pending} onClick={() => { setValues(initial); setError(undefined); }}>Undo</button>
          <button type="button" disabled={pending} aria-busy={pending || undefined} data-main onClick={save}>{pending ? "Saving" : "Save changes"}</button>
        </div>
      ) : null}
    </div>
  );
}

/** A setting opened in place, under the block it belongs to. */
function OpenPanel({ panel, tone, onClose, children }: { panel: Panel; tone: number; onClose: () => void; children: React.ReactNode }) {
  return (
    <section id={`profile-${panel}`} aria-label={PANELS[panel]} data-tone={tone} className="pb-panel">
      <header>
        <h2>{PANELS[panel]}</h2>
        <button type="button" onClick={onClose} aria-label={`Close ${PANELS[panel]}`}><X aria-hidden="true" /></button>
      </header>
      {children}
    </section>
  );
}
