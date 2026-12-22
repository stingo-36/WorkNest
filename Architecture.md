# Architecture — WorkNest

> **How it's built.** Read this instead of re-scanning the repo. If you add, move or
> delete a module, route, model or script, update the relevant section in the same
> change.
>
> Last synced with the codebase: **2026-12-23**

---

## 1. Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js 16.4** (App Router, `src/` dir, alias `@/*`) | Breaking changes vs. older Next — read `app/node_modules/next/dist/docs/` before using an unfamiliar API. `middleware.ts` is now **`proxy.ts`**. Production build uses `next build --webpack`. |
| UI | **React 19.2**, TypeScript 5 | Server Components by default; `"use client"` only where needed. CSS owns all motion: the page entrance (`.app-page-motion`), small state transitions and Work Logs' calendar sequence. (GSAP was removed on 2026-11-12 when the page entrance moved to CSS.) |
| Styling | **Tailwind CSS 4** (CSS-first, no `tailwind.config`) | All tokens in `src/app/globals.css` via `@theme inline`. |
| Form fields | **MUI 9** (`@mui/material`, `@mui/material-nextjs`) + Emotion | In `@layer mui` so Tailwind wins. |
| Rich text | **TipTap 3** (+ lowlight) | Notes pages (JSON) and work-log Markdown fields. |
| Motion | `framer-motion` (app); plain CSS + IntersectionObserver on the homepage | |
| Icons | `lucide-react` (app), `react-icons` (note icons) | |
| Data | **PostgreSQL 16** + **Prisma 7.10** with `@prisma/adapter-pg` | Client generated to `src/generated/prisma` (gitignored). URL lives in `prisma.config.ts`, not the schema. |
| Auth | **Auth.js / NextAuth v5 beta** — Credentials provider, **JWT** sessions (30 days), `@auth/prisma-adapter`, `bcryptjs` (cost 12) | |
| Validation | **Zod 4** | Every mutation. |
| Toasts | `sonner` (wrapped in `components/ui/toast.tsx`) | |
| Dates | `date-fns` 4 | |
| Runtime | Node 24 | |

## 2. Repository layout

```
/                              repo root (git)
├── AGENTS.md  CLAUDE.md       agent instructions (CLAUDE.md imports AGENTS.md)
├── PRD.md  Design-System.md  Architecture.md  Memory.md  skills.md
├── .claude/skills/            worknest-* agent skills (codemap, ui, backend, docs-sync) + design skills (design-taste-frontend, redesign-existing-projects, ui-ux-pro-max, responsive-design)
├── .claude/agents/            worknest-* subagents (explorer, designer, backend, memory-keeper, reviewer)
├── .claude/settings.json      Stop hook → scripts/check-docs.mjs --hook
├── README.md                  clone → `npm run dev` quick start
├── scripts/setup.mjs          one-command, idempotent local setup (zero deps)
├── scripts/pull-live-db.mjs   `npm run db:pull`: live database → local, by hand or every Sunday (§8)
├── scripts/check-docs.mjs     `npm run docs:check`: code map ↔ codebase drift check (also the Stop hook)
├── package.json               root convenience scripts → delegate to app/
├── docker-compose.yml         Postgres 16, container workspace-db, host port 5434
└── app/                       the Next.js application
    ├── next.config.ts         LAN dev origin 192.168.31.130 (dev assets + server actions); site-wide headers X-Frame-Options SAMEORIGIN, nosniff, Referrer-Policy
    ├── prisma.config.ts       schema path, migrations dir, seed command, DATABASE_URL
    ├── components.json        shadcn config (utils alias → @/components/cn)
    ├── prisma/
    │   ├── schema.prisma      the data model (§5)
    │   ├── migrations/        migrations from init 2026-09-11 → contribution issues (`contribution_reported`) 2026-12-23
    │   └── seed*.ts           seed scripts (§8)
    ├── scripts/
    │   ├── hosted-db.mjs      migrate (+ optional seed) the hosted DB
    │   ├── vercel-build.mjs   Vercel's build: Production migrates, then `next build`
    │   └── copy-excalidraw-assets.mjs  postinstall: Excalidraw's fonts → public/excalidraw/fonts (git-ignored)
    ├── public/
    │   ├── home/              3D character art: hero-1…4.webp, recap-avatar.webp, auth art
    │   ├── icons/             install icons: 192, 512 and Android maskable 512
    │   ├── sw.js              network-only service worker + offline fallback
    │   ├── offline.html       standalone offline screen (no private data)
    │   └── excalidraw/fonts/  copied on install for the Whiteboard (not in git)
    └── src/
        ├── proxy.ts           route protection (§4)
        ├── app/               routes (§3)
        ├── actions/           "use server" — the client's entire API surface
        ├── lib/               server-only data + domain layer
        ├── components/        UI (see Design-System.md §8)
        └── generated/prisma/  generated client (never edit)
```

## 3. Routes

Route groups: `(marketing)` public homepage, `(auth)` login/register, `(app)`
authenticated shell.

