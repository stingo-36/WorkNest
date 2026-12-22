# PRD — WorkNest

> **What we're building.** Keep this file true to the code. When a feature ships,
> changes scope, or is retired, update the matching section here (see
> `AGENTS.md → Keeping the docs current`).
>
> Last synced with the codebase: **2026-12-23**

---

## 1. One-line pitch

WorkNest is a private, single-user workspace for a software professional's working
day: daily work logs, ticket history, follow-ups, notes and a resource library —
recorded as it happens so the record can answer *"what did I do, when, and in what
order?"* months later.

> Naming: the product was called **Personal Workspace** until the rebrand. The repo
> folder and the Docker container (`workspace-db`) still use the
> old name. The UI, metadata and homepage say **WorkNest**.

## 2. Users & situation

- **Who:** one working software professional (the author) who is accountable ticket by
  ticket and day by day — stand-ups, sprint reviews, one-to-ones — and is regularly
  asked *"what happened with ASU-1234?"*.
- **Private workspaces by construction.** Registration is open and every row is scoped
  to a `userId`; regular users cannot see another account's data. An explicit Admin
  role can see cross-account statistics in `/admin`. No teams, sharing or collaboration.
- **Primary moment:** the end of a working block, with ~90 seconds of willingness to
  write things down. Capture must be cheaper than remembering.
- **Device:** desktop-first, used every working day; must still work down to 360px.

## 3. Product principles

1. **The record is append-only.** Past ticket work and tracker updates are never
   rewritten. Correcting the record means appending a newer, dated entry.
2. **Capture is cheaper than remembering.** Tickets are found or created *inside*
   today's log — no page change, no modal. Autosave everywhere it's safe.
3. **One person's record.** Each workspace belongs to one person. Admin statistics
   are oversight, not a team or sharing model.
4. **Only what exists.** Deferred features and unbuilt routes are never presented as
   available; no invented social proof (users, logos, testimonials, numbers).
5. **Not an admin panel.** Dense and fast, but it should feel like Linear / Notion,
   not a CRUD table.

## 4. Feature inventory (current state)

Status legend: **Live** · **Hidden by setting** · **Coming soon** (authenticated
placeholder page) · **Retired** (redirects).

| Area | Route | Status | Summary |
|---|---|---|---|
| Homepage | `/` | Live (public) | Animated first screen "Keep it all in one place.": icons fly in and form four cards with the 3D characters, among drawn icons that drift. Then **Workspace** (`#workspace`, auto-playing tour of Work logs / Tracker / Notes / Resources), **AI summaries** (`#ai-summaries`) and **Get started** (`#get-started`, three steps, closing call, footer). Desktop scrolls one full-screen section at a time. |
| Banner review | `/banner` | **Retired 2026-10-03** | The old "Quiet Studio" homepage review route was removed with its code; the URL now goes to sign-in (signed out) or the 404 page (signed in). |
| Auth | `/login`, `/register` | Live (public) | Email + password; Graphite and ice (2026-12-10): the form beside a coloured block with a 3D character; register in two steps (name + email, then passwords) on one form. Direct admin sign-ins land on `/admin`; regular users land on `/tracker`. |
| Work Logs | `/work-logs`, `/work-logs/[id]`, `/work-logs/[id]/edit` | Live | The core workflow — see §5.1. |
| Tickets | `/tickets` | Live · hidden when *Tickets* is off in Profile | Board by status with the open ticket beside it — see §5.2. |
| Tracker | `/tracker` | Live | To-do · Follow-ups · Personal · Minutes · Archived tabs (`?view=`; Minutes is `notes`), in Graphite and ice with one blue and orange only for late (2026-12-11). Rows open the entry dialog — see §5.3. |
| Notes | `/notes`, `/notes/new`, `/notes/[id]`, `/notes/[id]/edit`, public `/share/[token]` | Live | Notebooks: note → sections → pages, with Claude artifacts kept inside pages and an optional public link — see §5.4. |
| Resources | `/resources`, `/resources/<type>` | Live | Typed personal library, one page per type. Gmail imports use their source email dates — see §5.5. |
| Favourites | `/favourites` | Live | Everything starred in one place — see §5.6. |
| Contributions | `/contributions`, `/contributions/<id>` | Live | Open-source fixes and the six steps each goes through, and issues the owner opened; filled in from the owner's Mac and drupal.org — see §5.15. |
| Whiteboard | `/whiteboard`, `/whiteboard/[id]` | Live (2026-12-18) | Drawing boards (Excalidraw): start blank or from six templates, link a board to a ticket, everything saves as you draw — see §5.17. |
| Study timeline | `/study`, `/study/[subjectId]` | Live (2026-12-18) | Subjects as paths of chapters that end at an exam or deadline; tick chapters off and link each to Notes pages and Resources — see §5.18. |
| Repositories | `/repositories` | Live | Every public and private GitHub repository the owner's read-only tokens can see; links to GitHub — see §5.16. |
| Ask | top bar button (≥1024) / tab bar item (phones); full-height side drawer on desktop | Live | Chat that answers questions about your own records, with numbered links to the sources, looks things up across your logs and Tracker, and proposes Tracker changes (add, done, reopen, reschedule, update) you confirm with one click — see §5.13. |
| Quick log | full-screen dialog (sidebar button, phone tab bar +, Work Logs header) | Live | Opens on Personal: write a thought and save it. Or paste rough text → AI draft → review → apply, for a work log, to-dos or follow-ups — see §5.10. |
| Profile | `/profile` (account menu) | Live | Name, sprint calendar, tickets on/off, AI summary key, Gmail import for Drupal Module Watch, Claude and GitHub connections — see §5.7. |
| Achievements | `/achievements` (account menu) | Live | Certifications/courses/awards timeline with certificates — see §5.8. |
| Reports | `/reports` (account menu) | Live | "5-15 Report" per sprint, ready to paste into a doc — see §5.9. |
| Kaizen phone link | `/api/mobile/*` (no page) | Live | The owner's Kaizen mobile app signs in once and shows the Tracker (Work / Personal to-dos, follow-ups, notes), can add entries, tick them and edit sticky notes, and lists and adds Resources. Nothing else in WorkNest is reachable — see §5.14. |
| Installable app | manifest + account menu | Live | Install WorkNest on a phone or desktop and launch it in its own app window — see §5.11. |
| Admin dashboard | `/admin` (Admin account menu only) | Live · Admin only | Searchable account operations: statistics, password reset, record erasure and account deletion — see §5.12. |
| Dashboard | `/dashboard` | Live — **post-login landing page** (2026-12-11; retired between 2026-09-25 and then) | What needs you across every section, then where each section stands — see §5.0. |
| Settings | `/settings` | Redirect (2026-12-11) | Opens Profile & settings, where the settings are. |
| Tasks, Links | none | Removed 2026-12-11 | Tracker and Resources cover them. The old `Task`/`Link` tables stay. |

Primary nav (Ocean shell, 2026-11-01): on screens ≥1024px a **sticky left sidebar** — brand,
a Quick log button, **Workspace** (Dashboard · Work Logs · Tickets (only if enabled) · Tracker · Notes ·
Resources · Study timeline · Whiteboard · Contributions · Repositories · Favourites), **You** (Reports · Achievements · Profile & settings · Admin for
admins) and the account card (Install WorkNest when available, Log out) — plus a top bar over
the content (breadcrumb, **Ask**). On `/work-logs` there is no top bar: **Ask** sits in the sidebar
(2026-12-10). A button beside the logo **closes the sidebar to a strip of icons** (names on hover) and opens it again;
the choice is kept on that device (2026-12-17). Below 1024px a slim top header (brand, account menu with
Dashboard, Tickets, Resources, Whiteboard, Study timeline, Repositories, Favourites and every account page) and a **bottom tab bar**: Tracker ·
Logs · raised **+** (Quick log) · Notes · Ask.

## 5. Features in detail

### 5.0 Dashboard (2026-12-11)

`/dashboard`, first in the sidebar; the logo, sign-in and the installed app open it (phones: logo or account menu). It
reads every section and links to the page that owns each item; a to-do can also be ticked here.

- **Figures:** to-dos due (and how many are late), follow-ups for you, open tickets (how many are quiet), open contributions.
- **Needs you:** late and due-today to-dos (personal too), follow-ups with a reply or due a ping, contributions somebody
  answered, and working days of this sprint before today without a log. Seven shown, then "Show N more".
- **Top band:** greeting, sprint day, whether today is logged with the way to it, then the figures.
- **Work in hand:** open tickets or contributions (a switch) by the stage each has reached, four per stage, empty stages
  left out. Contributions only when tickets are off.
- **Latest minutes** and **Notebooks**: three each. Side rail: **You're waiting on**, **Coming up** (next five, undated
  last) and **Personal**.
- No Completed chart (the owner removed it the same day).


### 5.1 Work Logs — the core workflow

**The one feature that matters most:** *Work Log → find/create ticket → append work
update.*

- **One log per user per calendar day** (`@@unique([userId, date])`). Opening a day
  creates it if missing.
- **Day type:** `Work`, `Holiday` or `Leave`. Holiday/Leave days account for the day
  without meetings or ticket work; their default titles are "Holiday" / "Leave"
  (a work day defaults to "Daily Work Log"). Auto-generated titles are hidden in the UI.
