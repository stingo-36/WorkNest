# Memory — WorkNest

> Project memory for humans and agents: the current state, decisions already made
> (with the *why*), gotchas that cost time before, and a changelog. Newest first in
> every section. Update rules are in `AGENTS.md` §2.
>
> Last synced with the codebase: **2026-12-23**

---

## Current state (snapshot)

- **Repo:** https://github.com/stingo-36/WorkNest (`main`; work lands via PRs, #21 merged
  2026-10-23). Local folder renamed to `WorkNest` on 2026-10-26.
- **Agent kit:** start every task from the `worknest-codemap` skill; `worknest-*` skills
  and agents live in `.claude/`; `npm run docs:check` + a Stop hook keep the map honest.
- **Live features:** homepage, auth, Work Logs, Tickets (toggleable), Dashboard (landing), Tracker (was landing
  page), Notes, Resources, Study timeline, Whiteboard, Favourites, Profile, Achievements, Contributions, Repositories, Reports (5-15), optional AI
  summaries, Quick log, Ask your workspace, Kaizen phone API. Coming soon: Settings. Retired: Tasks, Links, Dashboard, `/banner`. Details in
  `PRD.md` §4.
- **Hosting:** prepared for Vercel Hobby (root dir `app`) + Neon Free — the owner wants
  zero cost; deploy steps are theirs to run (see `skills.md` → Deploy). Before relying on
  uploads in production: files live in Postgres with a 10 MB limit, but Vercel functions
  take ~4.5 MB — lower the limit or move files to Vercel Blob (free, hard-capped).

## Decisions

- **2026-12-23 — Issues the owner opened are contributions, in the same list.** They asked for them "as well in
  contributions", so they sit in the same groups by whose turn it is, not on a page of their own. The six steps are a
  fix's, so an issue shows three of its own and no filled bar. It's a date on the row (`reportedAt`), not a type: a fix
  for the same issue turns the row into a fix by itself.
- **2026-12-23 — The live database replaces the local one every Sunday, whole.** The owner asked for it. The copy is built
  beside the local database and swapped in by renaming, so a failed download or restore leaves local as it was, and the old one
  is dumped to `backups/` first. A launchd timer, like the Mac check: it needs this Mac's Docker, which a cloud job can't reach.
  *Rejected:* merging rows (local test data would pile up, and conflicts need rules).

- **2026-12-22 — A fix's write-up comes from `docs/issues.md`, through the Mac check.** The owner keeps one file with every
  issue and wants its sections on the details page, only the matching one. WorkNest runs on Vercel and can't read the
  file, and pasting it in would go stale, so the Mac check sends it and WorkNest mirrors it: the page never edits it, and an entry
  taken out of the file is cleared. The Markdown is stored as written and read when shown, so any new label or heading works
  without a migration. Matching needs the `**Issue:**` line, because modules ship their own `docs/issues.md` that mention other issues.

- **2026-12-21 — Rich pastes from ChatGPT / Claude are mapped onto note nodes, not kept as HTML.** Their pills, cards
  and flow boxes used to paste as one paragraph per line: the schema has no rule for a styled `div`/`span`, so
  ProseMirror kept only the text. Chrome copies each element's inline styles (background, border, radius, display,
  weight) and classes, so `components/notes/rich-paste.ts` reads those before ProseMirror does and rewrites them
  into two small schema additions: a `badge` mark (tone + `lead`) and a `card` node (tone, `layout` stack/row,
  `plain`, `align`). Chosen over saving the pasted block whole as an HTML artifact because an artifact would keep the
  source's own colours (wrong in the other theme), couldn't be edited or searched, and Ask/`read_note` would see only
  its title. Tones are names that resolve to status tokens with `color-mix`, so pasted content follows light and
  dark. Trade-offs: icons in the answer are dropped (arrow icons become ↓ →), the muted grey of a description line
  isn't kept, and Claude's interactive visuals live in iframes that a copy can't reach. If a real paste comes
  through flat, compare its clipboard HTML with the heuristics in `isBadge` / `isCard` first.
  **Same day, after a real copy:** ChatGPT's own Cmd+C writes bare `div`/`p`/`span`/`strong` with **no `style` or
  `class` at all** (no colours, no frames, no arrow icons), so the style reading never fires on it. A structural pass
  was added: a bare `div` of ≥2 step boxes (bold title line + one or two short lines) becomes a `layout: "flow"`
  card (centred column, ↓ between steps, steps tinted neutral → info → accent → warning → success, since the real
  colours aren't on the clipboard); a `span`/`strong` that is only an HTTP method becomes a method badge. To read a
  real clipboard on macOS: `osascript -e 'the clipboard as «class HTML»'` (hex; strip `«data HTML` and `xxd -r -p`).
  **Later the same day:** step boxes alone missed other diagram shapes (a "Without SoC / With SoC" comparison with
  title-only boxes and a panel of four lines). Rather than one rule per shape, any small bare-`div` tree of short
  lines (≤800 chars, every line ≤140, no code/table/list/heading) now becomes nested cards: two or more multi-line
  panels side by side are columns, a run of one-line boxes is tinted in turn. The comparison rule was built from a
  reconstruction in ChatGPT's copy format (the real copy wasn't on the clipboard), so check a real one if it misses.

- **2026-12-21 — Claude can make Study timeline subjects (`create_study_subject`).** Owner wanted their Express
  notes turned into a study timeline through the MCP. One tool makes the whole subject — chapters and their note
  page links — rather than tools per chapter or link, so one call is one result. Every name is looked up before
  anything is written and a miss fails the call naming what exists (like `read_note`), so a typo never leaves a
  half-made subject. It only creates: no edit, finish or delete over MCP, keeping "Claude never changes what you
  wrote". It always makes a new subject, so the tool tells Claude to check before repeating a name.

- **2026-12-18 — Study timeline is subject paths, with no time tracking.** From three mockups (journey feed, month
  roadmap, subject paths) the owner picked paths and asked for no hours, durations or streaks. A chapter is just
  finished or not (`finishedAt`); "in progress" is derived (first unfinished), not stored, so reordering or
  unticking never leaves two current chapters. Links are rows (`StudyChapterLink`) to a `NotePage` or a `Resource`,
  not ids inside the chapter, so deleting either removes the link by cascade; page ids are stable because
  `updateNote` keeps the ids the editor sends. Subject colours are data (like notebook colours) and only paint
  marks and a tint, so the Graphite one-blue rule still holds for text and controls. Built on `feat/whiteboard`
  at the owner's request, alongside the uncommitted Whiteboard work.

- **2026-12-18 — Personal to-dos have no practical length limit and are Markdown.** The owner hit the
  1,000-character cap pasting upgrade notes and wants to keep anything there. `PERSONAL_MAX` is now 500,000
  (a guard against runaway pastes; a server action body tops out at 1 MB anyway; the column is `text`). The
  text stays plain Markdown in the database and the editor; only the saved view renders it, via `marked`'s
  lexer into React elements (`markdown-text.tsx`) — never `dangerouslySetInnerHTML`, so raw HTML shows as
  text and only http(s)/mailto links are clickable. `noteLines` now keeps each line's indentation and inner
  spaces (it used to collapse them, which broke nested lists and code). Pasted Markdown keeps its lines;
  only `- [ ]` lines become checkboxes.

- **2026-12-18 — The Whiteboard's canvas is Excalidraw, not one built in-house.** The owner liked the Whiteboard
  mockup and chose Excalidraw (MIT, `@excalidraw/excalidraw` 0.18) over a canvas in WorkNest's own style: many tools
  from day one, at the cost of its hand-drawn look and a big package — loaded only on a board page (`next/dynamic`,
  no SSR). Kept out: live collaboration and its AI tools (they send the board to Excalidraw's servers), the theme
  switch (the board follows WorkNest's dark mode), opening files. Fonts are served by WorkNest
  (`public/excalidraw/fonts`, copied on install) except the 12 MB CJK family, which falls back to Excalidraw's CDN.
  A board saves through a route handler, not an action (pictures pass the 1 MB action limit), capped at 4 MB for
  Vercel's 4.5 MB body limit. Scroll and zoom aren't saved: a board opens fitted to the screen it's opened on (zoom
  out to 80% of the canvas when needed, never in), so a board drawn on a desktop isn't off-screen on a phone.

- **2026-12-17 — Claude can read notebook pages (`read_note`), reversing "names only".** Owner asked for it
  after Claude couldn't check a note's content over MCP. Read-only, owner-scoped through `getNote`; pages come
  back as Markdown (`lib/claude-read.ts`), artifacts only as their title (their HTML can be huge and may run
  scripts). A whole section is capped at 60,000 characters and the reply names the pages left out. Still no
  tool deletes or edits existing pages.

- **2026-12-17 — Reports cover any From–To dates, not only a sprint.** Owner: "i should be able to select 2 dates
  if i am creating a new one". `SprintReport` gained `endDate` and is unique on `(userId, sprintStart, endDate)`;
  the migration filled old rows with `sprintStart + sprintLengthDays − 1`, so a report written before a change of
  sprint length may show slightly different dates than its sprint. Each report has its own shelf page; sprints
  with logs and no report still show, so a custom range never hides one. The table keeps its name. URLs are
  `?range=from..to`; `?sprint=` still works. Unwritten shelf pages are coloured like written ones (owner: same
  look as the others).

- **2026-12-17 — New report offers earlier sprints without logs, back one year.** Owner: "I should be able to add a
  previous sprint even if those logs are not present". The shelf still shows only sprints with logs or a report (a
  year of empty pages would bury them); the extra sprints live in New report's list only, marked "no logs", and can only
  be written by hand. The page lists the opened sprint too, so it has a label and a shelf page while it's being written.

- **2026-12-17 — The Project description is read through `GET /api/github/about`, not a server action.** It stayed on
  "Reading the README…": Next runs server actions one at a time, so the read waited behind `checkGithub` (run on open when
  the list is over 10 minutes old) and behind every README asked for before it, and switching repositories threw finished
  answers away. A route handler runs alongside, answers are kept whichever repository is open, a failure shows **Try again**,
  and `withGithub` waits at most 3 s to hang up. Owner: clicking the description opens it whole in a popup.

- **2026-12-17 — Retry empty Gmail imports by bumping `CHECKED_VERSION`, not with a migration.** The
  Dec 17 Module Watch switched from `<h3>` cards to table cells (`<td><strong><a href=project>Name 1.0.0</a></strong>…`),
  so it parsed to 0 modules and its receipt was marked checked. Bumping `CHECKED_VERSION` in `lib/gmail.ts`
  re-parses every zero-result receipt (successful ones only get a cheap date refresh; undone stay skipped)
  without touching the DB schema. Do the same the next time the digest layout changes.

- **2026-12-17 — A save closes the popup, everywhere.** Owner: "on save every popup should close". Profile's
  Gmail / OpenRouter / Groq / GitHub panels take `onSaved`, and so do the Tracker entry dialog's message,
  note, minutes, edit-message and to-do editors. A save doesn't close the dialog while *other* typed text is
  unsaved, the same guard Done uses (2026-12-11). Check now, Remove and Disconnect aren't saves and leave it open.

- **2026-12-17 — Your log card: grouped summary, one meetings list.** The owner picked this from a mockup. The AI now
  writes a gist line plus `### Done` / `### Still due` / `### Follow-ups`; `lib/summary-parts.ts` splits it, and anything
  without headings (older rows, a model that ignores the shape) falls back to one plain list, so never reject a reply for
  its shape. Meeting tiles and the minutes card merged into one `.dw-meets` list; header counts became chips.
- **2026-12-17 — The AI summary leaves out minutes.** The owner found a day's summary filled with the minutes
  of one meeting. Tracker notes (minutes) are no longer in `workLogAsText`, nor enough on their own to write a summary;
  the prompt no longer asks for notes. Meetings were already out (2026-10-09). Old summaries keep their minutes until
  the day changes or *Update* is pressed.
- **2026-12-17 — Edit, favourite, delete and copy icons are coloured on every page.** The owner asked for "no black and
  white" on them; it reverses the one-colour mockup for these four icons only (`--c-act-*`, Design-System "Action icons").
  Other icons still follow the text colour on the list pages.
- **2026-12-17 — The sidebar can close to a strip of icons.** Wide screens only; the phone bars are unchanged. Remembered
  per device in `localStorage`, like dark mode, and set before first paint.
- **2026-12-17 — Security pass: same-site sign-in returns, http(s) links, framing headers, patched packages.**
  `safeCallbackUrl` let `/<tab>/evil.com` through (browsers drop the tab, giving `//evil.com`); it now refuses control
  characters and backslashes, and the `login` action uses the same check. Resource links accepted `javascript:` and
  `data:`; they now must be http(s), like work-log links. `next.config.ts` adds `X-Frame-Options: SAMEORIGIN` (not DENY:
  notes frame their artifacts), `nosniff` and a referrer policy. Next 16.3.5 → 16.4.6, Prisma 7.10.1, TipTap 3.35.2
  (happy-dom 21, which parses what Claude saves into notes). Left: `effect`, used only by the Prisma command line, and
  no sign-in rate limit (a lockout could shut the owner out too, so it needs the owner's call).

- **2026-12-17 — The GitHub token may read files, only for READMEs.** The owner wanted each repository's description kept in
  step with its README. `readAbout` (`lib/github.ts`) reads the top folder and the README through the MCP server, again only
  when the last push changed. The words are cut out by `lib/readme.ts`, not AI, so private READMEs stay in WorkNest.
- **2026-12-17 — A report can be typed by hand.** Reverses "AI only": New report offers both. Hand-written ones have
  `model = "you"`; null still means an old code-built report, which stays hidden.
- **2026-12-17 — A personal to-do's main tick ticks its items, with Undo.** Reopening leaves them ticked; Undo restores them.
- **2026-12-17 — Notes full screen keeps the pages list.** The owner missed it (it was hidden on purpose before).

- **2026-12-12 — Dark mode is back, for the signed-in workspace only.** The owner asked for it, which is the
  "deliberate project" the late-September note said it would take. An account-menu row ("Dark mode" / "Light mode",
  `components/shell/theme.tsx`) saves `wn-theme` in `localStorage`; with nothing saved the device setting decides.
  `html.dark` is added by a boot script in `app/(app)/layout.tsx` (so there is no white flash) and kept in step by
  `ThemeSync`, which also removes it on leaving the workspace — the homepage, sign-in and `/share` stay light, and
  their own `--h-*` / `--a-*` tokens never see `.dark`. Night values: the old `.dark` / `.dark .app-shell` blocks
  (Ocean pages), plus a Graphite-and-ice night block in `globals.css` (one `.dark` more specific than the light
  blocks, so it wins). The sidebar and graphite bands stay as they are in both themes. Pastel surfaces (contribution
  tracks, achievement cards, the Reports desk, repository warnings, Quick log, Resources paper sheets) stay daylight
  islands with their own ink. *Rejected:* a global `html.dark` for public pages too (they would need a second round
  of colours), and recolouring every pastel card (the colour is the meaning).
  Hover: in the night palette `--c-primary-hover` is a darker blue (`#2459c4`), not a lighter one, because filled
  buttons keep white labels and a lighter blue fell under 4.5:1. Checked by applying every `:hover` / `:focus-visible` /
  `:active` rule to its elements and measuring contrast, then confirmed with a real hover.
- **2026-12-11 — A notebook is shared by a secret link, and turning it off kills that link.** The owner asked for a public
  link per notebook. The secret is 18 random bytes in `Note.shareToken`, kept as plain text so the owner can copy it again.
  Make private or trash clears it, so sharing again makes a new link and old copies stay dead. The whole notebook is
  shared, not single pages. `getSharedNote` selects nothing about the owner, and sharing leaves `updatedAt` alone.
- **2026-12-11 — The Gmail import rides on the Mac check.** The owner wanted it without opening Resources. The Mac already
  calls WorkNest every 15 minutes, so there is no second timer; the six-hour limit stays in `syncGmail`.
- **2026-12-11 — Contribution dates come from drupal.org, not from when a step was ticked.** Entries added in bulk all
  carried the import day (a fix "made" a month after its merge), so the check moves a date back to the real one. Nobody
  types these dates, so nothing the user wrote is replaced.
- **2026-12-11 — Checklist items live in the to-do's text, not a table.** `[ ] ` / `[x] ` lines in `FollowUp.subject`
  (`lib/checklist.ts`): no migration, old text keeps working, and search and Ask read it as it is. A tick is written only
  over the text it was read from, so quick ticks can't undo each other.
- **2026-12-11 — Quick log always opens on Personal, whatever the page.** The owner asked for it as the default, so the
  page-based choice (`quickLogFor`) is gone. Openers with a job of their own (a day page's Paste notes, Ask) still pick Work log.
- **2026-12-11 — Quick log's Personal tab saves at once, without Review.** The owner wants to "just dump". One dump is
  one personal to-do, not one per line, because the first line is already the title and the rest its details.
- **2026-12-11 — Repositories come through GitHub's MCP server, with a pasted read-only token.** The owner asked for
  MCP, was told the REST call `GET /user/repos` fits better (one call lists everything), and chose MCP. GitHub's server
  has no tool for listing your own repositories, so `search_repositories` runs per owner (`user:<owner> fork:true`,
  forks are left out otherwise). Cost: 1,000 results at most per owner, and a search index that can lag a little.
  They also chose a fine-grained token over a classic one (it can write) and GitHub sign-in (needs an app).
  Such a token covers one owner, so there is a row per owner. The list is saved, not fetched by the page: the sidebar
  prefetches pages, which would call GitHub from everywhere. Public tiles are pale graphite, because the owner turned
  down pages of white cards.
- **2026-12-11 — The Tracker opens on a calm dashboard.** The owner asked for a dashboard, then found the first one too
  colourful. White panels, one blue, orange only for late. The tab is called Dashboard but its id and URL stay `todo`, so
  old links work. *Rejected:* a week view, a one-thing-at-a-time Focus view, a colour per panel, and a
  row of the sprint's days (built, then removed at the owner's request the same day).
- **2026-12-10 — Refresh beats an unticked step; the automatic checks don't.** Steps unticked in Edit stayed off even
  after Refresh, which looked broken to the owner ("why it didnt changed"). Pressing Refresh asks for drupal.org's view,
  so it wins there. Opening the page and the Mac's reports still leave unticked steps off.
- **2026-12-10 — A reply is a step, and it decides whose turn it is.** The owner described the flow: fix, commit and
  push, merge request, comment, then people reply, merge or close. A reply counts as answered when the owner comments
  or pushes; there is no "mark as read". The issue's own status wins over a reply: "needs work" is the owner's turn and
  "reviewed and tested" is waiting, so "The MR works for me" doesn't sit there as a question. Replies come from GitLab's
  GraphQL because its REST notes answer 401 without a login.
- **2026-12-10 — The public pages keep their serif and all their content.** The owner found Gabarito too bold there and wanted the earlier sections back. The first screen needs both: icons that form the four cards, and the drawn doodles. *Rejected:* a homepage of only the headline, and the old banner layout with the characters in the corners.
- **2026-12-10 — Profile is a board and Achievements is a year, both in Graphite and ice.** The owner picked
  each from two designs. *Rejected:* Profile as sentences with words to press; Achievements as hanging medals.
- **2026-12-10 — Reports is a desk and Contributions is tracks, both in Graphite and ice.** The owner picked each
  from three designs. The Reports design was yellow; the owner asked for the theme's colour, so the desk is ice blue,
  and fixes in review use it too. Orange and green stay for "your turn" and "merged", because there colour is the
  status. The design let you tick steps in the open fix; the app doesn't, because of the Edit-only rule below.
- **2026-12-10 — Resources is paper folders, one colour per type.** The owner turned down two Graphite layouts
  (by day, and a tile wall) and asked for something new with no blue or black cards, then picked Folders over a
  list-and-reader. Only the sidebar and phone bars are Graphite here. Types the owner uses keep a fixed colour
  (`folderTones`), others take the next free one. "New" is the newest email's day for a week, not "imported
  today", because the check can run the day after. Command cards are no longer dark.

- **2026-12-10 — Notes has a new layout on all three pages, led by the notebook's language colour.** Replaces the
  same day's "keep the layout, only change colour": the owner then disliked the reading and edit pages and chose
  these from an artifact. The list's cover and the bar above a notebook use the language's real colour, as that is
  how the owner tells notebooks apart. The card shows six sections, then *Show more*.
- **2026-12-10 — The reader shows one section at a time and the editor one page.** Replaces the all-open reader
  (2026-10-02) and the folded section cards. Visited pages keep their editor, hidden, so undo history survives
  switching. Deleting a page offers Undo instead of asking first (nothing is stored until Save); deleting a section
  still asks.
- **2026-12-10 — "Continue reading" is a cookie, not a column.** It holds two ids and is only matched against the
  user's own notebooks. A cookie lets the server draw the card with the page; localStorage made it drop in late.
  It is per device.

- **2026-12-10 — Tickets is a board, not a list with a detail page.** The owner did not want Work Logs' layout
  again and picked this over a timeline and a tabbed conversation. Columns without tickets shrink to strips,
  because nearly all real tickets are In progress or Done. A drop saves at once and writes history, so its
  message has Undo. Cards are links, not buttons, because Firefox won't drag a button. Status is shown by a
  ring that fills up, not by hue: the palette has one blue, and that marks what needs attention.

- **2026-12-10 — A saved day is locked until double-clicked, and its AI summary is fetched, not a server action.**
  The owner kept changing days by accident. A day with no text stays open, as there is nothing to protect. The
  summary after a save goes through `/ai-refresh` with `wait`, because Next runs server actions one at a time
  and a slow AI reply would hold up the next save.

- **2026-12-10 — Work Logs is one sheet you type into, in Graphite and ice.** The owner picked this over
  three other workflows and wanted the sidebar only, no top bar. The text is not stored: it is written
  from the log's rows and read back into them, so the editor, reports and AI keep working on the same
  data and there was no migration. It saves on a button, not on typing, because a half-typed line would
  create tickets and append history; the panel names what a save would remove, and a save is refused if
  the day changed elsewhere. A word sets a status only when it is new to that line, so fixing a typo
  never changes a status picked by hand. The palette is scoped by path, so the sidebar changes colour
  between pages until the others move over.

- **2026-12-10 — Contributions change only through Edit.** The first version had live checkboxes in the table and
  autosaving fields; the owner changed a row by accident and asked for icons and an Edit option instead.

- **2026-12-10 — Contributions read drupal.org for what the Mac can't see** (replaces "never read drupal.org",
  decided earlier the same day). The owner doesn't want to type anything, and a merge request, comment or merge
  only exists there. Public data with no login, so there's no token to keep. GitLab hides notes from
  anonymous readers but shows them in a user's events; issues not yet moved have theirs in api-d7, so both are
  read. drupal.org's own "made their first commit" entries and label changes are skipped.

- **2026-12-10 — A script on the Mac reports Fixed locally and Pushed.**
  A fix can exist only on the owner's Mac. WorkNest runs on Vercel and can't see the Mac, so the Mac
  reports out (a launchd timer, every 15 minutes) instead of WorkNest asking in. Its token is separate from
  Claude's and reaches one address. The check only adds: an untick is remembered in `heldSteps`, and a removed
  row stays as an empty marker, or the next check would undo the owner's choice. Only drupal.org remotes are
  reported, because the same folders hold private work repositories.

- **2026-12-09 — Claude Code saves artifacts through MCP with one token per account.** Claude Code first
  because it can send the exact file; the website and phone app need OAuth and come later. Only the token's
  hash is stored, and it carries `authVersion`, so a password change ends it like a session.
  `save_artifact` without `html` returns a `curl` command instead of taking the page as an argument: retyping
  100+ KB of HTML is slow and can change it. The command holds a 15-minute pass for that one destination,
  because the model never sees the real token. The tools never delete what the user wrote (reading was
  added 2026-12-17, see that decision). A missing notebook is an error naming the real ones, not created silently.

- **2026-12-09 — Claude artifacts are stored as whole HTML files, not links.** The owner may delete
  the artifact in Claude, and claude.ai refuses to be embedded (`frame-ancestors 'self'`). The file is a
  `NoteArtifact` row and the page's JSON holds its id. No FK to the page, because `updateNote` gives a
  page a new id when it changes section and pages can be duplicated; unused rows go after 7 days instead.
  Uploaded HTML runs with an origin of its own: `sandbox` without `allow-same-origin` on the iframe **and**
  in the response's CSP, so opening the URL directly is no different. Never add `allow-same-origin`, and
  never serve HTML from `/api/tracker-files` or `/api/attachments`. The study view edits the page's text
  with the artifacts taken out and puts them back on save (`page-notes.ts`), so select-all can't delete one.
  Claude can also save them itself (next entry up).

- **2026-12-09 — Titles of notes, work to-dos and follow-ups can be changed.** The owner couldn't fix a
  meeting note's title. This replaces "work to-dos are not editable" (2026-10-21) for the title only:
  messages keep their own rules, and no old title is kept. It's a click-to-edit heading that saves on
  leaving, not a field inside **Edit**, because Edit covers only the note's text and the other kinds
  have no Edit at all.

- **2026-12-07 — Gmail imports use the full label and show source email dates.** The Drupal Daily label can contain both Module Watch and other digests. Enumerate it by Gmail label ID and page through its history. Read Drupal project links within each Module Watch card, including issues with different link captions. Backfill the Gmail timestamp for existing resources and retry old zero-result receipts. Keep the actual import time for the New badge and retain Undo receipts.

- **2026-11-28 — Note full screen hides the app chrome itself, then asks the browser.** `data-note-fullscreen` on the reader hides `.app-side`/`.app-deskbar`/`.app-topbar`/`.app-tabbar` via `:has()` and sets `--dock-clearance: 0`; `requestFullscreen` on `<html>` is best effort (missing on iPhone Safari, refused in embedded previews). Fullscreening the reader element instead would move scrolling off `window` and break the reader's scroll tracking and jumps.

- **2026-11-28 — Opened Personal to-dos use the Note dialog layout.** Split the stored subject into title and body using the same rules as sticky cards. The toolbar holds status, dates and actions, with Details collapsed. Show the existing timeline in the reading column, and open the composer there via Add a note. The toolbar’s Edit action saves title and details via `editPersonalTodo`.

- **2026-11-28 — Gmail imports Drupal Module Watch.** The issues already arrive under the Drupal Daily label. Read the current digest’s module cards and keep support for the older digest. Retry zero-result Module Watch issues once within the normal 14-day window, keeping successful and undone imports.

- **2026-11-27 — Tracker split into one file per tab; Ping and create-with-star are single
  server writes; one shared "open" rule.** Steps 2–4 of the Tracker clean-up (step 1 = `lib/tracker-rules.ts`).
  (2) `tracker-board.tsx` (2,821 lines) became a frame + `tabs/*` + `entry-dialog` + `rows` + `kit`,
  moved by script: every line of the old file is in the new files unchanged except the dead `Summary`
  block (deleted), and the rendered text + element structure of all 5 tabs and 8 opened entries matched
  the old code exactly. No tab plug-in registry — 5 tabs don't need one. (3) "I pinged them" was two
  calls from the browser (message, then clear the Reminder) and create-then-star was two calls on the
  web and the phone; now `pingFollowUp` (one transaction) and `createFollowUp({ pinned })`.
  (4) `OPEN_ON_LISTS` in `lib/follow-ups.ts` is the one "open and not archived" filter. It fixed two
  real differences: Ask's open list and `list_tracker` counted archived entries as open, and the sprint
  report listed open-but-archived overdue to-dos under Problems or Blockers. Ask's search still finds
  archived entries (they stay in history) but now labels them "Archived", and Ask applies the effective
  Reminder everywhere it shows a due date. *Rejected:* one generic Tracker query function — callers
  select very different shapes; a shared filter gives the consistency without the indirection.

