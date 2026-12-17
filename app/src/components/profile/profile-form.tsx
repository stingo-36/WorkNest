"use client";

import { addDays, format, isSameDay, isWeekend, startOfDay } from "date-fns";
import { BriefcaseBusiness, CalendarDays, FolderGit2, Lock, Mail, MessageSquare, Pencil, Shapes, Sparkles, SquareTerminal, Tag, Tags, Users, Zap, type LucideIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { updateProfile } from "@/actions/profile";
import { AiSettingsPanel, type AiSettingsView } from "@/components/profile/ai-settings";
import { ClaudeSettingsPanel, type ClaudeConnectionView } from "@/components/profile/claude-settings";
import { GithubSettingsPanel, type GithubConnectionView } from "@/components/profile/github-settings";
import { GmailSettingsPanel, type GmailStatusView } from "@/components/profile/gmail-settings";
import { OrderedListEditor, PeopleListEditor, ProjectListEditor, TagListEditor, type PersonOption, type ProjectOption, type TagUsage } from "@/components/profile/list-editors";
import { PasswordSettings } from "@/components/profile/password-settings";
import { Modal } from "@/components/ui/modal";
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

/** The parts that open in a popup; every other `?section=` is a list to show, or a block on the page to scroll to. */
const PANELS = { password: "Change password", gmail: "Gmail", ai: "OpenRouter", groq: "Groq", claude: "Claude Code", github: "GitHub" } as const;
type Panel = keyof typeof PANELS;

const PANEL_ICONS: Record<Panel, LucideIcon> = { password: Lock, gmail: Mail, ai: Sparkles, groq: Zap, claude: SquareTerminal, github: FolderGit2 };

type ListId = "people" | "projects" | "meetings" | "channels" | "resource-types" | "note-tags" | "resource-tags";

type Connection = { panel: Panel; name: string; state: string; text: string; ok: boolean };

function connectionsOf(ai: AiSettingsView, gmail: GmailStatusView, claude: ClaudeConnectionView | null, github: GithubConnectionView[]): Connection[] {
  const importsTo = `Turns “${gmail.label}” emails into ${typeMeta(gmail.resourceType).plural} resources.`;
  const stopped = github.find((item) => needsNewToken(item.problem));
  const repos = github.reduce((sum, item) => sum + item.repoCount, 0);
  return [
    !gmail.configured ? { panel: "gmail", name: "Gmail", state: "Not set up", text: "This server has no Google sign-in yet.", ok: true }
    : !gmail.email ? { panel: "gmail", name: "Gmail", state: "Not connected", text: importsTo, ok: true }
    : gmail.lastSyncError ? { panel: "gmail", name: "Gmail", state: "Stopped", text: gmail.lastSyncError, ok: false }
    : { panel: "gmail", name: "Gmail", state: "Connected", text: importsTo, ok: true },
    ai.keyUnreadable ? { panel: "ai", name: "OpenRouter", state: ai.keySource ? "Shared key" : "Off", text: "Your own key can’t be read any more. Add it again.", ok: false }
    : ai.keySource === "user" ? { panel: "ai", name: "OpenRouter", state: "Your key", text: "Writes your summaries and reports.", ok: true }
    : ai.keySource === "server" ? { panel: "ai", name: "OpenRouter", state: "Shared key", text: "Writes your summaries and reports. Add your own key to use it instead.", ok: true }
    : { panel: "ai", name: "OpenRouter", state: "Off", text: ai.groqSource ? "Groq answers everything." : "No summaries or reports are written.", ok: Boolean(ai.groqSource) },
    ai.groqUnreadable ? { panel: "groq", name: "Groq", state: ai.groqSource ? "Shared key" : "Off", text: "Your own backup key can’t be read any more. Add it again.", ok: false }
    : ai.groqSource ? { panel: "groq", name: "Groq", state: ai.groqSource === "user" ? "Your key" : "Shared key", text: "The backup. It answers when OpenRouter can’t.", ok: true }
    : { panel: "groq", name: "Groq", state: "Off", text: "A free backup for when OpenRouter is busy.", ok: true },
    claude ? { panel: "claude", name: "Claude Code", state: claude.lastUsedAt ? "Connected" : "Waiting", text: "Saves artifacts into your notebooks.", ok: true }
    : { panel: "claude", name: "Claude Code", state: "Not connected", text: "Saves artifacts into your notebooks.", ok: true },
    stopped?.problem ? { panel: "github", name: "GitHub", state: "Stopped", text: `${stopped.owner}: ${GITHUB_PROBLEMS[stopped.problem]}`, ok: false }
    : github.length ? { panel: "github", name: "GitHub", state: "Connected", text: `Lists ${repos} ${repos === 1 ? "repository" : "repositories"} from ${github.map((item) => item.owner).join(", ")}.`, ok: true }
    : { panel: "github", name: "GitHub", state: "Not connected", text: "Shows all your public and private repositories.", ok: true },
  ];
}

/** A card in one of these states takes its app's colour. */
const CONNECTED_STATES = ["Connected", "Your key", "Shared key"];

/** "Sahil Tari" → "ST" */
const initialsOf = (name: string) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("") || "?";

/**
 * Profile (2026-12-11): one graphite band with you and the sprint, five
 * connection tiles that open in a popup, then one list at a time beside a
 * picker. Two ways of saving:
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
    if (asked) document.getElementById(`profile-${asked}`)?.scrollIntoView({ block: "start" });
  }, [asked]);
  const pickable: { id: ListId; label: string; Icon: LucideIcon; count: number }[] = [
    { id: "people", label: "People", Icon: Users, count: lists.people.length },
    { id: "projects", label: "Projects", Icon: BriefcaseBusiness, count: lists.projects.length },
    { id: "meetings", label: "Meetings", Icon: CalendarDays, count: lists.meetings.values.length },
    { id: "channels", label: "Channels", Icon: MessageSquare, count: lists.channels.values.length },
    { id: "resource-types", label: "Resource types", Icon: Shapes, count: lists.resourceTypes.values.length },
    { id: "note-tags", label: "Note tags", Icon: Tag, count: lists.noteTags.length },
    { id: "resource-tags", label: "Resource tags", Icon: Tags, count: lists.resourceTags.length },
  ];
  const [list, setList] = useState<ListId>(pickable.find((item) => item.id === asked)?.id ?? "people");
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
      <h1>Profile and settings</h1>

      <div className="pb-desk">
        <section aria-label="You" className="pb-me">
          <span className="pb-face" aria-hidden="true">{initialsOf(values.name)}</span>
          <label htmlFor="profile-name" className="sr-only">Your name</label>
          <div className="pb-name-edit">
            <input id="profile-name" value={values.name} maxLength={80} placeholder="Your name" autoComplete="name" onChange={(event) => set("name", event.target.value)} />
            <Pencil aria-hidden="true" />
          </div>
          <p>{email}</p>
          <p>Your name goes on every 5-15 report.</p>
          <button type="button" className="pb-dark" aria-haspopup="dialog" onClick={() => open("password")}>Change password</button>
        </section>

        <section aria-label="Sprint" id="profile-sprint" className="pb-sprint">
          <div className="pb-sprint-head">
            <h2>{sprint ? `Sprint, ${format(sprint.start, "d MMM")} to ${format(sprint.end, "d MMM")}` : "Choose a start date"}</h2>
            {sprint ? <p>Day {days.findIndex((day) => isSameDay(day, today)) + 1} of {days.length}. Next one starts {format(addDays(sprint.end, 1), "d MMM")}.</p> : null}
          </div>
          <ol className="pb-days" data-days={days.length} aria-label="Days in this sprint">
            {days.map((day) => (
              <li key={day.getTime()} data-when={isSameDay(day, today) ? "today" : day < today ? "past" : isWeekend(day) ? "weekend" : undefined} aria-current={isSameDay(day, today) ? "date" : undefined}>
                <span>{format(day, "EEE")}</span><b>{format(day, "d")}</b>
              </li>
            ))}
          </ol>
          <div className="pb-sprint-set">
            <label htmlFor="profile-sprint-length">
              Sprint length
              <select id="profile-sprint-length" value={values.sprintLengthDays} onChange={(event) => set("sprintLengthDays", Number(event.target.value))}>
                {LENGTHS.map(({ days: length, label }) => <option key={length} value={length}>{label}</option>)}
              </select>
            </label>
            <label htmlFor="profile-sprint-start">
              Counted from
              <input id="profile-sprint-start" type="date" value={values.sprintStartDate} onChange={(event) => set("sprintStartDate", event.target.value)} />
            </label>
          </div>
        </section>
      </div>

      <section aria-labelledby="profile-connections">
        <div className="pb-title">
          <h2 id="profile-connections">Connections</h2>
          <p>{broken ? `${broken} ${broken === 1 ? "needs" : "need"} you` : "Everything works"}</p>
        </div>
        <ul className="pb-cons">
          {connections.map((item) => {
            const Icon = PANEL_ICONS[item.panel];
            return (
              <li key={item.panel}>
                <button type="button" data-tone={item.ok ? undefined : 3} data-app={item.ok && CONNECTED_STATES.includes(item.state) ? item.panel : undefined} data-broken={item.ok ? undefined : true} aria-haspopup="dialog" onClick={() => open(item.panel)}>
                  <Icon aria-hidden="true" />
                  <strong>{item.name}</strong>
                  <b>{item.state}</b>
                  <span>{item.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="profile-lists">
        <div className="pb-title">
          <h2 id="profile-lists">Your lists</h2>
          <button type="button" role="switch" id="profile-work-logs" aria-checked={values.ticketsEnabled} title="Shows the Tickets page and the ticket part of each work log. Turning it off deletes nothing." className="pb-switch" onClick={() => set("ticketsEnabled", !values.ticketsEnabled)}>
            Show the Tickets page<i aria-hidden="true" />
          </button>
        </div>
        <div className="pb-lists">
          <div role="group" aria-label="Choose a list" className="pb-pick">
            {pickable.map(({ id, label, Icon, count }) => (
              <button key={id} type="button" aria-pressed={list === id} onClick={() => setList(id)}><Icon aria-hidden="true" />{label}<span>{count}</span></button>
            ))}
          </div>
          {/* Every list stays mounted, so one half-way through saving isn't lost when you switch. */}
          <div hidden={list !== "people"}><PeopleListEditor initial={lists.people} /></div>
          <div hidden={list !== "projects"}><ProjectListEditor initial={lists.projects} /></div>
          <div hidden={list !== "meetings"}><OrderedListEditor kind="DefaultMeeting" title="Meetings" hint="The meetings a new work log starts with. Drag to change the order." initial={lists.meetings.values} customized={lists.meetings.customized} addPlaceholder="Add a meeting" /></div>
          <div hidden={list !== "channels"}><OrderedListEditor kind="FollowUpChannel" title="Channels" hint="Where a follow-up happened. Drag to change the order." initial={lists.channels.values} customized={lists.channels.customized} addPlaceholder="Add a channel" /></div>
          <div hidden={list !== "resource-types"}><OrderedListEditor kind="ResourceType" title="Resource types" hint="Each type has its own icon. Drag to change the order." initial={lists.resourceTypes.values} icons={lists.resourceTypeIcons} customized={lists.resourceTypes.customized} addPlaceholder="Add a type" /></div>
          <div hidden={list !== "note-tags"}><TagListEditor kind="NoteTag" title="Note tags" noun={{ one: "note", many: "notes" }} initial={lists.noteTags} /></div>
          <div hidden={list !== "resource-tags"}><TagListEditor kind="ResourceTag" title="Resource tags" noun={{ one: "resource", many: "resources" }} initial={lists.resourceTags} /></div>
        </div>
      </section>

      {/* The wrapper hands the block's colour to the popup. */}
      <div className="contents" data-tone={connections.find((item) => item.panel === panel)?.ok === false ? 3 : 6}>
        <Modal open={panel !== null} onClose={() => open(null)} title={panel ? PANELS[panel] : ""} size="lg" closeOnBackdrop={false} className="pb-pop">
          <div className="pb-panel">
            {panel === "password" ? <><p className="text-md">After saving, every signed-in device must sign in again.</p><PasswordSettings /></> : null}
            {panel === "gmail" ? <GmailSettingsPanel status={gmail} onChange={setGmail} onSaved={() => open(null)} resourceTypes={lists.resourceTypes.values} /> : null}
            {panel === "ai" ? <AiSettingsPanel provider="openrouter" settings={ai} onChange={setAi} onSaved={() => open(null)} /> : null}
            {panel === "groq" ? <AiSettingsPanel provider="groq" settings={ai} onChange={setAi} onSaved={() => open(null)} /> : null}
            {panel === "claude" ? <ClaudeSettingsPanel connection={claude} onChange={setClaude} /> : null}
            {panel === "github" ? <GithubSettingsPanel connections={github} onChange={setGithub} onSaved={() => open(null)} /> : null}
          </div>
        </Modal>
      </div>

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