- **Listing (`/work-logs`, "write it in one go", 2026-12-10; replaced the day card + rail):** opens on
  today (or `?day=`) as one sheet: the whole day is typed as plain lines and **Your log** beside it
  shows what they became. **Save** (⌘/Ctrl + Enter) writes it; nothing autosaves here, but unsaved text
  stays per day in that browser tab.
  - A line starting with a ticket number is that ticket's update (an unknown number in ticket form
    becomes a new ticket); a known meeting's name, "standup" or "retro" with a colon is that meeting's
    notes; a line that is only a URL is a link; *Holiday* / *Leave* alone is the day type; anything else
    is other work. An indented line (Shift + Enter) carries on the item above. Buttons under the sheet
    add a ticket or meeting line; **T-** and **M-** mark a line as a ticket or meeting outright (`T-27001 …`,
    `M-Design chat: …`), which is how a new plain-number ticket or an unrecognised meeting is written.
    The mark disappears once saved. A button for a
    ticket or meeting the day already has carries on that item instead of starting it twice.
  - A saved day is **locked**: double-click it, press **Edit** or Enter to change it. Double-clicking an
    item in Your log puts the cursor at the end of that line, locked or not; **Cancel** drops the
    changes (with Undo) and saving locks it again. A day with nothing written is open straight away.
  - **Attach PDF or file** (10 MB each) stores files at once, creating the log if needed; **Add link** adds a
    link line. Files open from Your log and can be removed, after a confirm, while editing.
  - Your log starts with the **AI summary**: rewritten after each save when the content changed, or with
    *Update* / *Write summary*; a failure says why and keeps the old one. It reads tickets, Work done and the
    day's to-dos and follow-ups — **not meetings or minutes** (minutes left out 2026-12-17; they have their own cards).
    Since 2026-12-17 it reads as a one-line gist, then **Done**, **Still due** and **Follow-ups**, each with its own
    colour marker, and says when it was written. Older summaries show as one plain list until updated.
  - Beside the "Your log" heading, small chips count what the day holds (tickets, meetings, minutes, follow-ups…).
    Meetings and that day's minutes share one **Meetings** list: the name on the left, what was said on the right
    (minutes marked *Minutes*, with *Show all* only when they run long, and *Open minutes →* in the header).
  - Words such as "merged", "sent to QA" and "blocked" set that day's ticket status; each status is a
    picker, so a wrong guess is one click to fix. An edit to an older day never moves the ticket's
    current status once a later day has an update.
  - Before saving, the panel lists what would come off the log. If the day changed elsewhere meanwhile,
    nothing is written and the page offers *Show the saved version* or *Keep my text*.
  - An empty day offers **Holiday** / **Leave**, with Undo. *Read full log* and *Full editor* open the
    pages below; meeting minutes and formatting live there.
  - On top: the sprint as day tiles (tickets, day off, *Nothing yet*, upcoming), ‹ › to other sprints
    (no future ones), and **Find a day or ticket** (⌘K), which searches every log and typed dates. Then
    the open day's Tracker to-dos, follow-ups and notes. Future days are inert.
