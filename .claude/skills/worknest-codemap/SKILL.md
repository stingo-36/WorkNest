---
name: worknest-codemap
description: File-level map of the WorkNest codebase — which route, action, lib, component, model and doc section own each feature. Use FIRST on any WorkNest task (bug, feature, question, redesign) to find the exact files instead of scanning or grepping the repo.
---

# WorkNest code map

> Every source file under `app/src` (except `generated/`) is listed here exactly once
> per feature. Open only the files for the feature you're touching, then the doc
> section in the last column if you need the *why*. `npm run docs:check` fails when a
> file is missing from this map or a listed path no longer exists — keep it green.
>
> Last synced with the codebase: **2026-12-23**

Paths are relative to `app/src/` unless they start with `app/` or `/`.
Docs: **PRD** = `PRD.md`, **Arch** = `Architecture.md`, **DS** = `Design-System.md`,
**Mem** = `Memory.md`, **Recipes** = `skills.md`.

## How to use this map

1. Find the feature row below → open those files only.
2. Need a rule or decision? Read the named doc section, not the whole doc
   (`grep -n "^## \|^### " <doc>` shows the sections).
3. Before re-deciding something, search `Memory.md` for the keyword
   (`grep -n -i "<keyword>" Memory.md`) — it records 700+ lines of past decisions.
4. Changed a file listed here, or added/removed one? Update this map
   (skill `worknest-docs-sync`).

## Cross-cutting core (touch with care)