- **2026-11-27 — Tracker state rules live in one module, `lib/tracker-rules.ts`.** The architecture
  review found "who spoke last", Needs you, the effective Reminder and "which tab" copied across the
  board, Ask and the Kaizen API, already drifting (Ask's links didn't know Personal / Archived). Now
  `readEntry(entry, today)` answers all of it, pure and shared by client and server; it replaced
  `lib/follow-up-reminder.ts`. Step 1 of the Tracker split (next: one file per tab). Checked by
  comparing old and new rules on 20,000 generated entries in three timezones (0 differences) and on
  the running app. Kept as-is on purpose: Work Logs' day card asks "who spoke last *that day*", a
  different question, so `lib/day-tracker.ts` / `sprint-deck.tsx` still read that day's update.
  Ask's "waiting on them" still includes Time to ping (open question for the owner).

- **2026-11-27 — Matt Pocock's skills installed as general tools; WorkNest's rules win.** All
  39 from `mattpocock/skills` are in `.claude/skills/`, pinned in `skills-lock.json`. They assume
  things WorkNest doesn't have (a test suite for `tdd`, an issue tracker for `to-spec`/`to-tickets`),
  so `AGENTS.md` §1 says it wins on conflicts, and `skills.md` §13 says how each one fits. Their
  `code-review` now replaces the built-in `/code-review` in this repo.

- **2026-11-25 — A Tracker note is one document, edited in place, with revisions.** The
  owner wanted a normal Edit, not the dated-entries layout, but with history kept. Edits
  still go through `editFollowUpUpdate` (the one sanctioned rewrite), which now copies the
  old text into `FollowUpUpdateRevision` first — nothing is lost, history stays append-only.
  *Add to note* was retired; the few older notes with appended parts keep them below the
  main text (merging would mean deleting update rows, which the house rules forbid).
- **2026-11-25 — Modals animate out before unmounting.** Callers render `{x ? <Modal/> : null}`,
  so closing cut the fade off. `Modal` now plays `[data-closing]` then calls `onClose` (×,
  Escape, backdrop); programmatic closes (after save/delete) are still instant. The page
  lock also sets `scrollbar-gutter: stable` so the page doesn't shift as it opens.
- **2026-11-25 — Notes editor: folded by default, sticky toolbar, confirmed deletes; no
  page numbers; coloured h1/h3 bands; tighter bullets.** Section/page cards use
  `overflow-clip`, not `overflow-hidden` — hidden makes a scroll container and the sticky
  toolbar stopped sticking (gotcha). `NoteForm` publishes `--note-bar-bottom` for it.

- **2026-11-21 — An out-of-date reminder doesn't put a follow-up in Needs you.** A follow-up
  added with a past reminder (13 Nov, message sent 21 Nov) showed "Time to ping" from day one.
  Reads now use the effective reminder (`lib/follow-up-reminder.ts`): if the stored reminder is
  on or before your last sent message, the ping is 2 working days after that message. Computed
  at read time (Tracker list/get, Kaizen API, Ask) so no data migration and the hosted rows
  fix themselves on deploy. *Rejected:* rewriting stored dates (touches history silently).

- **2026-11-21 — The opened note is a one-column document.** Owner disliked the two-column
  entry window for notes (an empty add box beside text crammed into a scrolling half).
  `NoteBody` replaces it for `kind: Note` only: toolbar + collapsible Details + full-width text,
  editors full width. To-dos and follow-ups keep `TrackedEntryBody` (facts left, history
  right) — their history *is* the point there. `MinutesPanel` was removed.

- **2026-11-21 — Sprint reports can be edited.** Edit shows the stored Markdown beside a live
  preview (the same `parseReport` the paper and copy use), not a rich editor — the Markdown
  *is* the report format, so nothing is lost converting. `SprintReport.editedAt` marks it;
  Regenerate confirms first and clears it. Staleness still compares log edits to
  `generatedAt`, so an edit doesn't hide "logs changed since". *Rejected:* a structured
  section/bullet form (more UI for the same result).

- **2026-11-21 — Notes have a Type: Minutes of meeting or Other.** No new column: a MoM is a
  Note tagged `mom` (same tag `lib/meeting-minutes.ts` gives work-log minutes), `person` holds
  who it was with (notes may now carry `person`; `setNotePerson`), and the meeting date is the
  note's `createdAt` (create sets it from the picked day; "Meeting date" in the window edits it
  via `setFollowUpAdded`). A MoM's body is edited in place through `editFollowUpUpdate` — no
  add-to-this-note form — because the owner edits minutes rather than appending to them.
  *Rejected:* a `noteType` enum column (the tag already meant MoM and links stay consistent).
- **Gotcha (2026-11-21):** `UpdateDoc` (read-only TipTap) reads `content` only at mount, so an
  edited rich row kept showing the old text. It now re-sets content when the doc changes.

- **2026-11-21 — Personal sticky notes get a Title and a Details field.** One field made a
  pasted paragraph the sticky's bold title, clipped at 6 lines. The add bar now has a title
  line plus a Details box under it; both are still stored in the one `subject` (title, newline,
  details), so no schema change and `editPersonalTodo` edits the whole text as before. A sticky
  shows its first line bold and the rest as body; a first line over 80 characters (older
  one-field notes) reads as body. Grid is 2 → 3 columns (was up to 4). Supersedes the
  2026-11-01 "no visible hint on the Personal add bar" choice: the Details box makes it taller.

- **2026-11-21 — Follow-up messages can be edited; the rest of the record stays fixed.** The
  owner asked to fix a message after saving it. `editFollowUpUpdate` rewrites `note`/`doc` only
  and stamps `editedAt`, shown as "· edited" (hover for when) in the Conversation. `fromThem`,
  `channel` and `occurredAt` never change, so Waiting/Replied, Time to ping and reports keep
  their facts; there is still no delete. Reverses the "no edit path for `FollowUpUpdate`" rule
  (AGENTS.md §4, Architecture.md invariant 4). *Rejected:* corrections as a further update
  (clutters the thread); silent edits with no marker (hides that the record changed).
- **2026-11-21 — "Waiting on" reminders start 2 working days out.** Defaulting to today put
  every new follow-up straight into Needs you. Past reminder dates are blocked when adding.

- **2026-11-21 — Ask hands work logs to Quick log instead of writing them.** Asked to "create a
  work log for 20 Nov", Ask used to refuse. It now calls `draft_work_log` and shows a card that
  opens Quick log on that day with the notes filled in. Quick log already reads notes into
  meetings, ticket updates and follow-ups with a review step and merges into an existing log, so
  Ask reuses that rather than growing a second, unreviewed way to write logs.
- **2026-11-21 — AI requests are fitted to a token budget, not just capped on output.** Every call
  already had `max_tokens`, but prompt + reply could exceed Groq's free per-request limit (~8k),
  which answers 413 and was shown as "couldn't reach the AI". `fitToBudget` in `lib/ai-summary.ts`
  now sizes each request per provider (env-overridable), trims the middle of the longest input with
  a visible note, and reports `too_long` when nothing fits. Title / summary reply room raised
  (1,000 → 3,000, 3,000 → 5,000): free reasoning models were spending it all thinking and
  returning nothing. AI settings moved out of Profile → Account into their own **AI** section;
  Gmail "Undo last email" now confirms and says the email won't be imported again; Tickets uses
  sentence-case statuses, hides empty status tabs and has the day page's compact update field.

- **2026-11-20 — Quick log: two steps, opens where you are; AI reading unchanged.** The Choose screen
  became tabs on the Paste step; the date field became Today / Yesterday / Older chips (last six
  weekdays); the popup is `lg` → `xl` for Review (was full-screen) and a sheet on phones; the template
  no longer pre-lists open tickets (same reason the day page starts with no tickets). Openers pass
  `{ kind, date }`: Tracker → To-dos (Follow-ups tab → Follow-ups), the day page's **Paste notes
  instead** → that day. Apply still navigates to the day's read page, so the editor never shows stale
  text after an append.

- **2026-11-20 — Resources simplified inside the Notes layout; no schema change.** The owner kept the
  Notes-style page (type rows + preview) and the type pages. Changes: search lists resources, not
  types; preview items Open / Copy / star in one tap; Add starts from a pasted link or command and
  guesses title + type **client-side only** (no URL fetching — no network calls from the server for a
  paste); a link already saved is refused on the web Add (mobile API unchanged); look-alike types
  (Website / Link / Reference) can be merged into Links with Undo, which also rewrites the Profile
  type list. The preview now starts at xl, because at lg (1024) titles and type names were cut off.

- **2026-11-18 — Work Logs day page: numbered steps, sprint page unchanged, no schema change.** After
  five prototype layouts the owner kept today's sprint page (strip + preview) and simplified only the
  day editor: Meetings rows (Skip = delete that day's `Meeting`, Undo re-creates it empty — the
  Profile defaults are untouched), Tickets that start empty with "Your open tickets" chips
  (`listActiveTickets`), one-tap In progress / QA / Done with the other three stages under More (all
  six `WorkflowStatus` values kept), "Anything else?" (still `learningNotes`), Files & links with
  page-level screenshot paste. **Finish day stores nothing**: it waits for autosaves and opens the read
  page with `?finished=1`, which refreshes a stale AI summary; the leave beacon is skipped so the AI
  isn't called twice. The title field stays (small, optional; the AI fills it). "Paste notes
  instead" (Quick log) was left for the Quick log review.

- **2026-11-17 — Tracker simplification phases 4–5: Archived tab stays; Notes tab decided later.** Phase 4
  only labels the dialog's Archive / Restore button; the owner kept the Archived tab rather than a link
  under To-do. Phase 5 is deferred: Tracker notes (`FollowUp` kind Note — tags, append-only timeline,
  `MeetingMinutesLink`s) are a different record from Notes notebooks (`Note` → `NoteSection` →
  `NotePage`, editable). Options for the Notes review: keep them in the Tracker; show them on /notes as a
  "Quick notes" section with no data change (repoint `/tracker?open=` and `?view=notes` links from Work
  Logs, Ask, Favourites, sprint deck); or migrate into notebook pages (advised against — lossy).
- **2026-11-17 — Follow-ups: list first, two types, plain words (simplification phase 3).** The composer
  beside the list pushed the list a screen down on phones; it is now a New follow-up popup like New note.
  General / I told / They told me only differed by copy and who spoke first, so they are one **Log a chat**
  with a "They spoke last" tick (same saved fields). "Nudge" was jargon: Tracker screens now say "I pinged
  them", "Time to ping", "Ping", "Waiting on them", and "Done" for closing. New ping updates are stored as
  "Pinged them again"; older "Nudged" rows stay (append-only). Ask, Work Logs and the Kaizen app still say
  "nudge" — change them when those features are reviewed. Log a chat is the default type, as General was.
- **2026-11-17 — Personal is a Tracker tab, not a switch (simplification phase 2).** The All / Work /
  Personal switch sat under the To-do tab, so the To-do tab stayed underlined (with the work count)
  while sticky notes showed. Personal is now `?view=personal`; the mixed "All" list is dropped (Needs you
  already flags due personal to-dos with a line). Nothing changed in data or the Kaizen API, which reads
  the `personal` flag itself.
- **2026-11-17 — Simpler Tracker, phase 1: one list, counts mean "needs you".** The owner reviewed
  a clickable prototype (desktop + phone) and approved a five-phase simplification. Phase 1 (this
  change, To-do only): the four stat cards, sprint meter, Next up card and This week card are removed
  (Next up repeated the list's first row; the week ring is reporting, and can go to Reports if
  missed). Work to-dos are Needs you + Coming up. Tab counts show only what needs you, so the To-do
  count equals its Needs you group. "Waiting on" became **People** because it listed people waiting
  on *your* reply under that title. A just-added to-do always shows, because a due-today item sorts
  after the overdue ones and used to land behind "Show more". Coming up keeps future nudges (as
  before). Still to come: Personal as its own tab (phase 2), follow-up wording "I pinged them" /
  "Done" and a New follow-up popup (3), a labelled Archive and where Archived lives (4), the Notes
  tab when Notes is reviewed (5).
- **2026-11-17 — Resources follows the Notes layout; Gmail fills a Drupal type.** The owner
  approved a mockup: a list of types beside a preview, a page per type, and modules from
  the "Drupal Daily" Gmail label added automatically (no review step) with Undo. Gmail is
  read with the Gmail API directly (OAuth, `gmail.readonly`), not MCP: the app decides
  what to fetch, so an AI tool layer adds nothing. Imports run after a page load
  (`after()`, ≤ every 6 h) instead of a cron, so nothing extra is deployed. Only the name,
  link and one-line description are kept — the owner wanted it clean. The Gmail type is
  listed first. *Rejected:* a review panel before adding (owner chose automatic); the
  Gmail MCP; storing whole emails.

- **2026-11-14 — Tracker follows the owner's plain mockup.** White cards on grey, navy ink, stat cards, underline tabs, All/Work/Personal, This week back in the rail (the owner had removed it the same day, then chose to keep it with the mockup). Later/Someday start folded; overdue shows 4 then "Show N more". "Reschedule all" from the mockup was not built — no bulk reschedule exists. The Personal mini-stickies card left the rail.

Format: **date — decision.** Why. *Rejected:* alternatives.

**2026-11-11 — Minutes of meeting (MoM) are Tracker Notes tagged `mom`, linked from a work-log meeting.**
Owner wanted a place to dump full minutes (title + rich body) and link them from the
day's Meeting notes. A Tracker Note already has a title, the rich editor (images, files),
tags, search, star, archive, Ask and Work-log day visibility, and `/tracker?open=<id>`
opens it — so the only new table is `MeetingMinutesLink` (meeting ↔ note, many-to-many,
cascade both sides; no `userId` column — both ends are verified as the user's before
insert in `lib/meeting-minutes.ts`). The note's body is its first update, so like every
Tracker note it is append-only: corrections are added as a further update. Meeting
`notes` stay the short summary. *Rejected:* a new `MeetingMinutes` model (duplicates the
note editor, search, files and archive); notebooks (`Note` → sections → pages — too heavy
for one dump, and no picker exists); a `minutesIds String[]` on `Meeting` (no FK, stale
ids after a note is deleted).

**2026-11-12 — Navigation speed: loading boundary, short motion, 30s client reuse.**
Owner: "each click loads pages very slow". Measured click → fully visible at 0.8–2.0s;
server time was only 0.1–0.4s. The rest was (1) no loading boundary, so a click waited for
the server with nothing on screen and production could not prefetch the (all-dynamic)
routes, and (2) entrance motion of 560ms + staggers. Fix: `(app)/loading.tsx`, GSAP 200ms
with a capped stagger, header/list fades shortened, `staleTimes.dynamic = 30`. After (dev):
feedback ~70ms, content 0.4s, revisits 40–140ms. *Rejected:* dropping motion entirely — the
owner likes the entrance; it just must not delay content. Dev mode is still slower than
production (no prefetch, on-demand compile). Production measured locally the same day
(`next build` + `next start`): server renders a page in 20–35ms, the loading screen shows in
10–35ms, a first visit lands in ~330ms and a revisit within 30s in 15–35ms. The ~300ms on a
first visit is React's Suspense reveal throttle (it holds a shown fallback ≥300ms to avoid
flicker), not the server. Kept the boundary anyway: on the hosted deploy server + DB round
trips are far slower than local, and the boundary is what lets Next prefetch dynamic routes.
Then (owner asked) the sidebar and phone tab-bar links got `<Link prefetch>` (full prefetch, page +
data) with `staleTimes.static = 60`: production clicks to every sidebar page measured 18–56ms with
no loading screen, and a note starred on the Tracker showed at once on the preloaded Favourites.
Cost: each page view prefetches the visible nav destinations (~6 server renders of 20–35ms).
Only links on screen preload — on phones that's the tab bar (Tracker · Logs · Notes); pages in
the account menu fall back to the loading screen.

**2026-11-11 — Tracker Notes is one list card; the composer moved into a popup.**
Owner's mockup: header (count + New note), search, tag filter chips, Pinned · This week ·
Earlier, flat rows with only a star. This brings back the tag filter row dropped in the
2026-10 redesign — the owner asked for it. Row Open / delete buttons are gone (the title
opens the entry; delete lives in the dialog). The popup composer shows its tag / date
panels in the flow (`.tk-inline-panels`) because the dialog body clips a floating panel.

**2026-11-11 — Follow-up direction (waiting / I told / they told me) is a composer choice, not a column.**
"They told me" is just a first `FollowUpUpdate` with `fromThem`, and only "waiting" sets
`dueDate`; the other two put the date on the first message's `occurredAt`. No migration,
and replied/waiting stays derived. *Rejected:* a `direction` enum on `FollowUp` — it would
duplicate what the update rows already say and could drift. Known gap: an "I told" entry
with no reminder sits under *Waiting* like a dateless waiting one. Same for *General*
(added later the same day, saved exactly like I told — the type is copy only, not stored).

**2026-11-01 — Ocean redesign of the signed-in app: sidebar shell, sky→aqua palette, Sora/Inter.**
The owner reviewed three directions on a design canvas (Cobalt & Stone, Ocean Glass, Ocean v2)
and picked Ocean colours with new layouts. Reverses three earlier decisions: the top bar
(2026-10-14) becomes a sticky left sidebar on ≥1024px with a slim header + bottom tab bar
below that; "no shadows on the page" (2026-10-09) becomes hairline + soft blue card
shadows; Teal & Ink (2026-10-11) becomes Ocean (`#0369a1` primary, `#0c4a6e` ink, sky/aqua
for decoration only). Geist → Inter (UI) + Sora (display) + JetBrains Mono. Implemented as
tokens + an appended `Ocean` block in `globals.css` and a rewritten `app-nav.tsx`; page
components keep their fields, actions and behaviour; the page layouts were then rebuilt
to the canvas (Work Logs ribbon, Tickets board, Notes library, Resources search,
Favourites shelves, Reports column) without changing data or actions. Homepage, login and register were deliberately **not** changed (owner).
*Rejected:* the canvas's per-page restructures that need new features (hour-by-hour work
log view, Tickets board/list switch, two-step register) — not built.

