# PRD — WorkNest

> **What we're building.** Keep this file true to the code. When a feature ships,
> changes scope, or is retired, update the matching section here (see
> `AGENTS.md → Keeping the docs current`).
>
> Last synced with the codebase: **2026-12-09**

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
| Homepage | `/` | Live (public) | "Next Level" page: serif hero "Keep it all in one place." with four 3D characters on brush strokes; then **Workspace** (`#workspace`, auto-playing tour of Work logs / Tracker / Notes / Resources), **AI summaries** (`#ai-summaries`, notes → summary → 5-15 report, with a 3D character) and **Get started** (`#get-started`, three steps + closing CTA + footer). Desktop scrolls one full-screen section at a time. Login/register use the same style with a 3D character panel. |
| Banner review | `/banner` | **Retired 2026-10-03** | The old "Quiet Studio" homepage review route was removed with its code; the URL now goes to sign-in (signed out) or the 404 page (signed in). |
| Auth | `/login`, `/register` | Live (public) | Email + password; Ocean look (2026-11-01): sign-in centred over waves, register in two steps (name + email, then passwords) on one form. Direct admin sign-ins land on `/admin`; regular users land on `/tracker`. |
| Work Logs | `/work-logs`, `/work-logs/[id]`, `/work-logs/[id]/edit` | Live | The core workflow — see §5.1. |
| Tickets | `/tickets` | Live · hidden when *Tickets* is off in Profile | Master-detail ticket manager — see §5.2. |
| Tracker | `/tracker` | Live — **post-login landing page** | To-do · Follow-ups · Personal · Notes · Archived tabs (`?view=`), a plain header (2026-11-17: date · sprint day, greeting, three summary pills — overdue · follow-ups need you · people waiting on your reply — and underline tabs whose counts are only what needs you; search in the desktop top bar), Work to-dos as one white list card in two groups (**Needs you**: late, due today, then follow-ups that need you — first 6 + "Show N more", the just-added to-do always shown and highlighted, and a line when personal to-dos are due or late · **Coming up** by day, No date last) beside a **People** card (Waiting on you with Reply · You're waiting on with Nudge; both open the thread), Follow-ups laid out like Notes — a **New update** composer card (type dropdown — General / Waiting on / I told / They told me — title, optional rich first message, who/where, reminder or "said on" date, star) beside the follow-up list (Your turn · Nudge due · Waiting), rows open the entry dialog (2026-11-01); **Personal** is its own tab (2026-11-17; was an All / Work / Personal switch on To-do) showing sticky notes whose dialog has an Edit action and puts the content and timeline in one column — see §5.3. |
| Notes | `/notes`, `/notes/new`, `/notes/[id]`, `/notes/[id]/edit` | Live | Notebooks: note → sections → pages, with Claude artifacts kept inside pages — see §5.4. |
| Resources | `/resources`, `/resources/<type>` | Live | Typed personal library, one page per type. Gmail imports use their source email dates — see §5.5. |
| Favourites | `/favourites` | Live | Everything starred in one place — see §5.6. |
| Ask | top bar button (≥1024) / tab bar item (phones); full-height side drawer on desktop | Live | Chat that answers questions about your own records, with numbered links to the sources, looks things up across your logs and Tracker, and proposes Tracker changes (add, done, reopen, reschedule, update) you confirm with one click — see §5.13. |
| Quick log | full-screen dialog (sidebar button, phone tab bar +, Work Logs header) | Live | Paste rough text → AI draft → review → apply, for a work log, to-dos or follow-ups — see §5.10. |
| Profile | `/profile` (account menu) | Live | Name, sprint calendar, tickets on/off, AI summary key, Gmail import for Drupal Module Watch, Claude connection — see §5.7. |
| Achievements | `/achievements` (account menu) | Live | Certifications/courses/awards timeline with certificates — see §5.8. |
| Reports | `/reports` (account menu) | Live | "5-15 Report" per sprint, ready to paste into a doc — see §5.9. |
| Kaizen phone link | `/api/mobile/*` (no page) | Live | The owner's Kaizen mobile app signs in once and shows the Tracker (Work / Personal to-dos, follow-ups, notes), can add entries, tick them and edit sticky notes, and lists and adds Resources. Nothing else in WorkNest is reachable — see §5.14. |
| Installable app | manifest + account menu | Live | Install WorkNest on a phone or desktop and launch it in its own app window — see §5.11. |
| Admin dashboard | `/admin` (Admin account menu only) | Live · Admin only | Searchable account operations: statistics, password reset, record erasure and account deletion — see §5.12. |
| Dashboard | `/dashboard` | **Retired 2026-09-25** | Redirects to `/tracker`. |
| Tasks, Links, Settings | `/tasks`, `/links`, `/settings` | Coming soon | Shared `ComingSoonPage`. `Task`/`Link` tables and actions exist but have no UI. |

Primary nav (Ocean shell, 2026-11-01): on screens ≥1024px a **sticky left sidebar** — brand,
a Quick log button, **Workspace** (Work Logs · Tickets (only if enabled) · Tracker · Notes ·
Resources · Favourites), **You** (Reports · Achievements · Profile & settings · Admin for
admins) and the account card (Install WorkNest when available, Log out) — plus a top bar over
the content (breadcrumb, **Ask**). Below 1024px a slim top header (brand, account menu with
Tickets, Resources, Favourites and every account page) and a **bottom tab bar**: Tracker ·
Logs · raised **+** (Quick log) · Notes · Ask.

## 5. Features in detail

### 5.1 Work Logs — the core workflow

**The one feature that matters most:** *Work Log → find/create ticket → append work
update.*

- **One log per user per calendar day** (`@@unique([userId, date])`). Opening a day
  creates it if missing.
- **Day type:** `Work`, `Holiday` or `Leave`. Holiday/Leave days account for the day
  without meetings or ticket work; their default titles are "Holiday" / "Leave"
  (a work day defaults to "Daily Work Log"). Auto-generated titles are hidden in the UI.
- **Listing (`/work-logs`, deck redesign 2026-10-09):** one sprint at a time — the current one by
  default; **‹ › arrows** step to earlier sprints (no future ones; *Back to current sprint*
  returns), and `?day=` in an earlier sprint opens that sprint. An
  eyebrow (sprint dates · day N of M, or *Past sprint*), a large **Work Logs** title, a **Jump to a day or
  ticket** search (⌘K; matches this sprint's dates, titles and ticket keys/titles, and opens
  the picked day), with the ‹ › arrows beside it. Below: the **sprint strip** (Ocean v2, 2026-11-01;
  was a ribbon of bars, before that a deck of columns) — "N of M days logged" with a progress line,
  workdays left and a legend, then one tile per weekday in rows of five (Week 1 / Week 2): logged
  "N tickets" · day off · no log "+ Add log" (amber dashed) · today · upcoming / sprint ends (not
  clickable). Clicking a tile opens that day's **day card**: date badge, weekday, status and count
  chips, View full log / Edit log (a day with no log offers Start log / Mark holiday / Mark leave
  instead), title (split on `|`), then **Summary** (AI summary if generated), **Tickets worked**
  (key, title, the update's first line, status badge), that day's **Follow-ups** (subject, waiting
  on / replied with the latest note, state chip) and **Notes**, each list with an Open link to its
  Tracker tab; empty sections are hidden. A rail (beside the card from xl, under it below) shows the
  latest **missing day** with "Add <day>'s log" (opens that day), the day's **To-do list** as a tick
  list (overdue / due today / created / done with dates, struck through when finished) and three
  numbers: tickets this sprint, days logged, days to backfill. `?day=` keeps the open day. Phones: the tiles scroll
  sideways in one row with short labels. Future days are inert.
- **Editor (`/work-logs/[id]/edit`, the day page; redesigned 2026-11-18 as numbered steps):**
  the sprint page is unchanged; opening a day shows a top bar (**Back to sprint**, ‹ › to
  neighbouring logs, day type, View log), then **one white card** — the date ("Today" for
  today), an optional title line (the AI fills an empty one), an "x of 3" progress count and
  the save status — holding numbered steps separated by hairlines, then **Finish day**.
  The day's to-dos sit in a small block under the card (the old "On this page" rail is gone).
  Steps (a step's number turns into a tick when done):
  1. **Meetings** — one row per meeting (name, a small notes box whose formatting toolbar
     shows only while typing, **Minutes**, **Skip**). Every new log starts with the user's
     **Default meetings** list (Profile; built-in: *ASU Sync-up*, *Veritech Sync-up*,
     *Client Sync-up*). **Skip** removes that meeting from this day only (asks first if it
     has notes) with **Undo** in the toast; **+ Add meeting** adds one. Done when every
     meeting left has notes. Notes are Markdown (TipTap WYSIWYG, saved as Markdown text).
     **Minutes of meeting (MoM)** (2026-11-11): a row's *Minutes* link opens the minutes
     row, linking full minutes kept in **Tracker → Notes**. *Add full minutes (MoM)*
     opens a dialog: **Write new** (title, suggested "<meeting> — <date>", and the
     Tracker rich editor; saved as a Note tagged `#mom` and linked) or **Link existing**
     (search the Tracker notes, `#mom` first). Links open the note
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
  4. **Files & links** (optional, unnumbered) — drop files, browse, or **paste a screenshot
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
- **Detail (`/work-logs/[id]`, Ocean v2 2026-11-01):** "‹ All work logs" with ‹ › to
  neighbouring logs (each showing its date from md); a **hero card** (date badge, date +
  day type, the log's title — or the date — Copy as text, Edit log, and counts: tickets /
  meetings / to-dos done); then **AI summary**, **Ticket work** — each ticket shows this
  log's update highlighted and its other updates (work-log and direct) as a timeline, two
  shown and the rest behind "Show N more updates" (replaces the separate Ticket history
  card) — then **Meetings** and **Work done** side by side; a sticky right column holds the
  day's **To-dos**, **Attachments & links** and **Activity** (+ who).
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
  user clicks *Regenerate*. **AI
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
- `/tickets` (redesigned 2026-10-11 in the shared page style): the **Tickets** title,
  "N tickets · your own key scheme" (eyebrow), a **New ticket** button
  for standalone creation, and a search pill (⌘K);
  then (Ocean v2 list + detail, 2026-11-02) a **list card**: status filter chips (All ·
  In progress · Blocked · Sent to QA · Ready for production · Released · Done, with
  counts; **All** by default; since 2026-11-21 a status with no tickets is hidden unless it's the one being viewed) over the tickets **grouped by status** (key, title,
  project, log count, last updated; the open one gets a teal rule). Beside it the
  **open ticket** (key, status, project, Edit ticket details; title; log count +
  updated) with **status steps** — six clickable steps showing when each was first
  reached (they replace the Status dropdown and the old journey strip; Save applies
  the pick) and "Open for / Done in N days" — then the latest update, **Add an update**
  (2026-11-21: one line of help and a compact field — toolbar on focus, "What changed?" —
  the same shape as a ticket on the day page) and newest-first history. From xl (1280) the list sticks beside the ticket;
  below xl tapping a ticket opens it **full screen** with "← All tickets" (Esc also
  closes). The first ticket in the list is open by default.
- Edit the ticket's current **ticket number**, **title**, **status** and **project/site**
  directly. Ticket numbers remain unique within the signed-in user's workspace.
- **Standalone updates** written on this page are `TicketHistoryEntry` rows. They can
  be deleted (with confirmation). Work-log updates (`TicketWorkUpdate`) are shown in
  the same newest-first timeline, labelled by source, and can **never** be edited or
  deleted from here.
- A ticket "journey" view accounts for holiday/leave days.
- **Workflow statuses (UI, sentence case since 2026-11-21):** In progress → Blocked → Sent to QA → Ready for Production →
  Released → Done. Legacy stored values (Open, Waiting, Testing, Completed, Closed) are
  normalised into these six.
- **Project / site** lives on the ticket (moved from the work log on 2026-09-25) and
  autocompletes from names already used.
- If *Tickets* is switched off in Profile, the nav item disappears, `/tickets`
  redirects to `/work-logs`, and the editor hides the Tickets section.

### 5.3 Tracker

Tabs (`?view=todo|followups|personal|notes|archived`; Personal and Archived added later) in the Work Logs teal-and-ink palette. Layout
from the owner's mockup (2026-10-14, second pass): a top line with the date on the left and
the tabs (open counts; Follow-ups amber when one needs you) plus a compact search pill (⌘K;
text and `#tag`) on the right; then **Tracker** with the tab's underline **add field** beside
it (Enter or *Add* saves; tool buttons open small panels). Below, **two columns** from lg
(stacked on smaller screens), each a big title + count over a 2px rule (amber when
something needs you). Rows carry an uppercase status eyebrow ("NUDGE DUE · ASHWINI").
The latest saved update appears under each to-do and follow-up title (*Latest reply* /
*Last note*), so routine context is visible without opening the dialog; note rows show
only their title, tags and when they changed. Finished items sit in one collapsed **Completed / Closed / Archived** group
(*Show*/*Hide*; a search opens it) grouped by completion date. New reminder dates default to today,
Slack is the default channel, and the required **Who** field filters saved names as the
user types and completes the first match inline (Tab/Enter accepts), while still accepting a new name. Reminder copy explains that the selected
date is when WorkNest should prompt the user to follow up again if nobody has replied.

| Tab (`EntryKind`) | Tab badge | Add | Columns | Row actions |
|---|---|---|---|---|
| **To-do** (`Task`) | overdue/due-today to-dos + follow-ups that need you | title · due date · ★ | left **Today** (incl. follow-ups: nudge due / replied) + "✓ N completed today · Show"; right **Upcoming** by *tomorrow's date · Later this week · Next week · Later · No date* (to-dos + future nudges) | round tick (done / close / reopen) · ★; follow-ups: Mark nudged / Got it |
| **Follow-ups** (`FollowUp`) | replies + pings due | **New follow-up** popup (2026-11-17): type · title · who + where (channel) · date | one list (2026-11-17): *Your turn* · *Time to ping* · *Waiting on them* + collapsed closed line | I pinged them · Done (= close); replied: Done. **Time to ping** runs on the *effective* reminder (2026-11-21): a reminder dated on or before your last message is out of date, so the ping falls 2 working days after that message (`lib/tracker-rules.ts`; Tracker, Kaizen API and Ask) |
| **Notes** (`Note`) | none (2026-11-17; was open notes) | **New note** button in the card header opens the composer in a popup: type (Minutes of meeting / Other) · title · body · formatting · tags · ★; a MoM also takes meeting date and who | one full-width **Notes** card (2026-11-11): count, search (beside New note from 1024px), tag filter chips (All + each tag), then **Pinned · This week · Earlier** (title, tag chips and "2 days ago" / "28 Oct" only — the text stays inside), collapsed archive at the bottom | ★ (Restore on archived) |

- **Simpler To-do** (2026-11-17, phase 1 of the Tracker simplification, from the owner-approved
  clickable prototype): the four stat cards, sprint meter, Next up card and This week card are gone.
  The header shows the sprint day in the date line and three pills (overdue → To-do; follow-ups
  need you and people waiting on your reply → Follow-ups). Tab counts mean one thing — how many
  need you (To-do = its Needs you group; Follow-ups = replies + nudges due; Notes and Archived show
  none). Work to-dos are two groups: **Needs you** (overdue oldest first, then due today, then
  follow-ups that need you; six shown, "Show N more" / "Show fewer"; the to-do you just added always
  shows, highlighted, until you change tab) and **Coming up** (open to-dos and future nudges by
  tomorrow · later this week · next week · later · no date). A line under Needs you says when
  personal to-dos are due or late and opens Personal. The rail's **People** card lists who is
  waiting on your reply (Reply) and who you're waiting on (Nudge when due, else "Waiting"); a
  person with threads both ways is in both.
- **Personal tab** (2026-11-17, phase 2 of the Tracker simplification): personal to-dos have their own tab, `?view=personal`, between Follow-ups and Notes; the All / Work / Personal switch and the mixed All list are gone, and To-do always shows work. Its count is personal to-dos due or late; `?open=<id>` of a personal to-do opens it on this tab; the Needs you line "N personal to-dos are due or late · Open Personal" opens it. The sticky-note behaviour below is unchanged.
- **Work / Personal** (2026-10-21; **All** added 2026-11-14 — work and personal to-dos in one list; both replaced by the Personal tab 2026-11-17): the To-do tab had a toggle beside the tabs,
  **Work** selected every time the page opens. *Work* is the Today | Upcoming queue above.
  *Personal* is a wall of **sticky notes** (yellow/pink/green/blue/lilac paper, slight tilt;
  1 → 2 → 3 columns at 375/768/1280): tick, a bold **title** (the first line) over the
  **details** as body text — both open the dialog; a first line over 80 characters shows as
  body — then last note, date if any (amber when overdue/today), delete and ★. The add bar
  there has a **Title** line ("Title — jot a personal to-do…") and a **Details (optional)**
  box under it (2026-11-21), saved together as title + new line + details, and starts with
  **no date**; Enter adds, Shift+Enter in Details starts a new line. Each sticky has **Edit** (pencil):
  the text becomes an in-place editor — Enter saves, Shift+Enter new line, Escape cancels.
  Only personal to-dos are editable this way; work to-dos stay one-line and as recorded.
  Done ones fold into "✓ N done · Show".
  Personal to-dos count in the To-do badge, but are **kept out of Work Logs** (day cards,
  log to-dos, AI summary input) and the sprint report; Ask still sees them, marked personal.
- **Opened Personal to-do** (2026-11-28): title in the dialog header, then a status and date summary beside the actions. **Details** reveals the date fields. The task text and dated Notes timeline share the same reading column. **Edit** opens the Title and Details fields there. **Add a note** opens the timeline note editor.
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
  day): Follow-ups uses To-do's white list card, rows name only the person (the group already says the
  state), the People card's counts are real totals with "+N more", and Notes / Archived lost their hint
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
- Notes also hold **minutes of meeting**: ones written from a work-log meeting card are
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
- Favourite notes sort to the top. Deleting moves a note to trash (`deletedAt`);
  notes can be restored.
- **List (`/notes`, library list since the Ocean redesign, 2026-11-01; was a bookshelf):**
  title **Notes** + today's date, counts (notebooks · sections · pages · starred), a search
  pill (title, description, section names; ⌘K) and a *New note* button. Then one **row**
  per notebook (starred first): an icon tile in the note's accent colour, title,
  description (or first section names), sections, pages, last edit and a star. From lg a
  click previews the notebook on the right — cover band, description, numbered sections,
  *Open*; below lg a row opens the notebook. No notebooks: a *Start your first notebook*
  link. A search with no hits offers *Clear search*.
- **Reading a note (`/notes/[id]`, redesigned 2026-10-02):** a documentation-style
  reader. **Everything is open** — every section and page in one continuous column
  (section opener: *Section X of N · N pages* + large title; pages numbered *2.3* with
  large titles). A **sticky bar** under the app header always shows the section you
  are in › the current page (and *Section X of N*), switching as you scroll. At lg+ a
  sticky left sidebar holds the note (icon, title, counts), **every section with all
  its topics listed** (the section name pins while its topics scroll past; the current
  page is highlighted, neutral colours — not the note's accent). **Star / Edit / Trash
  sit in the sticky bar** (lg+). Below lg the note header (with the actions) sits at the
  top and a ☰ button in the bar opens the same contents list. The current page is
  measured from scroll position each frame; clicking a topic smooth-scrolls to land
  under the bar — the scroll follows the heading frame by frame and pages it flies
  past wait to load until it lands, so there is no snap at the end (2026-10-04).
  Headings inside a page show as coloured bands (level 1 navy, level 2 blue, level 3
  green; 2026-11-25), so each block of a topic (e.g. Definition, Example) is easy to
  spot. Page titles carry no "1.1"-style numbers (2026-11-25). From lg it is a **two-column
  docs layout**: contents on the left (current section a slate pill, current page sky)
  and the reading column at full width (the right "On this page" rail was removed
  2026-11-02 so notes read wider).
  **Full screen (2026-11-28):** a button in the sticky bar hides the app's sidebar, top
  bar and tab bar and asks the browser for full screen where it can; the same button
  or Esc leaves it.
- **Editing a note:** a saved note opens with every section and page folded (a new
  note's first page stays open); the formatting toolbar sticks under the save bar while
  you scroll a long page; deleting a section or page asks first (as does trashing a note
  from the reader). The *At a glance* outline beside the editor is capped to the
  screen and scrolls on its own; clicking a section/page there smooth-scrolls to it.
  A page's editor mounts only when it comes near the screen (long notebooks stay
  smooth to scroll).
  Each section header has an **Add page** icon beside Duplicate and Delete, so a page
  can be added without unfolding the section and scrolling to its bottom button
  (2026-11-28); it opens the section and scrolls to the new page.
- **Artifacts (2026-12-09):** a page can hold interactive HTML pages made in Claude.
  **Add artifact** in the page's toolbar takes the file from Claude's *Export → HTML*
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
- Layout (2026-11-17, modelled on Notes; replaced the Ocean v2 hero + type chips):
  **Resources** with today's date and counts (*resources · types · starred · new today*),
  a search pill (⌘K; text and `#tag`) and **Add resource**. Below, one **row per type** —
  a tile in the type's tone (eight Ocean tones, fixed per type name) with its icon, the
  type name (+ "N new" for today's Gmail imports), its newest titles, item count and latest
  date — beside a **preview** of the picked type (≥ xl; 2026-11-20, was lg): tone band,
  the Gmail line (*From Gmail · last email added N* · **Undo**) when Gmail fills it, its
  newest items — each **Open ↗** (links) or **Copy** (commands / snippets) and ★ in one
  tap — then **+ Add** (to that type) and **Open**. Below xl a row opens the type. The type
  Gmail fills is listed first; the rest follow the Profile order.
- **Search (2026-11-20)** lists the matching **resources themselves** (newest first,
  across types) as rows — tile, title ↗, a type chip, the site or the command, one line of
  description, tags, then Copy / Open, ★, edit, delete. Clearing it brings the type rows back.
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
  hold items, a note under the type rows offers **Merge into Links** — it retypes those
  resources and drops the merged types from the Profile list, with **Undo** in a 15-second
  toast. **Keep separate** hides the note in that browser.
- **Type page** `/resources/<type>` (the type's key, e.g. `/resources/drupal`): ‹ Resources,
  a banner in the type's tone (*Resource type · N items*, **Add to <type>**), the Gmail
  line when that type is the one Gmail fills (*Auto-import is on … Last checked … Last
  email added N* · **Undo** · Settings), *All / New / Starred* filters with counts, a
  search, then the cards: **link cards** (initials tile, title ↗ + site, star,
  description, tags, edit/delete on hover; a Gmail import added today has a blue ring and
  "New · from Gmail") or, for commands/snippets, **dark code cards** (Copy, `$` prompt).
  **Drupal** uses one row per resource with its description, tags, date and a visible
  **Open** button that opens the resource link in a new tab. Resources sort by the email
  date for Gmail imports and the added date for manual entries. New Gmail imports are highlighted.
- **Gmail import → Drupal (2026-11-17):** with Gmail connected (§5.7), WorkNest checks
  the full chosen label (default *Drupal Daily*). Drupal Module Watch and the
  older digest both import the module name, project link, description and email date as resources of the chosen
  type (default *Drupal*), tagged `drupal`; *Module of the Day* is starred. Modules whose
  URL is already in the library are skipped. Checks run after a Resources page loads, at
  most every six hours, plus **Check now** in Profile. The next check fills in dates for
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
open) **tracker** entries. Redesigned 2026-10-11 from the owner's screenshot: the
**Favourites** title and "Everything you starred, in one place.", then **underline tabs**
— *All · Important · Notes · Resources* with counts (`?show=important|notes|resources`).
*All* shows **Important** ("N open in Tracker", an *Open Tracker →* button) as two
columns of items, a rule, then **Notes** and **Resources** side by side. Each item is a
disc (ink with an amber star; the notebook's colour and icon; a resource's initials), a
meta line (kind · person · due date / sections · updated / site), and a big title that
opens it (resources with a URL open the site ↗; commands/snippets show their code). An
empty group says how to fill it with a *Go to …* link. One tab shows just that group in
two columns.

### 5.7 Profile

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
  gives back its link. Claude sees the names of notebooks and sections, and can add or update
  artifacts. It can't delete anything or read what's written in WorkNest. It asks when the
  notebook or section isn't found or the page already exists; updating keeps the page's
  notes. The card shows when it was last used, **New token** and **Disconnect**; changing the
  password also ends it. Claude Code only: the Claude website and phone app need a sign-in
  (OAuth), which isn't built.
- **AI summaries** (a card under Account): the user's own **OpenRouter API key** (checked with OpenRouter on
  save, stored encrypted, never shown again — only its last 4 characters) and an
  optional model list (empty = free Gemma, then any free model). Saves on its own, not via the bar.
  The user's key takes priority over the server's `OPENROUTER_API_KEY`. Below it, a
  **Groq (backup)** part (2026-10-27): the user's own Groq key (checked with Groq, stored
  encrypted, last 4 shown, Remove), else the server's `GROQ_API_KEY`; Groq answers
  whenever OpenRouter fails, or everything when there's no OpenRouter key. With none,
  AI is off and no summaries or reports are generated (§5.1, §5.9). Shows a privacy note about what is sent.
- Layout (Ocean v2, 2026-11-02): a **deep-ocean identity card** (initials, name, email,
  sprint length, tickets on/off) above a **grouped menu** (*You*: Account (with Password
  and the AI summaries card), Sprint calendar, Work logs · *Lists*: People, Follow-up channels,
  Resource types, Default meetings, Projects / sites · *Tags*: Note tags, Resource tags) —
  a sticky left column from lg, scrolling chips on phones/tablets. The open section shows
  on the right under "Settings · <group>" as cards with an icon-tile header (Account's
  Name + Email side by side; password fields 3-up from xl; OpenRouter and Groq as two
  panels from xl). **Only the chosen section is shown** (`?section=` keeps it on refresh).
  Account/sprint/tickets save together via a bottom bar that appears once something
  changes; menu items with unsaved edits show a dot.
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
- Layout (redesigned 2026-10-08): a totals strip (completed · in progress · days of
  effort), then a **timeline grouped by year** (in-progress group first, each year a
  slate pill) with a medal per entry on a rail — **in the centre with cards alternating
  left/right from lg**, on the left at md, full-width cards on phones. Card = type /
  status eyebrow, title, description, a facts strip (Started · Finished · Duration ·
  Assigned by), and a certificate footer row ("View certificate"). Edit/delete show on
  hover/focus at lg+, always on touch widths.

### 5.9 Reports

- `/reports?sprint=YYYY-MM-DD`: pick a sprint from a **row of sprint cards** (current,
  plus every earlier sprint with logs; each shows its log count and whether a report is
  saved). Below (2026-10-08), a "desk": a toolbar (copy buttons, Generate/Regenerate)
  above the report rendered as a **sheet of paper**.
- **Generate report** builds the user's **"5-15 Report"** in their doc format:
  `{Name} 5-15 Report`, `(dd-MM-yyyy to dd-MM-yyyy)`, **Completed This Week** (groups
  titled `Ticket <key> - <title>` or a topic, with full-sentence bullets) and
  **Problems or Blockers**. Source: the sprint's work logs (ticket updates, Work done)
  and to-dos completed / still overdue at sprint end (archived to-dos don't count as overdue, 2026-11-27). **No meetings section** — meeting
  notes are only context the AI may fold into related work.
- **AI only** via OpenRouter (same key as summaries). With no key the page says so and
  the Generate button is disabled; if a request fails or the reply ignores the format,
  the reason is shown and nothing is saved (an existing report stays). No code-built
  report; older ones are hidden. Stored per sprint; *Regenerate* replaces it; a note
  appears when a log in the sprint changed after generation.
- **Edit** (2026-11-21) opens the saved report's text (its Markdown: `##` section, `###`
  ticket, `-` bullet) beside a live preview; **Save report** stores it (⌘/Ctrl+Enter) and the
  footer adds "Edited …". The copy buttons copy the edited text. *Regenerate* on an edited
  report asks first, since it replaces the edits. Only an existing AI report can be edited.
- A copy bar on the report offers **Copy for Google Docs** (formatted) and **Copy as
  plain text**. The preview and the formatted copy follow the doc's layout: centred bold title with the
  date line, light-blue section bands, bold group titles, bullets. The clipboard gets
  HTML with the doc's own styles (Arial 20/14/15/14/11pt, band `#e6f0fa`) plus a
  plain-text fallback, so a paste into Google Docs matches the existing reports.

### 5.10 Quick log (added 2026-10-08; two steps since 2026-11-20)

A popup opened from the nav's ⚡ **Quick log** button (phone: the dock's **+**) or **Paste
notes instead** on a Work Logs day page. It opens on what fits where you are: the Tracker →
**To-dos** (its Follow-ups tab → **Follow-ups**), a day page → **Work log for that day**,
anywhere else → a work log for today. Two steps:

1. **Paste.** Tabs at the top pick **Work log · To-dos · Follow-ups** (no separate Choose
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

## 6. Non-functional requirements

- **User isolation:** every regular query is scoped by `userId` taken from the
  session, never from the client. Cross-account admin reads/mutations require a persisted
  Admin role checked by `requireAdmin()`; destructive mutations also verify the target email.
- **Security:** bcrypt (cost 12) passwords; constant-time login (dummy-hash compare)
  to prevent email enumeration; Zod validation on every mutation server-side; secrets
  only in env; uploaded files served with `nosniff` and only safe types inline.
- **Responsive:** 360 / 768 / 1024 / 1440. No horizontal page scroll.
- **Accessibility:** visible labels, keyboard operable, focus-visible rings, 3:1
  control boundaries, 4.5:1 text, `prefers-reduced-motion` respected.
- **Theme:** light only (the theme toggle was removed; see `Memory.md`).
- **Hosting:** self-host locally (Docker Postgres) or Vercel + Neon.

## 7. Out of scope (don't build, don't promise)

AI beyond the per-log summary, sprint report, Quick log reading and Ask (§5.13; it only changes the Tracker, and only on your click); Jira / GitHub / Slack / Calendar integrations; PDF/Markdown export;
emailed reports; team workspaces; sharing; global search (not built yet);
dark mode (removed).

## 8. Open questions / next candidates

- Should standalone `/tasks` and `/links` be removed now that Tracker tasks and
  Resources cover them?
- Global search across logs, tickets, notes, resources.