| Concern | Files | Docs |
|---|---|---|
| Route protection | `proxy.ts`, `lib/auth.config.ts` (`PUBLIC_ROUTES`) | Arch §4 |
| Auth / sessions | `lib/auth.ts` (`checkCredentials`), `lib/session.ts` (`requireUser`, `requireUserId`), `lib/account-security.ts`, `app/api/auth/[...nextauth]/route.ts`, `actions/auth.ts` | Arch §4, §6 |
| Action plumbing | `lib/result.ts` (`ActionResult`, `parseOrFail`, `zodFields`), `lib/validation.ts` (**every** Zod schema), `lib/prisma.ts` | Arch §4, Recipes §2 |
| Sprint & dates | `lib/sprint.ts` (only sprint maths), UTC helpers in `lib/worklogs.ts` | Arch §6 |
| User settings & lists | `lib/user-settings.ts`, `lib/user-lists.ts`, `actions/user-lists.ts` | Arch §4 |
| AI (OpenRouter, Groq backup) | `lib/ai-summary.ts`, `lib/ai-settings.ts`, `lib/secret-box.ts` | Arch §4, PRD §5.1 |
| Shared rich text / uploads | `lib/rich-text.ts`, `components/ui/editor-uploads.ts`, `app/api/tracker-files/route.ts`, `app/api/tracker-files/[fileId]/route.ts` | Arch §3 |
| Tags / types | `lib/tag-colors.ts`, `lib/resource-types.ts`, `components/ui/tag-chip.tsx`, `components/ui/tag-input.tsx` | DS §8 |
| Schema | `app/prisma/schema.prisma`, `app/prisma/migrations/` | Arch §5 |
| Root layouts | `app/layout.tsx` (fonts, local-dev ribbon), `app/(app)/layout.tsx` (auth + shell), `app/(auth)/layout.tsx`, `app/(marketing)/layout.tsx`, `app/not-found.tsx`, `components/providers.tsx` | Arch §3 |
| Tokens & global CSS | `app/globals.css` (tokens + shared recipes, 2.9k lines — grep, don't read whole), `app/brand-art.css` | DS §2, §8 |

## Features

### Work Logs (core) — PRD §5.1 · Arch §3 · DS "Work Logs, write it in one go"
Models: `WorkLog`, `Meeting`, `MeetingMinutesLink` (→ Tracker Note = MoM), `WorkLogAttachment`, `TicketWorkUpdate`
- Routes: `app/(app)/work-logs/page.tsx` (typed day + sprint tiles), `app/(app)/work-logs/[workLogId]/page.tsx` (detail), `app/(app)/work-logs/[workLogId]/edit/page.tsx`; both share `app/(app)/work-logs/[workLogId]/log.css` (`.lg`)
- API: `app/api/work-logs/[workLogId]/attachments/route.ts`, `app/api/work-logs/[workLogId]/ai-refresh/route.ts`, `app/api/attachments/[attachmentId]/route.ts`
- Actions: `actions/worklog.ts`
- Lib: `lib/day-lines.ts` (typed lines ↔ log, client-safe), `lib/day-write.ts` (`saveDay`), `lib/worklogs.ts`, `lib/worklog-summary.ts` (AI input), `lib/summary-parts.ts` (summary → gist + Done / Still due / Follow-ups, client-safe), `lib/day-tracker.ts` (day's Tracker items), `lib/meeting-minutes.ts` (MoM link/create)
- Sprint page: `components/work-log/day-writer.tsx` (`DayWriter`), `line-starts.tsx` (buttons under the box: shortcuts, T-, M-, attach), `day-summary.tsx` (AI summary in Your log, `useDaySummaries`), `sprint-strip.tsx` (tiles + search), `day-tracker-lists.tsx`, `day-drafts.ts` (unsaved text per day); `day-todos.tsx` is the detail page's list
- Editor: `components/work-log/work-log-editor.tsx`, `save-status.tsx` (autosave provider), `markdown-editor.tsx`, `meeting-section.tsx`, `meeting-minutes.tsx` (MoM links + picker), `learning-section.tsx`, `attachments-section.tsx`, `attachment-utils.ts`, `section-heading.tsx` (`StepHeading`), `day-type-toggle.tsx`, `day-type.ts`
- Tickets inside a log: `components/work-log/ticket-search.tsx`, `ticket-work-card.tsx`, `ticket-history.tsx`
- Detail/summary: `components/work-log/work-log-summary.tsx`, `copy-log-button.tsx`, `types.ts` (client view models)

### Tickets — PRD §5.2 · Arch §6 (append-only history)
Models: `Ticket`, `TicketWorkUpdate`, `TicketHistoryEntry`
- Route: `app/(app)/tickets/page.tsx`, `app/(app)/tickets/loading.tsx`
- Actions: `actions/tickets.ts` · Lib: `lib/tickets.ts` (**critical**: upsert on `(ticketId, workLogId)`), `lib/ticket-days.ts` (working days, quiet tickets; client-safe), `lib/workflow-status.ts`
- UI: `components/tickets/ticket-board.tsx` (columns, drag, Done strip), `components/tickets/ticket-panel.tsx` (open ticket, new/edit form, `StatusGlyph`), `components/ui/ticket-status-badge.tsx`, `components/ui/project-input.tsx`

### Dashboard (landing page) — PRD §5.0
- `app/(app)/dashboard/page.tsx` (loads every section), `app/(app)/dashboard/dashboard.css`, `components/dashboard/dashboard-board.tsx`; entries go through `components/tracker/to-entry.ts`

### Tracker — PRD §5.3 · DS "Tracker: calm dashboard"
Models: `FollowUp`, `FollowUpUpdate` (append-only), `FollowUpFile`
- Route: `app/(app)/tracker/page.tsx`
- Actions: `actions/follow-ups.ts` · Lib: `lib/follow-ups.ts`, `lib/tracker-rules.ts` (every Tracker state rule — `readEntry`: follow state, Needs you, effective Reminder, archived, tab — shared by the board, Ask, the Kaizen API and `lib/follow-ups.ts`)
- UI (split 2026-11-27 — open only the tab you're changing): `components/tracker/tracker-board.tsx` (frame: header, tabs, search, `?open=`), `components/tracker/tabs/todo.tsx` (Today, Coming up, finished), `components/tracker/add-todo.tsx` (add bar, greeting), `app/(app)/tracker/tracker.css` (the page's `.tkd` styles), `components/tracker/tabs/personal.tsx` (ruled sheets), `components/tracker/tabs/follow-ups.tsx` (Your turn / Time to ping / Waiting, New follow-up), `components/tracker/tabs/minutes.tsx` (minutes by month, who filter, New minutes; `meetingOf` in `kit.tsx`), `components/tracker/tabs/archived.tsx`, `components/tracker/entry-dialog.tsx` (the opened entry: details, messages, revisions, timeline), `components/tracker/rows.tsx` (`EntryRow`, `FinishedRow`, `statusLine`), `components/tracker/kit.tsx` (types, row parts, pills, add pill, date panel, `useRun`, `useCreate`), `components/tracker/update-editor.tsx` (rich editor + renderer), `components/tracker/note-text.tsx` (legacy plain text)
- Personal checklist: `components/tracker/checklist-editor.tsx` (writing, also in Quick log), `components/tracker/checklist-body.tsx` (ticking), `components/tracker/markdown-text.tsx` (Markdown → React, no HTML strings), `lib/checklist.ts` (text format)

### Notes — PRD §5.4 · DS "Notes F layout"
Models: `Note` → `NoteSection` → `NotePage` (TipTap JSON), `NoteArtifact` (HTML pages, by id from the JSON)
- Routes: `app/(app)/notes/page.tsx`, `app/(app)/notes/new/page.tsx`, `app/(app)/notes/[noteId]/page.tsx`, `app/(app)/notes/[noteId]/edit/page.tsx`
- Public link: `app/share/[token]/page.tsx` + `not-found.tsx`, `app/api/shared-notes/[token]/[artifactId]/route.ts`, `components/notes/ShareDialog.tsx` (popup), `components/notes/reader-props.tsx` (note → `NoteReader` props), `getSharedNote` / `setNoteShared` in `lib/note-store.ts`
- Actions: `actions/notes.ts` (incl. `importNotebook` and `saveNotebookDetails` for Ask) · Lib: `lib/note-store.ts` (data), `lib/notes.ts` (shapes/schemas), `lib/note-import.ts` (pasted document → pages), `lib/note-icons.ts`, `lib/note-colors.ts`
- List: `components/notes/NoteLibrary.tsx` · Section tabs for reading and editing: `SectionTabs.tsx` · Read: `NoteReader.tsx`, `NoteViewer.tsx`, `smooth-scroll.ts`, `doc-height.ts` · `PageTitle.tsx` (an agent's dot at the start of a page title shown as its logo)
- Edit: `components/notes/NoteForm.tsx`, `SectionPanel.tsx` (section name, its pages), `PageEditor.tsx`, `RichTextEditor.tsx`, `editor-extensions.ts` (schema, incl. `badge` mark and `card` node), `rich-paste.ts` (ChatGPT/Claude paste: pills, cards, flows → badge/card), `CodeBlock.tsx`, `NoteIcon.tsx`, `NoteIconPicker.tsx`
- Artifacts (Claude HTML exports): `components/notes/ArtifactBlock.tsx` (editor block + reading card), `ArtifactDialog.tsx` (add / replace), `ArtifactStudy.tsx` (artifact beside My notes, full screen), `page-notes.ts` (page text apart from its artifacts) · Lib: `lib/note-artifacts.ts` (sandbox, limits, helper script), `lib/note-artifact-store.ts` · Routes: `app/api/note-artifacts/route.ts`, `app/api/note-artifacts/[artifactId]/route.ts`
- Claude saves artifacts itself (MCP, PRD §5.7): `app/api/mcp/route.ts` (the address), `app/api/mcp/upload/route.ts` (the exact file) · Lib: `lib/claude-connection.ts` (token, upload passes), `lib/claude-tools.ts` (the five tools), `lib/claude-artifacts.ts` (which notebook, section, page), `lib/claude-read.ts` (`read_note`: pages as Markdown, `docToMarkdown`), `lib/claude-notes.ts` (`markdownToDoc`, `saveNotePage`: Markdown saved as an editable page), `lib/claude-study.ts` (`create_study_subject`: a Study timeline subject from notebook pages) · Profile card: `components/profile/claude-settings.tsx`, `actions/claude.ts` · Model: `ClaudeConnection`

### Resources — PRD §5.5
Models: `Resource` (+ `UserList` for types), `GmailConnection`, `GmailImport`
- Routes: `app/(app)/resources/page.tsx`, `app/(app)/resources/[type]/page.tsx`, `app/(app)/resources/loading.tsx`, shared loader `app/(app)/resources/load.ts` · Actions: `actions/content.ts`, `actions/gmail.ts` · Lib: `lib/content.ts`, `lib/resource-types.ts`
- UI: `components/resources/resource-library.tsx` (folders, open folder with tabs, search results, merge note), `resource-cards.tsx` (`FolderRow`, `FolderSheet`, link-first add/edit popup), `type-icon.tsx`
- Gmail import: `lib/gmail.ts`, `lib/drupal-digest.ts`, `app/api/gmail/connect/route.ts`, `app/api/gmail/callback/route.ts`, `components/profile/gmail-settings.tsx`

### Favourites — PRD §5.6
- Route: `app/(app)/favourites/page.tsx` (reads Prisma directly), styles `app/(app)/favourites/favourites.css`
- UI: `components/favourites/unstar-button.tsx` (removes a star, with Undo)

### Profile & settings — PRD §5.7
Models: `User`, `UserList`
- Route: `app/(app)/profile/page.tsx` · Actions: `actions/profile.ts`, `actions/user-lists.ts`
- UI: `components/profile/profile-form.tsx`, `list-editors.tsx`, `ai-settings.tsx`, `gmail-settings.tsx`, `claude-settings.tsx`, `github-settings.tsx`, `password-settings.tsx`, `components/ui/password-field.tsx`

### Achievements — PRD §5.8
Models: `Achievement`, `AchievementFile`
- Route: `app/(app)/achievements/page.tsx` · Actions: `actions/achievements.ts` · Lib: `lib/achievements.ts`
- API: `app/api/achievements/[achievementId]/files/route.ts`, `app/api/achievement-files/[fileId]/route.ts`
- UI: `components/achievements/achievements-board.tsx`

### Contributions — PRD §5.15 · DS page table
Models: `Contribution`, `MacConnection`, `DrupalAccount`
- Routes: `app/(app)/contributions/page.tsx`, `app/(app)/contributions/[contributionId]/page.tsx` · Actions: `actions/contributions.ts` · Lib: `lib/contributions.ts` (data, `applyMacCheck`), `lib/contribution-steps.ts` (the six steps, `nextStep`, `isIssueOnly`; shared), `lib/contribution-writeup.ts` (reads an entry of the owner's issues file; shared)
- UI: `components/contributions/contributions-board.tsx` (the tracks, read-only), `contribution-panel.tsx` (a fix opened beside them), `contribution-details.tsx`, `contribution-writeup.tsx` (its facts and panels, from the owner's issues file), `contribution-form.tsx` (the Add / Edit popup), `step-icon.tsx` (one icon per step, and an issue's own three steps), `mac-connect.tsx`, `drupal-status.tsx`, `copy-button.tsx`, `use-drupal-check.ts` (Refresh, and the check on opening), `use-refresh-on-return.ts`, `types.ts`
- drupal.org check: `lib/drupal-check.ts` → `applyDrupalCheck`, `applyActivity` (replies, issue status)
- Mac check: `app/public/mac-check.mjs` (the script on the owner's Mac) → `app/api/contributions/check/route.ts` → `lib/mac-check.ts` (its token)

### Repositories (GitHub) — PRD §5.16 · DS page table
Models: `GithubConnection`, `GithubAbout`
- Route: `app/(app)/repositories/page.tsx`, `app/(app)/repositories/loading.tsx`, styles `app/(app)/repositories/repositories.css` · Actions: `actions/github.ts` · Project description: `app/api/github/about/route.ts`
- Lib: `lib/github.ts` (MCP client for GitHub's server, tokens, saved lists), `lib/github-problems.ts` (what went wrong, in words; client-safe), `lib/readme.ts` (README → what the project is about)
- UI: `components/repositories/repositories-board.tsx` · Connecting: `components/profile/github-settings.tsx`

### Whiteboard — PRD §5.17 · Arch §3
Model: `Whiteboard` (→ `Ticket`, optional)
- Routes: `app/(app)/whiteboard/page.tsx` (your boards), `app/(app)/whiteboard/[whiteboardId]/page.tsx` (a board), styles `app/(app)/whiteboard/whiteboard.css`
- API: `app/api/whiteboards/[whiteboardId]/route.ts` (PUT: the drawing's autosave, ≤4 MB)
- Actions: `actions/whiteboards.ts` · Lib: `lib/whiteboards.ts` (data), `lib/whiteboard-templates.ts` (the six starting layouts; client-safe)
- UI: `components/whiteboard/whiteboard-library.tsx` (cards, copy, delete), `board-dialogs.tsx` (Start a board, Board details), `whiteboard-editor.tsx` (the board page's bar, save status, dark mode), `excalidraw-canvas.tsx` (Excalidraw itself, loaded with `next/dynamic`; template drawing, fit to screen, autosave, preview SVG), `types.ts`
- Fonts: `app/scripts/copy-excalidraw-assets.mjs` (postinstall) → `app/public/excalidraw/fonts` (git-ignored)

### Study timeline — PRD §5.18 · Arch §3 · DS "Study timeline"
Models: `StudySubject` → `StudyChapter` → `StudyChapterLink` (→ `NotePage` | `Resource`)
- Routes: `app/(app)/study/page.tsx` (subjects), `app/(app)/study/[subjectId]/page.tsx` (a subject's path), styles `app/(app)/study/study.css`
- Actions: `actions/study.ts` · Lib: `lib/study.ts` (data), `lib/study-colors.ts` (the six subject colours; client-safe)
- UI: `components/study/study-overview.tsx` (cards), `subject-path.tsx` (path, chapter panel, add chapters), `subject-dialogs.tsx` (Add a subject, Subject details), `link-picker.tsx` (link a page or resource), `types.ts` (view models, chapter states, checkpoint text)

### Reports (5-15) — PRD §5.9
Model: `SprintReport`
- Route: `app/(app)/reports/page.tsx` · Actions: `actions/reports.ts` · Lib: `lib/reports.ts`
- UI: `components/reports/report-view.tsx`, `components/reports/report-format.ts`

### Quick log — PRD §5.10
- Actions: `actions/quick-log.ts` · Lib: `lib/quick-log.ts`
- UI: `components/quick-log/quick-log.tsx`, `components/quick-log/types.ts`

### Ask your workspace (AI agent) — PRD §5.13
- Actions: `actions/ask.ts` · Lib: `lib/ask.ts` (tools, context, proposals; notebook tools, pasted documents → `lib/note-import.ts`)
- UI: `components/ask/ask-widget.tsx`

### Kaizen phone API — PRD §5.14 · Arch §3
Bearer token, no cookie; `/api/mobile/*` is public in the proxy and checks its own token.
- Lib: `lib/mobile-api.ts` (token, CORS, list shapes)
- API: `app/api/mobile/connect/route.ts`, `app/api/mobile/tracker/route.ts`, `app/api/mobile/tracker/[followUpId]/route.ts`, `app/api/mobile/tracker/[followUpId]/updates/route.ts`, `app/api/mobile/resources/route.ts`, `app/api/mobile/resources/[resourceId]/route.ts`

### Admin — PRD §5.12 · Arch §6
- Route: `app/(app)/admin/page.tsx` · Actions: `actions/admin.ts` · Lib: `lib/admin.ts` (only cross-account code)
- UI: `components/admin/admin-dashboard.tsx`

### Installable app (PWA) — PRD §5.11
- `app/manifest.ts`, `app/public/sw.js`, `app/public/offline.html`, `components/pwa/pwa-provider.tsx` (install state + auto-update), `components/pwa/install-app.tsx`, `app/api/version/route.ts`, `next.config.ts` (`NEXT_PUBLIC_APP_VERSION`)

### Auth screens — DS §3
- Routes: `app/(auth)/login/page.tsx`, `app/(auth)/register/page.tsx`, `app/(auth)/auth-motion.css`
- UI: `components/auth/auth-shell.tsx`, `login-form.tsx`, `register-form.tsx`, `auth-field.tsx`, `password-input.tsx`, `password-strength.tsx`, `safe-callback-url.ts`

### Homepage (marketing) — DS §4
- Route: `app/(marketing)/page.tsx`, `app/(marketing)/home.css`, `app/(marketing)/hero.css`
- UI: `components/home/home-page.tsx`, `feature-showcase.tsx`, `doodles.tsx`, `recap-avatar.tsx`, `screen-motion.tsx`

### Shell & navigation — DS §8 "Shell" · Recipes §4
- `components/shell/app-shell.tsx`, `app-nav.tsx`, `nav-items.ts` (`PRIMARY_NAV`, `navFor`), `menu.tsx`, `page-head.tsx` (`PageHead`), `page-motion.tsx` (pathname-keyed wrapper; entrance is CSS `.app-page-motion`), `theme.tsx` (`ThemeSync`, `ThemeMenuItem`: dark mode for the workspace), `sidebar-toggle.tsx` (`SidebarToggle`, `useSidebarClosed`: the sidebar's open/close button), `boot-script.ts` (`BOOT_SCRIPT`, `THEME_KEY`, `SIDEBAR_KEY`: sets dark mode and a closed sidebar before first paint; a plain module, not "use client", so the server layout gets the text)
- Shared loading placeholder for every signed-in page (enables prefetch of dynamic routes): `app/(app)/loading.tsx`
- Redirect to Profile: `app/(app)/settings/page.tsx`

### UI primitives — DS §8 "Primitives" · Recipes §7
`components/ui/button.tsx`, `field.tsx`, `input.tsx`, `select.tsx`, `textarea.tsx`, `badge.tsx` (`TicketId`), `modal.tsx`, `confirmation-dialog.tsx`, `empty-state.tsx`, `toast.tsx`, `mui-provider.tsx`, `components/cn.ts`

## Scripts & tooling — Arch §8–9 · Recipes §9–11

- Root: `package.json`, `scripts/setup.mjs` (`npm run dev`), `scripts/check-docs.mjs` (`npm run docs:check`), `scripts/pull-live-db.mjs` (`npm run db:pull`, live → local, also the Sunday timer), `docker-compose.yml`
- App: `app/package.json`, `app/scripts/hosted-db.mjs`, `app/scripts/vercel-build.mjs`, `app/scripts/copy-excalidraw-assets.mjs`, `app/prisma.config.ts`, `app/next.config.ts`
- Seeds: `app/prisma/seed.ts`, `seed-sprint.ts`, `seed-tracker.ts`, `seed-workspace.ts`, `seed-notes.ts`, `seed-achievements.ts`, `seed-bulk.ts`, `seed-fill.ts`, `seed-fresh-demo.ts` (resets the `DEMO_EMAIL` account from `app/.env` to a fictional "Lumen Health" workspace — destructive for that account only)
- Agent setup: `AGENTS.md`, `CLAUDE.md`, `.claude/skills/worknest-*`, `.claude/agents/worknest-*`, `.claude/settings.json` (Stop hook → docs check); third-party skills in `.claude/skills/` are pinned in `skills-lock.json` (see `skills.md` §13)