**2026-10-26 — Groq is a backup AI behind OpenRouter.**
The free OpenRouter models are often rate-limited or down (a live 500 during testing).
Every AI call (summaries, titles, reports, quick log, Ask) tries OpenRouter first, then
the same request on Groq (`GROQ_API_KEY`). Groq's free tier allows only ~8k tokens a
minute **per model** and one Ask step is ~2.5k, so a single model ran out after two
messages (tested 2026-10-27): `GROQ_MODEL` is a list (`openai/gpt-oss-120b,
qwen/qwen3.8-27b, openai/gpt-oss-20b`, all call tools) tried in turn, plus one wait when
the `retry-after` is ≤ 15 s — nine back-to-back messages then all answered. With Groq
present, Ask drops `openrouter/free` from its model list: it landed on small models that
misread "remind me to…" as a follow-up and cited unrelated records. A Groq failure
reports OpenRouter's reason, since that's the key the user manages. Still no non-AI fallback. Update 2026-10-27: a per-user Groq key in Profile too (owner on the live site: "where is
groq???" — it was env-only, so invisible and off in production until someone edited
Vercel), user key first, then `GROQ_API_KEY`. Ask also treats a saved model list of just
`openrouter/free` as the default, since it means "any free model", not a choice.
When OpenRouter's free daily limit runs out (429 `free-models-per-day`), the server
remembers it until the `x-ratelimit-reset` time and goes straight to Groq meanwhile
(owner: "if OpenRouter free is over it should switch to Groq automatically"); a hung
OpenRouter is given 40 s, not 90, when Groq can take over.
*Rejected:* Groq first (OpenRouter stays the user's choice).

**2026-10-27 — Ask's AI decides what happens to notebooks; code only converts the text.**
Reverses the same-week "pasted markdown becomes a notebook by parsing, not by the AI"
(owner: "don't make it rule-wise, use the AI properly" — a fixed `# Title` rule couldn't
ask anything, and "create a notebook called Drupal" got "paste markdown" back). Now the
AI gets the document as an outline (its `#` title, the pages it becomes, the start of
the text) and tools `create_notebook` / `change_notebook` / `save_document`; it asks
when the title is missing, the name already exists, or a paste has no instructions.
The server still turns the document into pages with `marked` → TipTap JSON, so the
model never retypes commands or tables (and long documents don't go through tool
arguments). Guards come back to the AI as tool errors so it asks rather than the code
deciding: a new notebook named like an existing one, no title, and `create_notebook`
while a document is in the chat (Groq's gpt-oss once picked it and would have saved an
empty notebook — `empty: true` is required for that). Structure: one section named after
the notebook, a page per `##` (owner, 2026-10-26: "just 1 section"); saving into an
existing notebook makes it match the document (unmentioned pages removed, counted on
the card). Every notebook change is a card with before → after and **Save changes /
Revert** (owner: "before saving any changes it should ask me save changes or revert").
The chat sends the latest pasted document with later messages so "a new one, call it X"
can still save it. *Rejected:* the AI writing page content itself (slow, rewrites
content, long docs overflow tool arguments); undo after saving (a document update
deletes pages — confirm-before-save covers it).

**2026-10-26 — Pasted markdown becomes a notebook by parsing, not by the AI.** *(Superseded 2026-10-27: the AI decides — see above.)*
Ask treats a message with a `# Title` (and `##` headings or 200+ chars) as a document:
`#` = notebook with **one section** of the same name, `##` = a page, `###`+ = headings
inside the page (owner, same day, after trying a section per `##`: "I don't want
multiple sections, just 1 section"). Parsed with `marked` into TipTap JSON so commands,
tables and links land exactly as written and it works with AI off. Same title
(case-insensitive) → update **to match the paste**: pages matched by title anywhere
(ignoring a leading "3."), pages not in the paste removed — the card counts them before
the user confirms; that's what lets an old layout fold into one section. The server
re-parses on save. *Rejected:* having the AI write the tree (slow on free models,
rewrites content, long docs overflow tool arguments); a section per `##` with `###`
pages (the owner's first try — every section repeated its own title as its one page);
keeping unmentioned pages on update (stale pages from an earlier layout pile up).

**2026-10-23 — Agents start from a code map, not the codebase or all five docs.**
Sessions were told to read ~3,300 lines of docs and still grepped the repo to find files.
`AGENTS.md` §1 now points at the `worknest-codemap` skill (every `app/src` file by feature,
with its doc section) plus task skills/agents; the big docs are read by section. A map
is only trustworthy if complete, so `scripts/check-docs.mjs` enforces it and a Stop hook
runs it with `--hook`, also refusing to finish when code changed but no doc did; it
honours `stop_hook_active`, so it asks once and never loops. *Rejected:* splitting the
docs into many small files (more to keep in sync); generating the map automatically
(file names alone don't say which feature owns a file or where its rules live).

**2026-10-22 — The Kaizen phone link uses a stateless, Tracker-only HMAC token.**
The owner wanted the Tracker (not the whole app) in their Kaizen mobile app, "similar to
SpendWise", with adding. Kaizen already links SpendWise by trading email + password for a
token once, so WorkNest copies that shape (`/api/mobile/connect`, bearer token, CORS `*`).
The token is an HMAC over `userId` + `authVersion` keyed off `AUTH_SECRET`: no table or
migration, and a password reset / account deletion revokes it like web sessions. The
routes call `lib/*` directly with the token's `userId` (route handlers, not server
actions, because a phone can't call actions). *Rejected:* reusing the Auth.js cookie
(the phone would get the whole app); a token table with per-device revoke (more than a
single-user app needs today — add it if per-phone revoke is ever wanted).

**2026-10-22 — Vercel Production builds run `prisma migrate deploy` before `next build`.**
After PR #16 went live without its migration, the owner asked to make it automatic. A
`vercel-build` script (Vercel prefers it over `build`) keeps local builds unchanged. Only
`VERCEL_ENV=production` migrates: a Preview of an unmerged branch must never change the live
schema. A failed migration fails the build, so the last good deploy keeps serving.
Migrations must stay backward-compatible with the deploy still serving during the build.
*Rejected:* migrating in `postinstall` (runs for every install, Previews too); a GitHub
Action (another place to keep the DB secret); keeping it manual (it was forgotten once).

**2026-10-21 — Sticky notes are multi-line and editable; work to-dos are not.**
Owner: Shift+Enter for a new line, and "give option to edit". The text lives in `subject`
(line breaks kept, ≤1000) so the sticky shows it whole; editing rewrites only that field via
`editPersonalTodo`, which matches `personal: true` — the append-only updates are untouched.
Other kinds still collapse whitespace to one line ≤300 (a transform on `createFollowUpSchema`).
*Rejected:* extra lines as a first update (couldn't be edited without breaking append-only).

**2026-10-21 — Personal to-dos are a `personal` flag on `FollowUp` (Task), shown as sticky notes.**
Owner asked for "sticky notes" for personal tasks and a Work/Personal toggle on To-do,
Work by default. One flag keeps tick/done history, dialog, star, delete and search for
free. Personal is kept out of Work Logs, AI summaries and sprint reports (they're work
records); Ask still sees them, labelled personal. The toggle isn't remembered — Work on
every visit, as asked. *Rejected:* a new `EntryKind` (would need a fourth tab and every
kind switch touched); a separate sticky-notes table (duplicates the to-do machinery).

**2026-10-19 — Ask is a tool-calling agent; every Tracker change is confirmed by click.**
Owner: "make it a proper AI assistant". Native OpenRouter tool calls (tested working on
free models) in a loop of up to 4 rounds: search, work logs by date range, Tracker by
status, and create/change proposals. The AI refers to records by number; the server maps
numbers to ids, so it can't touch anything it wasn't shown. Changes come back as cards
and run through the existing Tracker actions on click — same validation and history as
the UI. Chat kept in sessionStorage per user so a reload doesn't lose it. The no-tools
path (one completion + `<items>` block) stays as a fallback for custom models.
*Rejected:* applying changes straight away (free models pick the wrong duplicate);
a JSON "ReAct" protocol of our own (native tools worked); delete via chat (destructive,
owner didn't ask); localStorage (would outlive sign-out on a shared machine).

**2026-10-19 — Ask drafts Tracker items; the user clicks Add (reverses "Ask never writes").**
Owner wants Ask to create to-dos, follow-ups and notes, Tracker first (work logs,
resources, notebooks later). The AI returns an `<items>` JSON block instead of using
tool calls (the free OpenRouter models often lack tool support); the server validates
it (`askProposalSchema`) and the chat saves a draft through the existing
`createFollowUp` action only on click, so a misread date or name never lands silently.
Ask also always sees every open Tracker entry (answers "upcoming"/"overdue" regardless of
wording — before, the word "task" matched old done to-dos and crowded them out) and the
prompt describes its abilities instead of fixed replies. Exact open-Tracker counts are
computed server-side (models miscounted 18 items); "upcoming" includes no-date to-dos
(the Tracker's Upcoming column does); `maxTokens` 6000 because a free reasoning model
cut off at 3000 and the retry doubled the wait. *Rejected:* saving straight away
(free models misparse dates/names); OpenRouter tool calling; canned answers for
"what can you do".

**2026-10-19 — Ask doesn't read stored work-log summaries; overdue is computed.** Owner
asked "What's overdue?" and got two to-dos done on 7 Oct, quoted from the 6 Oct log's
AI summary ("Overdue: push AI module…"). Summaries are a snapshot that goes stale when a
to-do is ticked later, and Ask already reads the raw log + live Tracker, so the summary
is dropped from Ask's search and text. Open entries past due get "(OVERDUE)" and the
prompt says only those count. Summaries now write "(since done, 7 Oct)" and show the
regenerate hint when a day's to-do was finished after the summary. *Rejected:*
auto-regenerating every affected summary on tick (an AI call per old log).

**2026-10-17 — Ask your workspace: read-only AI chat, keyword retrieval.** Owner asked
for a chatbot bottom-right; PRD §7 widened to allow it. Answers only from the user's
records with numbered sources; never writes. Retrieval is Postgres `ILIKE` + word-count
ranking (nothing to keep in sync, fits the free models' small context), topped up
with open Tracker entries + latest logs so broad questions work. Chat is client state
only (not stored). *Rejected:* pgvector embeddings for v1 (setup + sync cost; revisit if
synonyms matter), sending the whole account to the AI, a full chat page.

**2026-10-17 — To-do done/reopen is written to the timeline.** `completedAt` is cleared
on reopen, so it can't hold history; a `FollowUpUpdate` ("Marked done"/"Reopened",
plain note, no doc) keeps every tick, append-only like "Nudged". Recognised by
`isStatusNote` (`lib/rich-text.ts`) so previews skip them. Old Work Log days keep the
to-do's state *as it stood* (due/overdue) but render it done once finished later.
*Rejected:* a synthetic timeline row from `completedAt` (lost on reopen); a new column.

**2026-10-15 — Work Logs browses earlier sprints again (reverses "current sprint only").**
Owner: "there is no way to check previous sprint". ‹ › arrows beside the sprint eyebrow
step one sprint back/forward (never past the current one); the sprint is derived from
`?day=`, so the deck's `replaceState` keeps working unchanged and a shared day link opens
the right sprint. The page now loads logs by the sprint's date range (was the latest 50,
which would miss older sprints). `SprintDeck` is keyed by sprint start so the open day
resets on navigation. *Rejected:* a separate `?sprint=` param (two params to keep in
sync with the deck's URL mirror); a sprint dropdown (Reports already has one; arrows fit
the header).

**2026-10-15 — All large text fields get the full editor, still stored as Markdown.**
Owner: "all big description fields" should allow images, links and files. Work Log / Ticket
fields already used `MarkdownEditor`; it gained the toolbar, links, uploads and Markdown
paste, and Resource + Achievement descriptions switched to it. Keeping Markdown in the
existing text columns avoided a migration and kept AI summaries/reports readable.
Uploads from these fields use the Tracker upload table but never get a `followUpId` (see
the orphan gotcha). Notes notebooks already had their own editor. *Rejected:* TipTap JSON
columns on every model; the Quick log review boxes (AI draft text, short-lived).
Notes "Add page/section" buttons are tinted instead of white.

**2026-10-15 — Tag capsule colours come from a local brand table, not an API.** Owner asked
for tag colours "related to the tag, use some API". An external lookup would send every
tag name to a third party and miss made-up tags (`vibe-coding`), so `lib/tag-colors.ts`
holds Simple-Icons-style brand colours for common tech tags plus a hashed fallback; the
capsule mixes the colour so contrast holds. *Rejected:* Simple Icons CDN at runtime; one
accent for every tag.

**2026-10-15 — Tracker updates are rich text, with uploads in Postgres.** Owner wanted
paste-with-formatting, a full toolbar and image/file uploads. Reused the Notes TipTap
schema and stored `doc` JSON beside a server-derived plain-text `note`, so every existing
reader keeps working. Uploads follow the work-log attachment pattern (Postgres bytes,
owner-only route, inline only for script-free types) but cap at 4 MB for Vercel's ~4.5 MB
request limit. Images render only from `/api/tracker-files/`, so pasted web images
(hotlinks, tracking pixels) are dropped. Today lists to-dos before follow-ups.
*Rejected:* Vercel Blob (new service + env config; owner didn't choose when asked);
storing HTML (would need sanitising on every render); replacing `note` with the doc.

**2026-10-14 — Resources follows the owner's list mockup.** Tabs + two-column cards gave
way to a Type/Tags side column and one list of rows with initials tiles, a sort menu and
an underline search. Tile colours (ink, teal, amber) are fixed per title by a hash, so a
resource keeps its colour. *Rejected:* the per-type "Add <type>" button (not in the
mockup — Add resource preselects the current type); the mockup's "[Resource 5]"
placeholder row.

**2026-10-14 — Tracker becomes two columns (Today | Upcoming), add field beside the title.**
Second mockup the same day replaced the side "at a glance" column: no side panel, the
add field sits beside the title, tabs + search on the top line (owner: "only add tabs on
top"). Follow-ups split Needs you | Waiting; Notes split composer | notes. *Rejected:*
"See full calendar →" from the mockup (no calendar view exists); dropping search (kept
compact beside the tabs since `#tag` chips rely on it).

**2026-10-14 — (superseded the same day) Tracker side "at a glance" column, collapsed finished groups.**
Supersedes 2026-10-12's "no summary column" and "finished always visible": the owner sent a
mockup with Today / Upcoming (day buckets) / *Completed today · Show*, and a right column
(At a glance, Waiting on people, Notes). The owner first asked for a dark column, then
had the colour removed — it sits on the page. Notes got a real composer and the latest
update on each row; the entry dialog is two columns (form | history). Formatting is a
Markdown subset kept in the plain-text `note` so search, AI summaries and Work Logs keep
reading it unchanged. *Rejected:* TipTap JSON in updates (every reader would need to parse
it); the dark side panel; `@person` parsing in the to-do field (shown in the mockup's
placeholder, not built).

**2026-10-14 — Resource types are compared by their on-screen name.** Built-in *Website*
renders as "Websites", so a custom *Websites* made two identical tabs. `resourceTypeKey`
(the displayed plural, lower-cased) now dedupes the Profile list (client toast + server
`cleanValues`) and merges tabs on Resources; editing a stray resource saves it under the
list's spelling. Code/URL behaviour is keyed the same way so a custom "Commands" acts
like *Command*. Resources also gained an **All** tab (default; tag clicks go there).
*Rejected:* a data migration renaming types (the user owns their list's spelling).

**2026-10-14 — Primary navigation is a full-width sticky top bar, superseding the
bottom dock.** Section links are centred on desktop and use one dark-bar treatment; the
current page is a white underline instead of a white pill. Five labelled items plus the
account avatar fit on phones, with Favourites in the mobile account menu. The account
menu opens downwards. *Rejected:* keeping the floating bottom dock; an active white pill;
squeezing Favourites into the phone bar.

**2026-10-12 — Tracker prioritises the actual record over dashboard-style counts.**
The decorative summary column was removed, leaving one readable full-width queue. Latest
notes/updates stay visible on rows, and finished entries remain visible in completion-date
groups; completed to-dos sit before future work. Resources uses its selected type tab as
the only type heading, and Work Log to-do titles wrap instead of truncating. *Rejected:*
hiding completed work behind a count at the page foot; repeating the selected resource
type as a second heading; requiring a dialog merely to read the latest note.

**2026-10-11 — Local and live are distinguished by an ignored environment switch.**
`WORKNEST_LOCAL=1` in Git-ignored `app/.env.local` displays a full-page tint/frame and
large `LOCAL DEVELOPMENT` ribbon on every React route. The actual tint and accent
colours are also stored only in the ignored environment file. Vercel receives none of
the variables, so production cannot show the treatment through source deployment
alone. *Rejected:* hostname detection (preview/custom domains drift); a tiny badge;
committing a local colour or permanent development banner.

**2026-10-11 — Page-load choreography varies by route family, never by scroll.**
GSAP gives Tracker/Notes an editorial vertical sequence, Resources/Favourites soft
depth, Admin/Profile lateral console panels, workflow pages alternating compact motion,
and document routes a quiet settle. Every family begins above the resting position and
proceeds in reading order. Work Logs keeps its dedicated date-card sequence without a
second generic animation. Reduced-motion shows everything immediately. *Rejected:* one
animation everywhere; a whole-page "popup"; scroll-linked/observer animation; layout-property animation.

**2026-10-11 — Mobile navigation is capped at five labelled destinations.**
At phone widths, Work Logs, Tickets (when enabled), Tracker, Notes and Resources stay in
the bottom dock; Favourites remains reachable from the floating account menu. The shell
reserves dock + safe-area clearance, and the Admin page uses compact two-column totals,
a bounded account directory, a non-collapsing identity header and full-width actions.
This follows the ui-ux-pro-max five-item bottom-nav limit while keeping labels and 44px+
targets. *Rejected:* six 11px labels squeezed across 320px; icon-only navigation;
horizontal page scrolling; hiding Favourites entirely.

**2026-10-11 — Admin account management is explicit, server-guarded and confirmation-heavy.**
`User.role` defaults to User; `/admin` calls `requireAdmin()` before every cross-account
read/mutation. Admins may reset another account's password, erase its entire workspace,
or delete it; destructive calls require the exact target email, self account deletion /
reset are blocked, and the last Admin cannot be deleted. Password changes/resets bump
`authVersion`, so every old JWT stops authenticating. Whole-workspace erasure is the one
explicit exception to append-only history. *Rejected:* per-history-row admin editing;
revealing/generated passwords; client-trusted roles; silent one-click deletion;
impersonation; keeping old sessions alive after a password reset.

**2026-10-11 — WorkNest is installable, but its service worker never caches private pages.**
The owner wanted a mobile web app install option. The account menu now uses the native
Chromium prompt when available and gives Add-to-Home-Screen steps on iOS/other browsers;
the manifest starts the standalone app at Tracker. The service worker caches only a
static offline screen and its icon, so a shared phone cannot reopen a stale signed-in
workspace from the WorkNest cache. *Rejected:* offline-caching authenticated pages
(privacy and stale-data risk); an install button that works only in Chromium.

**2026-10-11 — Teal & Ink app-wide, one page header, one fluid type scale.**
Owner: Favourites to their screenshot, Tickets "which suits my site", every page right
at mobile/tablet/desktop, "some fonts are too big, some too small". Page titles ranged
30 / 44 / 64 / 72px across pages and the leftover slate band + sky accent clashed with
the teal pages. Now: `PageHead` (+ `SearchPill`, `UnderlineTabs`, pill classes) on every
list page; `.page-title` 32→56px everywhere (Work Logs' `.wl-title` matches); the
`.app-shell` palette itself is Teal & Ink (so document pages, dialogs and MUI match);
text floor 12px; inputs 16px on phones (iOS zoom); shared controls have 44px phone
targets. The hero count shrank on phones (150→80px) — the mockup size swallowed half
the screen. Auth form headings use 32px on phone/tablet. *Rejected:* restyling `PageBand`
per page (keeps two header systems); dropping the Tracker hero size on desktop (it's the
mockup's signature). Tickets: underline status tabs replace the dropdown; list before
the ticket on phones; the viewport-fit (`.wl-fit`) is gone — the list sticks instead.

**2026-10-10 — Resources follows the owner's screenshot in the same family.**
Underline type tabs replace the facet sidebar (with an "All types" menu so a long type
list stays reachable), open two-column cards replace the bordered masonry. Edit/delete
weren't in the screenshot; they sit beside the star and appear on hover from md. Card
initials come from the title (a ≤2-letter first word as-is, else first letters of two
words). *Rejected:* dropping edit/delete from cards (no other way in).

**2026-10-10 — Tracker and Notes use layout "F" from the owner's redesign canvas.**
Owner picked "F" (Tracker To-do / Follow-ups / Notes artboards, then a Notes screenshot)
and asked for it "same how it's there in F". Both pages drop `PageBand` and the list+panel
split: title + pills + search, a summary column with one huge count, a numbered queue (or
the bookshelf). Colours reuse the Work Logs deck tokens (`.wl-deck, .tk-focus`) instead of
the mockup's near-identical hexes, so the two pages match each other. Choices the mockup
didn't spell out: an entry opens in a dialog at every width (no detail panel); "Got it"
closes a follow-up; "Mark nudged" appends a "Nudged" update and clears the nudge date;
follow-ups that replied get a "Your turn" group; a new note is title + tags only (text
goes in as updates); the notes tag-filter row and *Group by tag* were dropped (tag chips
on rows search `#tag`). *Rejected:* keeping the right-hand detail panel (not in the
mockup); exact mockup hexes as a third palette.

**2026-10-09 — AI summary + title regenerate in the background when you leave the editor, only if the content changed.**
Owner: generate the title too, in the background after closing the log, and next time
only if something was added; the summary should cover tickets, work done, to-dos,
follow-ups and notes, not meetings. A `sendBeacon` on unmount/`pagehide` hits a route
handler that answers 202 and works in `after()`; `aiInputHash` (SHA-256 of the AI's input
text) skips unchanged logs, so it costs nothing to reopen a log. The AI only retitles a
default or AI-written title (`titleGenerated`); a typed title is the user's. *Rejected:*
regenerating on every autosave (cost, churn); comparing `updatedAt` (misses child-row and
Tracker changes); one JSON call for title + summary (free models break JSON more often).

**2026-10-09 — Work Logs is the "sprint deck" from the owner's mockup, with its own palette.**
The owner supplied a pixel mockup ("same to same"): day columns that open into the day,
a quick-log bar, teal/ink colours. The palette is scoped to `.wl-deck` so the rest of the
app stays Slate & Sky. Selection is client state (all of the sprint's logs are loaded) so
the column grow can animate; `?day=` is mirrored with `replaceState`. Not built from the
mockup: the bottom dock nav and ⌘K "Jump to a day or ticket" search (shell-wide; search
doesn't exist), meeting times (no field) and "Siddharth to action" owner chips (no data).
*Rejected:* server-rendered selection via links (no animation); `PageBand` on this page.

**2026-10-09 — Navigation is a bottom dock; no top bar. Work Logs shows the current sprint
only, and the day card is Summary · To-dos · Follow-ups · Notes.** Owner: the page didn't
fit the screen, "remove the nav bar from top" (then the brand/account row too), current
sprint only, and the card should show the summary plus the Tracker's three lists for that
day. Tickets, meetings and work done moved off the card (View full log has them). The
account menu sits at the dock's end (opens upwards); on phones it floats top-right so the
six labels fit. *Rejected:* keeping a slim top row for brand + account (owner removed it).
Follow-up the same day: the counts line became a "Jump to a day or ticket" search, the
quick-log bar was removed (so Quick log currently has no button anywhere), empty card
sections are hidden, and the card's date/actions share one row with smaller type.

**2026-10-09 — No shadows or tinted boxes on the page; Tracker rebuilt as list + panel.**
The owner rejected the Tracker (band on top of the old pill strip, underlined tabs and
pastel kanban — three styles on one page) and asked to "remove bg box shadows and all".
In-page shadow tokens are `none` in `.app-shell`; panels and inner boxes are white with
`--c-border`. Floating layers (menus, toasts, dialogs) keep `--sh-md`/`--sh-lg` so they
don't blend into the page. Tracker now follows Work Logs/Tickets: tabs as pills in the
band, list panel left, detail panel right (Needs you by default; the entry or new-item
form inline from `lg`, a dialog below it). Follow-up rows lost the Got reply / Close
quick buttons (both live in the panel). *Rejected:* keeping the kanban; the horizontal
Needs-you pill strip; removing shadows from menus/dialogs too.

**2026-10-09 — The nav is sections + account only; Quick log lives in the Work Logs header.**
Owner asked to remove the date and the Quick log button from the bar. Quick log keeps an
entry point as a band button on Work Logs (`QuickLogButton variant="band"`). Every list
page uses the shared slate `PageBand`; band fields are MUI (`tone="band"`).

**2026-10-08 — Workspace palette is Slate & Sky; white page; visible borders; dark slate top bar.**
The owner reviewed a redesign canvas (18 palettes) and picked Slate & Sky: chrome
`#1e293b`, accent sky `#0369a1` (white 5.9:1), text `#0f172a`, page `#ffffff`, borders
`#94a3b8` ("borders dark so sections are clearly visible"; no grey boxes behind
sections). The top bar is dark slate with the current section as a white pill; primary
buttons are the sky accent (was ink). Status hues unchanged. The page-by-page layout
redesign (kanban Tracker, timeline Work logs, …) follows on branch
`feat/slate-sky-redesign`. *Rejected:* Emerald and 16 other palettes; the white header
with blue underline (2026-10-03).

**2026-10-08 — Quick log: choose a type → paste → review → apply; AI drafts, code matches, nothing saved before Apply.**
The owner wanted to paste one end-of-day dump and have the log, tickets and follow-ups
created or updated. On free `openrouter/free` models (any free model per request) exact
data is unreliable, so the AI only splits text into JSON; code resolves ticket keys
(`1233` → `ASU-1233`, ambiguity → picker), meeting cards, people and channels; the user
reviews every row. Same-day re-apply appends instead of overwriting the one
`TicketWorkUpdate` per log. To-dos fall back to one per line when AI is unavailable
(a deliberate, labelled exception to "AI only"). Follow-ups found in a work log are
unticked suggestions. *Rejected:* a chatbot (multi-turn context on random free models,
more calls, mistakes hidden in replies); letting the AI write directly; overwriting
same-day text on re-apply.
2026-10-08 follow-up: the first real run (free model) used the heading "For Asu meeting"
as the notes and missed that one heading named two meetings. Fix: the prompt now
defines headings, shows one worked example (small models copy examples better than
rules), and a **Use template** button gives the text headings the model reads reliably.

**2026-10-07 — Tracker opens with concrete work needing attention, not a count sentence.**
The owner wanted to see what to do immediately. The first card now combines overdue/today
to-dos with replies to answer and follow-ups due for a nudge; rows open directly and group
links lead to the full lists. Each group previews four rows to keep the page balanced.
Notes remain out because they have no due/action state.

**2026-10-07 — Work-log To-dos lead the detail side rail and both groups count as AI-summary content.**
The owner wanted the day-specific Tracker context visible before attachments instead of after
the main timeline. Completed-that-day and overdue/not-done items are both sent to OpenRouter;
either group can now trigger summary generation even when the log has no other written content.

**2026-10-04 — Phone type scale steps up one notch; 16px phone gutter; 16px form fields.**
User asked for the whole site to read well on phones. An audit of every page at 360/375px found
no sideways scrolling but 11–14px body text, 12px page gutters, fields under 16px (iOS zooms on
focus) and 20–28px tap targets. Fix is global, not per page: the type scale moved to a separate
non-inline `@theme` block and `@media (width < 48rem)` raises 2xs→md by one step; fields get
`--text-lg` (16px) there; main/nav gutter `px-4`; `.tap-area` for text-like controls.
*Rejected:* scaling the root font-size (also grows spacing and breaks fitted layouts);
per-component font classes (hundreds of call sites).

**2026-10-04 — One colour for note block headings; darker topic dividers.** The user tried a different colour per block (Definition blue, Example orange…) and asked for the Definition blue everywhere instead; the faint 1px `--c-border` line between topics was too light to tell topics apart, now 2px `--c-border-strong`. *Rejected:* per-block colours (`data-tone`).

**2026-10-04 — Note jumps use our own frame-by-frame scroll, and lazy pages wait for it to land.**
A 228-page imported notebook made topic jumps stutter (~10fps: every page flown past mounted a
TipTap editor, and the whole reader re-rendered for each heading crossed) and land off target
(pages mounting after a native smooth scroll moved the heading; the old fix re-aimed with a
visible snap). `smooth-scroll.ts` re-reads the target each frame, sets `isJumping()` so
NoteViewer/PageEditor skip mounting mid-flight (they mount on `NOTE_SCROLL_END`), and holds the
target until it stops moving. The reader's page column is memoised and its active-heading
tracking pauses mid-jump. The editor now lazy-mounts each page's editor near the viewport.
*Rejected:* native `scrollTo({behavior:"smooth"})` + re-aim (snaps); mounting everything up front
(edit page unusable at 200+ pages).

**2026-10-03 — Homepage: one section per scroll via native CSS snapping (final, after three tries).**
User wants each scroll to move exactly one section, without waiting. Tried in order: CSS
mandatory snap (felt jerky — mostly the ~30 always-running loops and repainted art, since fixed:
off-screen loops paused, animated art layer-promoted), a JS pager (locked between glides — "I
need to wait"), free scrolling (not one-per-section). Now `scroll-snap-type: y mandatory` +
`scroll-snap-stop: always` on desktop (≥900×560): the browser blends snapping with trackpad
momentum, so nothing locks. Phones scroll freely. *Rejected:* JS wheel paging (waits); free scroll.

**2026-10-03 — `/banner` retired.** It was an unlinked review route for the old "Quiet Studio"
homepage and the only thing keeping the portfolio components, `banner.css`, GSAP and the old
photos alive. Removed with all of them (code stays in git history). *Rejected:* keeping it.

**2026-10-03 — Ticket status badges are all tinted, told apart by hue.** User found mixed
solid/tinted badges confusing. Every stage is light tint + soft ring + dark label; hues: In
progress blue, Sent to QA orange, Ready for production pink, Released muted ink, Done green.
*Rejected:* the earlier "solid = with you, tinted = with someone else" rule.

**2026-10-03 — The logged-in app uses the homepage palette (supersedes charcoal/teal/navy).**
User: one palette everywhere. `.app-shell` `--c-*` tokens now carry the homepage ink/muted/page
colours and its tones; text and fills use deeper shades of the same hues so everything stays
≥4.5:1 (blue `#4562c9`, pink `#b8395f`, red `#c43e3e`, orange `#9a560f`).
Primary chrome is ink (the homepage's dark pills); accent **blue** (purple was tried first
and rejected the same day — don't bring it back); no tint behind the active nav tab; success stays green (no
green on the homepage, but "done" must read as done). Also remapped: header chrome, work-log
hero fields, MUI theme, icon colours (`--c-ic-*`), note fallback colours. *Rejected:* the raw
pastel tones for text (fail contrast); mixing tones with ink (muddy, esp. pink).

**2026-10-03 — Homepage entrances replay on every arrival, from either direction (reverses
"PortfolioReveal plays once" for `/`).** User: scroll up/down animations weren't consistent —
once-only GSAP reveals, load-only hero keyframes, nothing on the way back up, and a fast flick
could skip a screen. Now `ScreenMotion` marks each `.home-screen` `data-active` when it comes
12% into view (with `data-dir` up/down) and clears it only once under 2% is visible; CSS rises
(or drops) `[data-anim]` items in with a stagger (`--i`) and restarts hero/recap keyframes;
(snapping was briefly removed, then restored — see the one-section decision above). Activation is synchronous
(style flush, no rAF). `PortfolioReveal` was deleted with `/banner`. *Rejected:* JS wheel-hijack
full-page scroller (accessibility, trackpad inertia); per-element once-only reveals.

**2026-10-02 — Homepage keeps two fonts (serif display + Plus Jakarta Sans text).** Tried DM
Serif Display for all text; the user reverted it the same day. *Rejected:* one-typeface page.

**2026-10-03 — AI recap section is a "big headline + centre character" poster.** From the
user's reference: a huge one-line headline over a rule, then a bottom row standing on the
screen edge (the kicker/pill and the two facts were removed 2026-10-03) — two
tilted spines (Notes, Summary) with an "AI" sticker | a 3D male character at the centre over a
purple glow (fades in only — the user rejected hover tilt/zoom/float) | a pitch line + "Start writing" CTA with a
self-drawing squiggle. Character: the user's own full-body 3D render (pink hair, glasses, hoodie,
teal brush strokes behind) at `public/home/recap-avatar.webp`; its cream background was cut out
with a sharp script — near-cream AND warm pixels removed everywhere, so the cool-white sneakers
survive (991×1338 source → 1200px tall WebP, ~180 KB). A Fluent 3D emoji stood in briefly. *Rejected:* tilted
paper cards, gradient aurora/glass cards, white cards, card-less timelines, a three.js robot,
the user's own boy render (they wanted a male adult like the reference).

**2026-10-02 — Banner people are in, drawn with DiceBear Avataaars (supersedes "no people" below).**
The user explicitly wanted the banner's human avatars. No 3D renders exist and none may
be downloaded/invented as photos, so the four are illustrated with `@dicebear/core` +
`@dicebear/collection` (MIT; Avataaars art free for commercial use), generated on the
server — no image files, no runtime network. Display serif switched from Playfair to
DM Serif Display to match the banner's sturdier letterforms. Login/register were first
a copy of the hero; the user wanted them distinct, so they now use an app-preview collage.
Features dropped cards for a people lineup; AI recap became a notes → summary → report flow.

**2026-10-02 — New homepage from the user's "Take it to the next level" banner.**
Serif display (Playfair Display, added just for `/`), word chip + italic connector +
outlined pill, scribble circle, doodles, four colour shapes. The banner's shapes held
3D avatars; we have no such assets and PRD forbids invented people, so the shapes hold
the app's four areas — real avatars can drop into the same shapes if the user supplies
them. Headline adapted to the product: "Keep it / all · in · Let's start / one / place."
The old photo page stays at `/banner`. *Rejected:* stock/AI avatar images.

**2026-10-02 — No AI on resource descriptions (tried and removed the same day).**
An AI pass that wrote/rephrased a new resource's description on first save was built
and then removed at the user's request — they didn't want it. Don't re-add it unless
asked. (The URL was never fetched; that SSRF concern still applies to any future idea.)

**2026-10-02 — AI or nothing: removed every code-built fallback for summaries and reports.**
The user doesn't want rule-built text standing in for AI. No key → the summary card and
Reports page say AI isn't set up (link to Profile) and generate nothing; a failed
request → the reason is shown (`AiFailure` → `AI_FAILURE_MESSAGE`, action error code
`AI_UNAVAILABLE`) and nothing is saved. Rows saved earlier without a `model` were
code-built; they're hidden, not deleted. Supersedes the "entry-built fallback" parts of
the decisions below. *Rejected:* keeping the fallback behind a toggle.

**2026-10-02 — Report clipboard HTML uses literal doc styles (raw hex/pt) — a deliberate token exception.**
`reportToHtml` copies the Google Doc's own inline styles (Arial, 20/14/15/14/11pt, band
`#e6f0fa`) so a paste matches the user's existing reports. It's document content for
the clipboard, not app UI; the on-screen preview still uses tokens. Meetings are kept
out of reports at the user's request (AI may use them as context only).

**2026-10-02 — Reports = the user's own "5-15 Report" doc format, one stored report per sprint.**
Format copied from the user's Google Doc so the output pastes straight in: title + date
line written in code, body (Completed This Week / Problems or Blockers, `###` groups,
bullets) from AI or built from logs. Copy uses `ClipboardItem` with `text/html` (taken
from the rendered TipTap DOM) so Docs keeps headings and bullets. AI output is kept only
if it has both section headings. *Rejected:* per-day lists (the doc groups by
ticket/topic); generating on page load (each AI call spends free quota).

**2026-10-02 — OpenRouter key lives in Profile, encrypted with a key derived from AUTH_SECRET.**
The user wanted to paste the key in the app rather than edit `.env`. Stored with
AES-256-GCM (`lib/secret-box.ts`), only the last 4 characters are ever sent to the
browser, and it's checked against OpenRouter's `/api/v1/key` before saving (only a
401/403 blocks the save; network trouble doesn't). The user's key beats the env key.
*Rejected:* plain-text column (public repo, hosted DB); a separate encryption env var
(one more secret to manage for a single-user app).

**2026-10-02 — Work-log summary: AI via OpenRouter (free models), auto-generated once.**
Reverses the "no AI" call below at the user's request. `openrouter/free` by default
(free models are rate-limited, ~50 req/day without credit, and change often), with the
entry-built summary as the fallback when the key is missing or a call fails — the
button always produces something. Auto-generate fires once, on the first *view* of a
log with content, not on first autosave: autosave runs on every pause, so "first
save" would summarise a half-written log. Regenerate stays manual. Log text is sent to
OpenRouter and the model's provider. *Rejected:* summarising on every save (quota,
noise); a separate AI button next to the built summary.

**2026-10-02 — Work-log summary is assembled from the user's entries and stored on the log.** *(Superseded above for the AI part.)*
The user wanted a summary to read when reopening an old log. PRD keeps AI summaries
out of scope, so `buildWorkLogSummary` rearranges and clips what was typed (never new
prose). Stored in `WorkLog.summary` so it shows instantly; staleness = `updatedAt >
summaryGeneratedAt`, which is why `saveWorkLogSummaryRow` writes `updatedAt` back
unchanged. *Rejected:* Claude-written prose (API key, cost, sends log text out);
compute-on-view without saving.

**2026-10-02 — Resource-type icons: picked in Profile, else guessed from the name.**
Custom types all showed one generic glyph. `UserList.icons` (JSON, ResourceType only)
stores `"library:Name"` from the existing notes icon index (`NoteIconPicker`, new
`align`/`placeholder`/`triggerClassName` props); `components/resources/type-icon.tsx`
resolves picked → regex guess → bookmark and is fed by a React context. Saving an
icon may create the row, so "customised" now means values differ from the defaults
and Reset updates values instead of deleting the row. `ListCard` dropped
`overflow-hidden` so the picker can escape the card. *Rejected:* a curated lucide-only
set (no brand logos in lucide 1.x).

**2026-10-02 — Resources have one Description box.** The user didn't want both
Description and "Notes or details". Non-code types now edit only `description`;
legacy `content` is folded into it on edit (saved back with `content: ""`). Command /
Snippet keep `content` because it *is* the item. *Rejected:* a data migration
rewriting every user's resources.

**2026-10-02 — (superseded 2026-12-10) Note reading view is a continuous, all-open document (`NoteReader`).**
The user asked for topics never to collapse and the section name to stay visible
while reading that section. So: no accordion; one column with every page; a sticky
"section › page" bar driven by an IntersectionObserver over section openers and pages
(`rootMargin -130px` top to clear header + bar; anchors `scroll-mt-32`); a left
sidebar listing all topics with `sticky top-0` section names inside its own scroll
box. Page editors still mount lazily (NoteViewer), so long notes stay fast.
`NoteTableOfContents` was deleted. *Rejected:* exclusive `<details>` accordion
(closed sections); one section per URL (`?section=`) — hid the other topics.

**2026-10-01 — Achievements are their own page, `/achievements`, linked from the
account menu, with their own file table.** First shipped as a Profile section; the
user wanted it in the account dropdown instead and disliked the card design, so it
became a year-grouped timeline page (same day). Not in the primary nav (rarely edited).
Certificates are a separate `AchievementFile` (bytes in Postgres, same 10 MB cap and
download rules as work-log attachments) because `WorkLogAttachment` requires a work
log. Type is free text with fixed form suggestions (no `UserList` kind yet).
*Rejected:* a primary-nav item; a Profile section; reusing `WorkLogAttachment` with a
nullable `workLogId`.

**2026-10-01 — Profile shows one section at a time; list order is drag-and-drop.**
The long all-in-one page was hard to scan. A grouped menu opens one section;
ordered lists use `framer-motion` `Reorder` (same as the Notes editor) with a grip
handle that also takes ↑/↓ for keyboard users. *Rejected:* ↑/↓ buttons on every row
(noisy); a new DnD library (framer-motion already ships `Reorder`).

**2026-10-01 — Dropdown options and tag vocabularies are user lists (`UserList`).**
Channels and resource types became free-text columns (enums can't take user values);
default meetings, projects and tags read the same table. No row = built-in defaults,
so nobody needs a backfill. Removing an option never rewrites records; only tag
*delete/rename* edits items, and says so. *Rejected:* one row per option (ordering +
"customised vs default" get awkward); a shared tag list (user wanted Notes and
Resources separate).

**2026-10-01 — Tracker is three to-do-style tabs; Ideas merged into Notes; follow-up
"replied" is derived.** The single mixed board (four kinds, one form, six groups) was
confusing. Now: To-do / Follow-ups / Notes tabs, each with a one-line add row. A
follow-up's Waiting/Replied state comes from `FollowUpUpdate.fromThem` on the newest
record, so it stays append-only and can't drift. *Rejected:* a stored `replied` status
column (would need its own edit path and could disagree with the history); keeping
`Idea` (user treats ideas and notes as the same thing).

**2026-10-01 — Workspace nav bar is white in the site palette** (charcoal text, navy
labels, teal active underline, teal brand tile). Navy and then charcoal were both
rejected by the user as not matching the pages. Scoped to `.app-header` by re-pointing
`--c-sidebar-*` there, so navy primary buttons are unchanged. Tracker tones were also
pulled back to teal/navy (plus danger red for overdue). *Rejected:* changing
`--c-sidebar` globally (recolours every primary button); dark bars.

**2026-09-30 — Workspace navigation is navy; non-homepage pages use no neutral grey
shades.** The page remains white, while teal/navy-derived surfaces and borders replace
the brief grey treatment across workspace and auth pages. Active navigation uses a
white underline for contrast. The homepage is explicitly unchanged because its
`--pf-*` palette is independently scoped.

**2026-09-30 — Primary navigation is a neutral bar with an active underline
(superseded later the same day by the navy bar).** The
filled sliding capsule was removed. A grey bar separates navigation from the white
page, while a teal underline marks the current section on desktop and mobile.

**2026-09-30 — The workspace uses the complete five-colour palette (superseded later
the same day when neutral grey was removed).** White remains
the page canvas; charcoal is primary text; grey (`#d9d9d9`) now supplies neutral
surfaces and decorative edges; teal marks interactions and functional boundaries;
navy carries strong chrome and accent text. Tints are derived from those colours.

**2026-09-29 — One-command setup: `npm run dev` on a fresh clone does everything.**
`scripts/setup.mjs` (zero deps, runs before `npm install`) is idempotent and runs on
every `npm run dev`, so pulling new migrations or a changed lockfile self-heals. It
seeds **only when the `User` table is empty** because `seed.ts` deletes all users.
The seed's email became `SEED_EMAIL` (setup writes `demo@worknest.local`) so the
public README doesn't publish the owner's address; unset, it still falls back to the
owner's email so the existing `app/.env` behaves as before. Verified on an isolated
fresh copy (separate container/port): 22 s to a seeded DB, sign-in works, re-run skips
everything. *Rejected:* a shell script (not portable to Windows), `prisma migrate dev`
in setup (can prompt/create migrations), auto-seeding a non-empty DB.

**2026-09-29 — Tracker: colour on labels, not on surfaces.** The owner found the
pastel group headers/borders (each tone mixed 10–40% into white) and the teal-tinted
quick-capture bar unattractive. Cards, headers and borders are now neutral; tones stay
on icon tiles, date chips and kind chips. Chip text is deepened with 20% ink because
the red/amber/green tones measured 4.1–4.4:1 on their own tint.

**2026-09-29 — Resources keeps a distinct colour per type.** The layout pass had put
all 10 types on the single teal accent (taste skill "one accent"); the owner preferred
the colour coding and it was restored the same day. The one-accent rule covers UI
chrome only — see Design-System.md §10 rule 1a.

**2026-09-29 — Layout polish pass against taste-skill, ui-ux-pro-max, Vercel
guidelines and Linear's DESIGN.md.** Targeted fixes, not a redesign (redesign skill:
"improve what's there"): palette and fonts kept (Geist + Geist Mono is the taste
skill's own recommended pairing). Dials for the app: variance 5, motion 4, density 7.
Changes: 64px single-line nav; page titles 24→30px / 600 (were 30→36px / 750);
per-level heading tracking; 42 dead `sm:` classes → `md:`; `window.confirm` →
`ConfirmationDialog`; `…` not `...`;
meeting-tab indicator moves by transform. *Rejected:* ui-ux-pro-max's generated system
(Caveat/Quicksand, storytelling pattern, zinc+blue — built for marketing pages);
Phosphor instead of Lucide (taste suggestion, but a swap across every screen for no
functional gain); noise/grain textures (wrong for a dense tool).

**2026-09-29 — Palette switcher tried and removed; the teal/navy/charcoal palette stays.**
Two alternative palettes were trialled the same day under a Profile → "Website
settings" section — **Harbor** (cream `#f2f2ec`, indigo `#2a2548`, sky `#5aa8c4`,
graphite `#57575a`, mustard `#ecbb55`, sage `#bbbda8`) and **Blossom** (blush
`#fff7f6`, ink `#26262f`, coral `#e56a67`, green `#3d8250`, yellow `#f2cf45`, dusty pink
`#e0d6d7`) — as inline `--c-*` overrides on `.app-shell` chosen via a `wn-palette`
cookie. The owner chose to keep the original, and all of it (switcher, section,
cookie handling) was removed. If palettes come back, that token-override approach
worked cleanly; Harbor's sky blue needed deepening to `#2f7f9c` for white button text.
A browser that tried it may still hold a harmless, ignored `wn-palette` cookie.

**2026-09-29 — MUI popups portal into the open dialog.** Dropdowns inside `Modal`
were invisible: MUI portals to `<body>`, below the top-layer `<dialog>`. Theme
defaults in `mui-provider.tsx` now portal `MuiPopper`/`MuiPopover` into the open
`dialog:modal` (fixed strategy so it isn't clipped). Consequence: `Modal`'s backdrop
close now also requires the pointer *press* to start on the backdrop (see Gotchas).
*Rejected:* `disablePortal` per field (lists clipped by the dialog's overflow) and
swapping native `<dialog>` for MUI Dialog (loses the platform focus trap/Escape).

**2026-09-29 — Resources are editable; type + tags are searchable.** Edit reuses the
add form prefilled (`updateResource` already existed). Type is a searchable
Autocomplete; tags use the new `TagInput`, suggesting the user's existing tags
(derived client-side from the loaded resources, no extra request). Tags normalise to
lowercase so "AWS" and "#aws" don't fork.

**2026-09-29 — Project docs consolidated into six root files.** The old `memory/`
folder, `agents/` role files, `.claude/` / `.codex/` / `.agents/` skill bundles,
`app/PRODUCT.md`, `app/DESIGN.md`, `office/` monitor and `skills-lock.json` were
removed by the owner. Replaced by `PRD.md`, `Design-System.md`, `Architecture.md`,
`AGENTS.md` (+ `CLAUDE.md` → `@AGENTS.md`), `Memory.md`, `skills.md`, rebuilt from the
current code. Where old notes disagreed with the code, the code won.

**2026-09-28 — Geist is the app UI face.** Crisp neo-grotesk with real Medium/SemiBold
steps keeps hierarchy at dense 13–14px. Geist Mono for IDs/timestamps/code. Plus
Jakarta Sans stays for public pages only. *Rejected:* keeping Plus Jakarta everywhere.

**2026-09 (late) — Light only; theme toggle removed.** `theme-provider`, `theme-toggle`,
`theme.ts` and the homepage toggle were deleted; viewport is `colorScheme: light`.
Dark token blocks remain in CSS but are dormant. Reintroducing dark mode is a
deliberate project, not a toggle flip.

**2026-09-25 — Dashboard retired; Tracker is home.** `/dashboard` redirects to
`/tracker`; login and signed-in `/login` land on `/tracker`. `lib/dashboard.ts` and
the dashboard card motion were deleted. The Tracker is the thing you check first.

**2026-09-25 — Profile settings are per user.** Sprint start date + length (7/14/21/28)
and a `ticketsEnabled` switch live on `User`. Turning tickets off hides the nav item,
redirects `/tickets`, and hides the editor's Tickets section — data is kept.
Sprint maths take the user's `SprintConfig`; default anchor 2026-09-02, 14 days.

**2026-09-25 — Favourites page.** Aggregates favourite notes, favourite resources
(new `Resource.favorite`) and pinned open Tracker entries. *Rejected:* a generic
polymorphic favourites table — each area already had (or needed) its own flag.

**2026-09-25 — Tracker gets `Idea` kind and `pinned` (shown as "Important").**
Important items form their own group at the top and appear in Favourites.

**2026-09-25 — Work logs gain learning notes and attachments.** `learningNotes`
(Markdown) on `WorkLog`; `WorkLogAttachment` (File | Link). Files are stored in
Postgres (`bytea`, ≤10 MB, ≤10 per upload) so they survive serverless hosting; uploads
use a route handler because server actions cap bodies at 1 MB. `data` is never
selected in list queries. *Rejected:* filesystem storage (lost on Vercel), blob
storage (extra service for a single user).

**2026-09-25 — Work logs have a `dayType` (Work / Holiday / Leave).** Days off account
for the day without meetings/tickets, render hatched in the sprint list, and are
excluded from the ticket journey.

**2026-09-25 — Project / site moved from WorkLog to Ticket.** A project belongs to the
work item, not the day. The migration copied each ticket's most recent log project.
`ProjectInput` autocompletes from the user's existing names. *Supersedes* the
2026-09-23 "work logs carry projectName" decision.

**2026-09-24 — Workspace palette: teal / navy / charcoal (user-supplied).** White page,
white cards with teal-shade borders, tinted fills only for emphasis, navy chrome.
Scoped to `.app-shell` so homepage/auth keep their looks.

**2026-09-24 — MUI for form fields.** Input, Select, Textarea and Autocomplete use MUI,
themed with CSS tokens, in `@layer mui` so Tailwind utilities still win. Ticket search
is a freeSolo Autocomplete. Tiny inline micro-controls stay custom.

**2026-09-24 — Hosting: Vercel + Neon; migrations from a laptop.** Vercel root `app`,
pooled URL at runtime, `db:hosted` runs `migrate deploy` against the direct URL.
Seeds read `SEED_PASSWORD` — never hardcode credentials (public repo).

**2026-09-23 — Standalone ticket updates are a separate, deletable history.**
`/tickets` body updates create `TicketHistoryEntry` rows (status snapshot); they can be
deleted with confirmation. `TicketWorkUpdate` rows are never touched from `/tickets`.
Title/status edits only change the `Ticket` row. *Rejected:* reusing
`saveTicketWorkUpdate` (needs a log id, could overwrite that day's draft); a delete on
every timeline row (would let the page erase work-log history).

**2026-09-23 — Ticket details require an explicit selection.** No auto-selecting the
first ticket; the detail panel loads only after a choice.

**2026-09-19/20 — Homepage is "The Quiet Studio".** Photo-led editorial page with
matched light/dark photo pairs, a 4-link workspace index right after the hero, no
floating product cards. Earlier commit-graph and banner designs remain in source,
unmounted.

**2026-09-14 — Tracker kinds share one table.** Follow-ups, tasks, notes (and later
ideas) share a spine: subject, optional date, append-only record. Wording per kind
lives in `KIND_META`. Models stay named `FollowUp`/`FollowUpUpdate` — a rename is a
migration nobody needs.

**2026-09-14 — Pill nav replaces the sidebar.** Top floating nav matches the
homepage; no collapsed-rail cookie.

**2026-09-14 — Notes are notebooks (Note → Section → Page, TipTap JSON).** Ported from
the Nexa project; notes carry no body themselves.

**2026-09-13 — Five-stage ticket workflow.** In Progress → Sent to QA → Ready for
Production → Released → Done. Legacy statuses stay in the enum for old rows and are
normalised on read (`lib/workflow-status.ts`).

**2026-09-12 — Append-only ticket history enforced structurally.**
`@@unique([ticketId, workLogId])` + upsert: same log = in-place autosave, new log = new
row. No path can clobber yesterday's entry or duplicate on autosave.

**2026-09-12 — Stack.** Next.js App Router + TS + Tailwind 4, Postgres 16 in Docker,
Prisma, Auth.js v5 credentials + bcrypt, Zod. No automated test suite — verification
is done on the real rendered app.

## Gotchas

- **A drupal.org issue number doesn't name one issue** (2026-12-23): GitLab counts per project, from 1 in a new one and
  from the last old number in a moved one, so `projectapplications#3634215` is another module's issue on the old
  tracker. Match by project and number, and read an old thread only when the node's URL has the same project.
- **`--c-info-subtle`, `--c-danger-subtle` and the `--c-status-*-bg` tints stay light in dark Notes.** The light
  `.app-shell` block sets them and no dark block resets them, so a tint built on them is a pale island on a dark page
  (fine for the heading bands, wrong for a pill or card). For something that must sit in both themes, mix the
  strong tone with the surface instead: `color-mix(in srgb, var(--c-status-progress) 16%, var(--c-surface))`, with
  the ink mixed into `--c-text` (how pasted badges and cards do it, 2026-12-21).

- **`prisma migrate dev` wants to reset the local database after you switch branches.** The local DB had
  `20261217170000_report_date_range` from `feat/report-date-range`, so on `feat/whiteboard` Prisma saw drift and
  asked to wipe everything. Instead (2026-12-18): diff the schema without your change against the schema with it
  (`prisma migrate diff --from-schema old.prisma --to-schema prisma/schema.prisma --script`), save that as the new
  migration, run it with `prisma db execute --file`, then `prisma migrate resolve --applied <name>`. Never reset.

- **Excalidraw measures text when elements are made.** `convertToExcalidrawElements` run before Excalidraw's fonts
  have loaded sizes labels in a fallback font, and they then show clipped ("Do the thin"). The Whiteboard draws a
  template only after Excalidraw has mounted (its first `onChange`) and `document.fonts.load()` has the families.
  Calling the API (`scrollToContent`) before mount is ignored, with "Can't call setState on a component that is not
  yet mounted". In `next dev` the console also shows "Failed to construct 'Worker' … subset-worker.chunk.js": the
  dev bundler can't serve Excalidraw's font-subsetting worker, so it falls back to the main thread; harmless.
  Two more from the dummy boards: a bound label takes its container's `strokeColor` unless the label sets its own
  (sticky notes have a transparent outline, so their text was invisible), and `convertToExcalidrawElements`
  rewrites the ids inside the skeleton objects it is given — the templates are shared constants, so the editor
  converts a `structuredClone` of them.

- **A server component that imports a constant from a "use client" file gets a client reference, not the value.**
  `app/(app)/layout.tsx` inlined `THEME_BOOT_SCRIPT` from `theme.tsx`, so every page ran `function() { throw … }` (a
  console SyntaxError) and dark mode flashed light on load. Constants the server needs live in plain modules
  (`components/shell/boot-script.ts`).
- **The browser pane runs transitions slowly.** Reading colours right after switching themes there gives the old
  values; switch transitions off first when measuring.

- **drupal.org's API is cached for 15 minutes and answers 412 to unknown query parameters.** Refresh missed a reply posted a minute earlier. `read()` in `lib/drupal-check.ts` puts a leading `limit=<Date.now()>` in front of the URL: it changes the cache key, and a later `limit` still wins.

- **A computed `color` inherits as a value, not as `var(--c-text)`.** `.dk { color: var(--c-text) }` fixes the colour
  where it is declared, so re-pointing `--c-text` on a child (a daylight island inside the night page) does nothing to
  its text until the island sets `color: var(--c-text)` itself. Found on the Reports desk. (2026-12-12)
- **Per-page palettes beat `.dark`.** `.app-shell:has([data-look="graphite"])` and the `[data-area]` token blocks are
  more specific than `.dark .app-shell`, so night values for those pages live in `.dark .app-shell:has(…)` blocks
  placed after them, and page CSS files that define their own greys (`--db-*`, `--lg-*`, `--rf` tokens) get their own
  `.dark` line. To find what is left, scan a page for large light backgrounds and text under 3:1. (2026-12-12)
- **A Paragraphs-style checkout knows only the issue's fork,** with no project branches to compare against, so
  every old commit looks like it might be new. `mac-check.mjs` then counts only the owner's commits that name
  the issue number. (2026-12-10)
- **A launchd timer must not use an nvm or Cellar `node` path:** it disappears on upgrade. `mac-check.mjs`
  prefers `/opt/homebrew/bin/node`, and launchd gives no `PATH`, so the plist sets one for git. (2026-12-10)
- **`updateNote` replaces the whole tree, so anything that adds pages elsewhere must be protected from an
  open editor.** The edit form posts `openedAt`, and the save keeps sections and pages created after it.
  Without that, saving an editor opened before Claude added a page deleted the page. (2026-12-09)

- **TipTap JSON can't go to a server action as it is.** `editor.getJSON()` gives `attrs` objects with no
  prototype, and the action fails with "Cannot access toStringTag on the server". Send
  `JSON.parse(JSON.stringify(doc))`. The note form avoids it by posting a JSON string. (2026-12-09)
- **Lock page scroll on `<body>`, not `<html>`.** `<body>` has `overflow-x: hidden`, so hiding `<html>`'s
  overflow turns it into a scroll box and the sticky header and sidebar slide away. (2026-12-09)
- **A TipTap page that starts with a block like an image or artifact opens with it selected**, so the first
  toolbar press replaces it. `RichTextEditor` moves the cursor to the first text in `onCreate`. (2026-12-09)

- **`npx skills` crashes on the shell's default Node 16** (`styleText` isn't exported by
  `node:util`). Put a newer nvm Node first on `PATH` (e.g. `~/.nvm/versions/node/v24.*/bin`)
  before installing or updating skills.
- **Sonner's default toast (~4s) is too short for an Undo you need to read first.** The Resources
  merge toast sets `duration: 15_000`; give any "Undo" for a bulk change the same.
- **The browser pane can't copy while hidden.** `navigator.clipboard.writeText` rejects when the
  document has no focus, so Copy buttons show their "Couldn't copy" toast in a hidden test pane;
  that's the environment, not the button.

- **App-wide icon tints beat local `color`.** `.app-shell svg.lucide-check` (and plus, upload-cloud…)
  paint those icons green/blue at specificity (0,2,1); an icon on a solid fill (the day page's done
  step, the Finish day button) needs a selector of (0,3,1) or more to inherit white.

- **`db:migrate` didn't regenerate the client (2026-11-17).** After `npm run db:migrate`
  the new models were missing from `src/generated/prisma` and typecheck failed; run
  `npx prisma generate` (in `app/`) after a migration.
- **Client helpers can't be called from a server page (2026-11-17).** A function
  exported from a `"use client"` file is a client reference on the server — calling it
  throws "Attempted to call … from the server". Shared Resources helpers live in
  `lib/resource-types.ts` for that reason.

- **Portaled MUI lists count as "outside" (2026-11-14).** MUI portals Autocomplete lists into `.app-shell`, outside any form, so an outside-click close handler must ignore `.MuiPopper-root` or a picked option never lands (`PillPanel`).
- **Frosted lanes trap popups (2026-11-11).** `.tk-lane` uses `backdrop-filter`, which makes
  each lane its own stacking context — a popup's z-index only counts inside its lane, so a
  later lane paints over it when columns stack. Lift the lane instead (`.tk-lane:has(.t-dropdown)`).

- **2026-11-11 — Root `npm run db:migrate` / `db:studio` ran Prisma from the repo root.**
  `npm --prefix app exec prisma …` keeps the caller's cwd, so Prisma couldn't find
  `prisma/schema.prisma`. The root scripts now call `npm --prefix app run db:migrate --`
  / `db:studio` (which run inside `app/`); pass extra flags after `--`, e.g.
  `npm run db:migrate -- --name x`.
- **`position: fixed` inside an animated element.** Anything with a `transform` (including a running entrance animation like `auth-in`) becomes the containing block for fixed children, so a "fixed" bar sticks to that box instead of the viewport. Put fixed UI outside animated wrappers (2026-11-01, register progress bar).

- **2026-10-26 — Docker Compose project name is pinned to `personalworkspace`.** Compose
  names projects after the folder; after the folder rename to `WorkNest` it wanted a new
  `worknest_workspace-pgdata` volume (empty) and clashed with the running
  `workspace-db` container. `docker-compose.yml` sets `name: personalworkspace` so the
  existing data keeps being used — don't remove it.
- **2026-10-26 — Postgres `jsonb` reorders object keys.** Comparing a saved TipTap doc to
  a fresh one with `JSON.stringify` always says "changed"; `lib/note-import.ts` compares
  with keys sorted.

- **2026-10-22 — A deploy without its migration crashes the pages that use the new column.**
  Prisma selects a column that isn't there and the page shows "This page couldn't load"
  (PR #16 → live `/tracker`, fixed by `npm --prefix app run db:hosted`). Production builds
  now migrate first (`scripts/vercel-build.mjs`); if the Vercel Build Command is ever
  overridden, that step is skipped and this comes back.

- **2026-10-19 — Free OpenRouter models: tool support and quality vary wildly.** The
  default list's first pick (`google/gemma-4-31b-it:free`) returned "Provider returned
  error" with tools, so `openrouter/free` landed on tiny models (2.6B) that looped on
  searches or wrote tool calls as text (`<function=…><parameter=…>`, now parsed). Ask
  uses `ASK_MODELS` (Nemotron Ultra/Super, ~4 s per tool call) on the default list. The
  free roster changes: list current ones with
  `curl -s https://openrouter.ai/api/v1/models` and filter `:free` + `tools` in
  `supported_parameters`. Some models also skip `[n]` citations — Ask then lists what
  its tools looked up.
- **2026-10-17 — TipTap `getJSON()` can't go straight into a Server Action.** ProseMirror
  builds node `attrs` with `Object.create(null)` and `getJSON()` reuses them; React only
  serialises plain-prototype objects, so those arrive as temporary client references and
  Prisma throws ("Cannot access toStringTag on the server…") before writing. Every Tracker
  note/update add failed on live from 2026-10-15 until fixed. JSON round-trip the doc first
  (`update-editor.tsx`).

- **2026-10-15 — Editor uploads can be orphaned.** Files upload while you write (before
  the entry/update exists), so a draft that's never saved — and every upload from a
  Markdown field (Work Logs, Tickets, Resources, Achievements), which is never linked —
  stays a `FollowUpFile` row with `followUpId = null`. Removing it from the text doesn't
  delete the file. They're owner-only and removed with the account (and by the admin
  record erasure), but nothing sweeps them sooner. Linking happens server-side from the
  ids in the saved doc (`docFileIds`), scoped to the user.

- **2026-10-09 — Vercel Preview builds have no `DATABASE_URL`.** `env("DATABASE_URL")` in
  `prisma.config.ts` threw during `postinstall` (`prisma generate`), and the Prisma client
  was created on import, so `next build` failed too. Now the config falls back to `""` and
  `lib/prisma.ts` creates the client lazily on first query. A preview *builds*, but pages
  that query fail until Preview gets its own `DATABASE_URL` (use a Neon branch, never prod).
- **2026-10-09 — A local DB copied from live can't use the live OpenRouter keys.** Profile keys
  are encrypted with the deploy's `AUTH_SECRET`; after copying live → local they don't
  decrypt with the local secret, so AI reports "not configured" locally. Set
  `OPENROUTER_API_KEY` in `app/.env`, or re-save the key in Profile, to test AI locally.
- **Live Neon is Postgres 18, local Docker is 16** — `pg_dump` must be ≥ the server, so dump
  live with the `postgres:18` image (skills.md §11a). Empty migration folders (no
  `migration.sql`) break `migrate deploy`; two such leftovers were moved out on 2026-10-09.
- **A Neon dump sets `pg_attver` on some columns** (seen 2026-12-23), Neon's own option that plain Postgres refuses
  (`unrecognized parameter`). `scripts/pull-live-db.mjs` leaves those lines out, and `transaction_timeout`, which 16 lacks.
- **Lucide icons ignore `currentColor` inside `.app-shell`** — the global icon-colour
  map (`svg.lucide-star { color: amber }` etc., unlayered) beats Tailwind text
  utilities. On a coloured fill (note covers) set `style={{ color: "inherit" }}` on the
  icon or `[&_svg]:!text-inherit` on its wrapper, or it can vanish into the fill.
- **`sr-only` text inside a horizontal scroller widens the page** unless the scroller
  is `relative` — the absolutely positioned text escapes `overflow-x-auto` (Tracker's
  Needs-you strip, 2026-10-08).
- **A `<dialog>` rendered outside `.app-shell` gets the old teal palette** — the
  workspace `--c-*` tokens are scoped to `.app-shell`. Mount providers that render
  dialogs inside it (Quick log does).
- **`grep` in this shell is `ugrep`** and an unquoted `--include=*.tsx` makes zsh abort the
  command ("no matches found") — counts silently come out 0. Quote globs or use `/usr/bin/grep`.
- **Run `npm run typecheck` from the repo root** (or `npm --prefix app run typecheck`). Before
  2026-10-03 the app had no `typecheck` script, so running it inside `app/` silently did nothing.
- **Hero lines overlap.** `.home-title` has `line-height: 0.8` and "one" is pulled up under the
  chip row, so line 3 covered the "Let's start" pill (text cursor, dead clicks). Line 2 is
  `position: relative; z-index: 1` — keep it above the others.
- **`filter: drop-shadow` + `mask-image` on the same element draws a faint box** around it in
  Chrome (seen on the register avatar). Don't combine them on cut-out art.
- **Don't test homepage scroll motion in a hidden browser pane.** Hidden tabs throttle
  IntersectionObserver and pause rAF, so screens look "stuck hidden" there but not in a
  visible window. Also: an element edge-adjacent to the viewport reports `isIntersecting` true
  with ratio 0 — `ScreenMotion` treats <2% as gone for that reason.
- **The recap screen is pinned to `height: 100dvh` (desktop snap only).** Its bottom row
  sizes to the leftover height (`.rc-center { height: 100% }`) so the character's feet are never
  cropped on short windows; with only `min-height` the percentages had nothing to resolve against.
- **`proxy.ts` redirects unknown static file types to `/login`.** Its matcher only skips
  listed extensions; a `.glb` model came back as the login HTML (GLTFLoader: "Unexpected
  token '<'"). Add any new public asset extension there. Manifest, service worker and
  offline paths are explicit exceptions.
- **Bump `VERSION` in `public/sw.js` when its precached offline page or icon changes.**
  Activation removes older WorkNest caches; without a new name, an existing install can
  keep the older precached response.
- **Homepage must zero `scroll-padding-top`.** `globals.css` pads anchors 96px for the app
  nav; on the snapping homepage that made every full-height screen land 96px low and clip
  its bottom. `home.css` resets it inside the one-viewport media query.
- **One-viewport snapped screens are gated on window size** (`min-width: 900px` and
  `min-height: 560px`); below that, screens flow at their natural height and scroll freely —
  mandatory snapping with a section taller than the viewport would trap content. If you add content to a screen, re-check it still fits ~1000×600 (the user's
  laptop window) — the recap screen is pinned to `100dvh`.

- **`openrouter/free` in Profile → Model picks a random free model each call** — including
  tiny ones (`liquid/lfm-2.5-2.6b:free` wrote a report) and "thinking" ones that run out of
  tokens. Most "didn't return a usable answer" errors come from that. Leave Model empty
  (Gemma 31B first) or name a specific model.

- **Free reasoning models can return their thinking as the answer.** `openrouter/free`
  picked one that replied "Here's a thinking process…" and got cut off. Hence
  `reasoning: { exclude: true }`, the finish-reason/length/leak checks in
  `lib/ai-summary.ts`, and a non-reasoning default model.

- **Rotating `AUTH_SECRET` breaks saved OpenRouter keys.** They're sealed with a key
  derived from it; afterwards `open()` returns null, AI counts as not set up, and the Profile → Account AI summaries card asks the user to re-enter the key.

- **Note page headings are offset when rendered.** `buildNoteExtensions({ headingOffset })`
  renders a level-1 heading as `h4` in the reader / `h3` in the editor so the page
  outline stays valid. Stored JSON is unchanged (levels 1–3). Style note headings by
  `[data-level]`, never by `h1`/`h2` tag inside `.note-prose`.

- **Effect cleanups must UNDO, not force-finish.** React dev StrictMode runs effects
  mount → cleanup → mount; the scroll-reveal cleanup once force-revealed every pending
  item, so below-the-fold content popped in at load (dev only). Cleanup now resets
  pending items to "unseen" so the second run re-decides.
- **Testing motion in the built-in browser pane:** when the pane is hidden the page
  composites no frames, so CSS animations and IntersectionObserver freeze (opacity
  stuck at 0). Re-open/screenshot the pane before judging an animation bug.

- **The icon colour map is unlayered CSS, so it beats Tailwind `text-*` on an SVG.**
  An icon that must follow its parent's colour (solid fills, checkbox ticks hidden
  with `text-transparent`) needs an entry in the exception rule in `globals.css`.

- **`prisma migrate diff` turns an enum→text change into DROP COLUMN + ADD COLUMN**
  (data loss). Write it as `ALTER COLUMN … TYPE TEXT USING col::text` by hand — see
  `20261001020000_user_lists`.
- **`lib/user-lists.ts` must not import `lib/tickets.ts`** (tickets → worklogs →
  user-lists would cycle); it queries ticket project names itself.

- **MUI multiline padding doubled.** `OutlinedInput` pads both the multiline root and
  the `<textarea>`, so every Textarea was indented ~28px. Fixed in `mui-provider.tsx`
  with `multiline: { "& textarea": { padding: 0 } }` — MUI v7 has no
  `inputMultiline` override key (typecheck fails) and no such class on the element.
- **Work-log to-dos are filtered in the browser.** "Completed that day" needs the
  user's local day, which the server doesn't know; the server returns a ±1-day window
  (`listTodosAroundDay`) and `DayTodos` narrows it after hydration.

- **“Work done” is stored in `WorkLog.learningNotes`.** The field/component names are
  legacy internals from when the UI called this section “Learning & upskilling”.
- **Name nested Tailwind groups.** The previous-sprints `<details>` wrapper once used
  the same unnamed `group` as its log cards, so hovering anywhere in the expanded
  disclosure activated every card's ticket preview. Use a named group for container
  state when descendants have independent hover/focus group states.
- **Tracker = `FollowUp`.** Looking for a `Tracker` model? It's `FollowUp` /
  `FollowUpUpdate` in `lib/follow-ups.ts` and `actions/follow-ups.ts`.
- **`--c-sidebar-*` means navy chrome**, not a sidebar (there isn't one).
- **No `sm:` / `2xl:` breakpoints.** Only `xs md lg xl`.
- **`Menu` must not close on `button[type=submit]`** — closing unmounts the
  `<form action>` before it submits.
- **Clicks inside a dialog can target the dialog itself.** If a press and release
  land on different elements (press a Select, release on its menu option), the
  browser fires `click` on their common ancestor — now the `<dialog>`, since menus
  portal into it. That looked like a backdrop click and closed the popup; `Modal`
  therefore tracks where the pointer press started.
- **MUI 9 freeSolo Autocomplete:** Enter commits the *typed* text even when an
  option is auto-highlighted. Use click or ↓+Enter to pick; don't rely on
  `autoHighlight` in freeSolo fields.
- **`sm:` classes do nothing here** (breakpoints are `xs md lg xl`) — they fail
  silently. 42 of them (Profile, Favourites, Notes editor, ticket card) were converted
  to `md:` on 2026-09-29; e.g. the Notes editor toolbar had been hidden on desktop.
  Grep for `sm:` after adding UI.
- **The nav is 64px (4rem).** `.tickets-board` height and sticky asides (`top-20`) are
  computed from it — change them together.
- **Server actions cap bodies at 1 MB** — file uploads go through
  `/api/work-logs/[id]/attachments`.
- **`ProjectInput` has no module-level cache on purpose** — module state survives
  client-side sign-out/in and would leak one account's project names to the next.
- **`auth()` throws on an undecryptable cookie** (e.g. after changing `AUTH_SECRET`).
  `getCurrentUser` treats it as signed out and `proxy.ts` clears the cookie.
- **Prisma 7:** URL lives in `prisma.config.ts`; the CLI doesn't auto-load `.env`
  (dotenv is imported there); the client is gitignored so `postinstall` must run
  `prisma generate`; a driver adapter (`@prisma/adapter-pg`) is required.
- **Dates:** `WorkLog.date` is UTC midnight; sprints and Tracker "today" are local
  days. Two copies of sprint maths once disagreed by a day — only use `getSprint`.
- **Postgres is on host port 5434** (5432/5433 are used by other projects).
- **LAN dev origin** `192.168.31.130` is hard-coded in `next.config.ts` for testing
  from another device; update it if the IP changes.
- **Default meeting cards** (ASU / Veritech / Client Sync-up) are hard-coded in
  `lib/worklogs.ts`. Legacy autogenerated `Others` rows remain stored but are filtered
  from work-log reads so removing the UI did not destroy existing notes.
- **Seed scripts** default to the owner's account (`DEFAULT_EMAIL` in each script) and
  some replace that account's data — ask first.
- **`next dev` may re-create `app/AGENTS.md`** with a Next.js "read the docs" block.
  That's harmless; the guidance is already in the root `AGENTS.md`.

## Changelog

- 2026-12-23 — Contributions: issues the owner opened on git.drupalcode.org show too, with their own three steps; rows are matched by project and number, and replies no longer come from another module's issue with the same number — `lib/{contributions,contribution-steps,drupal-check,validation}.ts`, `components/contributions/*`, `globals.css`, migration `contribution_reported`
- 2026-12-23 — `npm run db:pull` copies the live database into the local one, with a backup, a dry run and a Sunday 10:00 timer — `scripts/pull-live-db.mjs`, `package.json`
- 2026-12-22 — Contributions: the details page shows the issue's own part of `docs/issues.md` as facts with links and panels with Copy, sent by the Mac check, which also adds issues the list doesn't have; the page takes the look of the list's side panel (status-colour cover, ice panels, steps in the light shade) after the owner found white bordered cards off-theme — `lib/contribution-writeup.ts`, `lib/contributions.ts` (`applyWriteUps`), `components/contributions/{contribution-writeup,contribution-details,contribution-form,mac-connect}.tsx`, `public/mac-check.mjs`, `api/contributions/check`, migration `contribution_writeup`, `globals.css` (`.cd-*`, replaces `.ct-detail` / `.ct-card`)
- 2026-12-21 — Notes paste: any small box-only diagram from ChatGPT's copy (e.g. a "Without / With" comparison, title-only boxes) becomes nested cards, panels side by side — `app/src/components/notes/rich-paste.ts`, `app/src/app/globals.css`
- 2026-12-21 — Notes paste: ChatGPT's real clipboard has no styles, so its step-box diagrams are now recognised by structure (top-to-bottom flow card, ↓ between steps) and bare HTTP method words become badges — `app/src/components/notes/{rich-paste.ts,editor-extensions.ts}`, `app/src/app/globals.css`
- 2026-12-21 — Notes: pasting a ChatGPT/Claude answer keeps method pills, cards, callouts and flows (badge mark + card node, theme tones, Remove badge / Remove box tools; badges read as code in `read_note`) — `app/src/components/notes/{rich-paste.ts,editor-extensions.ts,RichTextEditor.tsx}`, `app/src/lib/claude-read.ts`, `app/src/app/globals.css`
- 2026-12-21 — Claude MCP: `create_study_subject` makes a Study timeline subject with chapters linked to note pages (a section's pages or named pages) — `lib/claude-study.ts`, `lib/claude-tools.ts`, `lib/validation.ts` (`claudeStudySubjectSchema`)
- 2026-12-18 — Study timeline: subjects as chapter paths up to an exam or deadline, chapters ticked off and linked to Notes pages and Resources; sidebar and phone menu entry — `app/src/app/(app)/study/`, `app/src/components/study/`, `app/src/actions/study.ts`, `app/src/lib/study.ts`, `app/src/lib/study-colors.ts`, `app/src/lib/validation.ts`, `app/src/components/shell/{nav-items.ts,app-nav.tsx}`, `app/src/app/globals.css`, migration `study_timeline`, PRD §5.18
- 2026-12-18 — Personal to-dos: length cap lifted (1,000 → 500,000) and Markdown rendered in the saved view; Markdown paste kept as written — `app/src/lib/checklist.ts`, `app/src/lib/validation.ts`, `app/src/components/tracker/{markdown-text.tsx,checklist-body.tsx,checklist-editor.tsx,entry-dialog.tsx,kit.tsx,tabs/personal.tsx}`, `app/src/app/globals.css`
- 2026-12-18 — Whiteboard templates: sticky-note text visible (own label colour), templates converted from a copy; six dummy boards added to the owner's local account — `app/src/lib/whiteboard-templates.ts`, `app/src/components/whiteboard/excalidraw-canvas.tsx`
- 2026-12-18 — Whiteboard: new section with Excalidraw boards — Your boards (picture, ticket, copy, delete), Start a board with six templates and an optional ticket, a full-height board that saves as you draw and follows dark mode; new `Whiteboard` model and migration `whiteboard`; Excalidraw fonts copied on install — `app/src/app/(app)/whiteboard/*`, `app/src/components/whiteboard/*`, `app/src/actions/whiteboards.ts`, `app/src/lib/whiteboards.ts`, `app/src/lib/whiteboard-templates.ts`, `app/src/app/api/whiteboards/[whiteboardId]/route.ts`, `app/src/lib/validation.ts`, `app/src/components/shell/{nav-items.ts,app-nav.tsx}`, `app/src/app/globals.css`, `app/prisma/schema.prisma`, `app/scripts/copy-excalidraw-assets.mjs`, `app/package.json`
- 2026-12-17 — Claude MCP: `read_note` reads a notebook's outline, a section or a page as Markdown — `lib/claude-read.ts`, `lib/claude-tools.ts`, `lib/claude-artifacts.ts` (`pick`, `titles` exported)
- 2026-12-17 — New report picks From and To dates; each report has its own dates and shelf page; unwritten pages coloured — `prisma/schema.prisma`, migration `20261217170000_report_date_range`, `lib/reports.ts`, `lib/validation.ts`, `actions/reports.ts`, `app/(app)/reports/page.tsx`, `components/reports/report-view.tsx`, `globals.css`, `prisma/seed-fresh-demo.ts`
- 2026-12-17 — Reports: New report lists the last year's earlier sprints even with no logs, to write by hand — `lib/reports.ts` (`earlierSprints`, `listReportSprints` opened sprint), `app/(app)/reports/page.tsx`, `components/reports/report-view.tsx`
- 2026-12-17 — Repositories: Project description no longer sticks on "Reading the README…" (route handler instead of a queued server action, Try again on failure) and opens whole in a popup — `app/api/github/about/route.ts`, `components/repositories/repositories-board.tsx`, `app/(app)/repositories/repositories.css`, `actions/github.ts`, `lib/github.ts`
- 2026-12-17 — Gmail import reads the new table-layout Drupal Module Watch (Dec 17 issue imported nothing) and retries zero-result emails via `CHECKED_VERSION` 2 — `lib/drupal-digest.ts`, `lib/gmail.ts`
- 2026-12-17 — Every popup closes after a successful save: Profile connection panels and the Tracker entry dialog — `components/profile/{profile-form,gmail-settings,ai-settings,github-settings}.tsx`, `components/tracker/entry-dialog.tsx`
- 2026-12-17 — Contributions: each group (Waiting for others, Merged…) lists the newest date first — `components/contributions/contributions-board.tsx`, `PRD.md` §5.15
- 2026-12-17 — Your log card redesign: AI summary as gist + Done / Still due / Follow-ups with written time, count chips, meetings and minutes in one list — `lib/summary-parts.ts`, `lib/ai-summary.ts`, `components/work-log/day-summary.tsx`, `day-writer.tsx`, `globals.css`, `lib/day-write.ts`
- 2026-12-17 — AI summary of a work log no longer reads the day's minutes (Tracker notes) — `lib/worklog-summary.ts`, `lib/ai-summary.ts`
- 2026-12-17 — Security and bugs: sign-in redirect refuses tabs and line breaks; resource links http(s) only; site-wide X-Frame-Options / nosniff / Referrer-Policy; Next 16.4.6, Prisma 7.10.1, TipTap 3.35.2 (14 → 3 advisories); the dark-mode boot script never ran (client-reference bug), now `boot-script.ts`; dark mode: resource cards' titles and the contribution panel's Edit were unreadable — `components/auth/safe-callback-url.ts`, `actions/auth.ts`, `lib/validation.ts`, `next.config.ts`, `package.json`, `components/shell/boot-script.ts`, `globals.css`
- 2026-12-17 — Sidebar open/close (icon strip, remembered); coloured edit / favourite / delete / copy icons on every page, icons added to Achievements' and the ticket panel's Edit and Delete — `components/shell/{sidebar-toggle,app-nav}.tsx`, `app/(app)/layout.tsx`, `globals.css`, `tracker.css`, `components/{achievements/achievements-board,tickets/ticket-panel}.tsx`; code map gained `PageTitle.tsx` and `lib/claude-notes.ts` (already missing)
- 2026-12-17 — Personal: main tick ticks every item (Undo), pasted lines become checkboxes, Copy all; Minutes always show With; Reports: New report, by AI or by hand; Repositories: Project description from the README (migration `github_about`); Notes full screen keeps its pages list — `lib/{checklist,follow-ups,reports,github,readme}.ts`, `components/{tracker,reports,repositories}/*`, `globals.css`
- 2026-12-12 — Contributions list: an "Issue #123 ↗" link on a second line inside each capsule opens the drupal.org issue. The capsule is a div holding the open button (stretched over it with `::after`) and the link, since a link can't sit inside a button. Step dividers are dotted lines behind the words. The header and step counts are sticky (wide screens only) in `.ct-sticky` — `components/contributions/contributions-board.tsx`, `globals.css`
- 2026-12-12 — Refresh skips drupal.org's 15-minute API cache so a reply posted just now shows — `lib/drupal-check.ts`
- 2026-12-12 — Dark mode for the signed-in workspace: account-menu toggle, no-flash boot script, night values for Graphite and ice, Resources, Dashboard, Work Log; pastel surfaces stay daylight — `components/shell/{theme,app-nav}.tsx`, `app/(app)/layout.tsx`, `app/layout.tsx`, `globals.css`, `dashboard.css`, `log.css`
- 2026-12-11 — Notes: Share button and public link, read only, with its own page for dead links — `components/notes/{ShareDialog,NoteReader,reader-props}.tsx`, `app/share/[token]/`, `api/shared-notes/`, `lib/note-store.ts`, migration `20261212080000_note_share_link`
- 2026-12-11 — Responsive check of every page and popup at 320–1440px: ticket history in a log no longer squeezed (its rule also hit the update's bullets), Dashboard side lists fit phones, one page-title size, Geist behind `font-sans`/`font-mono` on graphite pages, 44px targets, Tracker To-do and Admin go to two columns later, Admin in Graphite and ice, `/settings` redirects to Profile (`ComingSoonPage`, `PageHeader` removed) — `app/globals.css`, `app/(app)/{dashboard,tracker,favourites,repositories,work-logs}/**/*.css`, `app/(marketing)/home.css`, `components/{admin,ask,notes,shell,tracker,work-log}/`
- 2026-12-11 — Repositories: one list with the chosen one open beside it, sorting and Copy; dates use the last push. GitHub's MCP search only sends `pushed_at` with `minimal_output: false` — `components/repositories/repositories-board.tsx`, `lib/github.ts`, `repositories.css`
- 2026-12-11 — Profile redesigned from the approved mockup: graphite band, connection tiles, one list at a time with Undo on remove — `components/profile/{profile-form,list-editors,gmail-settings}.tsx`, `globals.css` (`.pb-*`)
- 2026-12-11 — Done / Mark done closes the Tracker entry dialog; it stays open when there is unsaved text — `components/tracker/entry-dialog.tsx`, `tracker-board.tsx`
- 2026-12-11 — Profile: connection settings and Change password open in a popup instead of under the cards (owner asked); `Modal` gained `closeOnBackdrop` — `components/profile/{profile-form,password-settings,ai-settings,claude-settings}.tsx`, `components/ui/modal.tsx`, `app/globals.css`
- 2026-12-11 — Removed the empty `/tasks` and `/links` pages (owner's choice; Tracker and Resources cover them). The tables stay.
- 2026-12-11 — Unused code removed: Task/Link actions and their schemas (the tables and data stay), the ticket delete action, `Badge`, `TagIcon`, `NOTE_EXTENSIONS`, small leftovers, unused styles and the `motion` package. `restoreNote` is unused too but kept: deleted notes need it to come back — `actions/{content,tickets}.ts`, `lib/{content,tickets,validation,mobile-api}.ts`, `components/ui/{badge,input,tag-icon,ticket-status-badge}.tsx`, `components/notes/editor-extensions.ts`, `components/tracker/kit.tsx`, CSS
- 2026-12-11 — Gmail import also runs in the background, with the Mac check — `app/api/contributions/check/route.ts`, `components/profile/gmail-settings.tsx`
- 2026-12-11 — Contributions show a date for every step, and Problem and fix and Issue comment fill in from drupal.org — `lib/{contributions,contribution-steps,drupal-check}.ts`, `components/contributions/{contribution-details,contribution-panel,contributions-board}.tsx`, `app/globals.css`
- 2026-12-11 — Personal to-dos have a title and a checklist you tick, in Quick log and the Tracker — `lib/checklist.ts`, `components/tracker/checklist-editor.tsx`, `components/tracker/checklist-body.tsx`, `components/tracker/{add-todo,entry-dialog,kit}.tsx`, `components/tracker/tabs/personal.tsx`, `components/quick-log/quick-log.tsx`, `actions/follow-ups.ts` (`tickPersonalTodo`)
- 2026-12-11 — Quick log opens on Personal and is redesigned as a writing pad — `components/quick-log/quick-log.tsx`, `components/ui/modal.tsx` (`className`), `components/shell/app-nav.tsx`, `app/globals.css` (`.ql*`)
- 2026-12-11 — Quick log has a Personal tab that saves straight to the Tracker — `components/quick-log/quick-log.tsx`, `components/shell/app-nav.tsx`, `app/globals.css` (`.ql-tabs`, two rows on phones)
- 2026-12-11 — Repositories: GitHub connection in Profile (migration `20261211080000_github_connection`, package `@modelcontextprotocol/client`) and `/repositories` with search and a public/private filter — `lib/{github,github-problems,validation}.ts`, `actions/github.ts`, `components/profile/{github-settings,profile-form}.tsx`, `components/repositories/repositories-board.tsx`, `app/(app)/repositories/`, `components/shell/{nav-items,app-nav}.tsx`, `app/globals.css`
- 2026-12-11 — Dashboard redesigned without cards (owner: no white cards): graphite band, open lists, work by stage, ice rail — `components/dashboard/dashboard-board.tsx`, `app/(app)/dashboard/dashboard.css`
- 2026-12-11 — Dashboard is its own page and the landing page again; Tracker's first tab is To-do; Completed chart and the Claude sidebar link removed (owner; still in Profile → Claude); Personal edit has Title and Details — `app/(app)/dashboard/{page.tsx,dashboard.css}`, `components/dashboard/dashboard-board.tsx`, `components/tracker/{to-entry.ts,tabs/todo,tabs/personal,entry-dialog,tracker-board}.tsx`, `components/shell/{app-nav,nav-items}.tsx`, sign-in redirects, `app/manifest.ts`
- 2026-12-11 — Tracker: Notes became Minutes (by meeting day and month, filter by who, no Other type) and Personal a compact list instead of big cards (owner) — `components/tracker/{tabs/minutes,tabs/personal,tabs/dashboard,kit,entry-dialog,add-todo,tracker-board}.tsx`, `app/(app)/tracker/tracker.css`, `components/work-log/{meeting-minutes,day-writer}.tsx`
- 2026-12-11 — One day's log and its editor in Graphite and ice: one sheet beside a dark AI summary (reading) or "Your day" with Finish day (editing); calm ticket history; Tracker lost its sprint row (owner) — `app/(app)/work-logs/[workLogId]/{page.tsx,log.css,edit/page.tsx}`, `components/work-log/{work-log-editor,work-log-summary,day-todos,meeting-section,ticket-work-card,ticket-history,ticket-search,attachments-section,day-type-toggle,section-heading}.tsx`, `components/shell/app-nav.tsx`, `app/globals.css`
- 2026-12-11 — Favourites matches the Tracker: white panels, text tabs, stars can be removed there with Undo, Tracker items open directly; `UnderlineTabs` removed (unused) — `app/(app)/favourites/{page.tsx,favourites.css}`, `components/favourites/unstar-button.tsx`, `components/shell/{page-head,app-nav}.tsx`
- 2026-12-11 — Tracker: the To-do tab is now a Dashboard, the other tabs match it in Graphite and ice, one press moves a late to-do to the next working day, and the add bar no longer starts on yesterday's date early in the morning — `components/tracker/*`, `app/(app)/tracker/tracker.css`, `app-nav.tsx`; old Tracker styles removed from `globals.css`
- 2026-12-10 — Contributions: Refresh applies what drupal.org shows, unticked steps included, and says how many fixes changed — `lib/{contributions,drupal-check,validation}.ts`, `actions/contributions.ts`, `use-drupal-check.ts`
- 2026-12-10 — Homepage, sign-in and registration in Graphite and ice colours, keeping DM Serif Display, the doodles (five more drawn icons) and every section; on the first screen icons fly in and form four cards; the tour's to-do text no longer squashed into a circle — `components/home/home-page.tsx`, `(marketing)/{hero,home}.css`, `brand-art.css`, `components/auth/auth-shell.tsx`, `(auth)/auth-motion.css`
- 2026-12-10 — Profile rebuilt as a board (everything on one page, connection cards that say what needs fixing, lists in colour) and Achievements by year and month; both in Graphite and ice, the old `.pf-*` styles removed — `components/profile/*`, `components/achievements/achievements-board.tsx`, `shell/app-nav.tsx` (`areaOf`), `globals.css` (`.pb-*`, `.ay-*`)
- 2026-12-10 — Reports: each report has its own colour, on its small page and its header, and the desk follows the open one — `components/reports/report-view.tsx`, `globals.css` (`.dk [data-tone]`)
- 2026-12-10 — Contributions: charcoal main buttons, and Refresh in the header instead of Check now under the list — `components/contributions/{contributions-board,drupal-status,use-drupal-check}`, `globals.css`
- 2026-12-10 — Contributions: a sixth step, Got a reply, read from drupal.org with who wrote it and the text; new group Someone replied; the issue's status gives Changes asked for and Ready to merge — `lib/{contribution-steps,contributions,drupal-check}.ts`, `components/contributions/*`, migration `contribution_replies`
- 2026-12-10 — Reports rebuilt as a desk of small report pages, and Contributions as tracks with a fix that opens beside them; the old table, list and `.rt-filter` styles removed — `components/reports/*`, `lib/reports.ts` (`content` per sprint), `components/contributions/{contributions-board,contribution-panel,step-icon}.tsx`, `lib/contributions.ts` (`doneAt`), `shell/app-nav.tsx`, `globals.css`
- 2026-12-10 — Resources rebuilt as folders: papers that open in one click, coloured tabs, Drupal by day, Starred tab, one search for every folder, paste a link to add; `resource-type-view.tsx` and the old `.rs-*` / `.rt-*` styles removed (`.rt-filter` stays for Contributions) — `components/resources/{resource-library,resource-cards}.tsx`, `(app)/resources/*`, `lib/resource-types.ts`, `globals.css`

- 2026-12-10 — Notes rebuilt: list with covers, search across pages and Continue reading; reader with section tabs and a page list; editor with one page at a time, Undo, ⌘S and a leave-without-saving check — `components/notes/{NoteLibrary,NoteReader,NoteForm,PageEditor,RichTextEditor}.tsx`, new `SectionTabs.tsx`, `SectionPanel.tsx` (replaces `SectionEditor.tsx`), `lib/{note-colors,notes,note-store}.ts`, `globals.css` (`.nt-*`; `.note-band` removed)
- 2026-12-10 — Contributions brought into main from `feat/contributions` (with that branch's uncommitted work), both migrations applied to the local `workspace` database and its 10 entries copied over; the Mac check still reports to the other copy until it is connected again — `(app)/contributions`, `components/contributions/*`, `prisma/migrations`
- 2026-12-10 — Sidebar and phone account menu: a Claude link to Profile → Claude; Profile now takes its open section from the URL, so a link to a section works from Profile too — `components/shell/app-nav.tsx`, `components/profile/profile-form.tsx`, `app/(app)/profile/page.tsx`
- 2026-12-10 — Notes (list, reader, editor) recoloured to Graphite and ice, layout unchanged; the save bar no longer covers the "Edit note" subtitle — `components/shell/app-nav.tsx` (`isNotes`, `data-area`), `globals.css`, `components/notes/{NoteReader,NoteForm}.tsx`
- 2026-12-10 — Tickets rebuilt as a board in Graphite and ice: drag between statuses with Undo, quiet tickets marked, Done strip, open ticket beside it; `listTickets` now returns `lastUpdate` (work log or direct) — `components/tickets/{ticket-board,ticket-panel}.tsx`, `lib/{tickets,ticket-days}.ts`, `components/shell/app-nav.tsx`, `app/globals.css` (`.tkt` removed, `.tkb` added)
- 2026-12-10 — Work Logs: Your log is laid out as cards (owner picked layout B), short lines are one bullet list, links and files share "Attached" — `components/work-log/day-writer.tsx`, `globals.css`
- 2026-12-10 — Work Logs: the sprint days moved to the top of the page, above the open day — `components/work-log/day-writer.tsx`, `globals.css`
- 2026-12-10 — Work Logs: double-click works on any item and lands on its line, More removed, T-/M- graphite, the day's Tracker notes moved into Your log — `components/work-log/{day-writer,line-starts,day-tracker-lists}.tsx`, `globals.css`
- 2026-12-10 — Work Logs: saved days lock until double-click, More is one typed field, buttons carry on an existing ticket, attach files and links, AI summary in Your log — `components/work-log/{day-writer,line-starts,day-summary}.tsx`, `lib/day-lines.ts` (`findItem`), `api/work-logs/[workLogId]/ai-refresh`
- 2026-12-10 — Work Logs: T- and M- line marks with buttons, and More to find or add a ticket or meeting — `components/work-log/line-starts.tsx`, `lib/day-lines.ts`
- 2026-12-10 — Work Logs rebuilt as "write it in one go" in Graphite and ice, sidebar only; sizes then cut to the shared type scale (the first pass was too big for the owner) — `components/work-log/{day-writer,sprint-strip,day-tracker-lists}.tsx`, `lib/{day-lines,day-write}.ts`, `components/shell/app-nav.tsx`, `app/globals.css`
- 2026-12-10 — Contributions: merge request, comment and merged fill in from drupal.org's public data, and missing merge requests are added — `lib/drupal-check.ts`, `lib/contributions.ts` (`applyDrupalCheck`), `components/contributions/drupal-status.tsx`, migration `drupal_account`
- 2026-12-10 — Contributions: the list is grouped by status — `components/contributions/contributions-board.tsx`, `lib/contribution-steps.ts` (`statusOf`)
- 2026-12-10 — Contributions: step icons lose their green circles and get a colour each; the merge request number is gone from the table, its icon is the link — `components/contributions/step-icon.tsx`, `globals.css`
- 2026-12-10 — Contributions: step icons instead of checkboxes, and every change goes through an Edit popup (table and details page are read-only) — `components/contributions/{step-icon,contribution-form}.tsx`, `lib/contributions.ts` (`updateContribution`)
- 2026-12-10 — Contributions: a table of open-source fixes with five steps, a details page with drafts, and a Mac script that ticks Fixed locally and Pushed — `(app)/contributions`, `components/contributions/*`, `lib/{contributions,contribution-steps,mac-check}.ts`, `api/contributions/check`, `public/mac-check.mjs`
- 2026-12-09 — Profile → Claude: Claude Code can save artifacts into notebooks over MCP; saving the note editor keeps pages added while it was open — `app/api/mcp`, `lib/claude-{connection,tools,artifacts}.ts`, `components/profile/claude-settings.tsx`, `lib/note-store.ts`, migration `claude_connection`
- 2026-12-09 — Notes: Claude artifacts kept inside pages (Add artifact, card, study view with autosaving My notes, full screen); Ask keeps a page's artifacts when it rewrites the page — `components/notes/{ArtifactBlock,ArtifactDialog,ArtifactStudy,page-notes}`, `lib/note-artifacts.ts`, `lib/note-artifact-store.ts`, `app/api/note-artifacts`, migration `note_artifacts`
- 2026-12-09 — Tracker: titles of notes, work to-dos and follow-ups can be edited in the opened entry — `components/tracker/entry-dialog.tsx`, `lib/follow-ups.ts` (`renameFollowUp`)
- 2026-12-07 — Fixed missing Drupal Module Watch resources, added full-label check counts, and displayed and backfilled original email dates — `lib/{drupal-digest,gmail,resource-types}.ts`, `components/{profile,resources}`, migration `gmail_import_email_dates`
- 2026-11-28 — Notes: Add page icon on each section header in the editor; Full screen toggle in the reader; section header wraps by card width — `components/notes/{SectionEditor,NoteReader}.tsx`, `app/globals.css`
- 2026-11-28 — Fixed invalid Gmail Undo dialog nesting on both Resources views and gave each confirmation dialog unique accessible label IDs — `components/resources/{resource-library,resource-type-view}.tsx`, `components/ui/confirmation-dialog.tsx`
- 2026-11-28 — Drupal Resources uses a single list with added dates, visible Open buttons and Gmail highlights — `components/resources/{resource-type-view,resource-cards}.tsx`, `app/globals.css`
- 2026-11-28 — Added inline title and details editing to the Personal to-do dialog — `components/tracker/entry-dialog.tsx`
- 2026-11-28 — Personal to-do dialog shows task text, note editor and timeline in one column — `components/tracker/{entry-dialog,kit,tabs/personal}.tsx`
- 2026-11-28 — Added Drupal Module Watch parsing and a one-time retry for recent zero-result imports — `lib/drupal-digest.ts`, `lib/gmail.ts`, `components/profile/gmail-settings.tsx`, migration `retry_module_watch_imports`
- 2026-11-27 — Tracker split into `components/tracker/{tracker-board,kit,rows,entry-dialog}.tsx` + `tabs/*.tsx` (dead `Summary` removed); `pingFollowUp` + `createFollowUp({ pinned })` replace two-call sequences on the board and the phone; `OPEN_ON_LISTS` used by Tracker reads, Work Logs, sprint report, Ask, Kaizen and Favourites — `components/tracker/*`, `lib/follow-ups.ts`, `actions/follow-ups.ts`, `lib/validation.ts`, `lib/ask.ts`, `lib/reports.ts`, `lib/mobile-api.ts`, `app/api/mobile/tracker/route.ts`, `app/(app)/favourites/page.tsx`
- 2026-11-27 — New `lib/tracker-rules.ts` (`readEntry`, `spokeLast`, `tabOf`, `nextReminder`, effective Reminder); board, Ask, Kaizen API and follow-up reads use it; `lib/follow-up-reminder.ts` removed; Ask links now open Personal / Archived entries on their own tab — `lib/tracker-rules.ts`, `components/tracker/tracker-board.tsx`, `lib/ask.ts`, `lib/mobile-api.ts`, `lib/follow-ups.ts`
- 2026-11-27 — Added `GLOSSARY.md` (domain language, via the `domain-modeling` skill) and linked it from AGENTS §1/§2 and the README; ran `improve-codebase-architecture` (report in the OS temp dir, not the repo); code map line counts fixed — `GLOSSARY.md`, `AGENTS.md`, `README.md`, `.claude/skills/worknest-codemap/SKILL.md`
- 2026-11-27 — Installed Matt Pocock's skills; brought the agent docs up to date: follow-up edits now keep revisions (AGENTS §4, worknest-backend skill + agent, reviewer agent), AI rule names the Groq backup, line counts, `/reports` no longer listed as Coming soon, older seeds and `PageHead` in recipes, README features (Ask, Quick log, Gmail import, Kaizen) and env vars, Architecture migration range — `AGENTS.md`, `skills.md`, `README.md`, `Architecture.md`, `.claude/skills/worknest-{backend,ui,codemap}/SKILL.md`, `.claude/agents/worknest-{backend,reviewer}.md`, `skills-lock.json`
- 2026-11-25 — Tracker notes: one document with Edit, each save keeps a revision (`FollowUpUpdateRevision`, migration `20261125152131_follow_up_update_revisions`, `listUpdateRevisions`), Add to note retired; Modal close animation + no scrollbar shift; Notes: sticky editor toolbar, sections/pages folded on open, delete/trash confirmations, no 1.1 numbering, h1/h3 bands, tighter bullets — `components/tracker/tracker-board.tsx`, `components/ui/modal.tsx`, `lib/follow-ups.ts`, `actions/follow-ups.ts`, `lib/validation.ts`, `app/(app)/tracker/page.tsx`, `prisma/schema.prisma`, `components/notes/{NoteForm,SectionEditor,PageEditor,RichTextEditor,NoteReader}.tsx`, `app/globals.css`
`YYYY-MM-DD — what changed — key files`

- 2026-11-21 — Follow-ups: reminder on/before your last message counts as 2 working days after it (no more Needs you for things you just sent) — `lib/follow-up-reminder.ts`, `lib/follow-ups.ts`, `lib/mobile-api.ts`, `lib/ask.ts`
- 2026-11-21 — Note window redesigned as one column (`NoteBody`: toolbar, Details panel, full-width text, full-width Edit / Add to note); to-dos and follow-ups unchanged (`TrackedEntryBody`) — `components/tracker/tracker-board.tsx`
- 2026-11-21 — Reports: Edit (Markdown + live preview), `editReport`, `SprintReport.editedAt` (migration `20261121130000_sprint_report_edited_at`), Regenerate confirms over edits — `components/reports/report-view.tsx`, `actions/reports.ts`, `lib/reports.ts`, `lib/validation.ts`, `app/(app)/reports/page.tsx`
- 2026-11-21 — Notes: Type dropdown (Minutes of meeting / Other); MoM takes meeting date + With, auto title, Minutes edited in place; `setNotePerson`; `UpdateDoc` refreshes after an edit — `components/tracker/tracker-board.tsx`, `components/tracker/update-editor.tsx`, `lib/follow-ups.ts`, `actions/follow-ups.ts`, `lib/validation.ts`
- 2026-11-21 — Personal to-dos: Title + Details fields; stickies show a bold title over body text, max 3 columns — `components/tracker/tracker-board.tsx`
- 2026-11-21 — Add-resource popup shows Title, Type, Description and Tags from the start (they waited for a paste) — `components/resources/resource-cards.tsx`
- 2026-11-21 — New "Waiting on" follow-up: reminder defaults to 2 working days out (was today, so it hit Needs you at once); past reminder dates blocked — `components/tracker/tracker-board.tsx`
- 2026-11-21 — Follow-up conversation messages can be edited (text only; who/when/channel kept), marked "· edited" via new `FollowUpUpdate.editedAt` (migration `20261121120000_follow_up_update_edited_at`) — `lib/follow-ups.ts` `editFollowUpUpdate`, `actions/follow-ups.ts`, `lib/validation.ts`, `components/tracker/tracker-board.tsx`, `components/tracker/update-editor.tsx` (`initialContent`)
- 2026-11-21 — Tracker add inputs set `autoComplete="off"` (Chrome showed past titles) — `components/tracker/tracker-board.tsx`
- 2026-11-21 — Work-log edit page full width (dropped `max-w-4xl`), meeting/ticket note boxes taller, step bodies no left indent — `components/work-log/*`, `app/globals.css`
- 2026-11-21 — Ask hands work-log notes to Quick log: `draft_work_log` tool → Work log card → Open in Quick log (day + notes filled in, reviewed there) — `lib/ask.ts`, `actions/ask.ts`, `components/ask/ask-widget.tsx`
- 2026-11-21 — AI token budgets + `too_long`, bigger title/summary reply room, no "No …" filler in summaries, readable ticket statuses for Ask; Profile → AI section; confirming Gmail Undo; Tickets consistency (sentence case, empty tabs hidden, compact update) — `lib/ai-summary.ts`, `lib/ask.ts`, `lib/workflow-status.ts`, `components/profile/profile-form.tsx`, `components/resources/resource-cards.tsx`, `components/tickets/ticket-board.tsx`, `components/ui/ticket-status-badge.tsx`, `.env.example`
- 2026-11-20 — Site-wide usability pass (9 pages, 1440 + 375, no overflow, no console errors); background AI summary no longer throws when the log was deleted mid-run (`updateMany`, returns null) — `lib/worklogs.ts`
- 2026-11-20 — Quick log simplified: Paste → Review with kind tabs and day chips, context openers (`open({ kind, date })`), Paste notes instead on the day page, example behind a link, template without tickets, `Modal sheetOnPhone`, focus starts in the box — `components/quick-log/quick-log.tsx`, `components/ui/modal.tsx`, `components/shell/app-nav.tsx`, `components/work-log/work-log-editor.tsx`, `lib/quick-log.ts`, `globals.css`
- 2026-11-20 — Resources simplification: search lists resources (`ResourceRow`), preview items Open/Copy/star + Gmail Undo + Add, link-first Add with title/type guessing and duplicate-link refusal, merge look-alike types with Undo, preview from xl, popup focuses its first field — `components/resources/resource-library.tsx`, `resource-cards.tsx`, `app/(app)/resources/page.tsx`, `lib/resource-types.ts`, `lib/content.ts`, `actions/content.ts`, `lib/validation.ts`, `globals.css`
- 2026-11-18 — Work Logs day page redesign (5 phases): top bar + one card of numbered steps with progress, meeting rows with Skip/Undo, compact ticket cards with one-tap status + More + Details, open-ticket chips, simpler ticket search (one-line found result, title + status create), "Anything else?", Files & links with page paste, Finish day → read page `?finished=1` refreshing a stale summary — `components/work-log/work-log-editor.tsx`, `meeting-section.tsx`, `ticket-work-card.tsx`, `ticket-search.tsx`, `learning-section.tsx`, `attachments-section.tsx`, `section-heading.tsx`, `markdown-editor.tsx` (`compact`), `save-status.tsx`, `work-log-summary.tsx`, `work-logs/[workLogId]/page.tsx`, `globals.css`
- 2026-11-17 — Tracker end-to-end test pass (to-do, personal, follow-ups, notes, archive, links, 4 widths); fixed New follow-up / New note popups not focusing their title (native <dialog> showModal moved focus to Close) with `useFocusInPopup`; PRD corrected (note rows have no delete button) — `components/tracker/tracker-board.tsx`, `PRD.md`
- 2026-11-17 — Tracker polish after the usability review: Follow-ups in To-do's white list card with person-only eyebrows; People card real totals + "+N more"; `.tk-hint` boxes removed (Notes, Archived); `needLine` dropped — `components/tracker/tracker-board.tsx`, `globals.css`
- 2026-11-17 — Tracker simplification phase 4: labelled Archive / Restore button in the entry dialog; phase 5 (Notes tab) deferred to the Notes review — `components/tracker/tracker-board.tsx`
- 2026-11-17 — Tracker simplification phase 3: Follow-ups list first + New follow-up popup; types Waiting on / Log a chat (+ They spoke last); wording I pinged them · Done · Time to ping · Waiting on them · Ping; phone add row wraps — `components/tracker/tracker-board.tsx`, `globals.css`
- 2026-11-17 — Tracker simplification phase 2: Personal is its own tab (`?view=personal`, count = due or late, `?open=` lands there); All / Work / Personal switch and `.tk-scope` removed — `components/tracker/tracker-board.tsx`, `(app)/tracker/page.tsx`, `globals.css`
- 2026-11-17 — Tracker simplification phase 1: header pills replace stat cards + sprint meter; Next up and This week cards removed; Work to-dos in two groups (Needs you · Coming up) with the just-added to-do kept in view; tab counts = needs you; People card replaces Waiting on; personal due line — `components/tracker/tracker-board.tsx`, `globals.css`
- 2026-11-17 — Resources redesigned like Notes (type rows + preview, `/resources/<type>` page with banner, filters, cards); Gmail import (Profile → connect, label → resource type, auto-check, Undo) fills a new built-in Drupal type from the Drupal Daily email — `resources/*`, `resource-cards.tsx`, `resource-type-view.tsx`, `lib/gmail.ts`, `lib/drupal-digest.ts`, `actions/gmail.ts`, `api/gmail/*`, `profile/gmail-settings.tsx`, migration `gmail_import`, `globals.css`
- 2026-11-14 — Entry dialog: the Added date is editable (`setFollowUpAdded` changes `createdAt`, keeping the time of day; history rows untouched) — `actions/follow-ups.ts`, `lib/follow-ups.ts`, `lib/validation.ts`, `components/tracker/tracker-board.tsx`
- 2026-11-14 — Tracker redesign to the owner's mockup (`.tk-plain`): stat cards, sprint meter, underline tabs, All scope, list card, This week restored, Waiting on Reply/Nudge, search portalled into the desk bar — `components/tracker/tracker-board.tsx`, `components/shell/app-nav.tsx`, `globals.css`, PRD §4/§5.3, Design-System
- 2026-11-14 — Profile → People list (`UserListKind.FollowUpPerson`, migration `follow_up_person_list`) feeds the follow-up "Who" suggestions; Tracker pill panels open upward above the pill when there is no room below; To-do rail "This week" card removed; sidebar gets a sky→aqua tint — `lib/user-lists.ts`, `lib/follow-ups.ts`, `actions/user-lists.ts`, `components/profile/*`, `components/tracker/tracker-board.tsx`, `globals.css`
- 2026-11-14 — Fix: picking a saved name in the Tracker follow-up "Who" panel closed the panel instead of selecting it — `components/tracker/tracker-board.tsx` (`PillPanel`)
- 2026-11-12 — `seed-fresh-demo.ts` reads the account to reset from `DEMO_EMAIL` (app/.env, gitignored; blank in `.env.example`) instead of a hardcoded address — `app/prisma/seed-fresh-demo.ts`, `app/.env.example`
- 2026-11-12 — Page entrance moved from GSAP to CSS (`.app-page-motion`): GSAP's inline styles on streamed, not-yet-hydrated HTML caused React hydration mismatches after `loading.tsx` landed. `gsap` uninstalled the same day — `components/shell/page-motion.tsx`, `app/package.json`, `app/globals.css`, Design-System §7
- 2026-11-12 — Sidebar / tab-bar links preload their page + data (`<Link prefetch>`), `staleTimes.static` 60s: production clicks 18–56ms — `components/shell/app-nav.tsx`, `next.config.ts`, Architecture
- 2026-11-12 — Faster page switches: shared `(app)/loading.tsx`, GSAP page motion 560ms → 200ms with capped stagger, header/Work Logs/Tracker fades shortened, `staleTimes.dynamic = 30` — `app/(app)/loading.tsx`, `components/shell/page-motion.tsx`, `app/globals.css`, `next.config.ts`, Architecture, Design-System §7
- 2026-11-12 — Desktop top bar (`.app-deskbar`) z-index 20 → 30 and background 0.55 → 0.78 white: the Tracker header (`relative z-20`, later in the DOM) painted its greeting over the bar on scroll — `app/globals.css`
- 2026-11-12 — Tracker Notes: each note is a bordered card (same height across a row, title clamps at 2 lines, hover lifts the border) — `components/tracker/tracker-board.tsx`
- 2026-11-11 — Tracker Notes card uses the full width: search moves beside New note from lg, note rows grid into 2 (lg) / 3 (xl) columns — `components/tracker/tracker-board.tsx`, PRD §5.3
- 2026-11-11 — Tracker Notes redesigned as one card: count + New note (composer in a popup), search, tag filter chips, Pinned / This week / Earlier, flat rows with star; unused `OpenPill` removed — `components/tracker/tracker-board.tsx`, `app/globals.css`, PRD §5.3
- 2026-11-11 — Tracker add pills (Who / date): opening a panel no longer scrolls the page — `PillPanel` focuses its first field with `preventScroll` — `components/tracker/tracker-board.tsx`
- 2026-11-11 — Follow-up composer: type is a dropdown in the toolbar (shell `Menu`) instead of the pill switch above the card; new default **General** type (saved like I told, neutral copy) — `components/tracker/tracker-board.tsx`, PRD §4/§5.3
- 2026-11-11 — Tracker add panels (Who / date) no longer slide under the next lane when columns stack: the lane holding an open `.t-dropdown` is lifted (`z-index: 20`) — `app/globals.css`

- 2026-11-11 — Who field completes inline: typing "Fa" fills "Fatima" with the rest selected (Tab/Enter keeps, Backspace drops); list puts names starting with the typed text first — `components/tracker/tracker-board.tsx` (`PersonAutocomplete`)

- 2026-11-11 — `seed-fresh-demo.ts` refreshed and run on the local demo account: today = 11 Nov, logs to 10 Nov, Tracker dates +10 days, Sprint planning on each sprint start with linked `#mom` minutes, I told / They told me follow-ups, 28 Oct sprint report; no longer resets the password or name — `app/prisma/seed-fresh-demo.ts`, Architecture §8

- 2026-11-11 — "Add full minutes (MoM)" button uses the teal-tinted `subtle` variant instead of `ghost`, so it reads as a button — `components/work-log/meeting-minutes.tsx`

- 2026-11-11 — Minutes of meeting: a work-log meeting card can write a new MoM (Tracker Note tagged `#mom`) or link existing notes; links show on the editor and the day page; migration `meeting_minutes_links`; root `db:migrate`/`db:studio` fixed — `lib/meeting-minutes.ts`, `components/work-log/meeting-minutes.tsx`, `meeting-section.tsx`, `actions/worklog.ts`, `lib/validation.ts`, `lib/worklogs.ts`, `app/(app)/work-logs/[workLogId]/page.tsx`, `package.json`, Arch §4/§5, PRD §5.1/§5.3

- 2026-11-11 — Follow-up composer polish: column titled "New update", per-mode button (Add follow-up / Save), "Said:" prefix on the date for I told / They told me, flat soft-tint mode switch instead of the gradient pill — `components/tracker/tracker-board.tsx`, PRD §4/§5.3

- 2026-11-11 — New follow-up: Waiting on / I told / They told me switch; date is "Remind me on" only when waiting, otherwise when it was said; `createFollowUp` accepts `fromThem` for the first message — `components/tracker/tracker-board.tsx`, `lib/follow-ups.ts`, `lib/validation.ts`, PRD §5.3

- 2026-11-02 — Installed app updates itself: deploy id in `next.config.ts` (`NEXT_PUBLIC_APP_VERSION`), public `/api/version`, `PwaProvider` checks on open/return/online/5 min — reloads on open or return, Refresh toast + full load on next page change mid-use — `components/pwa/pwa-provider.tsx`, `app/api/version/route.ts`, `next.config.ts`, `proxy.ts`
- 2026-11-02 — Dead-code cleanup: removed unused `create-day-tile.tsx`, `create-work-log-form.tsx`, `day-stamp.tsx`, `shell/page-band.tsx`, `ui/band-sx.ts` (+ the fields' `tone="band"`), `QuickLogButton`, and ~30 unused CSS classes (old accordion deck, ticket lanes, tracker week strip, notes bookshelf, `.wl-paper`, `.ocean-tint`, …) — `app/globals.css`, `components/*`
- 2026-11-02 — Sanity-check fixes: one page-title size (28→36px) on every page; PageHead meta as an eyebrow above the title; tap-area on Tracker row titles and a 36px MUI clear icon on phones; Favourites rows fade at the edge while they scroll; Profile keeps the active chip in view — `app/globals.css`, `components/shell/page-head.tsx`, `components/tracker/tracker-board.tsx`, `app/(app)/favourites/page.tsx`, `components/profile/profile-form.tsx`
- 2026-11-02 — Tickets Ocean v2 list + detail: filter chips + list grouped by status beside the open ticket; status steps (with first-reached dates) replace the Status select and journey strip; full-screen ticket under xl — `components/tickets/ticket-board.tsx`, `app/globals.css`
- 2026-11-02 — Note reader: removed the xl "On this page" rail and the 52rem cap so the reading column fills the width — `components/notes/NoteReader.tsx`
- 2026-11-02 — Profile Ocean v2 (identity card + grouped side menu/chips, icon-header cards, AI providers as panels) and Resources Ocean v2 (hero with search + type chips, link cards, dark command/snippet cards, Tags + Starred rail) — `components/profile/*`, `components/resources/resource-library.tsx`, `app/globals.css`
- 2026-11-01 — Work-log detail Ocean v2: hero card with date badge, dated ‹ ›, ticket history folded into each ticket card, meetings + work done 2-up, rail of to-dos / attachments / activity; `work-log-glance.tsx` removed — `app/src/app/(app)/work-logs/[workLogId]/page.tsx`, `app/src/app/globals.css`
- 2026-11-01 — Note section opener (`.note-band`) is now a deep ocean gradient with white title and sky-100 text — `app/src/app/globals.css`
- 2026-11-01 — Demo account tariboi36@gmail.com wiped and reseeded with a fictional "Lumen Health" workspace (work logs Sep–Oct, LUM-1xx tickets, Tracker, notebooks, resources, achievements, two 5-15 reports); password = its email; own default-meeting and project lists — `app/prisma/seed-fresh-demo.ts`
- 2026-11-01 — Register layout fix: the top progress bar (position: fixed) was trapped by the form's entrance transform and cut across the page; replaced by an inline 1 ── 2 stepper in one centred column — `components/auth/register-form.tsx`, `app/(auth)/auth-motion.css`
- 2026-11-01 — Tracker polish: add bar no longer grows on Personal; sliding highlight on the tabs and Work/Personal, list fade on switch; rows as an open list with a colour rail per group, follow-up avatars, soft Mark nudged; fixed `<ol>` nesting in Upcoming — `components/tracker/tracker-board.tsx`, `app/globals.css`
- 2026-11-01 — Tracker v3 (from the canvas concept): greeting header with sprint day and counts, pill tabs, command add bar, Next up card, compact grouped list, rail with week progress / waiting on / personal; page passes first name + sprint — `components/tracker/tracker-board.tsx`, `app/(app)/tracker/page.tsx`, `app/globals.css`
- 2026-11-01 — Work Logs Ocean v2: sprint strip of day tiles (rows of five, progress line, legend) over a day card (date badge, tickets worked with status badges, follow-ups, notes) and a rail (missing-day backfill, the day's to-dos as a tick list, sprint numbers); the bar ribbon is gone — `app/(app)/work-logs/page.tsx`, `components/work-log/sprint-deck.tsx`, `components/work-log/deck-search.tsx`, `app/globals.css`
- 2026-11-01 — Tracker Follow-ups redesigned to match Notes: New follow-up composer card (title + optional rich first message + who/date/star) beside one Follow-ups list; inbox/thread pane and its CSS removed — `components/tracker/tracker-board.tsx`, `app/globals.css`
- 2026-11-01 — Ocean, matched to the canvas: desktop top bar (breadcrumb, Ask) and phone tab bar with raised Quick log + Ask (no Ask bubble; Ask is a right drawer); login/register redesigned (register in two steps on one form); Tracker week strip + four lanes + waiting band; Follow-ups inbox; Quick log full screen; work log page as a document; note section band; Admin table + drawer; new 404 — `components/shell/*`, `components/ask/ask-widget.tsx`, `components/auth/*`, `app/(auth)/auth-motion.css`, `components/tracker/tracker-board.tsx`, `components/ui/modal.tsx`, `components/quick-log/quick-log.tsx`, `app/(app)/work-logs/[workLogId]/page.tsx`, `components/notes/NoteReader.tsx`, `components/admin/admin-dashboard.tsx`, `app/not-found.tsx`, `app/globals.css`
- 2026-11-01 — Ocean page layouts: Work Logs sprint ribbon + day panel, Tickets status board (default filter All), Notes library list + preview, Resources big search, Favourites shelves, Reports sprint column + paper; fixed ticket create/edit failing with an empty Project (sent `null`, schema wants a string) — `components/work-log/sprint-deck.tsx`, `components/tickets/ticket-board.tsx`, `components/notes/NoteLibrary.tsx`, `components/resources/resource-library.tsx`, `app/(app)/favourites/page.tsx`, `components/reports/report-view.tsx`, `app/globals.css`
- 2026-11-01 — Ocean redesign of the signed-in app: sidebar + phone header/bottom tab bar, Ocean palette and gradient page, Inter/Sora/JetBrains Mono, rounder radii and soft card shadows, Tracker lanes and item tiles, Ask button and toasts clear the tab bar, Note reader sticky offsets follow `--dock-clearance` — `app/globals.css`, `app/layout.tsx`, `app/manifest.ts`, `components/shell/app-nav.tsx`, `components/shell/app-shell.tsx`, `components/tracker/tracker-board.tsx`, `components/ask/ask-widget.tsx`, `components/ui/toast.tsx`, `components/ui/mui-provider.tsx`, `components/notes/NoteReader.tsx`
- 2026-10-27 — AI calls skip OpenRouter while it's out (free daily limit until its reset, or a cooldown) and go straight to Groq; OpenRouter timeout 40 s when Groq is set — `app/src/lib/ai-summary.ts`
- 2026-10-27 — Profile AI card: OpenRouter and Groq (backup) parts; a user's own Groq key (encrypted, checked with Groq), used before `GROQ_API_KEY`; Ask treats a bare `openrouter/free` model as the default — `app/prisma/schema.prisma` + migration `user_groq_key`, `lib/ai-settings.ts`, `actions/profile.ts`, `components/profile/ai-settings.tsx`, `lib/validation.ts`, `lib/ask.ts`
- 2026-10-27 — Ask handles notebooks with the AI: create / rename / describe / re-icon a notebook, save a pasted document into a new or existing one, asking when the title is missing or already used; Save changes / Revert cards with before → after; the rule-based paste shortcut is gone — `app/src/lib/ask.ts`, `lib/note-import.ts`, `lib/note-icons.ts` (`findIcon`), `lib/note-store.ts` (`updateNoteDetails`), `actions/notes.ts` (`saveNotebookDetails`, `importNotebook`), `components/ask/ask-widget.tsx`, `lib/validation.ts`
- 2026-10-27 — Ask: copy buttons on messages/answers, Try again after a failure, slow-AI wait hint, growing message box, inline code; Groq rotates its models and waits out short rate limits; Ask skips `openrouter/free` when Groq is set — `app/src/components/ask/ask-widget.tsx`, `lib/ai-summary.ts`, `lib/ai-settings.ts`, `lib/ask.ts`, `app/.env.example`
- 2026-10-26 — Pasted notebooks: one section, a page per `##`; updates match the paste (unmentioned pages removed, counted on the card); long pasted messages get Show all — `app/src/lib/note-import.ts`, `ask.ts`, `components/ask/ask-widget.tsx`
- 2026-10-26 — Groq backup for every AI call when OpenRouter fails; Ask saves a pasted markdown document as a notebook (create, or update the one with that title) after a confirm card; Compose project name pinned after the folder rename — `app/src/lib/ai-summary.ts`, `ai-settings.ts`, `note-import.ts`, `ask.ts`, `actions/notes.ts`, `components/ask/ask-widget.tsx`, `components/profile/ai-settings.tsx`, `docker-compose.yml`, `app/.env.example`

- 2026-10-23 — Agent kit: code map + ui/backend/docs-sync skills, explorer/designer/backend/memory-keeper/reviewer agents, `docs:check` script and Stop hook; AGENTS.md reads the map first; Architecture §3 gained the missing phone routes; snapshot refreshed; leftover "Personal Workspace" names → WorkNest (root package name, README clone URL, schema header, PRD naming note) — `.claude/skills/worknest-*`, `.claude/agents/*`, `.claude/settings.json`, `scripts/check-docs.mjs`, `package.json`, AGENTS.md, Architecture §2/§3/§8, skills.md §12/§13
- 2026-10-23 — Phone Tracker parity: `GET /api/mobile/tracker` also returns `options` (channels, people, saved note tags); `POST` takes `pinned`; `GET`/`PATCH /api/mobile/tracker/:id` (detail with history; PATCH also stars or reschedules); `POST /api/mobile/tracker/:id/updates`; `PATCH /api/mobile/resources/:id` stars a resource — `app/src/lib/mobile-api.ts`, `app/src/app/api/mobile/**`, `mobileTrackerPatchSchema`
- 2026-10-23 — Phone Resources API: `GET`/`POST /api/mobile/resources` (library + the user's resource types; saves with `createResourceSchema`), same token as the Tracker API. The owner's phone app was renamed from Pulse to Kaizen; docs and comments follow — `app/src/app/api/mobile/resources/route.ts`, `app/src/lib/mobile-api.ts`
- 2026-10-22 — Kaizen phone link: `/api/mobile/connect` + `/api/mobile/tracker` let the owner's Kaizen app list, add, tick and edit Tracker entries with a Tracker-only token — `lib/mobile-api.ts`, `lib/auth.ts` (`checkCredentials`), `lib/auth.config.ts`, `lib/validation.ts` (`mobileTrackerPatchSchema`), `app/api/mobile/*`, PRD §4/§5.14, Architecture §3/§4/§6
- 2026-10-22 — Vercel Production builds apply migrations before building (Preview skips) — `app/scripts/vercel-build.mjs`, `app/package.json`, Architecture §2/§8/§9, skills.md §11
- 2026-10-22 — Applied `tracker_personal_todos` to the hosted DB; live `/tracker` was erroring after PR #16 deployed without it — `npm run db:hosted`, Memory Gotchas
- 2026-10-21 — Personal sticky notes: Shift+Enter new line in the add field, line breaks kept, inline Edit (Enter saves, Escape cancels) — `lib/validation.ts` (`noteLines`, `editPersonalTodoSchema`), `lib/follow-ups.ts`, `actions/follow-ups.ts`, `components/tracker/tracker-board.tsx`, PRD §5.3, Architecture §4/§5, Design-System
- 2026-10-21 — To-do tab gets a Work / Personal toggle (Work default); personal to-dos show as sticky notes and stay out of Work Logs / sprint reports — `prisma/schema.prisma` + migration `tracker_personal_todos`, `lib/follow-ups.ts`, `lib/reports.ts`, `lib/ask.ts`, `lib/validation.ts`, `components/tracker/tracker-board.tsx`, `app/globals.css`, PRD §4/§5.3, Architecture §5, Design-System
- 2026-10-19 — Ask became an agent: looks things up itself (search, logs by date range, done items), proposes done/reopen/reschedule/update as well as new items, chat survives reload — `lib/ask.ts`, `lib/ai-summary.ts` (`openRouterChat`), `lib/validation.ts`, `components/ask/ask-widget.tsx`, `app-shell.tsx`, PRD §4/§5.13/§7, Architecture §4, Design-System §8
- 2026-10-19 — Ask drafts to-dos/follow-ups/notes (Add to Tracker / Skip cards), always sees open Tracker entries with due wording, describes its abilities; new placeholder and suggestions — `lib/ask.ts`, `actions/ask.ts`, `components/ask/ask-widget.tsx`, `lib/validation.ts`, PRD §4/§5.13/§7, Architecture §4
- 2026-10-19 — Ask no longer reports to-dos done since as overdue (drops stale log summaries, flags real overdue); every struck to-do on Work Logs shows its done date; summaries note "since done" and go stale when a to-do is finished later — `lib/ask.ts`, `lib/day-tracker.ts`, `lib/worklog-summary.ts`, `sprint-deck.tsx`, `day-todos.tsx`, `work-log-summary.tsx`, PRD §5.1/§5.13
- 2026-10-17 — Ask your workspace: bottom-right chat answering from your own records with source links; Tracker `?open=` and Tickets `?ticket=` deep links; toasts lifted above it — `lib/ask.ts`, `actions/ask.ts`, `components/ask/ask-widget.tsx`, `components/shell/app-shell.tsx`, `components/ui/toast.tsx`, `tracker-board.tsx`, `ticket-board.tsx`, `globals.css`, PRD §4/§5.13/§7, Architecture §3/§4, Design-System §8
- 2026-10-17 — To-dos finished later show struck through with "done <date>" on older Work Log days; ticking/reopening a to-do appends a "Marked done"/"Reopened" timeline entry — `lib/day-tracker.ts`, `components/work-log/sprint-deck.tsx`, `components/work-log/day-todos.tsx`, `lib/follow-ups.ts`, `lib/rich-text.ts`, `components/tracker/tracker-board.tsx`, PRD §5.1/§5.3
- 2026-10-17 — Fix: adding a Tracker note crashed the page (null-prototype TipTap attrs sent to a Server Action); doc is now plain JSON — `components/tracker/update-editor.tsx`
- 2026-10-15 — Work Logs: ‹ › previous/next sprint arrows, `?day=` picks the sprint, logs queried by sprint range — `app/(app)/work-logs/page.tsx`, PRD §5.1, Architecture §3
- 2026-10-15 — Tags lose their fill: coloured text only (owner: solid and pastel capsules both looked off) — `components/ui/tag-chip.tsx`, `lib/tag-colors.ts`, `components/resources/resource-library.tsx`, `components/tracker/tracker-board.tsx`

- 2026-10-15 — Work log detail redesigned from the owner's mockup (dark hero band with title + counts, log left, to-dos/history/details right); Resources type list on a dark panel and solid tag capsules (owner: no pastels) — `app/(app)/work-logs/[workLogId]/page.tsx`, `components/resources/resource-library.tsx`, `components/ui/tag-chip.tsx`, `lib/tag-colors.ts`, docs

- 2026-10-15 — Live /tracker 500 after deploy: `tracker_rich_updates` hadn't been applied to Neon; ran `db:hosted` (migrate deploy). Reminder: hosted migration before merging schema changes (skills.md §11 step 6) — Neon

- 2026-10-15 — Full editor (links, image/file upload, Markdown paste) in every large text field: `MarkdownEditor` upgraded, Resource + Achievement descriptions switched to it and render formatted; Notes add buttons tinted — `components/work-log/markdown-editor.tsx`, `components/ui/editor-uploads.ts`, `components/resources/resource-library.tsx`, `components/achievements/achievements-board.tsx`, `app/(app)/favourites/page.tsx`, `lib/rich-text.ts`, `components/notes/NoteForm.tsx`, `components/notes/SectionEditor.tsx`, `app/globals.css`

- 2026-10-15 — Delete on every Tracker row; header/composer popups no longer hidden under the columns (stacking fix, also fixes "Clear date"); coloured tag capsules (Resources sidebar + rows, Tracker notes); Resources type list on a card with a tinted current type — `components/tracker/tracker-board.tsx`, `components/resources/resource-library.tsx`, `components/ui/tag-chip.tsx`, `lib/tag-colors.ts`

- 2026-10-15 — Tracker rich editor (full toolbar inside the field, formatted/Markdown paste, image + file uploads ≤4 MB), optional note date (default today), to-dos first in Today; migration `tracker_rich_updates` (`FollowUpUpdate.doc`, `FollowUpFile`) — `components/tracker/update-editor.tsx`, `lib/rich-text.ts`, `lib/follow-ups.ts`, `lib/validation.ts`, `lib/admin.ts`, `app/api/tracker-files/**`, `components/tracker/tracker-board.tsx`, `app/globals.css`, `prisma/schema.prisma`

- 2026-10-14 — Resources redesigned from the owner's mockup: Type/Tags side column, one sortable list of rows with initials tiles, underline search; sanity pass (typecheck, lint, build) and stale doc lines fixed — `components/resources/resource-library.tsx`, `PRD.md`, `Design-System.md`, `Memory.md`

- 2026-10-14 — Tracker: formatting toolbar moved inside the text field (dialog + note composer), dialog Status/Added/Due values aligned on one row, note rows show the title only (owner reversed "latest update on the card" for notes) — `components/tracker/tracker-board.tsx`, `components/tracker/note-text.tsx`, docs

- 2026-10-14 — Tracker reworked to the owner's second mockup: two columns per tab, add field beside the title, tabs + search on the top line, status eyebrows on rows; side column removed — `components/tracker/tracker-board.tsx`, `app/globals.css`, docs

- 2026-10-14 — Tracker redesign from the owner's mockup (side glance column, Today/Upcoming buckets, collapsed finished groups, round ticks, underline add field), note composer with formatting, latest message on rows, two-column entry dialog; Resources All tab and same-name type merge/guard — `components/tracker/tracker-board.tsx`, `components/tracker/note-text.tsx`, `components/resources/resource-library.tsx`, `lib/resource-types.ts`, `lib/user-lists.ts`, `components/profile/list-editors.tsx`, `components/ui/modal.tsx`, `app/globals.css`

- 2026-10-14 — Aligned Tracker tabs with Tickets, removed oversized row indices, labelled the latest follow-up reply inline, defaulted new follow-ups to Slack and today's reminder date, clarified that the date means when to follow up again, and replaced the Who datalist with a searchable free-text autocomplete — `components/tracker/tracker-board.tsx`, docs

- 2026-10-14 — Changed the full-width navbar from slate to a darker deep teal while retaining its white active underline and high-contrast labels — `app/globals.css`, `Design-System.md`

- 2026-10-14 — Repacked Work Log detail into independent columns with To-dos first on the right while preserving Ticket history, and restored Blocked as a selectable/filterable ticket status — `work-logs/[workLogId]/page.tsx`, `components/{tickets/ticket-board,ui/ticket-status-badge}.tsx`, `lib/workflow-status.ts`, docs

- 2026-10-14 — Added standalone ticket creation at the top of Tickets, compressed the ticket journey, and surfaced the newest history item above the update form — `components/tickets/ticket-board.tsx`, `actions/tickets.ts`, `lib/{tickets,validation}.ts`, docs

- 2026-10-14 — Moved the authenticated nav from the bottom dock to a centred full-width top bar with a white active underline, added direct editing for a ticket's number/title/project with duplicate-number protection, gave the selected ticket row a teal highlight, and fixed long Work Log to-do titles so they wrap inside their card — `components/shell/{app-nav,app-shell}.tsx`, `components/tickets/ticket-board.tsx`, `components/work-log/day-todos.tsx`, `actions/tickets.ts`, `lib/{tickets,validation}.ts`, `app/globals.css`, docs

- 2026-10-12 — Rebuilt Tracker as a full-width grouped record: removed the decorative stats column, surfaced latest notes, kept completed/closed/archived items visible by date, removed the repeated Resources type heading, and let Work Log to-do titles wrap — `components/tracker/tracker-board.tsx`, `components/resources/resource-library.tsx`, `components/work-log/day-todos.tsx`, docs

- 2026-10-11 — Added an unmistakable full-page local tint/frame and large environment ribbon; its switch and actual colours live only in Git-ignored `app/.env.local` and remain absent from Vercel — `app/src/app/layout.tsx`, `app/.env.local` (ignored)
- 2026-10-11 — Added GSAP route-family page-load choreography (editorial, library, console, workflow and document variants), kept Work Logs' bespoke calendar sequence, scrolling static and reduced-motion safe — `app/package.json`, `app/package-lock.json`, `components/shell/{page-motion,app-shell}.tsx`, `components/shell/scroll-reveal.tsx` (deleted), `app/globals.css`
- 2026-10-11 — Fixed anonymous homepage cards at narrow phone widths: feature-preview rows now shrink/ellipsis instead of forcing a 360px grid track, AI recap cards stay inside 320px, and login/register remained overflow-free — `app/src/app/(marketing)/home.css`, `app/src/components/home/feature-showcase.tsx`
- 2026-10-11 — Reinitialized the local Git repository for `git@github.com:stingo-36/WorkNest.git`; working files were preserved and nothing was staged, committed or pushed — `.git`, `Memory.md`
- 2026-10-11 — Re-audited mobile typography across public, authenticated and source-backed detail/editor pages; aligned Work Logs/auth headings, reduced Tracker/Notes display metrics, and made shared controls, Profile switches/list editors and recurring actions at least 44px on phones — `app/globals.css`, `app/(auth)/auth-motion.css`, `components/ui/{button,password-field,toast}.tsx`, `components/{auth,work-log,profile,resources,shell}/*`, `app/(app)/work-logs/[workLogId]/page.tsx`
- 2026-10-11 — Fixed phone responsiveness: five-item bottom dock with safe-area/content clearance, Favourites in the mobile account menu, adaptive Profile section select, smaller fluid headings and controls, and compact non-overflowing Admin cards/header/actions — `components/shell/{app-nav,app-shell,page-head}.tsx`, `components/profile/profile-form.tsx`, `components/admin/admin-dashboard.tsx`, `app/globals.css`
- 2026-10-11 — Added persisted User/Admin roles and a server-guarded, read-only admin dashboard with system totals and per-account WorkNest statistics; migration `user_roles` — `prisma/schema.prisma`, `prisma/migrations/20261011093412_user_roles`, `lib/admin.ts`, `app/(app)/admin/page.tsx`, `lib/user-settings.ts`, `components/shell/app-nav.tsx`
- 2026-10-11 — Rebuilt Admin as an interactive account operations console; added admin password reset, record/account deletion with typed-email confirmation, self-service password change, global session revocation via `authVersion`, and role-aware post-login routing; migration `account_session_version` — `components/admin/admin-dashboard.tsx`, `actions/{admin,auth,profile}.ts`, `lib/{admin,account-security,auth,session}.ts`, `components/profile/password-settings.tsx`, `prisma/*`
- 2026-10-11 — Made WorkNest installable on mobile/desktop: manifest + branded icons, iOS metadata, service-worker registration with a private-data-safe offline screen, and an account-menu install option with native Chromium prompt / Add-to-Home-Screen instructions — `app/manifest.ts`, `public/{sw.js,offline.html,icons/*}`, `components/pwa/*`, `components/{providers,shell/app-nav,shell/app-shell}.tsx`, `next.config.ts`, `proxy.ts`
- 2026-10-11 — Favourites rebuilt from the owner's screenshot; Tickets in the shared style; `PageHead` on every list page (PageBand retired); Teal & Ink app-wide; fluid type scale; 12px text floor, 16px inputs on phones; small tap targets fixed; responsive-design skill installed — `components/shell/page-head.tsx`, `app/(app)/favourites/page.tsx`, `components/tickets/ticket-board.tsx`, `app/globals.css`, `components/ui/mui-provider.tsx`, profile / achievements / reports / tracker / notes / resources components
- 2026-10-10 — Resources rebuilt from the owner's screenshot (title + search + Add, underline type tabs + All types, tag row, two-column open cards) — `components/resources/resource-library.tsx`, `app/globals.css`
- 2026-10-10 — Tracker and Notes list rebuilt as layout "F" (summary column + numbered queue / bookshelf, `.tk-focus` styles) — `components/tracker/tracker-board.tsx`, `components/notes/NoteLibrary.tsx`, `app/(app)/notes/page.tsx`, `app/globals.css`
- 2026-10-09 — PR #5 merged; migration `worklog_ai_title` applied to live (`db:hosted`, owner-approved) — live schema up to date

- 2026-10-09 — Builds no longer need a database: `prisma.config.ts` tolerates a missing `DATABASE_URL`, Prisma client created lazily (fixes the failing Vercel Preview build) — `app/prisma.config.ts`, `app/src/lib/prisma.ts`

- 2026-10-09 — Background AI summary + title on leaving the editor (only when content changed); summary input now tickets, work done, the day's to-dos/follow-ups/notes (no meetings); migration `worklog_ai_title` (`aiInputHash`, `titleGenerated`) — `app/api/work-logs/[workLogId]/ai-refresh/route.ts`, `lib/{worklogs,worklog-summary,ai-summary,day-tracker}.ts`, `components/work-log/work-log-editor.tsx`, `actions/worklog.ts`, `lib/validation.ts`, `app/(app)/work-logs/page.tsx`

- 2026-10-09 — Pushed local work-log data to live (owner-approved): sahiltari36@gmail.com 6 Oct (title, meeting notes, ticket update) and 7 Oct (new log), tickets 25917 + 26057; one transaction of id-upserts after a live backup and a dry run; work logs now identical on both — procedure in skills.md §11b

- 2026-10-09 — Work Logs: counts line → day/ticket search (`components/work-log/deck-search.tsx`), quick-log bar removed (`QuickLogBar` deleted), empty day-card sections hidden, card header on one row with tighter type — `app/(app)/work-logs/page.tsx`, `components/work-log/{sprint-deck,open-day-bar}.tsx`, `app/globals.css`

- 2026-10-09 — Nav moved to a floating bottom dock (top bar removed, account menu in the dock / top-right on phones); Work Logs fits the screen, current sprint only, day card = Summary + day's Tracker to-dos / follow-ups / notes (`listTrackerForRange`) — `components/shell/{app-nav,app-shell,menu}.tsx`, `components/work-log/sprint-deck.tsx`, `app/(app)/work-logs/page.tsx`, `actions/follow-ups.ts`, `lib/follow-ups.ts`, `lib/validation.ts`, `app/globals.css`

- 2026-10-09 — Work Logs rebuilt as the sprint deck (animated day columns → day card, quick-log bar, previous-sprint links); Quick log `open(kind, text)` pre-fills the paste step; `OpenDayBar` replaced by `QuickLogBar` — `app/(app)/work-logs/page.tsx`, `components/work-log/{sprint-deck,open-day-bar}.tsx`, `components/quick-log/quick-log.tsx`, `app/globals.css`, PRD §5.1

- 2026-10-09 — Tracker rebuilt as band tabs + list panel + detail panel (Needs you default; entry/new form inline from lg); page shadows and tinted boxes removed app-wide (borders instead) — `components/tracker/tracker-board.tsx`, `app/globals.css`, `app/(app)/work-logs/page.tsx`, `components/tickets/ticket-board.tsx`, `components/work-log/attachments-section.tsx`, `components/reports/report-view.tsx`, `components/resources/resource-library.tsx`, `components/work-log/create-day-tile.tsx`, PRD §5.3

- 2026-10-09 — Shared `PageBand` header on Tracker/Notes/Resources/Favourites/Profile/Achievements/Reports; nav date + Quick log removed; MUI band fields (`tone="band"`); Work Logs day chips (replace the segment bar) and previous sprints folded behind a toggle; card borders removed on Work Logs/Tickets — `components/shell/{page-band,app-nav,app-shell}.tsx`, `components/ui/{band-sx.ts,input.tsx,select.tsx}`, `components/quick-log/quick-log.tsx`, pages, docs

- 2026-10-09 — Work Logs fits the viewport (`.wl-fit`), slate buttons, ticket/meeting cards; Tickets rebuilt to match (band + list + ticket, viewport-fit from lg; old `.tickets-board` CSS removed); Notes books open in 3D on hover (`.book-3d`) — `app/(app)/work-logs/page.tsx`, `components/tickets/ticket-board.tsx`, `components/notes/NoteLibrary.tsx`, `app/globals.css`, PRD §5.1/§5.2/§5.4

- 2026-10-09 — Local DB replaced with a copy of live (6 users, 64 logs); Work Logs band now uses the nav's own tokens (one slate block, nav-style buttons), page Quick log removed, title beside the date — `app/(app)/work-logs/page.tsx`, `components/work-log/open-day-bar.tsx`, `app/globals.css`, skills.md §11a

- 2026-10-09 — Work Logs page rebuilt as "Option B": header band joined to the nav (`.wl-band`, deep sky `--c-primary-active`), day list + selected-day preview via `?day=`; `OpenDayBar` / `EmptyDayActions` replace the create form and timeline here — `app/(app)/work-logs/page.tsx`, `components/work-log/open-day-bar.tsx`, `app/globals.css`, PRD §5.1

- 2026-10-09 — Notebook covers get icon art (large faded icon + dot texture); Tickets table and drawer split into two separate cards — `components/notes/NoteLibrary.tsx`, `components/tickets/ticket-board.tsx`, PRD §5.2/§5.4

- 2026-10-08 — Work Logs create form: removed the Title field (set in the editor instead) — `components/work-log/create-work-log-form.tsx`

- 2026-10-08 — Work Logs: removed the sprint jump list; the timeline takes the full width — `app/(app)/work-logs/page.tsx`, PRD §5.1

- 2026-10-08 — Reports: sprint card rail (replaces the select) and a paper-on-desk preview with one toolbar — `components/reports/report-view.tsx`, PRD §5.9

- 2026-10-08 — Achievements: totals strip, year pills, centred rail with alternating cards from lg — `components/achievements/achievements-board.tsx`, PRD §5.8

- 2026-10-08 — Profile redesign: identity header, horizontal grouped tab bar (was a left rail), settings rows — `components/profile/profile-form.tsx`, PRD §5.7

- 2026-10-08 — Resources: light type facets, tag facets in the sidebar (search `#tag`), plain panel header, masonry cards — `components/resources/resource-library.tsx`, PRD §5.5

- 2026-10-08 — Note reader: white contents panel, slate/sky active states, right "On this page" rail at xl — `components/notes/NoteReader.tsx`, PRD §5.4

- 2026-10-08 — Notes list redesign: bookshelf of accent-coloured covers (replaces the library index) — `components/notes/NoteLibrary.tsx`, `app/(app)/notes/page.tsx`, PRD §5.4

- 2026-10-08 — Favourites redesign: bento grid (intro tile, slate Important tile, note and resource tiles) — `app/(app)/favourites/page.tsx`, PRD §5.6

- 2026-10-08 — Tickets redesign: toolbar with status stacked bar, table + detail drawer (viewport-fit from xl, was lg); list cards and mobile picker removed — `components/tickets/ticket-board.tsx`, `app/globals.css`, PRD §5.2

- 2026-10-08 — Work-log detail redesign: dark details panel (`.wl-hero` tokens retinted to sky) + bento of cards — `app/(app)/work-logs/[workLogId]/page.tsx`, `app/globals.css`, PRD §5.1

- 2026-10-08 — Work-log editor redesign: action strip + one-document layout (`.wl-doc` flattens section cards into ruled chapters) + right margin (On this page, to-dos); attachments moved into the document — `components/work-log/work-log-editor.tsx`, `app/globals.css`, PRD §5.1

- 2026-10-08 — Work Logs listing redesign: split hero (form + slate sprint card with progress ring) and a vertical per-sprint timeline with a sprint jump list; `CreateDayTile` gains a `row` variant — `app/(app)/work-logs/page.tsx`, `components/work-log/create-day-tile.tsx`, PRD §5.1

- 2026-10-08 — Tracker redesign: Needs-you pill strip, underlined tabs, search in the header, To-do kanban (4 columns), Follow-ups as 2 board columns, Notes masonry, add forms on the right — `components/tracker/tracker-board.tsx`, PRD §5.3

- 2026-10-08 — Slate & Sky palette for the workspace: white page, darker borders, dark slate top bar with white-pill active section, sky primary buttons — `app/globals.css`, `components/shell/app-nav.tsx`, `components/ui/button.tsx`, docs

- 2026-10-08 — Quick log: prompt explains headings + worked example; work-log **Use template** (day's meetings, open tickets, Work done); blank template sections dropped — `lib/quick-log.ts`, `actions/quick-log.ts`, `components/quick-log/quick-log.tsx`, docs
- 2026-10-08 — Added Quick log (paste text → AI draft → review → apply) for work logs, to-dos and follow-ups, with a nav button and a Work Logs header button — `lib/quick-log.ts`, `actions/quick-log.ts`, `components/quick-log/*`, `lib/tickets.ts` (`findTicketsByKeyHint`), `lib/ai-summary.ts` (`checkReasoning`), `lib/validation.ts`, `components/shell/{app-shell,app-nav}.tsx`, docs

- 2026-10-07 — Replaced Tracker's small Needs you count line with a first-class action section listing overdue/today to-dos, replies to answer and due nudges, with direct item and full-list access — `components/tracker/tracker-board.tsx`, docs

- 2026-10-07 — Moved the work-log detail To-dos card to the top of the right rail before Attachments; ensured completed and overdue/not-done to-dos both make the day eligible for AI summary generation — `work-logs/[workLogId]/page.tsx`, `components/work-log/{day-todos,work-log-summary}.tsx`, `lib/worklog-summary.ts`, docs

- 2026-10-04 — Mobile pass across the site: phone type scale +1 step, 16px fields (no iOS zoom), 16px gutters, larger tap targets (`.tap-area`, resource icon buttons); audited every page at 360/375px — `globals.css`, `shell/app-shell.tsx`, `shell/app-nav.tsx`, `notes/NoteReader.tsx`, `notes/NoteForm.tsx`, `tracker/tracker-board.tsx`, `work-log/*`, `resources/resource-library.tsx`

- 2026-10-04 — Notes: level-2 page headings shown as tinted accent bands (sections of a topic easy to spot); edit page *At a glance* scrolls on its own; smooth, snap-free topic jumps in reader and editor (frame-by-frame chase, lazy mounts paused mid-jump, height estimates for unmounted pages, memoised reader column, lazy page editors); block headings all use one blue band (per-block colours tried and dropped the same day), topic dividers and `hr` darkened to 2px `--c-border-strong` — `globals.css`, `components/notes/{smooth-scroll,doc-height}.ts`, `NoteReader.tsx`, `NoteViewer.tsx`, `NoteForm.tsx`, `PageEditor.tsx`

- 2026-10-03 — Homepage nav/footer links renamed to Workspace · AI summaries · Get started with matching anchors (`#workspace`, `#ai-summaries`, `#get-started`; verified each lands on its screen); docs audit: Memory snapshot rewritten, stale gotcha removed, Architecture layout fixed (23 migrations); removed dead `app/scripts/generate-banner-scene.py` and unused `images.qualities` in `next.config.ts` — `components/home/home-page.tsx`, `next.config.ts`, docs
- 2026-10-03 — Homepage one-section-per-scroll restored with native snapping (`snap-stop: always`), now without the animation load that made it jerky — `(marketing)/home.css`
- 2026-10-03 — Homepage back to free native scrolling: JS pager removed (it made you wait between scrolls), no snapping; perf fixes kept — `components/home/home-page.tsx`, `(marketing)/home.css`
- 2026-10-03 — Homepage scrolling smoothed: CSS scroll-snap replaced by an eased one-screen-per-gesture pager (wheel, keys, anchors; momentum swallowed); off-screen loops paused; animated art layer-promoted — `components/home/screen-pager.tsx`, `components/home/home-page.tsx`, `(marketing)/home.css`
- 2026-10-03 — Cleanup + sanity pass: removed unused code (19 never-imported files incl. `components/marketing/*`, `components/banner/*`, `ui/card`, `ui/priority-indicator`, `skiper40`; the `/banner` route + `components/portfolio/*` + `public/Images`; ~565 lines of dead CSS; 4 unused fonts; 20 unused exports; packages `gsap`, `@gsap/react`, `zeed-dom`; create-next-app SVGs); `typecheck` now runs `next typegen` first (it failed on a fresh clone); `.env.example` AI comment corrected; README updated (features, no-Docker setup, config, troubleshooting); verified a fresh copy installs, lints and builds — `app/src/**`, `app/package.json`, `package.json`, `README.md`, docs
- 2026-10-03 — Ticket status badges unified: all light tint + ring + dark label (no solid fills), one hue per stage — In progress blue, Sent to QA orange, Ready for production pink, Released muted ink, Done green; timeline pill matches — `components/ui/ticket-status-badge.tsx`, `components/tickets/ticket-board.tsx`, `app/globals.css`
- 2026-10-03 — Workspace accent switched purple → homepage blue (`#4562c9`; statuses/tracker re-toned: ready-for-prod & upcoming/waiting orange, replied pink); active nav tab no longer tinted — `app/globals.css`, `components/ui/mui-provider.tsx`, `lib/note-colors.ts`
- 2026-10-03 — Workspace recoloured to the homepage palette (tokens, header, work-log hero, MUI, icon colours, note fallbacks) — `app/globals.css`, `components/ui/mui-provider.tsx`, `lib/note-colors.ts`
- 2026-10-03 — Removed the unused DiceBear avatars (`person.tsx`, `people.ts`, `@dicebear/*`, `.person*` CSS, `Shape*` backdrops); hero entrance reordered (all four characters together first, headline lines next, doodles popping in at scattered `--dd` delays throughout, orange ring drawn last); auth avatar static with no shadow (fixes a grey box from drop-shadow + mask); "Let's start" fully clickable (the "one" line overlapped it) — `app/package.json`, `app/brand-art.css`, `components/home/doodles.tsx`, `(marketing)/home.css`, `(auth)/auth-motion.css`
- 2026-10-03 — Hero's four DiceBear people replaced by the user's 3D characters on brush strokes (already transparent; split into `public/home/hero-1…4.webp`), resized for landscape art; DiceBear `person`/`people` now unused — `components/home/home-page.tsx`, `(marketing)/home.css`
- 2026-10-03 — Auth panels re-tinted to match the character art (login pinks, register blue–violets; were lavender/peach and clashed); register figure's hard trouser cut faded with a mask — `(auth)/auth-motion.css`
- 2026-10-03 — Auth art swapped for the user's newer render (bean bag + laptop on login, clipboard on register, with brush strokes), same cut-out process — `public/home/auth-login.webp`, `public/home/auth-register.webp`
- 2026-10-03 — Login/register panels use the user's 3D character (split from one render, white background flood-filled out so the mug/clipboard survive): laptop + coffee on login, clipboard on register — `components/auth/auth-shell.tsx`, `(auth)/auth-motion.css`, `public/home/auth-login.webp`, `public/home/auth-register.webp`
- 2026-10-03 — Homepage scroll motion unified: every screen replays its entrance on arrival (rise when scrolling down, drop when scrolling up), hero/recap keyframes restart, one flick = one screen (`scroll-snap-stop`); GSAP `Reveal` removed from `/` — `components/home/screen-motion.tsx`, `components/home/home-page.tsx`, `components/home/feature-showcase.tsx`, `(marketing)/home.css`
- 2026-10-03 — Recap: shoes no longer cropped (screen pinned to 100dvh, stage sizes to the space left); avatar hover tilt/zoom/float/breathe removed (fade-in only); kicker + facts row removed — `(marketing)/home.css`, `components/home/recap-avatar.tsx`, `components/home/home-page.tsx`
- 2026-10-03 — Recap centre character is now the user's full-body 3D render (cream background removed, WebP with alpha, ~180 KB); stage resized for a portrait figure — `public/home/recap-avatar.webp`, `components/home/recap-avatar.tsx`, `(marketing)/home.css`
- 2026-10-03 — Recap redone as the reference poster layout (headline + rule, facts, spines | centre 3D man | pitch + CTA); boy image removed; Fluent 3D "Man technologist" stand-in — `components/home/home-page.tsx`, `components/home/recap-avatar.tsx`, `public/home/recap-avatar.png`, `(marketing)/home.css`
- 2026-10-03 — Recap character: user's 3D render added (`public/home/recap-avatar.webp`) in an arch frame with float, breathe and cursor tilt; full-body version pending from the user — `components/home/recap-avatar.tsx`, `(marketing)/home.css`
- 2026-10-03 — Recap: robot and three.js removed; image slot for a user-supplied 3D character (`public/home/recap-avatar.png`, hidden while missing, floats in the arch) — `components/home/recap-avatar.tsx`, `components/home/home-page.tsx`, `(marketing)/home.css`, `package.json`, `src/proxy.ts`
- 2026-10-02 — Recap avatar is now a live 3D robot: three.js (lazy-loaded), idles, waves on first view, thumbs-up on click, follows the cursor, pauses off-screen, static under reduced motion; `glb` allowed through the proxy — `components/home/robot-stage.tsx`, `public/home/robot.glb`, `src/proxy.ts`, `package.json`, `(marketing)/home.css`
- 2026-10-02 — Recap rebuilt as tilted step spines + large cropped avatar + AI sticker (old timeline/card CSS removed); fixed a tablet rule an earlier edit had mangled (`.fs` single column under 900px) — `components/home/home-page.tsx`, `(marketing)/home.css`
- 2026-10-02 — Recap redesigned: two columns (heading + avatar with floating tags | vertical timeline), content trimmed to three lines per step, Copy button removed, fewer doodles (hidden on phones) — `components/home/home-page.tsx`, `(marketing)/home.css`
- 2026-10-02 — Recap: new generic sample content (TCK-214/219, client call, staging blocker); doodles now scattered across the whole section (`.rc-doodles`/`.rc-dd-*`) instead of a head cluster. How it works rewritten product-wide (not sprint-only): "Save it once, use it anytime." — Save it / Find it / Use it, mentions notes, resources, achievements — `components/home/home-page.tsx`, `(marketing)/home.css`
- 2026-10-02 — Features: richer gradient, tighter number column, 5 animated doodles per area (new marks in `doodles.tsx`); AI recap rebuilt as a card-less timeline with doodle art in place of the side copy (`.rc-*`, no gradients, generic content, old `.home-flow*`/`.home-sample*` removed); one-font experiment reverted — `(marketing)/home.css`, `components/home/home-page.tsx`, `components/home/feature-showcase.tsx`, `components/home/doodles.tsx`
- 2026-10-02 — Features polish: autoplay 4s (`CYCLE_MS`, also drives the progress bar via `--fs-cycle`); full-screen backdrop is a diagonal wash from the tone into a neighbour (`--tone-2`) + drifting glow, new area fades in from a slight zoom; numbers enlarged, baseline-aligned and grow with the active title; preview type scaled up; darker `--h-muted` in the section for contrast; previews use generic sample content (no real tickets/people) — `(marketing)/home.css`, `components/home/feature-showcase.tsx`
- 2026-10-02 — Features: on desktop the area tint fills the whole screen (`.fs-backdrop`, one layer per area, cross-faded) and the preview panel goes clear; active tab title grows, inactive ones shrink; homepage `scroll-padding-top: 0` so snapped screens aren't clipped — `(marketing)/home.css`, `components/home/feature-showcase.tsx`
- 2026-10-02 — Hero "Let's start" pill nudged down (`translate: 0 0.8cqi`) so it centres in the gap between "Keep it" and "one"; reset on mobile — `(marketing)/home.css`
- 2026-10-02 — Features: title full width on one line; showcase always auto-plays (click jumps, cycle continues; off under reduced motion via `useSyncExternalStore`); previews are content laid on the tinted panel with line-by-line entry + a faint area doodle (no cards) — `components/home/feature-showcase.tsx`, `(marketing)/home.css`

- 2026-10-02 — Hero: removed the intro line; chip/"in"/button row centred; on snapped screens the art spans full width with people pinned to the corners (height-sized) and the headline sized by viewport height — `home-page.tsx`, `(marketing)/home.css`

- 2026-10-02 — Homepage: one-viewport snapped screens (hero / features / recap / how+CTA+footer), features became a tab + live-preview showcase (no repeated avatars), centred coloured steps, type-scale tokens, tighter hero chip row; login/register: no cards, fit one screen, person + statement panel — `components/home/feature-showcase.tsx`, `home-page.tsx`, `(marketing)/home.css`, `auth/auth-shell.tsx`, `(auth)/auth-motion.css`

- 2026-10-02 — Homepage v2: DiceBear people in shapes, DM Serif Display, banner-measured hero stage, features lineup, AI recap flow, coloured step numbers, tighter sizing/wider content; login/register redesigned (card + app-preview collage panel) — `components/home/{people.ts,person.tsx,home-page.tsx}`, `app/brand-art.css`, `(marketing)/home.css`, `components/auth/auth-shell.tsx`, `(auth)/auth-motion.css`, `app/layout.tsx`, `package.json` (+@dicebear/core, @dicebear/collection)

- 2026-10-02 — Homepage redesigned to the "Next Level" banner style (serif hero, chip/pill, doodles, colour shapes, Features/AI recap/How it works/CTA); Playfair Display added; `PortfolioReveal` now plays once and fades from below; earlier spacing/type polish on `banner.css` (now `/banner` only) — `components/home/*`, `(marketing)/home.css`, `(marketing)/page.tsx`, `app/layout.tsx`, `portfolio/portfolio-reveal.tsx`, `banner/banner.css`

- 2026-10-02 — AI robustness: separate `cut_off` failure, model named in error messages, one automatic retry on cut-off/bad replies, report headings normalised (bold / `#` / "Problems/Blockers"), report token budget 8000 — `lib/ai-summary.ts`, `lib/reports.ts`, `actions/reports.ts`, `actions/worklog.ts`

- 2026-10-02 — Removed the AI resource-description feature (user didn't want it) — deleted `lib/resource-description.ts`; reverted `actions/content.ts`, `resources/resource-library.tsx`, `lib/validation.ts`

- 2026-10-02 — Resources: AI writes/rephrases a new resource's description once after first save (toast, Undo on rephrase) — `lib/resource-description.ts`, `actions/content.ts`, `resources/resource-library.tsx`

- 2026-10-02 — Summaries and 5-15 reports are AI-only: no code-built fallback; clear messages when AI is off or fails; old code-built rows hidden; new `AI_UNAVAILABLE` error code — `lib/ai-summary.ts`, `lib/worklogs.ts`, `lib/worklog-summary.ts`, `lib/reports.ts`, `lib/result.ts`, `actions/worklog.ts`, `actions/reports.ts`, `work-log-summary.tsx`, `report-view.tsx`, `profile/ai-settings.tsx`

- 2026-10-02 — Reports: copy moved onto the report as a bar with "Copy for Google Docs" and "Copy as plain text" — `components/reports/report-view.tsx`

- 2026-10-02 — Reports: no meetings group; preview + copy now match the Google Doc layout (centred title/date, section bands, bold groups) via `report-format.ts` — `components/reports/*`, `lib/reports.ts`

- 2026-10-02 — Reports page (account menu): per-sprint "5-15 Report" in the user's doc format, AI or built, stored, rich copy for Google Docs; new `SprintReport` model; shared `openRouterComplete`; in-word underscores kept when stripping Markdown — `lib/reports.ts`, `actions/reports.ts`, `components/reports/report-view.tsx`, `reports/page.tsx`, `shell/app-nav.tsx`, migration `20261002075312_sprint_reports`

- 2026-10-02 — Summaries switched from a prose paragraph to headingless bullet points (one per thing done), built and AI — `lib/worklog-summary.ts`, `lib/ai-summary.ts`

- 2026-10-02 — Summaries are now a short prose paragraph (no Tickets/Meetings/To-dos sections) for both the built and AI versions; duplicate same-named to-dos collapsed — `lib/worklog-summary.ts`, `lib/ai-summary.ts`, `lib/worklogs.ts`

- 2026-10-02 — Work-log summaries (AI and built) now include the day's to-dos: completed that day + overdue/not done; the client sends `getTimezoneOffset()` so the split matches the To-dos card — `lib/worklogs.ts`, `lib/worklog-summary.ts`, `lib/ai-summary.ts`, `work-log-summary.tsx`

- 2026-10-02 — `db:seed:fill` now tops up empty auto-created logs (blank meetings + ticket work) instead of skipping them; filled tariboi36's current sprint — `prisma/seed-fill.ts`

- 2026-10-02 — New `db:seed:achievements` seeder (7 achievements, re-runnable); seeded tariboi36 across all sections — `prisma/seed-achievements.ts`, `package.json`

- 2026-10-02 — AI summaries shortened (≤60 words, 2–4 bullets); replies that are cut off, too long or leaked reasoning are discarded (fallback to entry-built); default model now free Gemma before `openrouter/free` — `lib/ai-summary.ts`, `lib/ai-settings.ts`

- 2026-10-02 — Profile → Account → AI summaries card (moved in from its own menu item the same day): save/replace/remove an OpenRouter key (encrypted) and model list; summaries use it before the env key — `components/profile/ai-settings.tsx`, `lib/ai-settings.ts`, `lib/secret-box.ts`, `actions/profile.ts`, migration `20261002071747_user_openrouter_key`

- 2026-10-02 — Work-log summary now AI-written via OpenRouter (free models, entry-built fallback), auto-generated once on first view; new `WorkLog.summaryModel`; `OPENROUTER_*` env — `lib/ai-summary.ts`, `lib/worklog-summary.ts`, `lib/worklogs.ts`, `components/work-log/work-log-summary.tsx`, migration `20261002071422_work_log_summary_model`

- 2026-10-02 — Heading/spacing audit of every app page (rendered DOM): one h1 per page, no skipped levels, all font sizes/weights on the scale. Fixed: notes list rows h2; note reader desktop h1 (sidebar title); note content headings shifted (`headingOffset`: reader 3, editor 2; CSS by `data-level`); resources empty state h2 + card/command titles h3; page-header gap unified to 24px; string descriptions as `<p>` — `notes/editor-extensions.ts`, `NoteViewer.tsx`, `RichTextEditor.tsx`, `NoteReader.tsx`, `NoteLibrary.tsx`, `resource-library.tsx`, `shell/page-header.tsx`, `tracker-board.tsx`, `(app)/work-logs/page.tsx`, `globals.css`

- 2026-10-02 — Work-log detail: removed the stats row (tickets / meetings / projects / attachments) and compacted the navy header — `work-logs/[workLogId]/page.tsx`

- 2026-10-02 — Work-log Summary card on the detail page (Generate / Regenerate, stale note), new `WorkLog.summary` + `summaryGeneratedAt` — `lib/worklog-summary.ts`, `lib/worklogs.ts`, `actions/worklog.ts`, `components/work-log/work-log-summary.tsx`, `work-logs/[workLogId]/page.tsx`, migration `20261002070020_work_log_summary`

- 2026-10-02 — Resources search: word-by-word AND match over title/description/content/URL/type/tags, `#` ignored, spaces ≡ dashes — `resources/resource-library.tsx`

- 2026-10-02 — Work Logs fits one viewport: create form compacted (small navy today badge + one row Date · Day type · Title · button at xl; was a full-height navy panel + stacked fields), tighter page/timeline spacing, day tiles min-h-28; icon picker panel flips above its trigger when there's no room below — `work-log/create-work-log-form.tsx`, `(app)/work-logs/page.tsx`, `work-log/create-day-tile.tsx`, `notes/NoteIconPicker.tsx`

- 2026-10-02 — Notes list as a searchable library index (no cards); reader: scroll-measured current page, smooth re-aimed jumps, solid sticky bar with Star/Edit/Trash, neutral sidebar states; resource-type icons (Profile picker + name guesses, bare icons), one Description box for resources, Delete-all tags, no row numbers in Profile lists — `notes/NoteLibrary.tsx`, `notes/NoteReader.tsx`, `(app)/notes/page.tsx`, `resources/type-icon.tsx`, `resources/resource-library.tsx`, `profile/list-editors.tsx`, `notes/NoteIconPicker.tsx`, `lib/user-lists.ts`, `actions/user-lists.ts`, migration `20261001190050_resource_type_icons`

- 2026-10-02 — Note typography unified: `.note-prose` on tokens only (body 15, in-page h1/h2/h3 18/16/15, tables 14, code 13 Geist Mono, weight 600 — was 15.5px/650 and em-based headings that out-sized the topic title); reader topic number inside its heading — `globals.css`, `notes/NoteReader.tsx`, `Design-System.md` §5

- 2026-10-02 — Notes redesign: list cards as notebook covers (contents preview, section/page counts, no navy stats band); note view rebuilt as `NoteReader` — all sections/pages open, sticky section › page bar, left sidebar with every topic (pinned section names); `NoteTableOfContents` removed — `(app)/notes/page.tsx`, `(app)/notes/[noteId]/page.tsx`, `notes/NoteReader.tsx`, `lib/note-store.ts` + `lib/notes.ts` (`pageCount`)

- 2026-10-01 — Achievements moved out of Profile to `/achievements` (account menu) and redesigned as a year-grouped timeline — `(app)/achievements/page.tsx`, `components/achievements/achievements-board.tsx`, `shell/app-nav.tsx`, `profile-form.tsx`, `profile/page.tsx`
- 2026-10-01 — Profile → Achievements (certifications/courses/awards with certificate uploads) + imported the two AWS certifications (with PDFs) from Itadori for sahiltari36@gmail.com — `Achievement`/`AchievementFile` + migration `20261001181510_achievements`, `lib/achievements.ts`, `actions/achievements.ts`, `api/achievements/[achievementId]/files`, `api/achievement-files/[fileId]`, `components/profile/achievements-section.tsx`, `profile-form.tsx`, `profile/page.tsx`
- 2026-10-02 — Data only: imported the Itadori brain dump "Cloudflare Quick Tunnel – General Steps" (nid 150) as note "Cloudflare Quick Tunnel" (1 section, pages General Steps + DDEV Example split on its two h1s) for sahiltari36@gmail.com; one-off script, not kept
- 2026-10-01 — Data only: imported Itadori Drupal notebooks as new local notes for sahiltari36@gmail.com — "JavaScript Roadmap" (nid 12; 6 sections/32 pages), "MERN Stack - Express" (nid 127; 8/28), "MERN Stack - MongoDB" (nid 144; 8/22); CKEditor HTML → TipTap via `generateJSON` + `buildNoteExtensions`; one-off script, not kept — no code changes
- 2026-10-01 — One-shot scroll reveals across the app (`data-reveal` / `data-reveal-stagger`, IntersectionObserver controller in the shell) and a branded 404 page — `shell/scroll-reveal.tsx`, `shell/app-shell.tsx`, `app/not-found.tsx`, `globals.css`, page/list components

- 2026-10-01 — Every Lucide icon coloured by meaning via one CSS map on `lucide-<name>` classes (11 `--c-ic-*` tokens), with exceptions for solid fills and checkbox ticks — `globals.css`, `Design-System.md`

- 2026-10-01 — Palette pass to fix the per-page ratings: palette-only ticket statuses (fill style distinguishes stages), navy anchors on Tickets/Notes/Resources/Favourites, Resources rainbow removed, stronger active nav link, palette fallback accents, coloured "original" tag icons, soft teal position badges, Tickets opens the first ticket — `globals.css`, `ticket-status-badge.tsx`, `ticket-board.tsx`, `notes/page.tsx`, `resource-library.tsx`, `favourites/page.tsx`, `app-nav.tsx`, `note-colors.ts`, `ui/tag-icon.tsx`, `list-editors.tsx`

- 2026-10-01 — Profile: one-section-at-a-time grouped menu (`?section=`), navy section header bands, drag-to-reorder lists, full-strength row controls; Tracker follow-up rows show the latest message body, darker list headings — `profile-form.tsx`, `list-editors.tsx`, `(app)/profile/page.tsx`, `tracker-board.tsx`

- 2026-10-01 — Hierarchy pass on Tracker + Profile: "Needs you" status line, focus (Overdue/Today/They replied) vs quiet lists, always-live CTAs, recessed composers, merged Profile header, 30→18→14 type ladder, quiet row controls; `PageHeader` description accepts ReactNode + text-balance/pretty — `tracker-board.tsx`, `profile-form.tsx`, `list-editors.tsx`, `shell/page-header.tsx`, `Design-System.md`

- 2026-10-01 — Redesigned Profile (identity strip, section rail, sticky save bar) and added editable dropdown lists (channels, resource types, default meetings, projects) and separate Notes/Resources tag management (add/rename/delete); channel + resource type are now free text (migration `20261001020000_user_lists`) — `profile-form.tsx`, `profile/list-editors.tsx`, `lib/user-lists.ts`, `actions/user-lists.ts`, `tracker-board.tsx`, `resource-library.tsx`, `lib/worklogs.ts`, `actions/tickets.ts`, `lib/validation.ts`, seeds

- 2026-10-01 — Tracker: long titles truncate with hover text, dark active tab, note tags (filter + group by tag, migration `20261001010000_tracker_note_tags`); work log editor and view show the day's completed/overdue to-dos; fixed doubled textarea padding app-wide — `tracker-board.tsx`, `work-log/day-todos.tsx`, `work-log-editor.tsx`, `work-logs/[workLogId]/{page,edit/page}.tsx`, `lib/follow-ups.ts`, `actions/follow-ups.ts`, `lib/validation.ts`, `schema.prisma`, `ui/mui-provider.tsx`, `seed-tracker.ts`

- 2026-10-01 — Added `--append` to `db:seed:tracker` (adds a separate dummy set without wiping) and used it on tariboi36@gmail.com — `prisma/seed-tracker.ts`, `Architecture.md`

- 2026-10-01 — Tracker now full page width with form cards for Notes (Title + Content) and Follow-ups; tracker tones and nav bar moved onto the teal/navy/white palette — `tracker-board.tsx`, `globals.css`, `app-nav.tsx`, `Design-System.md`
- 2026-10-01 — Redesigned the Tracker into To-do / Follow-ups / Notes tabs with inline add rows; merged Ideas into Notes; follow-ups track Waiting vs They replied via `FollowUpUpdate.fromThem` (migration `20261001000000_tracker_notes_and_replies`); nav bar recoloured charcoal — `tracker/tracker-board.tsx`, `(app)/tracker/page.tsx`, `lib/follow-ups.ts`, `lib/validation.ts`, `schema.prisma`, `seed-tracker.ts`, `favourites/page.tsx`, `globals.css`

- 2026-09-30 — Made the workspace nav navy and replaced grey workspace/auth surfaces, text tiers and borders with teal/navy shades; homepage untouched — `globals.css`, `(auth)/auth-motion.css`, `shell/app-nav.tsx`, `resources/resource-library.tsx`, `Design-System.md`
- 2026-09-30 — Renamed the Work Log Learning & upskilling section to Work done across editing, summaries, timelines and copied text — `learning-section.tsx`, `work-log-editor.tsx`, `work-logs/[workLogId]/page.tsx`, `PRD.md`
- 2026-09-30 — Removed the default Others meeting from new logs and hid the legacy autogenerated card without deleting stored notes — `lib/worklogs.ts`, `meeting-section.tsx`, `PRD.md`, `Architecture.md`
- 2026-09-30 — Replaced the selected navigation capsule with a teal underline and gave the nav bar a neutral grey background — `shell/app-nav.tsx`, `globals.css`, `Design-System.md`
- 2026-09-30 — Rebalanced workspace tokens across the full charcoal/teal/white/grey/navy palette while keeping the page background white — `globals.css`, `Design-System.md`
- 2026-09-30 — Existing work-log tiles now open the read-only timeline instead of the editor; create-day tiles still open the editor — `work-logs/page.tsx`, `PRD.md`
- 2026-09-30 — Scoped the previous-sprints disclosure group so hovering it no longer opens every work-log card's ticket preview — `work-logs/page.tsx`
- 2026-09-29 — README with one-command setup (`npm run dev` / `npm run setup`), `SEED_EMAIL`, app/README points to root; fixed root `npm run typecheck` (ran tsc from the repo root with no tsconfig, printing help) — `README.md`, `scripts/setup.mjs`, `package.json`, `app/.env.example`, `app/prisma/seed.ts`, `app/README.md`
- 2026-09-29 — Tracker: neutral group cards/headers and quick-capture bar, quieter chips with AA text — `tracker/tracker-board.tsx`
- 2026-09-29 — Restored per-type colours on Resources — `resources/resource-library.tsx`

- 2026-09-29 — Layout polish: single-line 64px nav, calmer page titles, heading tracking, `sm:`→`md:` fixes, confirm dialogs, day-type toggle fits on phones, transform-based tab indicator; installed design skills — `shell/app-nav.tsx`, `shell/page-header.tsx`, `globals.css`, `resources/resource-library.tsx`, `work-log/meeting-section.tsx`, `work-log/day-type-toggle.tsx`, notes/profile/favourites files, `.claude/skills/`

- 2026-09-29 — Removed the palette switcher and Website settings section; original palette only — `actions/profile.ts`, `lib/validation.ts`, `(app)/layout.tsx`, `(app)/profile/page.tsx`, `shell/app-shell.tsx`, `profile/profile-form.tsx` (deleted `components/theme/`, `profile/website-settings.tsx`)
- 2026-09-29 — Trialled a palette switch (Harbor / Blossom) under Profile → Website settings; MUI popups outside dialogs now portal into `.app-shell` (kept) — `ui/mui-provider.tsx`

- 2026-09-29 — Fixed invisible MUI dropdowns inside popups (Resources type, Tracker "Where") and the resulting backdrop false-close — `components/ui/mui-provider.tsx`, `components/ui/modal.tsx`
- 2026-09-29 — Resources: edit button + prefilled edit form, searchable type dropdown, `TagInput` tag autocomplete — `components/resources/resource-library.tsx`, `components/ui/tag-input.tsx`
- 2026-09-29 — Added 6 AI/design resources (Taste Skill, MCP Market, Web Design Guidelines, Awesome DESIGN.md, UI Skills, Context7) to the sahiltari36 account in the local DB — data only

- 2026-09-29 — Created PRD.md, Design-System.md, Architecture.md, AGENTS.md (+ CLAUDE.md import), Memory.md, skills.md from the current codebase — repo root
- 2026-09-28 — App UI font switched to Geist / Geist Mono — `src/app/layout.tsx`, `globals.css`
- 2026-09-25→28 — Theme toggle removed (light only); dashboard retired → `/tracker`; Favourites page; Profile settings (sprint, tickets toggle); resource favourites; Tracker Idea + Important; work-log day type, learning notes, attachments; project name moved to tickets — `prisma/migrations/20260925*`, `actions/profile.ts`, `components/work-log/*`, `app/(app)/favourites`, `app/api/*`
- 2026-09-25 — `db:seed:sprint`, `db:seed:tracker`, `db:seed:workspace` added — `app/prisma/seed-*.ts`
- 2026-09-25 — Vercel/Neon deploy prep logged (`9a9d6a7`)
- 2026-09-24 — `db:hosted` helper for the hosted DB (`ee4ee09`); repo pushed to GitHub (`0f13d26`); seeds read `SEED_PASSWORD`
- 2026-09-23 — `/tickets` live with standalone history entries; work-log project name (later moved to tickets)
- 2026-09-19/20 — Homepage "Quiet Studio" redesign; auth pages diverged
- 2026-09-14 — Tracker, Notes notebooks, pill navigation
- 2026-09-11/12 — Initial schema, auth, work-log editor with append-only ticket updates