- **Editor (`/work-logs/[id]/edit`, the day page; numbered steps since 2026-11-18, Graphite and
  ice 2026-12-11):** *Full editor* on the sprint page opens it. The header has a link back to that
  day on Work Logs, ‹ › to neighbouring logs, the date, an optional title line (the AI fills an
  empty one), day type, **Paste notes** and **View log**. The numbered steps are on one white
  sheet. Beside it, and in view while you scroll: **Your day** (dark: each step ticked once
  written, "x of 3 written", the save status and **Finish day**; a step's name jumps to it),
  **Files and links** and the day's to-dos. Below 1024px these follow the sheet, files first.
  Steps (a step's number turns into a tick when done):
  1. **Meetings** — one row per meeting (name, a small notes box whose formatting toolbar
     shows only while typing, **Minutes**, **Skip**). Every new log starts with the user's
     **Default meetings** list (Profile; built-in: *ASU Sync-up*, *Veritech Sync-up*,
     *Client Sync-up*). **Skip** removes that meeting from this day only (asks first if it
     has notes) with **Undo** in the toast; **+ Add meeting** adds one. Done when every
     meeting left has notes. Notes are Markdown (TipTap WYSIWYG, saved as Markdown text).
     **Minutes of meeting (MoM)** (2026-11-11): a row's *Minutes* link opens the minutes
     row, linking full minutes kept in **Tracker → Minutes**. *Add full minutes (MoM)*
     opens a dialog: **Write new** (title, suggested "<meeting> — <date>", and the
     Tracker rich editor; saved as a Note tagged `#mom` and linked) or **Link existing**
     (search the Tracker minutes). Links open the note
     (`/tracker?open=<id>`); one MoM can be linked from several days; unlinking (×)
     keeps the note. The day's read page lists the links under each meeting. Meeting
     notes stay the short "decisions, actions" summary; the minutes are the full record.
  2. **Tickets you worked on** (only when tickets are enabled) — starts empty:
     - **Your open tickets** chips (up to 6 not-Done tickets, most recent first) add a
       ticket in one tap; or type a key or title in the search box and pick a match;
     - a key that doesn't exist → create inline (title + starting status, **Create & add**). No modal;
     - each ticket is a compact card: key, title, one-tap status (**In progress · QA ·
       Done**, the other stages — Blocked, Ready for production, Released — under
       **More**), × to remove, a one-line *what you did today*, and **Details** (project /
       site, previous updates). This upserts **one** `TicketWorkUpdate` for
       *(ticket, this log)*; the ticket's current status follows it. After adding, the
       cursor goes to the new card's line.
     - Removing a ticket from a log deletes only that log's update row and recomputes
       the ticket's status from the newest surviving update.
  3. **Anything else?** (was *Work done*; stored as `learningNotes`) — optional free
     Markdown for whatever isn't on a ticket.
  - **Files and links** (optional, beside the steps) — drop files, browse, or **paste a screenshot
     anywhere on the page outside a text box** (≤10 MB each, ≤10 per upload); add links.
     A paste inside a text box still goes into that text, as before.
  - **Finish day** waits for every autosave, then opens the day's read page
    (`?finished=1`), which refreshes an out-of-date AI summary and offers Copy as text.
    It needs at least one line (a meeting, a ticket, anything else or a file). Nothing
    is stored as "finished".
  - **To-dos** (read-only, from the Tracker; editor and detail view) — to-dos
    *completed that day* and to-dos *due by that day but not done by its end*
    (overdue / due that day), in the browser's local day. Links to `/tracker`.
- **Autosave** is debounced, shows a save-status indicator, never toasts, and never
  creates duplicate rows.
- **Detail (`/work-logs/[id]`, 2026-12-11):** a link back to that day on Work Logs and ‹ › to
  neighbouring logs (with their dates from md); day type and date, the log's title (or the date),
  one line of counts (tickets, meetings, to-dos done), Copy as text and Edit log. Then one white
  sheet: **Tickets** (what was done that day, then the ticket's other updates, work-log and direct,
  two shown and the rest behind "Show N more updates"), **Meetings** (those without notes or
  minutes share one line of names) and **Work done**. Beside it: the dark **AI summary** (first on
  phones and tablets), **To-dos**, **Files and links**, and who made it and when.
- **AI summary and title in the background (2026-10-09):** leaving a log's editor
  (navigating away, closing or reloading the tab; not Finish day, which hands it to the
  read page) refreshes the AI summary in the
  background — and the **title**, while it's still the default "Daily Work Log" or was
  written by the AI. It runs **only when the log's content changed** since the last run
  (a fingerprint of what the AI reads), so reopening and leaving a log costs nothing. A
  title the user types is never overwritten (clearing it hands it back to the AI). Titles
  look like the owner's own: 1–3 pieces of work in Title Case joined by " | ".
- **AI request sizes (2026-11-21):** every AI request (summaries, titles, Quick log, reports,
  Ask) is fitted to the provider's limit before it's sent — Groq ~7,500 tokens per request,
  OpenRouter 60,000 by default (`GROQ_MAX_REQUEST_TOKENS` / `OPENROUTER_MAX_REQUEST_TOKENS`).
  The reply room shrinks first (never below 35% of the budget), then the middle of the
  longest input is trimmed with a note saying so. A request that still can't fit fails as
  *too long* with a clear message instead of "couldn't reach the AI".
- **Summary (detail page):** generated **once automatically** the first time the log
  is viewed with content in it (if the background run hasn't already), and whenever the
  user clicks *Update*. **AI
  only** via **OpenRouter** (free models by default; key from Profile → **AI**, else the server's `OPENROUTER_API_KEY`), with **Groq** (`GROQ_API_KEY`)
  as a backup AI when OpenRouter fails or has no key. **No code-built fallback:**
  with no key the card says AI isn't set up (link to Profile) and generates nothing; if
  a request fails it shows why (key rejected, rate-limited, no credit, unreachable,
  unusable reply) and keeps any saved summary. Output is **a few bullet points, no
  headings or section labels**, one per item, covering everything in the log. The AI
  reads tickets (if on), Work done, and that day's Tracker **to-dos** (done, due, overdue,
  created), **follow-ups** and **notes** — the same as the Work Logs day card, in the
  browser's local day. **Meetings are not sent** (owner, 2026-10-09). The card
  shows the model. Stored on the log (older code-built summaries are hidden); a note appears when the log was edited after the
  summary was generated. Generating doesn't change "Last edited".

### 5.2 Tickets

- Ticket keys are free text in the user's own scheme, **unique per user**, not
  globally. No Jira sync.
- `/tickets` is a **board** (2026-12-10, Graphite and ice): the title with "N open, N finished", a
  search box (⌘K; number, title, project) and **New ticket**. Then a **column per status** (In progress ·
  Blocked · Sent to QA · Ready for production · Released), newest first; a status with no tickets is a slim
  strip. A card shows number, title, the last update and its age, or a blue **Quiet for N days** once five
  working days have passed without one. **Done** is a dark strip below (5 shown, then *Show all*).
- **Dragging a card** to a column or to Done changes its status and writes "Status changed from … to …"
  in the history; the message offers **Undo**, which removes that entry again.
- The **open ticket** sits beside the board: number, title, project, "Open for / Done in N working days",
  **Edit details**, history newest first (5, then *Show N older*; work-log updates have **Log**, updates
  written here have **Delete**), then one field, the status pills and one button that says what it will do
  ("Save and move to Blocked"; ⌘/Ctrl+Enter). Unsaved text stays with its ticket while others are looked at.
  The newest ticket in progress is open at first. Under 1280px the panel lies over the board (full
  screen on phones) and opens only on a tap; × or Esc closes it. New ticket uses the same panel.
- Edit the ticket's current **ticket number**, **title**, **status** and **project/site**
  directly. Ticket numbers remain unique within the signed-in user's workspace.
- **Standalone updates** written on this page are `TicketHistoryEntry` rows. They can
  be deleted (with confirmation). Work-log updates (`TicketWorkUpdate`) are shown in
  the same newest-first timeline, labelled by source, and can **never** be edited or
  deleted from here.
- Working-day counts leave out weekends and holiday/leave days.
- **Workflow statuses (UI, sentence case since 2026-11-21):** In progress → Blocked → Sent to QA → Ready for Production →
  Released → Done. Legacy stored values (Open, Waiting, Testing, Completed, Closed) are
  normalised into these six.
- **Project / site** lives on the ticket (moved from the work log on 2026-09-25) and
  autocompletes from names already used.
- If *Tickets* is switched off in Profile, the nav item disappears, `/tickets`
  redirects to `/work-logs`, and the editor hides the Tickets section.

### 5.3 Tracker

Tabs (`?view=todo|followups|personal|notes|archived`) under one header: date · sprint day, greeting, and a
search (⌘K; text and `#tag`) that covers the open tab. Tab counts mean one thing: how many need you (Minutes and
Archived show none). The latest saved update appears under a to-do or follow-up (*Latest reply* / *Last note*);
finished items sit in one collapsed line per tab, which a search opens. New to-dos default to today, Slack is the
default channel, and the required **Who** field filters saved names as the user types and completes the first match
inline (Tab/Enter accepts), while still accepting a new name.

| Tab (`EntryKind`) | Tab badge | Add | Columns | Row actions |
|---|---|---|---|---|
| **To-do** (`Task`, `todo`) | overdue/due-today to-dos + follow-ups that need you | title · due date · ★ | see **To-do tab** below | round tick · **Move to** the next working day (late or due today) · ★ and delete on hover (phones: in the dialog); follow-ups: I pinged them, or Reply and Done |
| **Follow-ups** (`FollowUp`) | replies + pings due | **New follow-up** popup (2026-11-17): type · title · who + where (channel) · date | three columns with big counts (2026-12-11; one column below 1280): *Your turn* · *Time to ping* · *Waiting on them*, then the collapsed closed line | I pinged them · Done (= close); replied: Done. **Time to ping** runs on the *effective* reminder (2026-11-21): a reminder dated on or before your last message is out of date, so the ping falls 2 working days after that message (`lib/tracker-rules.ts`; Tracker, Kaizen API and Ask) |
| **Minutes** (`Note`, `notes`; was Notes until 2026-12-11) | none | **New minutes** popup: With · meeting date · title (optional, else "Meeting with Ashwini on 4 Nov 2026") · body · tags · ★ | one white list: filter by who (and any extra tags), then **Favourites** and a group per month, newest meeting first. Each row: the meeting's day, its title without the date it repeats, and always "With …" who it was with (2026-12-17: it was hidden when the title already named them). The text stays inside; collapsed archive at the bottom. The header search covers the text | ★ (Restore on archived) |

- **To-do tab** (2026-12-11; called Dashboard for a few hours, until the Dashboard got its own page):
  - **Today**: late oldest first, then due today, then follow-ups that need you (six shown, "Show N more"; the to-do you
    just added always shows, highlighted). Late and due-today to-dos have **Move to** the next working day.
  - **Coming up** beside it: open to-dos and future reminders by date, undated last (eight shown, "Show N more").
  - Finished ones fold into "N done · Show" under both. A search filters everything.
- **Personal tab** (2026-11-17, phase 2 of the Tracker simplification): personal to-dos have their own tab, `?view=personal`, between Follow-ups and Minutes; the All / Work / Personal switch and the mixed All list are gone, and the first tab shows work. Its count is personal to-dos due or late; `?open=<id>` of a personal to-do opens it on this tab.
- **Work / Personal** (2026-10-21; **All** added 2026-11-14 — work and personal to-dos in one list; both replaced by the Personal tab 2026-11-17): the To-do tab had a toggle beside the tabs,
  **Work** selected every time the page opens. *Work* is the Today | Upcoming queue above.
  *Personal* is **one compact list** (2026-12-11; was big white sheets, sticky notes before that): tick, a
  **title** (the first line) over the **details** as small text and checkboxes (first six, then "Show N more"); the title opens the dialog; a first line over 80 characters shows as
  body. Then last note, date if any (orange when late), delete (on hover from md), edit and ★. The add bar
  there has a **Title** line and, once you click into it, a **list** box under it; no date to start with.
  **Markdown (2026-12-18):** the text is written as plain Markdown and shown formatted once saved —
  headings, bold/italic, `code`, code blocks, lists, quotes, tables and links (http(s)/mailto, open in a new
  tab); in a title or a checklist item only inline formatting, and links show as words. Pasting Markdown
  keeps it as written (only `- [ ]` lines become checkboxes); a plain pasted list still becomes one
  checkbox per line. Raw HTML shows as text. No length limit to speak of (was 1,000 characters).
  **Checklists (2026-12-11):** in the body, Enter turns the line into a checkbox and Shift+Enter is a new
  line in the same item (as in Quick log → Personal); Enter in the title moves to the list, and only the
  button saves. Items are ticked right in the row or in the opened to-do, saved at once, with "2 of 5 done"
  under them. Ticking every item does not finish the to-do: its own tick does that, and it **ticks every item
  too** (2026-12-17), with "Done. N items ticked" and **Undo**, which puts the items back as they were; reopening
  leaves them ticked. **Pasting** several lines into the list makes each one a checkbox (`- [x]` stays ticked).
  Each row has **Copy** (the title and items as `- [ ]` text; also in the opened to-do), **Edit**
  (pencil): the same title and list in place, as in the dialog.
  Only personal to-dos are editable this way; work to-dos stay one-line and as recorded.
  Done ones fold into "✓ N done · Show".
  Personal to-dos count in the To-do badge, but are **kept out of Work Logs** (day cards,
  log to-dos, AI summary input) and the sprint report; Ask still sees them, marked personal.
- **Opened Personal to-do** (2026-11-28): title in the dialog header, then a status and date summary beside the actions. **Details** reveals the date fields. The task text and dated Notes timeline share the same reading column. **Edit** opens the Title and Details fields there. **Add a note** opens the timeline note editor.
- **Done closes the popup (2026-12-11):** Done / Mark done in the entry dialog finishes the entry and
  closes the dialog. If the message box or the to-do editor holds unsaved text, the dialog stays open and
  the toast says the text isn't saved yet. Reopen keeps it open.
- **Every save closes the popup (2026-12-17, owner's request):** saving a message or reply, a note,
  minutes, an edited message or an edited to-do closes the entry dialog too, under the same rule: it
  stays open while other typed text isn't saved. The same goes for every popup in the app: Profile's
  Gmail, OpenRouter, Groq and GitHub popups close after a save (Check now, Remove and Disconnect keep
  them open), as Add / Edit popups already did.
- **Archive, labelled (2026-11-17, phase 4):** the entry dialog's Archive / Restore is a labelled
  button beside Mark done / Done (was an unlabelled box icon among star and delete); its toast says
  where the item went. The **Archived** tab stays (owner's choice over moving it to a link under
  To-do). **Phase 5 (Notes tab) is deferred** to the Notes review: Tracker notes stay a Tracker tab.
- **Follow-ups, simpler (2026-11-17, phase 3 of the Tracker simplification):** the tab opens on
  the list (no composer beside or above it); **New follow-up** opens the form in a popup like New
  note. Two types replace four: **Waiting on** (date = *Remind me on*) and **Log a chat** (date =
  *Talked on*; a **They spoke last** tick records the first message as theirs, so it opens in
  *Your turn*). General / I told became Log a chat, They told me became Log a chat + the tick; saved
  fields are unchanged. Plainer words on Tracker screens: *Mark nudged* → **I pinged them**, *Got it*
  / *Close* → **Done**, *Nudge due* → **Time to ping**, *Waiting* → **Waiting on them**, the People
  card's *Nudge* → **Ping**. "Nudge" still appears in Ask, Work Logs and the Kaizen app. Polish (same
  day): a follow-up names only the person (its column already says the state), and Notes / Archived lost their hint
  boxes.
- **I pinged them** (was *Mark nudged*) appends an "I followed up" update ("Pinged them again";
  "Nudged" before 2026-11-17 — old rows keep it, the record is append-only), last channel, and
  clears the reminder date, so the row moves to *Waiting on them*.
- Ticking a to-do done (or reopening it) appends a dated **"Marked done" / "Reopened"**
  entry to its timeline, shown as a small status line; the done date also shows as
  *Status: Done · 17 Oct*. Row previews ("Last note:") skip these entries.
- A follow-up needs a person: *Add* without one opens the Who panel with an error. The
  title is recorded as the first message (with the channel).
- *History, superseded 2026-11-17 by the two types above:* the **New update** card (titled *New follow-up* until 2026-11-11) had a **type dropdown** in
  its bottom toolbar — **General** (default) · **Waiting on** · **I told** · **They told me** — which
  replaced the pill switch above the card (2026-11-11). *General* is the catch-all for any
  conversation: saved like *I told*, with neutral copy (*What was it about?*, *Talked on*, *With …*).
  *Waiting on* is the original flow: the date is **Remind me on** (the nudge
  date). *I told* and *They told me* use the date as **Told them on / They told me on** — it
  backdates the first message and sets no reminder. *They told me* records that first
  message as theirs, so the thread opens in *Your turn*. Placeholders and the Who label
  follow the choice. "Nudge" throughout means "ping them again": *Nudge due* = the reminder
  date has arrived and they still haven't replied. The button reads *Add follow-up* when
  waiting and *Save* otherwise; on I told / They told me the date button reads
  *Said: Today* so it isn't mistaken for a reminder.
- Writing (new note body and every add-update field) uses a **rich editor** (2026-10-15)
  with its toolbar inside the field: bold, italic, underline, strike, highlight, inline
  code · heading, subheading · bulleted, numbered, checklist, quote, code block, divider ·
  link, **upload image**, **attach file** · undo/redo. Pasted formatted text keeps its
  formatting; pasted Markdown-looking text (lists, headings, `**bold**`…) is converted;
  pasted or dropped images/files upload (≤4 MB each, ≤5 at a time) — images show inline,
  other files become 📎 links. Saved as TipTap JSON plus a plain-text copy, so search, AI
  summaries and Work Logs read it unchanged. Older plain-text updates still render with
  the small Markdown subset.
- **Every large text field** has the same kind of editor (2026-10-15): Work Log and
  Ticket Markdown fields, Resource and Achievement descriptions get bold, italic, strike,
  inline code, heading, subheading, lists, quote, code block, link, **image upload** and
  **file attach** (paste/drop too; Markdown text pastes as formatting). They still store
  Markdown — links as `[text](url)`, images as `![alt](/api/tracker-files/…)` — and render
  formatted; Favourites shows a plain preview. Single-line fields stay plain.
- A new note is written in a popup opened by **New note** (2026-11-11; was a composer card
  beside the list): title, the editor (saved as its first update), an optional **date**
  (defaults to today; sets the first update's date), tags and ★. Its tag / date panels open
  inside the popup. A **Type** dropdown (2026-11-21) picks **Minutes of meeting** or **Other**.
  A MoM asks for the **Meeting date** (becomes the note's date) and **With** (who), fills an
  empty title as "Meeting with Ashwini on 4 Nov 2026" and is tagged `mom` (the tag work-log
  meetings already use for linked minutes). **The opened note reads as one page**
  (2026-11-21; was two columns — facts + add box left, text squeezed right): a toolbar with a
  summary (type · with · date · tags) and Details ▾ · Edit · Archive · ★ · delete;
  **Details** opens Type, With (MoM), Meeting date / Date and Tags; then the text full width at a
  reading measure. **A note is one document** (2026-11-25): **Edit** opens its text in a
  full-width editor (Cancel / Save) and every save keeps the version it replaced — under the
  text, "Edited … · N revisions ▾" lists each earlier version (read-only, newest first).
  *Add to note* was retired; older notes that had text appended show those parts below the
  main text, each with its date and pencil. An empty note opens straight into the editor. Changing Type in the window converts a note
  either way (adds/drops the `mom` tag); the `mom` tag is hidden from the Tags field. MoM rows
  show "With Ashwini · 4 Nov 2026". The Notes card has its own search and a **tag filter row** (All + every
  tag on open notes, most used first; brought back 2026-11-11); a tag chip on a row filters
  to that tag. Notes group into *Pinned* (starred), *This week* (changed in the last 7 days)
  and *Earlier*; each group's rows flow into 2 columns from 1024px and 3 from 1440px.
- **Everything in this tab is minutes (2026-12-11, owner).** There is no *Other* type; longer notes belong in Notes
  (§5.4). New minutes are tagged `mom` and carry their meeting day. Older ones without the tag take the day, and who it was
  with, from the title ("Meeting with Ashwini on 4th Nov 2026"), else the day they were written; changing the date in
  Details tags them. This replaces the type, tag-row and grouping notes above. Ask can still save a plain
  "note" here.
- Minutes written from a work-log meeting: ones written from a work-log meeting card are
  tagged `#mom` (search `#mom` to list them) and linked back from that meeting (§5.1).
- **Titles can be changed** (2026-12-09): in the opened note, work to-do or follow-up, click
  the title or its pencil. Enter or leaving the field saves (so the note's own **Save** takes
  a changed title with it), Esc cancels, an empty title keeps the old one. A personal to-do's
  title is edited with its details, through its own **Edit**.
- Any entry can be **starred as a favourite** (sorts first; open ones show in Favourites).
- Every to-do, sticky and follow-up row has a **delete** button (trash, shown on hover/focus from md, always on phones; note rows don't — a note is deleted from its dialog)
  with a confirmation; the dialog keeps its own Delete too. *Today* lists to-dos before
  the follow-ups that need you.
- Clicking a title (or *Open*) opens the entry in a wide **dialog** at every width — two
  columns from md: on the left status, the **Added** date (editable since 2026-11-14 — e.g. a
  note written up days after the meeting; keeps the time of day, no future dates), due date
  (editable), Done / Close / Archive, star,
  delete and the add-update form (formatting bar; follow-ups pick "I followed up" or
  "<person> replied" + channel); on the right the timeline.
- **Follow-up state is derived, never stored:** if the newest record is *their* reply
  (`FollowUpUpdate.fromThem`) it is *their reply → your turn*, otherwise waiting.
- Updates are **append-only** (`note` + channel + `occurredAt`). There is no action to
  edit or delete a single update. A whole entry can be deleted.
- Empty columns keep their heading and say so ("Nothing else is waiting on anyone.").
  Search narrows both columns and opens the collapsed finished line. "Today" is the browser's local day.
  People previously used are suggested.

> Naming: the models are still `FollowUp` / `FollowUpUpdate` and the files
> `follow-ups.ts`. The UI and route say **Tracker**.

### 5.4 Notes

- OneNote-shaped notebooks: **Note → Sections → Pages**. Pages are TipTap rich-text
  documents (headings, lists, tables, highlights, alignment, syntax-highlighted code
  blocks).
- Each note has a title, description, an icon (searchable react-icons: Simple Icons,
  Lucide, Font Awesome 6) and an accent colour derived from the icon (brand colour
  when known).
- Deleting moves a note to trash (`deletedAt`);
  notes can be restored.
- **List (`/notes`, 2026-12-10):** title, one search over notebooks, sections and pages, and
  *New notebook*. **Continue reading** opens the page last read on this device. On the left,
  every notebook with its coloured icon, page count, last edit and star, as *Recent*, *A to Z*
  or *Starred*. On the right, the picked notebook under a cover in its language's colour
  (*Edit*, *Open notebook*), with its sections as columns and their pages as links that open
  that page. Six sections show, the rest under *Show N more sections*. While searching, rows
  say how many pages match, matching pages are marked and every section shows. Phones show
  the list, then the picked notebook with *All notebooks* to go back.
- **Reading a note (`/notes/[id]`, 2026-12-10):** a bar in the notebook's language colour holds
  back, icon, title, description, star, full screen, trash and *Edit* (which opens the editor on
  the page being read). Sections are **tabs**; the open section's pages follow one another on one
  white sheet, ending in *Next section*. Beside it, *Search this notebook* (every section) and the
  section's pages, which mark the page on screen and jump to the one clicked; on phones that
  list sits above the notes. `#page-…` and `#section-…` links open the right section.
  Headings inside a page show as bands (level 1 graphite, 2 soft blue, 3 ice grey). Pages mount
  as they come near the screen, so long notebooks stay quick.
  **Full screen (2026-11-28)** hides the app's sidebar, top bar and tab bar (since 2026-12-17 the
  notebook's own pages list stays), and asks the browser for full screen where it can; the same button or Esc leaves it.
- **Editing a note (2026-12-10):** the same bar, where the icon, title and description are edited
  in place, with the save state, *Cancel* (asks first when something would be lost) and *Save*
  (also ⌘S / Ctrl+S). Sections are tabs with **+ Section**; **one page is open at a time** on the
  white sheet. Its tools stick to the top in one row: text style, bold to highlight, lists,
  quote, link, code block, table, divider, Claude artifact, undo and redo; *More tools* has
  alignment, inline code and *Clear formatting* (plus *Remove badge* / *Remove box* when the caret is in one);
  row and column tools appear inside a table. **Pasting a ChatGPT or Claude answer (2026-12-21)** keeps its
  look: coloured method pills (POST, GET, PUT, PATCH, DELETE…) stay pills, a row led by one keeps its path and
  description lined up beside it, cards and callouts stay framed (tinted ones keep a tone), and flow boxes keep
  their arrows, top to bottom or left to right. ChatGPT's own copy carries no colours, so its step diagrams
  ("How it works") are recognised by shape and drawn as a column of tinted boxes joined by ↓, and other
  box diagrams (a "Without / With" comparison) as boxes inside boxes, side by side where there's room. Colours follow
  the theme, so they read in light and dark.
  Icons inside the answer are not kept, and Claude's interactive visuals (drawn in a frame) can't be copied.
  **Page options** moves the page to another section, duplicates or deletes it; moving and
  deleting offer **Undo**. Beside the sheet: the section's name, its options (move left or right,
  duplicate, delete, which asks first), its pages (drag, or the arrows on the open one) and
  *Add page*. Once the bar has scrolled away a *Save* button joins that panel; phones keep Save
  and Cancel in a bar at the bottom. Nothing is stored until Save; if something is missing a name,
  Save opens it and says what to fix. A new notebook uses the same page.
- **Public link (2026-12-11):** **Share** in a notebook's bar opens a popup. A notebook is private until
  *Make public*, which gives a link (`/share/…`) with *Copy link* and *Open*. Anyone with the link reads the
  whole notebook, artifacts included, without an account: same tabs, search and full screen, but no
  starring, editing, trash or *My notes*, and nothing about the owner. Later edits show there. *Make private*
  (asks first) or moving the notebook to trash kills the link; sharing again makes a new one. Search engines are
  told not to list it. The button reads *Public* while it is on, and the notebook's row says so.
- **Artifacts (2026-12-09):** a page can hold interactive HTML pages made in Claude.
  **Add Claude artifact** in the page's toolbar takes the file from Claude's *Export → HTML*
  (≤4 MB, dropped or chosen); the title is filled in from the file and can be changed.
  WorkNest keeps the whole file, so deleting the artifact in Claude changes nothing here.
  There is no link back to Claude.
  - **While editing** it is one block (drag, *Replace file*, remove). A page can hold
    several, with ordinary text around them.
  - **While reading** it is a card: still preview, title, size, **Open** and **Full screen**.
  - **Open** runs it beside **My notes**, the page's own text, which saves as you type.
    *My notes* hides or shows that panel; on phones it switches between the two and the
    artifact keeps its state. *Notebook*, or the browser's Back, returns to the same spot.
    **Full screen** starts with the artifact alone.
  - Buttons, quizzes, animations and topic links work. Not kept: anything the artifact
    itself remembers between visits. Not possible: features that need claude.ai (asking
    Claude, shared data); the popup warns when a file uses them. Anything it loads from
    the internet needs a connection.
  - Changing the artifact in Claude doesn't change it here; export again and *Replace file*,
    or ask Claude Code to save it again (§5.7, Claude).

### 5.5 Resources

- A personal library whose **types come from the user's list** (Profile; built-in:
  Website, App, Link, Documentation, Command, Snippet, Reference, Tool, Learning,
  Drupal, Other). Each type has an **icon**: the one picked in Profile, else one guessed from
  the name ("Github" → GitHub logo, "Commands" → terminal, "Vibe Coding" → sparkles…),
  else a bookmark. Icons render bare (no tile) in the dropdown and on cards. Each
  resource has a title, optional URL, **one Description** box, and tags; *Command* /
  *Snippet* also have the code itself (monospace, with Copy) plus a short description.
  (2026-10-02: the separate "Notes or details" box was removed; old text in it is
  folded into Description when the resource is next edited.)
- Grouped by type and searchable — every word must match title, description, content,
  URL, type or a **tag** (`#` ignored, spaces = dashes, so "vibe coding" finds
  `vibe-coding`) — and each resource can be **favourited**, **edited**
  (pencil on every card/row → the same form, prefilled) or deleted.
- Layout (2026-12-10, replaced the type rows + preview): **Resources** with its counts, a search
  box (⌘K; text and `#tag`) and **Add resource**, then one paper **folder per type** in its own
  colour. Up to four of its newest resources stick out as papers; a link opens its site in one
  click, a command opens the folder. The front shows the type, its icon and *N new on 9 Dec*
  (everything from the newest email's day, marked **New** for a week) or *Last saved*. The type
  Gmail fills comes first; the rest follow the Profile order.
- **Search** covers every folder and lists the matching resources, newest first, each with its
  folder's name in colour. **Pasting a link** into the same box opens Add with it filled in.
- **Add starts from what you paste (2026-11-20):** the first field is *Paste a link or a
  command*. A link fills the **title** (a drupal.org project → its module name; otherwise
  the site + last path part, no fetching) and a **type** guessed from the user's own list
  (drupal.org → Drupal, docs sites → Documentation, courses → Learning, known tools → Tool,
  else Link / Website); anything else is a Command (Snippet when it looks like code) and
  asks what it does. Both guesses stop once the user changes them. A link already in the
  library is refused (*That link is already in your library as …*; trailing "/" ignored;
  web Add only — Gmail import has its own skip, the mobile API doesn't check). Edit keeps
  the full form (type, title, URL, command/code, description, tags).
- **Merge look-alike types (2026-11-20):** when two or more of Website / Link / Reference
  hold items, a note under the folders offers **Merge into Links** — it retypes those
  resources and drops the merged types from the Profile list, with **Undo** in a 15-second
  toast. **Keep separate** hides the note in that browser.
- **Open folder** `/resources/<type>` (the type's key, e.g. `/resources/drupal`): every folder
  stays as a coloured tab, plus **Starred** (`/resources/starred`) and *All folders*. A folder
  with Gmail imports is grouped **by day** (email date for imports, added date for manual ones):
  the newest four days, then **Show N older**. Its header has the Gmail label, when it was last
  checked, **Undo last email** and Settings. Other folders show one sheet per resource: title,
  site, description, date, tags. Everything has **Open** (or **Copy** for commands / snippets,
  shown as light code blocks), star, edit and delete.
- **Gmail import → Drupal (2026-11-17):** with Gmail connected (§5.7), WorkNest checks
  the full chosen label (default *Drupal Daily*). Drupal Module Watch and the
  older digest both import the module name, project link, description and email date as resources of the chosen
  type (default *Drupal*), tagged `drupal`; *Module of the Day* is starred. Modules whose
  URL is already in the library are skipped. Checks run in the background with the Mac check (§5.15, 2026-12-11) and after a Resources
  page loads, at most every six hours, plus **Check now** in Profile. The next check fills in dates for
  existing imports whose source is still in the label. **Undo last email** (2026-11-21:
  asks first) removes everything the latest email added; that email is never imported
  again — the confirmation says so. Resources added by hand are never touched.
  Types that read the same on screen (built-in *Website* shows as "Websites", like a
  custom *Websites*) are one type, and Profile refuses adding such a duplicate.
- In the add/edit form, **Resource type** is a searchable dropdown (type "doc" →
  Documentation) and **Tags** is a search-as-you-type chip field that suggests tags
  already used (most used first). Enter or a comma adds a new tag; tags are stored
  lowercase without "#", spaces become dashes.

### 5.6 Favourites

Aggregates favourite **notes**, favourite **resources**, and **Important** (starred,
open) **tracker** entries. Redesigned 2026-12-11 to match the Tracker: text tabs
*All · Important · Notes · Resources* with counts (`?show=important|notes|resources`),
then white panels. *All* shows **Important** beside **Notes** and **Resources** (stacked
below 1024px); one tab shows just that group, in two columns. Each row has a title, what it
is (kind · person · due date, orange when a to-do is late / sections · updated / site), and
for notebooks and resources a small cover or initials. A Tracker title opens that entry, a
notebook its page, a link its site ↗; commands and snippets show their code. The **star on
a row removes it from the page**, with Undo. Each panel links to where its stars are given;
with nothing starred at all, one panel explains what can be starred and where.

### 5.7 Profile

- **Layout (2026-12-11):** you and the sprint on one graphite band; five connection tiles, each
  opening its settings in a popup; then **Your lists**, one at a time beside a picker with counts
  (`?section=people`, `projects`, `meetings`, `channels`, `resource-types`, `note-tags`,
  `resource-tags` opens that list). Removing a person, project or list option offers **Undo**;
  tags ask first instead, because deleting one changes every item. A stopped Gmail shows
  **Connect again** in its popup.
- **Account:** display name (email is read-only) and password.
- **AI** (its own section since 2026-11-21; was inside Account): the OpenRouter and Groq
  keys and models. Every AI error message points here (`/profile?section=ai`).
- **Change password:** current password + new password + confirmation. A successful
  change revokes every existing session for that account and returns the browser to
  sign-in; passwords are never revealed.
- **Sprint calendar:** start date and length (1, 2, 3 or 4 weeks) with a live preview
  of the current sprint. Default: 14-day sprints anchored on 2 Sep 2026.
- **Tickets on/off:** whether ticket tracking exists for this user (see §5.2).
- **Gmail import** (its own section, 2026-11-17): **Connect Gmail** (Google consent,
  read-only `gmail.readonly`; the refresh token is stored encrypted), then the label to
  read and the resource type its modules go to, **Check now**, **Disconnect** (also
  revokes the grant). Shows the connected address, last check and last error. **Check now**
  also reports the number of emails under the label and modules added. Off with a
  note when the server has no `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- **Claude** (its own section, 2026-12-09): **Connect Claude Code** makes a private token and
  shows the one command to run in the terminal; it is shown once. Then *"Save this artifact to
  WorkNest, in AI Agents, section Lectures"* adds a page holding the artifact, and Claude
  gives back its link. Claude sees the names of notebooks and sections, can read a notebook's
  pages as Markdown (2026-12-17), can add notes and add or update artifacts, and can make a
  **Study timeline** subject whose chapters link to note pages, e.g. from a notebook's sections
  (2026-12-21, §5.18). It can't
  delete or edit anything already written in WorkNest. It asks when the
  notebook or section isn't found or the page already exists; updating keeps the page's
  notes. The card shows when it was last used, **New token** and **Disconnect**; changing the
  password also ends it. Claude Code only: the Claude website and phone app need a sign-in
  (OAuth), which isn't built.
- **GitHub** (2026-12-11): the owner makes a **fine-grained, read-only token** on GitHub (a link
  opens GitHub's form with the name, one year and the Metadata: read permission filled in; they
  choose *All repositories*) and pastes it. It is checked with GitHub, stored encrypted and never
  shown again. GitHub ties such a token to one owner, so an organisation needs its own, with its
  name typed beside it. Each has its counts, last check, problem and **Disconnect**; a new token
  for the same owner replaces the old one. Classic tokens (`ghp_`) are refused: they can write.
- **AI summaries** (a card under Account): the user's own **OpenRouter API key** (checked with OpenRouter on
  save, stored encrypted, never shown again — only its last 4 characters) and an
  optional model list (empty = free Gemma, then any free model). Saves on its own, not via the bar.
  The user's key takes priority over the server's `OPENROUTER_API_KEY`. Below it, a
  **Groq (backup)** part (2026-10-27): the user's own Groq key (checked with Groq, stored
  encrypted, last 4 shown, Remove), else the server's `GROQ_API_KEY`; Groq answers
  whenever OpenRouter fails, or everything when there's no OpenRouter key. With none,
  AI is off and no summaries or reports are generated (§5.1, §5.9). Shows a privacy note about what is sent.
- Layout (**Board**, 2026-12-10, Graphite and ice): everything on one page, no menu. First the
  name (typed in place) with Change password, beside the current sprint day by day with its
  length and start date. Then five **connection** cards (Gmail, OpenRouter, Groq, Claude Code, GitHub)
  that say how each one is; peach means it needs the owner. Their buttons, and Change password,
  open the settings in a popup (2026-12-11). Only × or Esc closes it, because a token shows once. Then every list in its own colour, and the Tickets switch.
  `?section=` opens a part (`ai`, `groq`, `gmail`, `claude`, `github`, `password`) or scrolls to a list.
  Name, sprint and Tickets save together from a bar that appears once something changes;
  everything else saves on its own.
- **Dropdown lists** (save immediately; removing an option never rewrites items
  already using it):
  - *Follow-up channels* (Tracker "Where"), *Resource types*, *Default meetings* —
    add, remove, **drag to reorder** (⋮⋮ handle — mouse or touch; ↑/↓ keys on the
    focused handle), and **Reset** to the built-in list. *Resource types* also have an
    **icon picker** per row and on the add row (the notes icon index: Simple Icons,
    Lucide, Font Awesome); Reset keeps picked icons. Rows show no position numbers.
  - *Projects / sites* — ticket project suggestions = names on tickets + names added
    here; removing one stops suggesting it (tickets keep their project).
  - *People* (2026-11-14) — follow-up "Who" suggestions = names on follow-ups + names
    added here; removing one stops suggesting it (follow-ups keep the name).
- **Tags** — separate *Notes* and *Resources* lists: every tag with its usage count;
  **add** (saved as a suggestion before use), **rename** (applies to every item;
  merges if the new name exists), **delete** (removed from every item, with a
  confirmation stating how many) and **Delete all** (every tag of that list, removed
  from every item, after a confirmation).

### 5.8 Achievements

- Own page `/achievements`, reached from the **account menu** (added 2026-10-01;
  briefly lived inside Profile the same day). Certifications, courses, awards. Each has a title, type (Certification, Course, Award, Hackathon,
  Promotion, Other), status (Completed / In progress), optional *assigned by*, start
  and end dates (the card shows the **inclusive** day count), a description and
  **certificate files** (PDF/image, ≤10 MB each, open inline). Add/edit in a popup —
  files picked there upload when you save; saved files can be removed. Delete asks
  for confirmation and removes the files too.
- Layout (**Year**, 2026-12-10, Graphite and ice): each year, newest first, as twelve month
  columns with a bar per achievement, as long as it took (one still going runs to today; one
  that crosses New Year sits in the year it ended). With only one date it fills that month.
  With none, a month and year in the title ("Heroes of the month October 2026") place it;
  otherwise it goes under "No date". The chosen one (the latest at first) opens under its year
  with its picture, or a drawn certificate for a PDF, its facts, the files, Edit and Delete.
  Phones keep the calendar: months as single letters, titles under the bars.

### 5.9 Reports

- `/reports?range=YYYY-MM-DD..YYYY-MM-DD` (2026-12-17; `?sprint=` any day still opens that sprint): a **desk**
  with every report under its own dates as a small page, plus this sprint and earlier sprints with logs, newest
  first. A saved report shows as its own lines in small; one without a report is the same page in its colour,
  saying *Not written*, or *2 logs so far* (2026-12-17, was a grey outline). The header names finished sprints
  that still need one. The chosen sprint's report lies below as a **full page**, with its log
  count, when it was written and its actions beside it. Each report has its own colour on its small
  page and its header, and the desk takes the open one's; the copy for Google Docs keeps the doc's light blue.
- **Write report** (*Write it now* while the sprint is going) builds the user's **"5-15 Report"** in their doc format:
  `{Name} 5-15 Report`, `(dd-MM-yyyy to dd-MM-yyyy)`, **Completed This Week** (groups
  titled `Ticket <key> - <title>` or a topic, with full-sentence bullets) and
  **Problems or Blockers**. Source: the sprint's work logs (ticket updates, Work done)
  and to-dos completed / still overdue at sprint end (archived to-dos don't count as overdue, 2026-11-27). **No meetings section** — meeting
  notes are only context the AI may fold into related work.
- **New report** (2026-12-17) in the header picks a **From** and **To** date (owner's request: "i should be
  able to select 2 dates"; was a list of sprints): From can't be in the future, To is on or after From, at most
  a year apart. It counts the work logs in those dates, then **Write with AI** (needs logs) or **Write it
  myself**, which opens the empty template with those dates in the editor. Dates that already have a report
  offer **Open it** instead. The report gets its own page on the shelf. A hand-written report says "Written by
  you" and is never marked out of date.
- **AI** via OpenRouter (same key as summaries). With no key the page says so and
  there is no Write button; if a request fails or the reply ignores the format,
  the reason is shown and nothing is saved (an existing report stays). No code-built
  report; older ones are hidden. Stored per date range (`SprintReport.sprintStart` + `endDate`); *Write again*
  replaces it; a note appears when a log in those dates changed after generation.
- **Edit** (2026-11-21) opens the saved report's text (its Markdown: `##` section, `###`
  ticket, `-` bullet) beside a live preview; **Save report** stores it (⌘/Ctrl+Enter) and the
  line beside it adds "Edited …". The copy buttons copy the edited text. *Write again* on an edited
  report asks first, since it replaces the edits.
- Beside the report: **Copy for Google Docs** (formatted) and **Copy as
  plain text**. The preview and the formatted copy follow the doc's layout: centred bold title with the
  date line, light-blue section bands, bold group titles, bullets. The clipboard gets
  HTML with the doc's own styles (Arial 20/14/15/14/11pt, band `#e6f0fa`) plus a
  plain-text fallback, so a paste into Google Docs matches the existing reports.

### 5.10 Quick log (added 2026-10-08; two steps since 2026-11-20)

A popup opened from the nav's ⚡ **Quick log** button (phone: the dock's **+**) or **Paste
notes instead** on a Work Logs day page. It opens on **Personal** from every page (2026-12-11; before, it
opened on what fitted the page). Only **Paste notes instead** (that day's work log) and Ask's
**Open in Quick log** open on Work log. Personal saves at once; the other three take two steps:

1. **Paste.** Tabs at the top pick **Personal · Work log · To-dos · Follow-ups** (no separate Choose
   screen). A work log also picks the day with chips: **Today · Yesterday · Older** (the six
   weekdays before yesterday) — weekdays only, never the future; on a weekend Today/Yesterday
   become Friday/Thursday. The box has a short light hint; **Show an example** reveals a full
   example with **Use this example**. ⌘/Ctrl+Enter reads it. For a work log, **Use template**
   (shown while the box is empty) fills in headings for that day's meeting cards (or Default
   meetings), an empty *Tickets:* heading and Work done — the user types under each; headings
   left blank are ignored.
2. **Review** what was read: every row has a tick box and an inline editor, and a
   label — *New*, *Update / Notes added*, or *Check ticket / Optional / Who?* when it
   needs the user. **Nothing is saved until Apply.** Apply then opens the day's log
   (work log) or the Tracker tab (to-dos / follow-ups) with a toast.

**Personal** (2026-12-11) is for dumping a thought from any page, so it has no second step and no
AI. It has a **Title** and a **list**: type a line and press Enter and it becomes a checkbox, with the
next one ready; Shift+Enter is a new line in the same item; Enter on an empty checkbox goes back to
plain text. **Save** is the button (⌘/Ctrl+Enter also works). It saves one personal to-do, no date,
and you stay on the page; the toast's **Open** goes to the Tracker's Personal tab, where items are
ticked. A list needs a title; plain text alone may go without (its first line becomes the title).
There is no practical length limit (2026-12-18; was 1,000 characters).

**Look** (2026-12-11): a pad to write on. Graphite top with index tabs, and one ice page where the
open tab runs into the paper. Each tab asks its own question ("What’s on your mind?"), and you write
straight on the page: no box, only a rule that turns blue. Charcoal main button.

The popup is a normal centred size (`lg`) while pasting and widens (`xl`) for Review; on
phones it's a full-screen sheet with the buttons at the bottom. The cursor starts in the box.

How the text is read — the AI does the fuzzy part, code the exact part:
- AI (OpenRouter, same key/models as summaries) splits the text into meetings,
  tickets, Work done and suggested follow-ups (or to-dos / follow-ups) as JSON.
- Code matches a written ticket key to the user's tickets: exact key, or a bare
  number to keys ending in it (`1233` → `ASU-1233`). Several matches → *Check
  ticket* with a picker. No match → a new ticket with that key. A ticket's status
  only changes when the text names one ("sent to QA"); "same status" keeps it.
- Meeting names match the day's cards / Default meetings ("asu meeting" → *ASU
  Sync-up*); unknown names become new meeting cards. People match names already
  used in the Tracker; channels match the user's channel list.
- Follow-ups found in a work log are **suggestions, unticked** by default.
- **Applying again on the same day appends** to that day's meeting notes, ticket
  update and Work done — never a second update row.
- To-dos are the one exception to "AI only": when AI isn't set up or fails, each
  line becomes a to-do without a date, and the review says why. Work log and
  follow-ups show the AI failure message and save nothing.

### 5.11 Installable web app (added 2026-10-11)

- WorkNest has a web app manifest, branded icons (including Apple touch and Android
  maskable icons) and standalone display metadata. An installed copy starts at the
  Tracker and keeps the normal authenticated routing.
- **Install WorkNest** appears in the account menu on a secure browser when the site
  is not already running as an installed app. Chromium uses its native install
  prompt; iPhone/iPad and browsers without that prompt show short **Add to Home
  Screen** instructions.
- A small service worker provides only the branded offline screen. It never caches
  signed-in pages, API responses or user data, so installed WorkNest remains
  network-first and does not expose a stale private workspace from its own cache.
- **Updates without reinstalling (2026-11-02):** every deploy has an id (Vercel
  deployment id / git commit). The installed app checks `/api/version` when it opens,
  whenever you come back to it, when it's back online and every 5 minutes. A newer
  deploy reloads the app straight away on open/return; while you're mid-use it shows a
  "Refresh" toast and loads the new version on your next page change. The service
  worker is re-checked at the same moments. Off in local development.

### 5.12 Admin dashboard (added 2026-10-11)

- Accounts have a persisted **User / Admin** role. New registrations remain User by
  default; granting Admin is an explicit database-level choice.
- `/admin` is linked from the account menu only for Admin accounts and independently
  guarded on the server. A regular user who types the URL receives the 404 page.
- A direct Admin sign-in lands on `/admin`; regular users still land on `/tracker`.
- The dashboard is an operations console: four system totals, a searchable/selectable
  account directory, and a detail panel with per-user work-log, ticket, Tracker,
  notebook, resource, achievement and report counts, join date and latest activity.
- Admins can reset another account's password (which revokes all of that account's
  sessions), delete all workspace records while keeping its login/settings, or delete
  the account and every cascaded record. Destructive actions require typing the target
  email. The signed-in admin cannot reset or delete its own account here, and the final
  Admin account can never be deleted; self-service password change lives in Profile.

### 5.13 Ask your workspace (added 2026-10-17, agent 2026-10-19)

A chat bubble (**Ask**, ink pill) in the bottom-right of every signed-in page opens a
panel (bottom-right card on md+, a bottom sheet on phones). It's an assistant over your
own workspace: you write naturally — "What's due this week?", "What did I do in the last
week of September?", "What did I tell Ashwini about SPAM?", "Remind me to check the VBO
export on Friday", "Ravi replied, staging access is granted — close it", "What can you
do?" — and get a short reply. Facts come **only** from your own records, with numbered
citation chips and a source list linking to each record (Tracker entries open in their
dialog via `/tracker?open=`, tickets via `/tickets?ticket=`, work logs and notebooks
open their page, resources go to Resources).

- **Looks things up itself.** Starts with your open Tracker (exact counts, due dates
  spelled out; archived entries aren't "open", and search results label them *Archived*, 2026-11-27) and keyword matches, then searches again with other words, reads your
  work logs for any day or period, or lists finished Tracker items — up to 4 lookups
  per message. Work logs are history; their stored AI summaries are not used (they
  can be stale).
- **Changes the Tracker, with your OK.** It can propose: new to-dos (due dates from
  "tomorrow", "Friday"…), follow-ups (person + what you said) and notes; mark done or
  reopen; move or clear a due date; add an update, or log the other person's reply on a
  follow-up. Each shows as a card (current due date shown, so duplicates are told apart)
  with a confirm button and **Skip**; nothing changes until you confirm, through the
  normal Tracker actions. Up to 5 per message. Ambiguous ("which one?") → it asks.
- **Notebooks, with your OK** (2026-10-27). Ask can create a notebook (title, a
  description it writes if you want one, an icon it picks — "Drupal" gets the Drupal
  logo), rename one, or change its description or icon. Paste a document (with or
  without your own words around it) and it saves it into a **new notebook** or
  **replaces the pages of an existing one**: each `##` heading becomes a page, all in
  one section, `###` subtopics stay inside their page, text before the first `##` is an
  "Overview" page. **The AI decides and asks when it's unclear:** no title → "what should
  I call it?"; a name you already use → "update that one or make a new one?"; a pasted
  document with no instructions → "new notebook, or into your X notebook?". The
  document's text goes into the pages exactly as written (converted by code, never
  retyped by the model), and the document stays attached for the rest of the chat so a
  later "a new one, call it X" still saves it. Every notebook change shows a card —
  what it creates, or **before → after** for title/description/icon, and pages
  changed/new/removed for a document — with **Save changes** and **Revert**; nothing is
  saved until Save. A long pasted message shows its first lines with **Show all**.
  A page it rewrites keeps the artifacts that were on it (2026-12-09).
- **Work logs through Quick log.** Notes for a day ("create a work log for 20 Nov: …")
  come back as a **Work log** card with the day and the notes; **Open in Quick log**
  opens Quick log on that day with the notes filled in, where they're read, reviewed and
  applied as usual. Ask never saves a log itself, and can't change a saved one.
- **Can't yet:** delete anything; create or edit tickets or resources.
- **Your data only.** Every lookup is scoped to the signed-in user; the AI never sees
  record ids (numbers map to ids on the server).
- Follow-ups use the last 6 turns, including what it proposed and whether you
  confirmed. The chat is kept in the browser tab (sessionStorage, per user) so it
  survives a reload; New chat clears it.
- **Chat niceties** (2026-10-27): a copy button under each message and answer (copies
  plain text, citation numbers dropped); a failed message gets **Try again**; after 8 s
  the wait line says the AI is busy; the message box grows with what you type; inline
  `code` in answers is shown as code.
- Uses the same OpenRouter key as AI summaries (Groq as the backup). On the default model list, Ask uses
  free models that handle tool calls well — with a Groq key it skips OpenRouter's
  "any free model" fallback (small models that misread requests) and goes to Groq
  instead; a custom model in Profile is used as-is
  (without tool support it can only answer and add items). Replies take ~5–60 s on
  free models.
- Keyword search (not embeddings): it tries other words itself, but a record that
  shares no words with any of them won't be found.

### 5.14 Kaizen phone link (added 2026-10-22)

The owner's own mobile app, **Kaizen** (Expo, a separate repo), has a **Tracker** tab and a
Home card fed by WorkNest — the same pattern Kaizen already uses for SpendWise.

- **Connect once:** Kaizen asks for the WorkNest email and password, posts them to
  `/api/mobile/connect` and keeps only the returned token (Keychain/Keystore). The
  password is not stored. *Disconnect* in Kaizen forgets the token.
- **Tracker and Resources only:** the token reaches `/api/mobile/tracker` and
  `/api/mobile/resources` and nothing else — no Work Logs, Tickets, Notes notebooks, AI
  or account settings. It sets no cookie.
- **What the phone can do:** list open to-dos (Work with Today / upcoming / no date,
  Personal as sticky notes), follow-ups and notes, plus anything finished in the last
  48 h; add a work to-do (Today / Tomorrow / No date), a personal sticky note, a
  follow-up (person + what you told them) or a note title; tick / reopen; rewrite a
  sticky note's text. Since 2026-10-23 the phone's add forms match the Tracker's: a
  follow-up takes who (saved names), where (the channel list) and a reminder date, a
  note takes its body, date and tags, and anything can be starred. Each entry opens
  with its whole history, and the phone can add to it ("I followed up" / "they
  replied", or a note), star it or move its due date. Same validation and rules as the
  Tracker page; the history stays append-only.
- **Resources (added 2026-10-23):** list the library (newest first) with the user's
  resource types, and save a resource. Kaizen uses it for reels shared from Instagram:
  it reads the post's caption and the user's screenshots into a title, type, Markdown
  description (each tool, what it does, its link) and tags, then saves here with the
  same validation as the Resources page. Screenshots never reach WorkNest.
- **Revoking:** an administrator password reset or account deletion (both bump
  `authVersion`) stops the phone at its next request, like web sessions. Rotating
  `AUTH_SECRET` cuts off every phone.

### 5.15 Contributions (added 2026-12-10)

Open-source fixes (drupal.org modules) and how far each has got, including ones that are only
fixed on the owner's Mac. The table fills itself in (owner's request, 2026-12-10: "i dont want to
type anything"): the Mac reports local work, drupal.org the rest.

- **Six steps, each with its own icon** (on the details page in its own colour when done, grey when not): Fixed locally → Committed and pushed → Merge request opened → Comment
  posted → Got a reply → Merged. The **next step** is the first one not ticked. **Closed without
  merging** also counts as done.
- **Whose turn it is** (2026-12-10) follows the owner's flow. First match wins:
  - Merged, closed, or the issue itself is closed → done.
  - New changes on the Mac → Your turn, *Push your new changes*.
  - The issue says *needs work* → Your turn, *Changes asked for*.
  - The issue is *reviewed and tested* → Waiting for others, *Ready to merge*.
  - Somebody commented after the user's last comment or push → **Someone replied**, *ressa replied*.
    It goes back to waiting (*Waiting for an answer*) once the user comments or pushes.
  - Otherwise the next step: *Post your comment* is the user's, *Waiting for a reply* the others'.
- **The list is tracks** (2026-12-10, replaced the table): one bar per fix, filled as far as its last
  ticked step under six step headings with their counts. Bars are grouped and coloured by status:
  Someone replied and Your turn (orange), Waiting for others (ice blue), Merged (green), Closed
  (grey); empty groups don't show. Inside each group the newest date comes first (2026-12-17): the
  date the bar shows, or the merge / close date. Search covers module, title, issue, merge request and branch.
  A bar opens the fix **beside the list**: links, the newest reply with a link to answer it, the six steps, commit message, branch, a link to
  its notes and drafts, and Edit. Nothing changes from the bars or the panel (owner's request,
  2026-12-10: a click on a tick changed a row by accident). **Add contribution** takes a module,
  what was fixed, an optional issue link or number and merge request number, and what's done so
  far. An issue can be in the list once (the same number in another project is another issue). Typing a merge request number turns that step on.
- **Edit** (in the panel and on the details page) opens one popup with every field
  and the steps. Nothing is kept until Save. Folder and branch are left to the Mac check when it
  reports that issue.
- **Details page:** problem and fix, a draft of the issue comment and the commit message (each
  with Copy), notes, the steps, links, folder and branch. To read; Remove is here too.
- **Issues the owner opened** (2026-12-23) are contributions too, with or without a fix. The drupal.org check
  adds every issue they opened on git.drupalcode.org, in any project, open or closed. One without a fix is a
  plain bar marked *Your issue #2*, with three steps of its own: Issue opened → Got a reply → Closed. It waits
  for others until somebody replies, says *Changes asked for* when it's marked needs work, and moves to Closed
  with the issue. Once the owner works on a fix for it, the same row becomes a fix with the six steps. Its
  details page shows the issue's text. A removed one stays removed. Issues still on the old drupal.org tracker
  aren't read. It reads the newest 100.
- **Write-ups from `docs/issues.md`** (2026-12-22): the owner logs every fix in one file on the Mac. The
  Mac check sends each `## ` entry that has an `**Issue:**` line with a drupal.org link, and a fix's details page shows
  only its own entry, in the file's order: the labelled lines as boxes with links on the cover (commits link to the
  issue fork), then a panel per `### ` heading with Copy, which leaves out the `>` marks. It takes the place of
  problem, comment and commit message there; notes still show. The file is the original: Edit doesn't
  offer those texts, a change arrives with the next check, and an entry taken out of the file goes
  from the page too. An issue the list doesn't have is added, with Fixed locally on, and Pushed when the entry
  links its fork branch. Removed fixes stay removed. Fixes with no entry look as before.
- **Connect your Mac:** the user names the folder holding their Drupal project and gets one
  command for Terminal. It installs a small script that checks straight away and every 15
  minutes. The line under the list says when it last checked.
- **What the check looks at:** git checkouts whose remote is on drupal.org, and in them the
  branches with an issue number in the name. Any other repository is ignored and never sent. It
  sends the project, issue number, branch, folder, the user's commit message, counts and the `docs/issues.md` entries, never
  code, and it changes nothing on the Mac.
- **What the check does:** adds a missing issue once there's work on it, ticks *Fixed locally*
  (changed files, or a commit by the user) and *Pushed* (none of their commits are left on the
  Mac only), and shows "2 files not committed, 1 commit not pushed". New work after a push turns
  the next step into "Push your new changes". It never unticks, never ticks a step the user
  unticked, never brings back a removed row, and never replaces text the user wrote.
- **The drupal.org check** fills in what the Mac can't see. It reads the user's public merge
  requests and comments, with no login, and never posts. It adds merge requests the table doesn't
  have, turns on Merge request, Comment and Merged (and the two steps before them), and marks one
  closed without merging, or open again. Same limits as the Mac check: a step never goes back, and
  steps the user turned off, removed rows and the user's text stay. Comments drupal.org writes
  itself and label changes don't count. It reads the newest 100 merge requests and comments.
- **Replies** (2026-12-10): for each open fix, and ones done in the last 30 days, it reads the
  comments on the issue and the merge request, and the issue's status. The newest one by somebody
  else since the user joined in is kept: who, when, and its text. Bots, automatic messages and
  comments with no text don't count. WorkNest never answers for the user.
- **Dates** (2026-12-11): every done step shows its day on the details page and in the panel, and a bar
  ends with the day of the newest thing that happened. drupal.org's day wins over the day a tick was
  made: the first commit, the merge request's opening, the first comment, the merge.
- **Texts fill themselves in** (2026-12-11), only while empty: *Problem and fix* from the issue's
  Problem part and the merge request's description (its title when there is none), *Issue comment*
  from the user's first comment on the issue. Fixes done over a month ago are read too until they
  have a problem text.
- **When it runs:** after each Mac check, when the page is opened and the last one is over 10
  minutes old, and with **Refresh** at the top of the page, which says how many contributions changed. Refresh also
  turns steps the user unticked back on when drupal.org shows they're done (2026-12-10); the
  automatic checks leave those off. The username is worked out from the branches the Mac
  reported; **Add username** / **Change account** sets it.
- **By hand only:** work with no merge request that the Mac can't see either, such as modules
  without git or work on a main branch. Edit can still change anything.
- **Ending it:** Disconnect, a new command, or a password change stops the token. `node
  ~/.worknest/mac-check.mjs uninstall` removes the script and its timer.

### 5.16 Repositories (added 2026-12-11)

Every GitHub repository the connected tokens can see, public and private (§5.7 connects them).

- **One list with the chosen one open beside it (2026-12-11; was tiles grouped by age, which left
  rows with a single tile).** A row has the name, description, main language and last push. The
  panel has the full description, the last push date, the language, Fork or Archived, **Open on
  GitHub** (new tab) and the clone address with **Copy**. The owner shows once there is more than
  one. Below 64rem the details open under the row that was tapped.
- **Project description (2026-12-17):** the opened repository shows what it is about, in the words of its README. It is read
  when the repository is opened and again after a push. A private repository needs a token that may read files (Contents, read).
  The panel shows its first lines; clicking them opens the whole description in a popup, with a link to the README on GitHub.
  If GitHub doesn't answer, it says so with **Try again** instead of staying on "Reading the README…".
- **All / Public / Private** filter and count; **Sort by** last push, name or language. Search
  matches owner, name, description and language, and the counts follow it.
- Dates are GitHub's **last push** (`pushed_at`), not its "updated" date, which doesn't follow pushes.
  Where a push date is missing, the updated date is used and the panel says **Last change**.
- The list is saved, so the page opens at once. It is read again with **Refresh**, and when the page
  opens and the last check is over 10 minutes old.
- States: not connected (links to Profile), loading, no repositories, nothing found. An expired or
  unreadable token, a rate limit or no answer shows an orange line over the last saved list.
- Limits: private repositories on somebody else's personal account don't appear (GitHub's read-only
  tokens can't reach them), and GitHub's search stops at 1,000 per owner; the page says so then.

### 5.17 Whiteboard (added 2026-12-18)

Boards for drawing how things fit together: an architecture, a flow, a retro, tables. The canvas is
[Excalidraw](https://github.com/excalidraw/excalidraw) (MIT), chosen by the owner over a canvas built
in-house: many tools from day one, in its own hand-drawn look.

- **Your boards** (`/whiteboard`): cards newest first, each with a picture of the board, its name, its
  ticket and when it was last edited. Each card can be renamed or linked to a ticket, copied
  ("… (copy)") or deleted (with a confirmation). Empty state: **Start a board**.
- **Start a board:** a name, a starting layout — Blank, Architecture, Flowchart, Sprint retro, User
  journey, Database tables — and, when Tickets is on, an optional ticket. The board opens straight away.
- **A board** (`/whiteboard/[id]`): the name, its ticket and **Details** over a canvas that fills the
  screen. Excalidraw's tools: select, box, diamond, ellipse, arrow, line, pen, text, picture, eraser,
  library, undo/redo, zoom, grid. Its menu keeps: export as image, save as an `.excalidraw` file, find
  on the board, help, clear, background colour. The board follows WorkNest's light or dark mode.
- **Saving:** automatic, about a second after a change (the "Saved ✓" line); leaving the page sends
  the last change; closing the tab mid-save asks first. A board opens fitted to the screen it is opened
  on (zoomed out when needed, never in), so scroll and zoom aren't saved.
- Limits: a board with its pictures must stay under **4 MB** (the save says so if not). Chinese,
  Japanese and Korean handwriting fonts load from Excalidraw's CDN; every other font is WorkNest's own.
  No live collaboration and no Excalidraw AI tools (single-user product, and they would send the
  board elsewhere).

### 5.18 Study timeline (added 2026-12-18)

What to study, in order, up to an exam or deadline. Chosen by the owner from three mockups (a journey feed,
a month roadmap, subject paths): **subject paths**, with no hours, durations or study streaks — the owner
didn't want time tracking.

- **Subjects** (`/study`): a card per subject in its colour — name, "N of M chapters finished", its
  checkpoint ("Final exam · Tue 22 Dec"), a strip with one segment per chapter (finished in the subject's
  colour, the one in progress in blue) ending in a diamond for the checkpoint, **Now** / **Next**, and how
  many note pages and resources its chapters link to. The whole card opens the subject. Empty state:
  **Add a subject**.
- **Add a subject:** name, one of six colours, an optional checkpoint (what it is, which day) and,
  optionally, the chapters one per line. The new subject opens straight away.
- **A subject** (`/study/[subjectId]`): a band with the progress bar, the checkpoint and "N chapters to go",
  **Details** (rename, colour, checkpoint) and delete (confirmed; chapters go with it, linked pages and
  resources stay). Below, the chapters as a numbered path down to the checkpoint. A chapter is
  **Finished** once marked, the first unfinished one is **In progress**, the rest **Not started**.
- **A chapter**, picked on the path (the one in progress to start with), opens beside it (under it on
  phones, scrolled into view): its linked **Note pages** (open at that page) and **Resources** (their link,
  in a new tab, or the library), **Link a page** / **Link a resource** (search your own; ones already
  linked are left out), remove a link, **Mark as finished** / **Mark not finished**, rename, move up or
  down, delete. **Add chapters** under the path takes several, one per line, at the end.
- Links to a trashed notebook's pages are hidden; deleting the page or resource removes the link.
- Claude Code can make a subject over MCP (`create_study_subject`, 2026-12-21): chapters in order, each
  linked to a notebook section's pages or named pages; every chapter starts not finished.
- Not in Ask, the Dashboard, Favourites or the Kaizen API yet.

## 6. Non-functional requirements

- **User isolation:** every regular query is scoped by `userId` taken from the
  session, never from the client. Cross-account admin reads/mutations require a persisted
  Admin role checked by `requireAdmin()`; destructive mutations also verify the target email.
- **Security:** bcrypt (cost 12) passwords; constant-time login (dummy-hash compare)
  to prevent email enumeration; Zod validation on every mutation server-side; secrets
  only in env; uploaded files served with `nosniff` and only safe types inline. Sign-in only
  returns to a same-site path (2026-12-17: also refusing tabs and line breaks, which browsers drop);
  saved links must be http(s); every page is sent with `X-Frame-Options: SAMEORIGIN`, `nosniff` and a
  `strict-origin-when-cross-origin` referrer policy. No sign-in rate limit yet.
- **Responsive:** 360 / 768 / 1024 / 1440. No horizontal page scroll.
- **Accessibility:** visible labels, keyboard operable, focus-visible rings, 3:1
  control boundaries, 4.5:1 text, `prefers-reduced-motion` respected.
- **Theme:** light by default for public pages; the signed-in workspace has a light/dark toggle in the account menu (2026-12-12, see `Memory.md`).
- **Hosting:** self-host locally (Docker Postgres) or Vercel + Neon.

## 7. Out of scope (don't build, don't promise)

AI beyond the per-log summary, sprint report, Quick log reading and Ask (§5.13; it only changes the Tracker, and only on your click); Jira / GitHub / Slack / Calendar integrations; PDF/Markdown export;
emailed reports; team workspaces; sharing; global search (not built yet);
dark mode (removed).

## 8. Open questions / next candidates

- Global search across logs, tickets, notes, resources.