| Path | File | Kind |
|---|---|---|
| `/` | `(marketing)/page.tsx` → `HomePage` (`components/home/*`: `home-page`, `feature-showcase`, `doodles`, `recap-avatar`, `screen-motion`); styles `(marketing)/hero.css` (first screen), `(marketing)/home.css`, `app/brand-art.css` | public |
| `/login`, `/register` | `(auth)/*/page.tsx` | public; direct sign-in redirects by persisted role (`Admin` → `/admin`, `User` → `/tracker`); an explicit safe callback still wins |
| `/work-logs` | `(app)/work-logs/page.tsx` | `DayWriter` (`components/work-log/day-writer.tsx`): the day as typed lines, saved by the `saveDay` action; `?day=` picks the day and its sprint, ‹ › step between past sprints; logs loaded for that sprint's range only; Tracker entries per day via `listTrackerForRange` (actions/lib `follow-ups.ts`) |
| `/work-logs/[workLogId]` | `.../page.tsx` | read-only detail + Copy as text, beside the AI summary and that day's Tracker to-dos; styles for it and the editor in `log.css` beside it |
| `/work-logs/[workLogId]/edit` | `.../edit/page.tsx` | `WorkLogEditor` — the day page: numbered steps (`StepHeading` in `section-heading.tsx`), Finish day → `/work-logs/[id]?finished=1` |
| `/tickets` | `(app)/tickets/page.tsx` | `TicketBoard`: a column per status with draggable cards, Done strip, and `TicketPanel` (history, add update, status pills, new/edit form) beside it, over it under 1280px; redirects to `/work-logs` if tickets disabled; `?ticket=<id>` opens that ticket |
| `/tracker` | `(app)/tracker/page.tsx` | `TrackerBoard` (`components/tracker/`, split 2026-11-27: `tracker-board.tsx` frame + tab switch, `tabs/{todo,personal,follow-ups,minutes,archived}.tsx` one file per tab, `add-todo.tsx` the add bar, styles in `(app)/tracker/tracker.css`, `entry-dialog.tsx` the opened entry, `rows.tsx` dashboard and finished rows, `kit.tsx` shared types, row parts, add pill, `useRun`; state rules come from `lib/tracker-rules.ts`) — Dashboard: Today / Coming up, waiting on, completed per week, personal, latest notes; Follow-ups: three columns; finished entries in a collapsed group; entry dialog body is single-column for Personal to-dos and Notes, with inline title and details editing for Personal to-dos via `editPersonalTodo` and their timeline below the task text; work to-dos and follow-ups use the split layout; rich editor + read-only renderer in `components/tracker/update-editor.tsx` (Notes TipTap schema + upload-only images), legacy plain-text rendering in `note-text.tsx`; default landing after login; `?view=todo\|followups\|personal\|notes\|archived` picks the tab; `?open=<id>` opens that entry (Ask's source links; dropped from the URL once opened) |
| `/notes`, `/notes/new`, `/notes/[noteId]`, `/notes/[noteId]/edit` | `(app)/notes/**` | notebooks; list `NoteLibrary`, reading `NoteReader`, writing (new and edit) `NoteForm`. The reader stores the page last read in the `wn_last_note_page` cookie (two ids, path `/notes`) for the list's *Continue reading* |
| `/share/[token]` | `share/[token]/page.tsx`, `not-found.tsx` | public, no shell: a notebook behind its public link. The same `NoteReader` with `sharedToken` (read only); `readerProps` (`components/notes/reader-props.tsx`) feeds both pages. Rendered per request, `noindex`, `no-referrer` |
| `/resources` | `(app)/resources/page.tsx` | `ResourceLibrary` with no folder open. `(app)/resources/load.ts` loads the library for both pages and queues a stale Gmail check with `after()` |
| `/resources/[type]` | `(app)/resources/[type]/page.tsx` | `ResourceLibrary` with one folder open; slug = `resourceTypeKey(type)`, or `starred` (404 for an unknown type) |
| `/favourites` | `(app)/favourites/page.tsx` | reads Prisma directly; `?show=important\|notes\|resources` picks the tab |
| `/profile` | `(app)/profile/page.tsx` | `ProfileForm`; Gmail Check now reports the number of emails in the label and modules added |
| `/achievements` | `(app)/achievements/page.tsx` | `AchievementsBoard`: years by month |
| `/contributions` | `(app)/contributions/page.tsx` | `ContributionsBoard` |
| `/contributions/[contributionId]` | `(app)/contributions/[contributionId]/page.tsx` | `ContributionDetails` |
| `/repositories` | `(app)/repositories/page.tsx` | the saved lists (`getGithub`) → `RepositoriesBoard`, which starts a check itself when they are old. The page never calls GitHub, so prefetching it doesn't either; styles `repositories.css` |
| `/whiteboard` | `(app)/whiteboard/page.tsx` | `WhiteboardLibrary` (`components/whiteboard/`): the boards (no `scene`), and the user's tickets when Tickets is on; styles `whiteboard.css` (shared with the board page) |
| `/whiteboard/[whiteboardId]` | `(app)/whiteboard/[whiteboardId]/page.tsx` | `WhiteboardEditor` → `excalidraw-canvas.tsx` through `next/dynamic` (`ssr: false`), so Excalidraw loads only here; 404 for a board that isn't the user's |
| `/study` | `(app)/study/page.tsx` | `StudyOverview` (`components/study/`): subject cards with their chapters and link counts; styles `study.css` (shared with the subject page) |
| `/study/[subjectId]` | `(app)/study/[subjectId]/page.tsx` | `SubjectPath`: the chapter path, the chosen chapter's panel, and the user's note pages and resources for the link pickers (newest 500 each); 404 for a subject that isn't the user's |
| `/reports` | `(app)/reports/page.tsx` | `ReportView` (account menu); `?range=YYYY-MM-DD..YYYY-MM-DD`, or `?sprint=YYYY-MM-DD` for a sprint |
| `/admin` | `(app)/admin/page.tsx` → `components/admin/admin-dashboard.tsx` | Admin-only operations console: totals, searchable account master/detail, password reset, record erasure and account deletion; every action server-guarded by `requireAdmin()` |
| `/dashboard` | `(app)/dashboard/page.tsx` | landing page (2026-12-11): reads Tracker, logs, tickets, contributions and notes on the server → `DashboardBoard` (`components/dashboard/dashboard-board.tsx`); styles `dashboard.css` + the Tracker's |
| `/manifest.webmanifest` | `app/manifest.ts` | public install metadata; starts at `/tracker` |
| `/sw.js`, `/offline.html`, `/icons/*` | `public/*` | public PWA runtime and branded install assets |
| `/mac-check.mjs` | `public/mac-check.mjs` | public: the script **Connect your Mac** downloads with `curl`. No user data in it. Plain Node, no packages |
| `/api/version` | `app/api/version/route.ts` | public, uncached deploy id (`NEXT_PUBLIC_APP_VERSION`, set in `next.config.ts`) — the installed app compares it with its bundle to refresh itself |
| any unknown URL | `app/not-found.tsx` | branded 404 → Tracker / homepage |
| `/settings` | `(app)/settings/page.tsx` | redirects to `/profile` |
| `GET/POST /api/auth/[...nextauth]` | route handler | NextAuth |
| `POST /api/work-logs/[workLogId]/attachments` | route handler | multipart upload (field `files`) |
| `POST /api/tracker-files` | route handler | editor uploads for every rich field — Tracker updates, Work Log / Ticket Markdown fields, Resource and Achievement descriptions (field `files`, ≤5 × 4 MB) → `{ files: [{ id, name, mimeType, size, url }] }` |
| `GET /api/tracker-files/[fileId]` | route handler | owner-only download; images/PDF/text inline, everything else as attachment, `nosniff` |
| `POST /api/note-artifacts` | route handler | add an HTML page to Notes (fields `file` ≤4 MB, `title`) → `{ artifact: { id, title, size } }` |
| `GET /api/note-artifacts/[artifactId]` | route handler | owner-only; user HTML served **as a page** goes through `artifactResponse` (`lib/note-artifacts.ts`), which always sends `Content-Security-Policy: sandbox …` without `allow-same-origin`, so its scripts run but can't act as WorkNest |
| `GET /api/shared-notes/[token]/[artifactId]` | route handler | public; the same response, only for an artifact that a page of that shared, untrashed notebook holds (`getSharedArtifact`) |
| `/api/mcp` | route handler | where Claude Code connects (MCP over HTTP, stateless, `@modelcontextprotocol/server`). Public to the proxy; every request needs the bearer token from Profile → Claude, else 401. Tools: `list_notebooks`, `read_note`, `save_note`, `save_artifact`, `create_study_subject` |
| `POST /api/mcp/upload` | route handler | the artifact file as raw bytes (≤4 MB), with a 15-minute upload pass from `save_artifact` as the bearer → plain text with the page's link |
| `POST /api/contributions/check` | route handler | the Mac check's report (JSON, ≤2 MB, `macCheckSchema`: branches, and `writeUps` from `docs/issues.md`, optional for older scripts) → `{ added, checked }`. Public to the proxy; needs the bearer token from Contributions → Connect your Mac, else 401. Then runs `checkDrupal` with `after()` |
| `POST /api/work-logs/[workLogId]/ai-refresh` | route handler | with `wait` (Work Logs page after a save; `force` = rewrite anyway) it generates before answering; otherwise the leave-the-editor beacon: 202 now, then `after()` regenerates the AI summary/title if the content changed (not sent after Finish day: the read page's `?finished=1` refreshes a stale summary instead) |
| `GET /api/attachments/[attachmentId]` | route handler | owner-only download |
| `PUT /api/whiteboards/[whiteboardId]` | route handler | the board's autosave: `{ scene: { elements, appState, files }, preview }` (`whiteboardSceneSchema`, ≤4 MB, under Vercel's 4.5 MB body limit) → `{ ok }`; 413 with a message when too big. Not an action: pictures pass the 1 MB action limit |
| `POST /api/achievements/[achievementId]/files` | route handler | certificate upload (field `files`) |
| `GET /api/achievement-files/[fileId]` | route handler | owner-only certificate download |
| `POST /api/mobile/connect` | route handler | Kaizen phone link: `{ email, password }` → `{ token, email, name }` (Tracker-only bearer token, no cookie) |
| `GET/POST /api/mobile/tracker` | route handler | bearer token → `{ entries, options }` (open + done in the last 48 h; `options` = channels, people, saved note tags); POST takes `createFollowUpSchema` (+ optional `pinned`) and answers with the fresh list |
| `GET/PATCH /api/mobile/tracker/[followUpId]` | route handler | bearer token; GET → one entry with its history; PATCH takes exactly one of `{ status }` (tick/reopen), `{ subject }` (personal sticky only), `{ pinned }`, `{ dueDate }` (`mobileTrackerPatchSchema`) |
| `POST /api/mobile/tracker/[followUpId]/updates` | route handler | bearer token; `addFollowUpUpdateSchema` — append to the entry's history |
| `GET/POST /api/mobile/resources` | route handler | bearer token; GET → library (newest first) + the user's resource types; POST saves with `createResourceSchema` |
| `PATCH /api/mobile/resources/[resourceId]` | route handler | bearer token; star/unstar (`toggleResourceFavoriteSchema`) |
| `GET /api/gmail/connect` | route handler | session; sets a `wn_gmail_state` cookie and redirects to Google consent (`gmail.readonly`, offline) |
| `GET /api/github/about?owner&repoId` | route handler | session; a repository's Project description (`readAbout`) → `{ state, about }`, 502 when GitHub didn't answer. Not a server action: actions run one at a time, so it waited behind Refresh |
| `GET /api/gmail/callback` | route handler | session; checks state, stores the sealed refresh token, returns to `/profile?section=gmail&gmail=<result>` and runs the first import with `after()` |

`(app)/layout.tsx` runs `requireUser()` + `getUserSettings()` once, wraps children in
`MuiProvider` + `AppShell`, and passes `ticketsEnabled` and `isAdmin` to the nav. `AppShell` mounts
`QuickLogProvider` (the Quick log dialog) inside `.app-shell`. Its content well is
wrapped by `shell/page-motion.tsx`, a pathname-keyed wrapper whose CSS entrance
(`.app-page-motion`) replays when the pathname changes (see Design-System §7). `(app)/loading.tsx`
is the shared loading boundary: every signed-in page is dynamic (it reads the session), and
without a boundary a click waited for the server and production could not prefetch the route.
`next.config.ts` sets `experimental.staleTimes` `{ dynamic: 30, static: 60 }`: a page visited in the
last 30s is reused on the client, and the nav's sidebar / tab-bar links use `<Link prefetch>` so
each destination (page + data) is preloaded in production and opens without a loading screen;
a preload is used for up to 60s. Server actions' `revalidatePath` clears both, so edits show at once. Its sticky,
full-width top bar has five labelled destinations on phones (Favourites moves to the
account menu) and six on larger screens; the account menu opens below the bar.

The root `Providers` mounts `PwaProvider`, which registers `/sw.js`
(`updateViaCache: "none"`), captures the Chromium install prompt, exposes install
state, and keeps an open app on the latest deploy (`useAppUpdates`: polls
`/api/version`; reloads on open/return, otherwise a Refresh toast + full load on the
next route change; a sessionStorage guard stops reload loops). `pwa/install-app.tsx` adds the
account-menu action and the iOS/other-browser instruction dialog. The dialog is
mounted by `AppShell` so it inherits the workspace tokens.

`app/layout.tsx` also renders a full-viewport local tint, frame and **Local development**
ribbon when `WORKNEST_LOCAL=1`. Its `WORKNEST_LOCAL_TINT` and
`WORKNEST_LOCAL_ACCENT` colour values live only in Git-ignored `app/.env.local`;
Vercel has none of these values and therefore renders no marker. Do not add these
variables to Vercel environments.

## 4. Request lifecycle & layering

```
browser ──► proxy.ts ──► (app)/layout.tsx ──► page.tsx (Server Component)
            JWT check      requireUser()          reads via actions/* or lib/*
            (no DB)        getUserSettings()      │
                                                  ▼
            client component ──call──► actions/*.ts ("use server")
                                        1. requireUserId()         ← identity from session only
                                        2. parseOrFail(zodSchema)  ← lib/validation.ts
                                        3. lib/*.ts fn(userId, …)  ← every WHERE has userId
                                        4. revalidatePath(...)
                                        5. return ActionResult<T>  ← lib/result.ts
```

- **`proxy.ts`** uses the Prisma-free `lib/auth.config.ts` (`authorized` callback,
  `PUBLIC_ROUTES = ["/", "/login", "/register"]` + `/api/auth/*` + `/api/mobile/*`, whose
  handlers check their own bearer token; `/share/*` and `/api/shared-notes/*` check the
  secret in the link). It also
  **clears undecryptable session cookies** (e.g. after an `AUTH_SECRET` change) so a
  stale cookie can't loop forever. Its matcher skips static files by extension (svg/png/jpg/…/woff2) — add any
  new public asset type there or it gets redirected to `/login`. The manifest,
  service worker and offline page are also explicitly public so installation works
  before sign-in.
- **`lib/auth.ts`** adds the Node-only pieces: Credentials provider, PrismaAdapter,
  bcrypt. `checkCredentials` (shared by sign-in and the phone link) compares unknown
  emails against a dummy hash (no enumeration).
- **`lib/session.ts`**: `getCurrentUser` (request-memoised; treats a bad cookie as
  signed out), `requireUser`, `requireUserId`. **Every action and query starts here.**
- **`lib/result.ts`**: `ActionResult<T> = {ok:true,data} | {ok:false,error:{code,message,fields?}}`;
  codes `VALIDATION_ERROR | UNAUTHORIZED | NOT_FOUND | CONFLICT | INTERNAL_ERROR`.
- **`lib/*`** files import `"server-only"`. `components/**` must not import them in
  client components — client-safe constants live in components (e.g.
  `components/work-log/day-type.ts` mirrors the server defaults). Exceptions, pure and
  shared on purpose (no `server-only`, no database): `lib/rich-text.ts` and
  `lib/tracker-rules.ts`.
- `cn()` lives at `@/components/cn`, not in `lib/`.

### Server modules

| File | Owns |
|---|---|
| `lib/worklogs.ts` | work logs, meetings (3 defaults), learning notes, attachments, days off, UTC-date helpers, `touchWorkLog`, `saveWorkLogSummaryRow` (modes manual/auto/background; skips unchanged content via `aiInputHash`; retitles only default/AI titles) |
| `lib/worklog-summary.ts` | AI input for one log: `workLogHasContent`, `workLogAsText` (tickets, Work done, the day's Tracker to-dos / follow-ups; **no meetings and no minutes** — Tracker notes left out 2026-12-17). No code-built summary |
| `lib/day-lines.ts` | the typed-day format, shared by client and server: `parseDay` (lines → tickets, meetings, links, other, day type), `serializeDay` (a stored log → lines), `ticketStatusFor`. Pure, no `server-only` |
| `lib/day-write.ts` | `saveDay`: re-reads the stored day, refuses when it no longer matches the text the client started from, then writes only the items whose lines changed (adds first, removals last). Tickets go through `addTicketWorkUpdate` / `detachTicketFromWorkLog`, so history stays append-only; `getLineContext`, `toWriteDay` |
| `lib/summary-parts.ts` | `summaryParts` — splits a day's AI summary into a gist line and headed groups (Done / Still due / Follow-ups) for the Your log card; pre-2026-12-17 summaries come back as one untitled list. Pure, client-safe |
| `lib/day-tracker.ts` | `trackerOnDay` — sorts `listTrackerForRange` entries into one day (to-dos done/due/overdue/created, follow-ups, notes); shared by the Work Logs page and the AI input |
| `lib/ai-summary.ts` | `openRouterComplete` → `AiResult` (text/model, or an `AiFailure`: not_configured/auth/credits/rate_limited/unavailable/cut_off/bad_reply/too_long, with the model when one answered); **token budgets** (2026-11-21): `fitToBudget` sizes every request (prompt + `max_tokens`) to `REQUEST_TOKENS[provider]` — reply room first (floor 35% of the budget), then `trimMiddle` on the longest non-system message; tool schemas count too; 413 / "context too long" / Groq "request too large" map to `too_long`; optional `accept` to tidy/reject; `checkReasoning: false` for JSON replies (skips the reasoning-leak regex, `accept` validates instead); one automatic retry on cut_off/bad_reply; `aiFailureMessage`; `summarizeWithOpenRouter`, `titleWithOpenRouter`; `openRouterChat` (messages + tools, `require_parameters`, reads tool calls incl. ones written as text by some free models, `noTools` when no model can call tools). Both go to **Groq** (`withGroqBackup`, same request) when OpenRouter fails or has no key — its models in turn while each is rate-limited (8k tokens/min per model on the free tier), then one wait-and-retry if the `retry-after` is ≤ 15 s; once OpenRouter is down (`auth`/`credits`/`rate_limited`/`unavailable`) the config's `skipOpenRouter` keeps the rest of that request on Groq, and `openRouterOutUntil` (per key, in memory) sends later requests straight to Groq until OpenRouter's `x-ratelimit-reset` (its free daily limit) or a cooldown (10 min rate limit, 1 h credits/auth, 2 min unreachable). With a Groq key, OpenRouter's timeout is 40 s instead of 90 s. **AI only — no non-AI fallback** |
| `lib/ticket-days.ts` | day arithmetic shared by the ticket query and the board: `stampDay` (a work-log update counts on its log's day), `newestFirst`, `countWorkingDays`, `ticketAge` (quiet after 5 working days). Pure, no `server-only` |
| `lib/tickets.ts` | **the critical piece** — ticket lookup/upsert, `addTicketWorkUpdate` (upsert on `(ticketId, workLogId)`), detach, standalone history, project names, `findTicketsByKeyHint` (Quick log: exact key or bare number → `*-1233`) |
| `lib/ask.ts` | Ask your workspace — a tool-using agent. Starts with CONTEXT (keyword matches via `searchTerms`/`findCandidates`/`rank`, every open Tracker entry via `openTracker` with exact counts and due wording, the work-log date span), then up to 4 tool rounds via `openRouterChat`: `search_workspace`, `get_work_logs` (≤ 62 days), `list_tracker` (open/done, done-in-range), `create_tracker_item`, `change_tracker_item` (done/reopen/reschedule/add_update by record number → id mapped server-side by `Records`). Last round goes without tools (`flatten`). Proposals are returned, never applied. Uses `ASK_MODELS` (tool-capable free models) while the user is on the default model list; falls back to one plain completion with an `<items>` block (`askWithoutTools`/`parseItems`) when no model supports tools. Cites `[n]`; if none, lists what the tools looked up. Notebook tools: `create_notebook`, `change_notebook`, `save_document` (a pasted document — found by `splitMessage`, or sent again by the chat as `document` — is described to the AI as an outline via `documentOutline`; the server turns its text into pages). A new notebook whose name already exists, a missing title, or an empty notebook while a document is in the chat come back to the AI as errors so it asks the user. Notebook proposals carry `before` and a page plan for the card. `draft_work_log` (date ≤ today + the user's notes; a long pasted message goes over as written) returns `workLogs: [{ date, text }]`, which the chat opens in Quick log (`useQuickLog().open`) — Ask never writes a log |
| `lib/quick-log.ts` | Quick log: `draftQuickLog` (AI → JSON read leniently with Zod, then matched to the user's tickets / meeting cards / people / channels; to-dos fall back to one per line without AI) `workLogTemplate` (headings: the day's meetings, an empty Tickets heading, Work done — no pre-listed tickets since 2026-11-20), and `applyQuickLog` (writes via `worklogs`/`tickets`/`follow-ups` lib functions; same-day re-apply appends) |
| `lib/workflow-status.ts` | 5-stage workflow + legacy status normalisation |
| `lib/meeting-minutes.ts` | minutes of meeting (MoM): `listMinutesCandidates` (the user's Tracker Notes, `mom`-tagged first), `linkMeetingMinutes` / `unlinkMeetingMinutes` (both ends checked against `userId`; unlink never deletes the note), `createMeetingMinutes` (a new Note tagged `mom` via `createFollowUp`, then linked) |
| `lib/tracker-rules.ts` | Every Tracker state rule in one pure module, shared by client and server (2026-11-27; replaced `lib/follow-up-reminder.ts`). `readEntry(entry, today)` → open, follow state (Your turn / Time to ping / Waiting on them / Closed), who spoke last, Needs you, needed-since day, effective Reminder, archived, tab. Also `spokeLast`, `isArchived`, `neededSince`, `tabOf`, `reminderOf`, `nextReminder` (+2 working days) and the read-time reminder `effectiveDueDate` / `withEffectiveDue` (on/before your last message → 2 working days after it; stored date untouched; idempotent). Used by `components/tracker/tracker-board.tsx`, `lib/follow-ups.ts` (list/get), `lib/mobile-api.ts`, `lib/ask.ts` |
| `lib/follow-ups.ts` | `OPEN_ON_LISTS` (the one definition of open and not archived, spread into every "what's open" query: Tracker, Work Logs, sprint report, Ask, Kaizen, Favourites; 2026-11-27), `pingFollowUp` ("I pinged them": one message + Reminder cleared in one transaction), `createFollowUp` takes `pinned`. Tracker entries + append-only updates (text editable via `editFollowUpUpdate`, old text kept as revisions — `listUpdateRevisions`), pin, status, reschedule, tags, `editPersonalTodo` (rewrites a personal to-do's text only), `listTodosAroundDay` (work-log to-dos card) |
| `lib/checklist.ts` | a personal to-do's checklist inside its text (`[ ] ` / `[x] ` lines), shared by client and server: `parseChecklist`, `formatChecklist`, `tickChecklist`, `tickAll` (the main tick), `pastedItems` (pasted lines → items), `looksLikeMarkdown` + `markdownBody` (Markdown pastes as written, only `- [ ]` lines become items), `checklistAsText` (Copy), plus the title and length limits |
| `lib/note-store.ts`, `lib/notes.ts`, `lib/note-icons.ts`, `lib/note-colors.ts` | notebooks, trash/restore, icon search, accent colours, public link (`getSharedNote(token)` is the one read without a `userId`: the link is the permission) |
| `lib/note-artifacts.ts`, `lib/note-artifact-store.ts` | artifacts in Notes. Shared: the sandbox rules, title from `<title>`, size limit, `prepareArtifact` (adds the topic-link and storage helper and the light theme when served; the stored HTML is never changed). Server: add, read, and delete the ones no page points at after 7 days (checked on each upload) |
| `lib/claude-connection.ts` | Claude's token: `createClaudeToken` (SHA-256 stored, shown once, replaces the old one), `verifyClaudeToken`, `removeClaudeConnection`, and upload passes (`createUploadPass` / `verifyUploadPass`: one destination, 15 minutes, HMAC off `AUTH_SECRET`, dead once the connection is) |
| `lib/claude-tools.ts`, `lib/claude-artifacts.ts`, `lib/claude-read.ts`, `lib/claude-study.ts` | everything Claude can do: the MCP server with its five tools; making a Study timeline subject (`createStudySubjectForClaude`: looks up every chapter's notebook, section and pages first, then creates the subject, chapters and page links in one nested write); reading (`readForClaude`: a notebook's outline, a section's pages or one page as Markdown via `docToMarkdown`, capped at 60,000 characters, artifacts shown only as their title); and saving (`planArtifactSave` finds the notebook, section and page by title or id and explains what to ask when it can't; `saveArtifactPage` adds a page, or swaps the artifact and keeps the notes) |
| `lib/note-import.ts` | a pasted document → notebook pages (`marked` lexer → TipTap JSON); the AI in `lib/ask.ts` decides where it goes. `splitMessage` (instruction vs document), `parseDocument` (`#` = the document's own title, `##` = a page, `###`+ headings inside the page), `documentOutline` (what the AI sees), `planDocumentSave` (pages new/changed/removed, `reshaped`) and `saveDocument` (new notebook with one section, or reshape notebook `noteId` to match: pages matched by title anywhere, ignoring case and a leading number; pages and sections not in the document are deleted by `updateNote`). Saved via `importNotebook` in `actions/notes.ts`; title/description/icon-only changes via `saveNotebookDetails` (`updateNoteDetails` in `lib/note-store.ts`); icons found by `findIcon` in `lib/note-icons.ts` |
| `components/notes/rich-paste.ts` | client: `keepRichPaste`, the Notes editor's `transformPastedHTML`. Reads the inline styles and classes Chrome copies with a ChatGPT or Claude answer and rewrites short rounded filled labels into `span[data-badge]` (tone from the HTTP method or the hue), a row led by one into a paragraph with a lead badge, rounded framed or tinted blocks into `div[data-card]`, side-by-side boxes into a row card, arrow icons into arrow characters. ChatGPT's own copy has no styles, so a structural pass also turns a bare `div` of step boxes into a `flow` card, any other small box-only `div` tree into nested cards (panels side by side), and a bare HTTP method word into a badge. The schema side (`badge` mark, `card` node, `CARD_TONES`) is in `editor-extensions.ts`; no new server path, pages still save through `saveNote` |
| `components/notes/smooth-scroll.ts`, `components/notes/doc-height.ts` | client: frame-by-frame smooth jump that follows a moving target and pauses lazy page mounting while in flight (`isJumping`, `NOTE_SCROLL_END`); estimated height for an unmounted page body. Used by the reader and the editor |
| `lib/content.ts` | resources (+ favourite, `findResourceByUrl` duplicate check, `mergeResourceTypes` / `restoreResourceTypes`) |
| `components/shell/page-head.tsx` | the shared page header (`PageHead`), `SearchPill`, `primaryPill` / `outlinePill` — every list page except Work Logs |
| `components/shell/page-motion.tsx` | Pathname-keyed wrapper for authenticated pages; the entrance itself is CSS (`.app-page-motion`, no JS writes to the markup — hydration-safe with streaming); reduced-motion safe |
| `lib/sprint.ts` | **the only** sprint arithmetic (`getSprint`) — local calendar days |
| `lib/rich-text.ts` | shared (client + server): `docToText` (TipTap JSON → plain text with "- " lists), `docFileIds`, `markdownPreview` (Markdown → one plain line), `TRACKER_FILE_PATH`, `MAX_TRACKER_FILE_BYTES` |
| `components/ui/editor-uploads.ts` | client: `TrackerImage` (TipTap image node, upload-only sources), `uploadFiles`, `insertUploads` — shared by `tracker/update-editor.tsx` and `work-log/markdown-editor.tsx` |
| `lib/tag-colors.ts` | shared: `tagColor(tag)` — brand colour for known tech tags, else a stable hue (no network call) |
| `lib/resource-types.ts` | shared (client + server): built-in type labels/plurals (`typeMeta`) and `resourceTypeKey` — types with the same on-screen name are one type |
| `lib/user-lists.ts` | Profile-editable lists: `DEFAULT_LISTS`, ordered lists, project options/suggestions, tag usage + rename/delete (raw SQL, user-scoped) |
| `lib/reports.ts` | `resolveRange` (`?range=from..to`, else the sprint of `?sprint=`), `listReportPages` (the shelf: every report under its own dates, this sprint, earlier sprints with logs and the opened range; plus every day with a log for New report's count), report data per range (`getReport`), "5-15 Report" by AI (`generateReport` → ok or failure reason; `normalizeReportBody` tolerates bold/other-level section headings and `*`/`•` bullets), staleness (not for hand-written ones); `saveReport` (an edit, or a new report typed by hand with `model = "you"`; refuses dates that haven't started; regenerate clears `editedAt`); `blankReport` (the empty template); model-less (old code-built) reports ignored |
| `lib/achievements.ts` | achievements + certificate files (bytes only read by the download route) |
| `lib/contributions.ts` | contributions: list, details, writes, `applyMacCheck` (adds rows and ticks only; respects `heldSteps` and `removedAt`), and `applyWriteUps` (mirrors `docs/issues.md` into `writeUp`, adds missing issues) |
| `lib/contribution-writeup.ts` | shared (client + server): reads one issue's entry of `docs/issues.md` into facts and sections (`readWriteUp`), links its commits, and makes a new row from it (`rowFromWriteUp`) |
| `lib/contribution-steps.ts` | shared (client + server): the six steps, `nextStep` (whose turn it is), `isIssueOnly` (an opened issue with no fix), `localWork` |
| `lib/mac-check.ts` | the Mac's token, same pattern as `lib/claude-connection.ts` but its own table and `wnm_` prefix: it reaches `/api/contributions/check` only |
| `lib/drupal-check.ts` | `checkDrupal`: reads the user's public merge requests and the issues they opened (GitLab API on git.drupalcode.org) and comments (drupal.org api-d7, and GitLab events for issues that moved), no login, then `applyDrupalCheck` in `lib/contributions.ts`. Then, per followed fix, who replied and the issue's status (GitLab GraphQL, since its REST notes need a login, plus api-d7) → `applyActivity`. `findUsername` works out the account from the Mac's branches. Throws when drupal.org can't be reached; comments failing alone is fine |
| `lib/user-settings.ts` | profile settings (name, sprint config, `ticketsEnabled`), request-memoised |
| `lib/admin.ts` | persisted-role admin guard, cross-account statistics, password reset, whole-workspace erasure and account deletion; destructive calls verify the target email |
| `lib/account-security.ts` | self-service password change: verifies the current bcrypt hash, writes a new cost-12 hash and increments `authVersion` |
| `lib/ai-settings.ts` | per-user OpenRouter key/model and Groq key: `getAiSettings` (client-safe view, never a key; `aiOn`, `keySource`, `groqSource`), `getOpenRouterConfig` (user keys → env fallbacks, for OpenRouter and the Groq backup; null only when neither exists), `checkOpenRouterKey` / `checkGroqKey`, save/clear for each |
| `lib/secret-box.ts` | AES-256-GCM `seal`/`open` for stored secrets, keyed off `AUTH_SECRET` |
| `lib/gmail.ts` | Gmail import: OAuth URL / code exchange (plain fetch), `getGmailStatus`, `saveGmailRule`, `disconnectGmail` (revokes), `syncGmail` (paginates by label ID, skips processed receipts and known URLs, backfills legacy dates; `onlyIfStale` = 6 h), `latestGmailImport`, `undoGmailImport` |
| `lib/github.ts` | MCP **client** (`@modelcontextprotocol/client`) for GitHub's server, `https://api.githubcopilot.com/mcp/`, with `X-MCP-Readonly` and only the tools `get_me`, `search_repositories` and `get_file_contents`. `readAbout` (2026-12-17) reads the top folder and the README, only when the repository was pushed since the last read, into `GithubAbout`; `connectGithub` (reads the list before saving the token), `checkGithub` (a failure keeps the old list and stores `problem`), `getGithub` (never the token), `disconnectGithub`. Pages of 100, up to GitHub's 1,000. Never logs errors: a request carries the token |
| `lib/github-problems.ts` | client-safe: `GithubProblem` and its text, `needsNewToken` |
| `lib/drupal-digest.ts` | pure: Drupal Module Watch (`<h3>` cards, or table cells opening with a bold project link) and legacy Drupal digest HTML → `{ title, url, description, moduleOfTheDay }[]` |
| `lib/resource-types.ts` | type labels/keys plus the shared Resources helpers: `typeSlug`, `folderTones`, `STARRED_KEY`, `matchesSearch`, `orderTypes` (client + server) |
| `lib/mobile-api.ts` | Kaizen phone link: stateless HMAC token (`wn1.<userId>.<authVersion>.<sig>`, keyed off `AUTH_SECRET`) `createMobileToken` / `verifyMobileToken`, CORS `mobileJson` / `preflight`, `listMobileTracker` (the phone's list shape) |
| `lib/validation.ts` | all Zod schemas |
| `lib/prisma.ts` | Prisma client singleton with the pg adapter |

| Actions file | Exposes |
|---|---|
| `actions/auth.ts` | `register`, role-aware `login` (`Admin` → `/admin`, `User` → `/tracker`; a callback that passes `safeCallbackUrl` may override), `logout` (→ `/login`) |
| `components/auth/safe-callback-url.ts` | `safeCallbackUrl`: only a same-site path; refuses `//`, backslashes and control characters (browsers drop tabs, so `/<tab>/x.com` is `//x.com`). Used by the login page and the `login` action |
| `components/shell/boot-script.ts` | `BOOT_SCRIPT` inlined by `app/(app)/layout.tsx`: dark mode and a closed sidebar before first paint. Keep it out of "use client" files: a server component importing a constant from one gets a client reference, not the text |
| `actions/admin.ts` | Admin-only password reset, whole-workspace record erasure and account deletion; Zod → `lib/admin.ts` → `/admin` revalidation |
| `actions/worklog.ts` | `saveDay` (the typed day), open today/by date, get, adjacent, list, update, delete, meetings CRUD, meeting minutes (`listMeetingMinutesOptions`, `linkMeetingMinutes`, `createMeetingMinutes`, `unlinkMeetingMinutes`), learning notes, link attachments, delete attachment |
| `actions/tickets.ts` | create standalone, find, upsert-for-work-log, save work update, detach, get, list, projects, active, update, append/delete history entry, delete ticket |
| `actions/follow-ups.ts` | create (with optional `pinned`), `pingFollowUp`, add update, `editFollowUpUpdate` (text only), `listUpdateRevisions`, pin, status, reschedule, `setFollowUpAdded` (re-date `createdAt`), `setFollowUpTags`, `renameFollowUp` (the title of anything but a personal to-do), `setNotePerson` (a note's "With"), `editPersonalTodo`, `listTodosForDay`, delete, list, people |
| `actions/notes.ts` | create, update, delete (trash), restore, toggle favourite, `saveNotePage` (one page's body, from the artifact study view; a `live` autosave skips revalidation), `setNoteShared` (public link on / off) |
| `actions/content.ts` | resources CRUD (create refuses a link already saved) + `toggleResourceFavorite`, `mergeResourceTypes` / `undoMergeResourceTypes` (retype + Profile type list) |
| `actions/gmail.ts` | `syncGmailNow`, `saveGmailRule`, `disconnectGmail`, `undoGmailImport` |
| `actions/github.ts` | `connectGithub`, `disconnectGithub`, `checkGithub`; each returns the connections without tokens (the Project description is `GET /api/github/about`) |
| `lib/readme.ts` | `readmeName` (which file is the README), `aboutFromReadme` (the opening words, without badges, HTML or code; linear time and capped size on hostile input) |
| `actions/claude.ts` | `createClaudeToken` (returned once), `disconnectClaude` |
| `actions/profile.ts` | `updateProfile`, self-service `changePassword`, `saveAiKey`, `removeAiKey`, `saveAiModel` |
| `actions/user-lists.ts` | Profile lists: set/reset ordered list, resource-type icon, add/remove project, add/rename/delete/delete-all tags |
| `actions/reports.ts` | `generateReport`, `editReport` (save an edit, or a report typed by hand); both take `{ from, to }` |
| `actions/ask.ts` | `askWorkspace` ({ question, history, today } → { answer, sources, proposals }; no writes — the chat applies a confirmed proposal via `createFollowUp` / `setFollowUpStatus` / `rescheduleFollowUp` / `addFollowUpUpdate`; AI failure → `AI_UNAVAILABLE`) |
| `actions/quick-log.ts` | `getWorkLogTemplate`, `draftQuickLog` (no writes; AI failure → `AI_UNAVAILABLE`), `applyQuickLog` (re-validated draft; revalidates work logs, tickets, tracker) |
| `components/reports/report-format.ts` | client-safe: parse report Markdown → title/sections/groups; `reportToHtml` (doc-styled clipboard HTML), `reportToText`, `reportOutline` (lines for the small pages) |
| `actions/achievements.ts` | create, update, delete achievement; delete achievement file |
| `actions/whiteboards.ts` | `createWhiteboard` (name, template key, optional ticket), `updateWhiteboard` (name, ticket), `duplicateWhiteboard`, `deleteWhiteboard`. The drawing saves through `PUT /api/whiteboards/[id]` |
| `lib/whiteboards.ts` | boards: list (never `scene`), get, create/update (a ticket must be the user's own), `saveWhiteboardScene`, duplicate, delete, `listTicketChoices`; `MAX_WHITEBOARD_BYTES` |
| `lib/whiteboard-templates.ts` | the six starting layouts as Excalidraw element skeletons, plain data (client + server; the server only checks the key) |
| `actions/study.ts` | Study timeline: `createStudySubject` (with chapters, one per line), `updateStudySubject`, `deleteStudySubject`, `addStudyChapters`, `renameStudyChapter`, `deleteStudyChapter`, `moveStudyChapter` (swaps with the neighbour), `setStudyChapterFinished`, `linkStudyChapter` (page or resource), `unlinkStudyChapter`; each revalidates `/study` and the subject |
| `lib/study.ts` | subjects, chapters and links: `listStudySubjects`, `getStudySubject`, `listNotePageChoices`, `listResourceChoices`, the writes above; both ends of a link must be the user's (a trashed notebook's page can't be linked, and its links are hidden) |
| `lib/study-colors.ts` | the six subject colours (key → hex, data like notebook colours; client + server) |
| `actions/contributions.ts` | create, get (for the Edit popup), update (the whole popup; `steps` carries only the changed ones, so a step the Mac check turned on meanwhile stays), remove; `createMacToken` (returned once), `disconnectMac`; `checkDrupal`, `saveDrupalAccount` |

Client-safe shared modules outside `lib/`: `components/work-log/day-type.ts`,
`components/quick-log/types.ts` (Quick log draft shapes), `components/cn.ts`.

## 5. Data model (`app/prisma/schema.prisma`)

Every domain table has `userId` → `User` with `onDelete: Cascade`, and indexes led by
`userId`.

```
User ─┬─ WorkLog ─┬─ Meeting ── MeetingMinutesLink ──► FollowUp (a Note = the MoM)
      │           ├─ WorkLogAttachment (File bytes | Link)
      │           └─ TicketWorkUpdate ─┐
      ├─ Ticket ──┬────────────────────┘   @@unique([ticketId, workLogId])
      │           ├─ TicketHistoryEntry     (standalone, deletable)
      │           └─ Task (optional FK)
      ├─ FollowUp ── FollowUpUpdate          (Tracker; append-only)
      │      └─ FollowUpFile                 (editor uploads; followUpId null until saved)
      ├─ Note ── NoteSection ── NotePage     (TipTap JSON)
      ├─ NoteArtifact                        (HTML pages; NotePage JSON points at them by id)
      ├─ Achievement ── AchievementFile      (certificate bytes)
      ├─ Whiteboard ──► Ticket?              (Excalidraw scene JSON; SetNull)
      ├─ StudySubject ── StudyChapter ── StudyChapterLink ──► NotePage? | Resource?   (Cascade both ways)
      ├─ Resource   ├─ Link   ├─ Task
      └─ Account / Session (Auth.js)         VerificationToken
```

| Model | Key fields & invariants |
|---|---|
| `User` | `email` unique, `passwordHash`, `role` (`User` default / `Admin`), `authVersion` (incremented on password change/reset to revoke old JWTs), profile: `sprintStartDate` (`@db.Date`, null = default), `sprintLengthDays` (14), `ticketsEnabled` (true), `openRouterKeyEnc` (sealed, never sent to client) + `openRouterKeyHint` + `openRouterModel`, `groqKeyEnc` (sealed) + `groqKeyHint` |
| `WorkLog` | `date` `@db.Date` stored as UTC midnight, **`@@unique([userId, date])`**; `title`, `dayType` (Work/Holiday/Leave), `learningNotes` (Markdown), `summary` (generated Markdown, nullable) + `summaryGeneratedAt` + `summaryModel` (null = built from entries); `aiInputHash` (SHA-256 of the text the AI last read) and `titleGenerated` (title written by the AI; a user edit sets it false) |
| `Meeting` | `name`, `notes` (Markdown), `order`, `isDefault` |
| `MeetingMinutesLink` | `meetingId` → `Meeting`, `followUpId` → `FollowUp` (a Note holding the full minutes), **`@@unique([meetingId, followUpId])`**; cascades from both sides, so deleting the meeting or the note drops only the link. No `userId` column: both ends are user-owned and verified before insert (`lib/meeting-minutes.ts`). Added 2026-11-11 |
| `WorkLogAttachment` | `kind` File/Link, `name`, `url?`, `mimeType?`, `size?`, `data Bytes?` (≤10 MB). **`data` is never selected in lists** — only the download route reads it. |
| `Ticket` | `ticketId` = human key, **`@@unique([userId, ticketId])`**; `title`, `projectName?`, `status` |
| `TicketWorkUpdate` | one per (ticket, work log): `description`, `status` snapshot. **Append-only history.** |
| `TicketHistoryEntry` | `body`, `status` snapshot; written from `/tickets`; may be deleted |
| `FollowUp` | `kind` (FollowUp/Task/Note — `Idea` folded into Note 2026-10-01), `tags String[]` (notes), `person?` (FollowUp; also a Minutes-of-Meeting Note — "With"), `subject`, `ticketKey?` (free text, not FK), `status` Open/Done, `pinned`, `personal` (Task only — To-do → Personal sticky notes; their `subject` may hold line breaks and Markdown, up to `PERSONAL_MAX` (500,000 — no practical limit, 2026-12-18), others are one line ≤300; excluded from `listTrackerForRange`, `listTodosAroundDay` and the sprint report), `dueDate?` |
| `FollowUpUpdate` | `note`, `doc Json?` (TipTap JSON from the rich editor; `note` is then its plain text, derived server-side), `channel` (free text from the user's list), `occurredAt`, `fromThem` (their reply vs. what you said — drives Waiting/Replied), `editedAt?` (set when the text is rewritten). **Only the text is ever updated in place** (`editFollowUpUpdate`). |
| `FollowUpUpdateRevision` | `updateId` → `FollowUpUpdate`, `userId`, `note`, `doc Json?`, `createdAt` (when it was replaced). The text an edit replaced — written in the same transaction as `editFollowUpUpdate`; append-only, cascades with its update. Read on demand by `listUpdateRevisions`. Added 2026-11-25 |
| `FollowUpFile` | `userId`, `followUpId?` (set when the update that references it is saved), `name`, `mimeType`, `size`, `data Bytes` (≤4 MB). Uploaded while writing; deleted with the entry or account. |
| `Note` / `NoteSection` / `NotePage` | icon (`iconName`, `iconLibrary` si/lu/fa6), `favorite`, `deletedAt` (trash), `shareToken?` **unique** + `sharedAt?` (public link; null = private); sections & pages ordered by `order`; page `content Json` |
| `NoteArtifact` | `userId`, `title`, `size`, `html`. No FK to a page: the `artifact` node in `NotePage.content` holds its id, so pages can be moved, duplicated or restored freely. Never edited (replacing a file adds a row); a row no page points at is deleted after 7 days. **`html` never selected in lists.** Added 2026-12-09 |
| `Resource` | `type` (free text from the user's list; was an enum), `url?`, `content`, `tags[]`, `favorite`, `source?` ("gmail"), `sourceMessageId?` (Undo key), `sourceEmailDate?` (Gmail message timestamp, with Date header fallback) |
| `GmailConnection` | one per user (`userId` PK): `email`, sealed `refreshToken`, `label` (default "Drupal Daily"), `resourceType` (default "Drupal"), `lastSyncAt?`, `lastSyncError?` |
| `GithubConnection` | one per user and `owner` (unique): `login` (who made the token), sealed `token`, `repos Json` (the last list), `partial`, `checkedAt?`, `problem?` |
| `GithubAbout` | one per connection and repository (`@@id([connectionId, repoId])`, cascades with the connection): `about?` (the README's opening words), `state` ok / none / denied, `pushedAt?` (the push it was read after), `readAt` |
| `ClaudeConnection` | one per user (`userId` PK): `tokenHash` (unique, SHA-256; the token itself is never stored), `authVersion` (the account's when it was made, so a password change or reset ends it), `createdAt`, `lastUsedAt?`. Added 2026-12-09 |
| `GmailImport` | `(userId, messageId)` PK — emails checked, `added`, `undone`, `checkedVersion`. The first check after migration fetches metadata for legacy successful receipts and retries legacy zero-result receipts once. Undone receipts remain excluded. Receipts below `CHECKED_VERSION` (in `lib/gmail.ts`, now 2) are revisited the same way, so bump it when the parser learns a new layout |
| `SprintReport` | one per `(userId, sprintStart, endDate)` (both `@db.Date`, UTC midnight like `WorkLog.date`; any From–To since 2026-12-17, older rows got their sprint's last day); `content` (Markdown), `model?` (null = built), `generatedAt`, `editedAt?` (owner edited the text; cleared on regenerate) |
| `Achievement` | `title`, `type` (free text), `status` (`AchievementStatus` InProgress/Completed), `assignedBy?`, `startDate?`/`endDate?` `@db.Date`, `description` |
| `AchievementFile` | `name`, `mimeType`, `size`, `data Bytes` (≤10 MB); `userId` denormalised for owner-only download. **`data` never selected in lists.** |
| `Whiteboard` | `title`, `template` (key in `lib/whiteboard-templates.ts`), `scene Json?` (Excalidraw elements, background/grid settings, pictures as data URLs; null until the first save), `preview?` (SVG text for the list, made in the browser, ≤400 KB), `ticketId?` → `Ticket` (`onDelete: SetNull`). **`scene` never selected in lists.** Added 2026-12-18 |
| `StudySubject` | `name`, `color` (key in `lib/study-colors.ts`), `checkpointLabel?`, `checkpointDate? @db.Date`, `order`. Added 2026-12-18 |
| `StudyChapter` | `subjectId` → `StudySubject` (Cascade), `title`, `order`, `finishedAt?` (null = not finished; the first unfinished one is "in progress"); `userId` denormalised |
| `StudyChapterLink` | `chapterId` → `StudyChapter`, exactly one of `notePageId?` → `NotePage` / `resourceId?` → `Resource` (all Cascade; a CHECK constraint in the migration enforces one), unique per chapter and target; `userId` denormalised |
| `Contribution` | `module`, `project?` (drupal.org machine name), `title`, `issueNumber?` (unique per user and project; the checks find their row by both), `reportedAt?` (the user opened the issue; with no fix steps the row is that issue, `isIssueOnly`), `issueUrl?`, `mergeRequest?`, the texts, `writeUp` (its part of `docs/issues.md`, Markdown, written by the Mac check only), `folder?`, `branch?`; the steps as dates (`fixedAt`, `pushedAt`, `openedAt`, `commentedAt`, `mergedAt`), `closedAt?`, `heldSteps[]` (unticked by the user), `uncommitted` / `unpushed` (last check), `macSeenAt?`, `removedAt?` (kept as an empty marker so the check doesn't add it back) |
| `MacConnection` | one per user (`userId` PK): `tokenHash` (unique, SHA-256), `authVersion`, `createdAt`, `lastCheckedAt?` |
| `DrupalAccount` | one per user (`userId` is the id): `username` on drupal.org, `checkedAt`. Nothing secret |
| `Task`, `Link` | exist with actions; no UI yet |
| `UserList` | PK `(userId, kind)`; `values[]` (ordered options, or saved-ahead names for Project/FollowUpPerson/NoteTag/ResourceTag), `hidden[]` (Project/FollowUpPerson: in-use names no longer suggested), `icons Json` (ResourceType: value → `"library:Name"`). No row = built-in defaults; a row whose values equal the defaults isn't "customised" (it may exist only for icons). |

**Enums:** `UserRole`, `DayType`, `AttachmentKind`, `TicketStatus` (11 values, 6 used for new
writes), `TaskPriority`, `TaskStatus`, `FollowUpStatus`, `EntryKind`,
`UserListKind`, `AchievementStatus`. (`FollowUpChannel` and `ResourceType` became free-text columns on
2026-10-01 — their options live in `UserList`.)

## 6. Critical invariants

1. **User isolation.** Every regular read/write filters by the session `userId`. Ownership is
   checked before creating child rows (`assertWorkLogOwned`, `assertTicketOwned`,
   `findFirst({ id, userId })`). Use `updateMany`/`deleteMany` with `userId` in the
   WHERE for single-row mutations. Cross-account exceptions live only in `lib/admin.ts`,
   must call `requireAdmin()` first, never trust a client-supplied role, and require the
   exact target email for destructive operations. The `/api/mobile/*` handlers take the
   `userId` from a verified bearer token (`verifyMobileToken`) instead of the session, and `/api/mcp*` does the same with
   `verifyClaudeToken` / `verifyUploadPass`, and `/api/contributions/check` with `verifyMacToken`.
2. **Append-only ticket history.** All work-update writes go through
   `prisma.ticketWorkUpdate.upsert` keyed on `(ticketId, workLogId)`:
   same log → in-place (autosave-safe), different log → new row. No code path may
   update "the latest update" or blind-create.
3. **Ticket status follows the newest update**; detaching recomputes it.
4. **Tracker updates are append-only** — no delete action exists for a
   `FollowUpUpdate`; a first note is created as an update row, not a field. The one edit
   is `editFollowUpUpdate` (2026-11-21): text/doc only, stamps `editedAt` (shown as
   "edited") and first copies the old text into `FollowUpUpdateRevision` (2026-11-25); `fromThem`, `channel` and `occurredAt` never change, so Waiting/Replied and
   reminders stay true. Whole-account or whole-workspace erasure is the deliberate
   privacy/admin exception.
5. **Dates:** `WorkLog.date` is UTC midnight (`toDateOnly`, `todayUtc`). Sprint maths
   and "today" in the Tracker use **local** calendar days (`lib/sprint.ts`; the board
   corrects to the browser clock after hydration via `useSyncExternalStore`).
   Dates cross the server→client boundary as ISO strings.
6. **Get-or-create races** are handled by the unique index: on `P2002`, re-read the
   winner's row.
7. **Uploads use route handlers**, not server actions (actions cap bodies at 1 MB).
   Downloads: owner-only, safe types inline (png/jpeg/gif/webp/pdf/txt), everything else
   forced to download, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.

## 7. Environment

`app/.env` (gitignored; template `app/.env.example`):

| Var | Purpose |
|---|---|
| `DATABASE_URL` | `postgresql://workspace:workspace@localhost:5434/workspace?schema=public` locally; pooled Neon URL on Vercel |
| `AUTH_SECRET` | Auth.js secret (`npx auth secret`) |
| `AUTH_TRUST_HOST` | `true` |
| `SEED_EMAIL` | email of the account `db:seed` creates; setup writes `demo@worknest.local` (unset → falls back to the owner's email) |
| `SEED_PASSWORD` | password seeds give the demo account (8+ chars); setup generates one |
| `HOSTED_DATABASE_URL` | Neon **direct/unpooled** URL for `npm run db:hosted` |
| `OPENROUTER_API_KEY` | optional server-wide key for AI work-log summaries; a user's Profile key takes priority |
| `OPENROUTER_MODEL` | comma-separated fallback list; default `google/gemma-4-31b-it:free, openrouter/free` |
| `GROQ_API_KEY` | optional server-wide backup AI, used when OpenRouter fails or has no key; a user's Profile Groq key takes priority |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional Google Cloud OAuth **Web** client (Gmail API enabled) for Profile → Gmail import; redirect URI `<site>/api/gmail/callback`. Unset → the card says it's off |
| `GROQ_MAX_REQUEST_TOKENS` / `OPENROUTER_MAX_REQUEST_TOKENS` | optional; the most tokens (prompt + reply) one AI request may use. Defaults 7,500 / 60,000 (min 2,000). Bigger inputs are trimmed to fit |
| `GROQ_MODEL` | comma-separated Groq models, tried in turn when one is rate-limited; default `openai/gpt-oss-120b, qwen/qwen3.8-27b, openai/gpt-oss-20b` (all call tools) |

`app/.env.vercel` (gitignored) holds values to paste into Vercel. Never commit real
env files; the GitHub repo is public.

## 8. Scripts

Root (`/package.json`, `engines.node >=20.9`):
`setup` (`scripts/setup.mjs`: check Node + Docker → create `app/.env` with generated
`AUTH_SECRET`/`SEED_PASSWORD` if missing → `npm ci` if `node_modules` missing or the
lock changed → `docker compose up -d --wait` → `prisma migrate deploy` → `db:seed`
**only when the `User` table is empty**; every step is idempotent), `dev` (runs `setup`
then app dev), `build`, `start`, `lint`, `typecheck`,
`install:app`, `db:up`, `db:down`, `db:seed`, `db:studio`, `db:migrate`, `docs:check`
(`scripts/check-docs.mjs`: every `app/src` file is in the code map skill and every map
path exists; `--hook` also flags code changes with no doc change), `db:pull`
(`scripts/pull-live-db.mjs`: replaces the local database with a copy of `HOSTED_DATABASE_URL`,
which it only reads. Builds the copy as `workspace_incoming`, runs `migrate deploy` on it, saves
the local one to `backups/` (newest 8 kept), then swaps by renaming. `-- --dry-run` stops before
the swap and shows the row differences; `-- install` / `-- uninstall` turn the Sunday 10:00
launchd timer `app.worknest.pull-live-db` on and off).

App (`/app/package.json`):

| Script | Does |
|---|---|
| `dev` / `build` / `start` / `lint` | Next + ESLint |
| `typecheck` | `next typegen && tsc --noEmit` — typegen first so `LayoutProps` etc. exist on a fresh clone |
| `postinstall` | `prisma generate` (required — client is gitignored), then `scripts/copy-excalidraw-assets.mjs` (Excalidraw's fonts into `public/excalidraw/fonts`, minus the 12 MB CJK family) |
| `db:migrate` / `db:reset` / `db:studio` | Prisma |
| `db:seed` | `prisma/seed.ts` — demo user + multi-entry ticket history |
| `db:seed:bulk`, `db:seed:fill`, `db:seed:notes` | older bulk/fill/notes seeds (`fill [-- email days]` also tops up *empty* auto-created logs in the window) |
| `db:seed:sprint [-- email]` | reset one account's content; fill current sprint with work logs + tickets |
| `db:seed:tracker [-- email] [--append]` | replace one account's Tracker entries with a realistic mix; `--append` keeps existing entries and adds a second, different set |
| `npx tsx prisma/seed-fresh-demo.ts` (from `app/`) | DESTRUCTIVE for the demo account only: wipes its content and rebuilds one coherent fictional workspace ("Lumen Health") — work logs 2 Sep → yesterday, tickets, Tracker incl. I told / They told me follow-ups and `#mom` minutes linked to Sprint planning, notebooks, resources, achievements, three 5-15 reports. Keeps name and password; refuses any other account |
| `db:seed:workspace [-- email]` | fill one account's Notes + Resources with study content (re-runnable) |
| `db:seed:achievements [-- email]` | fill one account's Achievements (7 items; replaces only its own titles) |
| `db:hosted [-- --seed]` | `prisma migrate deploy` (+ seed, which wipes users) against `HOSTED_DATABASE_URL` |
| `vercel-build` | Vercel only (it runs this instead of `build`): `VERCEL_ENV=production` → `prisma migrate deploy` (`DATABASE_URL_UNPOOLED` or `DATABASE_URL`), then `next build --webpack`; Preview skips migrating. A failed migration fails the build, so the previous deploy stays live |

## 9. Deployment

- **Local:** `npm run dev` from the root (Docker Postgres on 5434 + Next on 3000). The
  dev server also accepts the LAN origin `192.168.31.130` (for testing from another
  device) — update `next.config.ts` if the LAN IP changes.
- **Hosted:** Vercel with **Root Directory = `app`** + Neon Postgres. Its HTTPS origin
  makes the web app installable. Vercel env:
  `DATABASE_URL` (pooled), `AUTH_SECRET`, `AUTH_TRUST_HOST=true`. `postinstall`
  generates the client. **Production builds apply migrations** (`vercel-build`,
  2026-10-22) before `next build`; Preview builds never do. `db:hosted` from a laptop
  still works for a manual run or `--seed`. If the Vercel project overrides the Build
  Command, `vercel-build` is ignored — leave it on the default.
- Attachments live in Postgres, so they survive serverless hosting.

## 10. Legacy / dormant code

- `.dark` token blocks, `--pf-*` night values — dormant (no theme toggle).
- `Task` / `Link` models + actions — no UI (routes are Coming Soon).
- `TicketStatus` legacy enum values — kept for historical rows; normalised on read.
