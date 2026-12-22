# Design System — WorkNest

> **How it looks.** The single source of truth for values is the CSS, not this file:
> `app/src/app/globals.css` (app + auth), `app/src/app/(marketing)/home.css` (homepage)
> and `app/src/app/(auth)/auth-motion.css` (login / register). This file explains the system and the rules. If you change a token,
> update the table here in the same change.
>
> Last synced with the codebase: **2026-12-23**

---

## 1. Three visual worlds

WorkNest deliberately has three scoped palettes. **Never mix them** and never export
one world's variables into another.

| World | Scope (CSS selector) | Where | Tokens |
|---|---|---|---|
| **Workspace** (the product) | `.app-shell` | Every authenticated route | `--c-*` overrides in `globals.css` — Ocean since 2026-11-01 |
| **Homepage** | `.home` | `/` | `--h-*`, Graphite and ice values, in `(marketing)/home.css` |
| **Sign-in** | `.auth-shell` | `/login`, `/register` | `--a-*`/`--c-*`, Graphite and ice values, in `(auth)/auth-motion.css` |

**Light and dark.** The signed-in workspace has a Dark mode / Light mode row in the account menu
(`components/shell/theme.tsx`, saved as `wn-theme`; with nothing saved the device decides). The `dark` class
goes on `<html>` from a boot script in `app/(app)/layout.tsx` and is removed on leaving the workspace, so the
homepage, sign-in and shared notes stay light. `viewport.colorScheme` is `light`; `.dark` sets its own
`color-scheme`. The page `themeColor` is `#f2f8fe` and the install manifest uses ink `#0c4a6e`.

Night values: `.dark` and `.dark .app-shell` (Ocean pages); a Graphite-and-ice block in `globals.css` after the
light graphite blocks (`#0f1318` page, `#171c23` / `#1f262f` / `#2a3340` surfaces, `#e6ebf1` text, `#2f6fe0` blue
with white labels, hover `#2459c4` (darker, so white stays above 4.5:1), `#8ab4ff` for blue text). The sidebar graphite is the same in both themes. Pastel surfaces
(contribution tracks, achievement cards, the Reports desk, repository warnings, Quick log, Resources paper
sheets) stay daylight islands with their own ink. A page file that defines its own greys needs a `.dark` line
for them (`dashboard.css`, `log.css`).

## 2. Workspace palette (`.app-shell`) — Ocean

Since **2026-11-01** every logged-in page uses **Ocean** (it replaced Teal & Ink of
2026-10-11). The page is a soft sky→aqua gradient (`.app-shell` background: two radial
glows over `#f4f9ff → #eaf6ff`); content is white; deep ocean blue is the action colour and
`#0c4a6e` the ink chrome (dark cards, the current Reports sprint, Tracker pills). Bright sky
`#0ea5e9` and aqua `#14b8a6` are **decoration only** (brand mark, sidebar indicator, glows) —
they fail text contrast. Status, tracker and priority hues are unchanged. Purple stays banned.
The Teal & Ink values were remapped one-for-one, so every token name below is unchanged.

**Graphite and ice (2026-12-10)** is the owner's newer palette, so far on `/work-logs`, `/tracker`, `/tickets`, `/reports`, `/profile`, `/achievements`, `/admin` and all of `/notes`, `/contributions`, `/repositories`, `/study` and `/whiteboard`; `/resources` takes only its sidebar and bars. The sidebar
carries `data-look="graphite"` (`isGraphite(pathname)` in `app-nav.tsx`), and
`.app-shell:has([data-look="graphite"])` re-values the same token names for the page, sidebar, phone
header and tab bar. Add a path to `isGraphite` to move a page over. One blue, cool greys, no other hue:

| Token | Graphite and ice |
|---|---|
| `--c-bg` / `--c-wl-page` | `#f6f8fa`, flat (no gradient) |
| `--c-surface` / `-2` / `-3` | `#ffffff` / `#e2e9f0` / `#c9d3dd` |
| `--c-text` / `-muted`, `-subtle` | `#20262e` / `#545e6b` |
| `--c-border` / `-strong` | `#c9d3dd` / `#545e6b` |
| `--c-primary`, `--c-ring` / hover, strong, accent text / subtle | `#1b63d6` / `#174fa8` / `#dce9fd` |
| `--c-sidebar` / `-2` / `-3` / muted | `#252b33` / `#39424d` / `#545e6b` / `#c9d3dd` |

Toasts render outside the shell, so `body:has([data-look="graphite"])` repeats their few tokens.

Notes also sets `data-area="notes"` on the sidebar: line icons follow their text colour (`--c-ic-*: currentColor`),
heading level 2 is soft blue and level 3 ice grey, code blocks sit on `#252b33`. It re-sets the tokens `.tk-focus`
re-declares (the Ask and Tracker pieces use them).

**Shared notebook (`.nt-shared`, 2026-12-11).** A page without the sidebar: `.app-shell.nt-shared` with an `.app-topbar` that carries
`data-look="graphite" data-area="notes"` and stays at every width, the reader capped at 75rem.

**Notes pages (`.nt-*`, 2026-12-10).** Shared by `NoteLibrary`, `NoteReader` and `NoteForm`:

| Class | What |
|---|---|
| `.nt-cover` | a surface in the notebook's own colour. `noteCover()` (`lib/note-colors.ts`) sets `--cover`, `--cover-ink`, `--cover-tint`, `--cover-dark`: bright colours keep their shade with dark text, the rest take white text and are darkened only until it reaches 4.5:1. Everything on it inherits the ink |
| `.nt-btn` (`data-tone` `quiet` `white` `dark` `tint` `bar`), `.nt-icon`, `.nt-link`, `.nt-find` | controls: 40px, 44px on phones. On a cover the main action is `white`, the other `dark` or `tint` |
| `.nt-tabs` / `.nt-tab` | section tabs sitting on the book (`SectionTabs`) |
| `.nt-book`, `.nt-sheet`, `.nt-rail` | white book: the page, and a sticky 17rem side panel (14.25rem under 1152px, stacked above the page on phones) |
| `.nt-title` | a title you type, kept at 24px on phones past the 16px field rule |

They sit in `@layer components` so Tailwind utilities such as `md:hidden` still win.

Ocean:

| Token | Value | Use |
|---|---|---|
| `--c-wl-page` | `#f2f8fe` | flat page tint where a gradient can't be used |
| `--c-bg` / `--c-surface` / `--c-card` | `#ffffff` | cards, inputs, menus, panels |
| `--c-surface-2` | `#eef5fb` | hover, toolbars, count chips |
| `--c-surface-3` | `#dcebf7` | pressed / selected |
| `--c-card-tint` / `--c-card-navy` | `#f0f9ff` / `#e0f2fe` | sky emphasis cards (names historical) |
| `--c-text` | `#0f172a` | headings, primary values |
| `--c-text-muted` | `#475569` | descriptions (7.5:1) |
| `--c-text-subtle` | `#556274` | sublabels, hints (6:1) |
| `--c-border` / `--c-tk-rule` | `#cfe0ee` | hairlines, card edges, dividers (decorative) |
| `--c-border-strong` | `#6b7f96` | **functional** control edges — inputs |
| `--c-primary` / `--c-ring` | `#0369a1` | fills, icons, focus (white 5.9:1) |
| `--c-primary-strong` / `--c-accent-text` / `-hover` | `#075985` | links, small labels (7.3:1) |
| `--c-primary-active` | `#0c4a6e` | pressed |
| `--c-primary-subtle` | `#e0f2fe` | selected state, tag chips, current tab |
| `--c-sidebar` (+`-2`,`-3`) | `#0c4a6e` / `#0e5a80` / `#0e7490` | **ink**: primary pills, dark cards (name historical) |
| `--c-sidebar-fg` / `-muted` / `-subtle` | `#fff` / `#cffafe` / `#94a3b8` | text on ink |
| `--c-ocean-sky` / `--c-ocean-aqua` | `#0ea5e9` / `#14b8a6` | decoration only |
| `--c-danger` / `--c-warning` / `--c-info` | `#c43e3e` / `#9a560f` / `#0369a1` | feedback; success stays green `#15803d` |

Primary pills that use `bg-sidebar` (and the Ask button) are drawn with the
`#0369a1 → #0e7490` gradient. MUI (`components/ui/mui-provider.tsx`) uses the same values.
Per-icon colours (`--c-ic-*`) follow the same one-for-one remap.

### Type scale (2026-10-11)

One fluid scale for every page in the family (`.tk-focus` classes, `globals.css`),
checked against ui-ux-pro-max and the responsive-design skill. Sizes run 375px → 1440px:

| Class | Size | Use |
|---|---|---|
| `.page-title`, `.tk-greeting` and every page's own h1 | `--page-title-size`: `clamp(1.875rem, 1.7rem + 0.6vw, 2.25rem)`, 30→36px, 700, `-0.03em`, set once at the end of globals.css (2026-12-11) | every page's h1; item titles (a log, a note being edited) stay a step smaller |
| `.tk-section` | 22→32px, 700 | section headings (a ticket's title) |
| `.tk-card-title` | 19→26px, 700 | card / item titles (Resources) |
| `.tk-row-title` | 16→20px, 600 | Tracker row titles |
| `.tk-hero` / `.tk-hero-line` | 80→208px / 24→36px | Notes' summary display count and its line |
| `.tk-stat` / `.tk-index` | 28→40px / 32→48px | Notes summary counts / Tracker row numbers |
| `.tk-col-title` | 24→32px | Tracker column titles |
| `.tk-eyebrow` / `.tk-label` | 13px / 12px uppercase | group labels, dates / stat labels |
| body | `text-lg` 16px for descriptions; `text-md` 15 / `text-base` 14 for meta | |

**Floors:** nothing renders below **12px** (`--text-2xs` raised from 11 to 12); on phones
every input, select, textarea and editor is **16px** (an unlayered rule in `globals.css`,
so iOS never zooms on focus). Shared buttons and password reveals expand to at least
**44px on phones** while retaining their denser desktop sizes. Small text-like links use
`.tap-area` (about a 44px hit box) without changing visual layout.

### Work Logs, "write it in one go" (2026-12-10; replaced the strip + rail)

`/work-logs` is Graphite and ice with the sidebar only (no desk bar). Its header is the date itself
(`.dw-title`, 24→28px, 700), status and links on the right. Everything else uses the shared type scale:
body 14, meta 12-13, writing 16, section titles 18; controls are 40px (32px chips) and 44px on phones.
The sprint strip comes first, then the day, its to-dos and follow-ups. `.dw-card` (20px radius) is two halves,
1.12fr / 1fr from `lg`, stacked below: `.dw-sheet`, white, with the ruled textarea `.dw-box` (16px text
on 32px lines; the lines are a `local` background so they scroll with the text) and
`.dw-chip` shortcuts (soft blue; T- / M- are graphite, Attach and Add link outlined; Add link opens the one-field `.dw-ask` row). A saved day has `data-locked` on `.dw-card`: the buttons give way to one soft Edit button; and `.dw-out`, graphite, the day as it will be saved: `.dw-ai` (AI summary box), then `.dw-tiles`: `.dw-tile` cards on `--c-sidebar-2`, tickets full width (`data-wide`), meetings, other work (bullets), attachments and notes in pairs, the odd one out or an opened note across the row; `.dw-key`, the native
`.dw-status` select drawn as a chip (Done / Released blue, Blocked white, the rest soft blue),
`.dw-removed`, `.dw-save`. `.dw-notice` is the stale-version bar. On top of the page, `.dw-strip`: `.dw-search`, `.dw-arrow`, and
`.dw-day[data-state]` tiles, ten across from 78rem and five below that. Logged = filled, missing or today =
dashed, future = plain and inert, open = blue. On phones a tile shows only number and weekday; its
label stays for screen readers. `.dw-tracker` holds the day's to-dos and follow-ups in columns, without cards. That day's Tracker minutes are in Your log (`.dw-note`: title, tags, two lines, *Show all* only when longer than two lines). Since 2026-12-17 the Your log card is: count chips (`.dw-counts`, `--c-sidebar-3` pills) beside the heading; the AI summary (`.dw-ai`) as a bold gist (`.dw-gist`) and groups (`.dw-ai-group[data-tone=done|due|follow]`, small heading with an icon, dot markers in `--c-mark-done` / `--c-mark-due` (= `--c-act-star`) / `--c-mark-follow` (= `--c-act-edit`), all ≥4.8:1 on the card); then one wide `.dw-meets` tile where meetings and minutes are rows (`.dw-meet`: name column 11rem from 30rem up, stacked below). `.dw-out` takes the dark-surface `--c-act-*` values.

### One day's log: reading and editing (2026-12-11)

Both pages use `.lg*` in `app/(app)/work-logs/[workLogId]/log.css`; the sidebar sets `data-area="log"`. Same panels
and rules as the Tracker. The dark panel (`.lg-ai`, `--c-sidebar`) re-points the text tokens to white: it is the AI
summary when reading and "Your day" when editing, where its button is white. One blue (step ticks, ticket status,
links), orange only for a to-do that is late, no status colours in the history. Ticket cards when editing are `.lg-work`
on `#eef2f6` with `.lg-seg` (pressed = charcoal). Replaced `.wld*`, `.wl-steps`, `.wl-tk`, `.wl-card` and `.wl-hero`.

### Dashboard page (2026-12-11, no cards)

The owner rejected panels and white cards here. `.tkd.db` fills the window (`main:has(.db)` drops its padding) with three
flat regions: `.db-band`, graphite and continuous with the sidebar (greeting, today's log, figures under one hairline);
`.db-main` on the ice page; `.db-rail` in a deeper ice (`--db-rail`), beside it from 1024px and below it before. Lists are
rows under hairlines (`.db-needs`, `.db-list`), never boxed. "Work in hand" has one column per stage (`.db-stages`) with a
6px bar on top: blue in progress or replied, ink blocked or your turn, greys for the rest, always with a named count.

### Tracker: calm dashboard (2026-12-11)

The overview panels described here moved to the Dashboard page the same day, and the Completed chart is gone.

The owner asked for a dashboard, then turned down a colourful one ("too much colors"). So: Graphite and ice, white
panels, **one blue** (links, the active tab's count), **orange only for late**
(`--tkd-late #a8431a` text), charcoal `--tk-ink #20262e` for main buttons and today.
Everything is `.tkd*` in `app/(app)/tracker/tracker.css`; the wrapper is `.tk-focus.tkd` and the sidebar sets
`data-area="tracker"`.

- **Header:** date · sprint day, `.tk-greeting` (32→38px, 600), `SearchPill` with ⌘K on the page (this look has no desk
  bar). Tabs `.tkd-tabs` are plain text with a 3px ink underline; `.tkd-count` is blue on the active tab, else grey.
- **Panels:** `.tkd-panel` white, `#dce4ec` edge, 1.5rem radius, rules `#e7edf3` inside, `.tkd-head` (Gabarito 20px title
  and one `.tkd-link`). `.tkd-cols` (Today, Coming up) is 1.2fr / 1fr from 1280px.
- **Rows** `.tkd-row`: 24px square tick (44px target), title 19px, status line, one action. `data-small` (Coming up and
  finished) is 16px with the day on the right. Star and delete float in on hover or focus from md. `data-new` is blue-tinted.
- **Follow-ups** `.tkd-lanes`: three columns from 1280px, each a title and a 44px count over soft-grey `.tkd-thread`
  cards. **Personal** `.tkd-mine`: compact rows in one panel, 19px title, details 15px grey
  (`data-cols` = two columns from md). **Minutes** `.tkd-note`: 60px rows led by the meeting day (22px number + weekday).
- Popups keep `Modal` and the composer card (`.tk-field`, `.tk-inline-panels`). The opened Personal to-do uses the Note
  dialog's one-column reading layout: a wrapping toolbar, a collapsed Details panel, and a centered `max-w-3xl` body.

Removed with it: `.tk-plain`, the pills, lanes, groups, rail, People card and sticky-note styles.

The `.tk-*` type classes are scoped under `.tk-focus` so they beat `.app-shell main hN`.
Sizes: see Type scale.

### Page layouts — Ocean (2026-11-01)

- **Tickets:** a board — one `.tk-lane.ticket-lane` per status (`.ticket-lanes`, scrolls
  sideways, snaps on phones); tickets are `.tk-item` buttons; the open ticket's full detail
  panel sits below. The status tabs still filter; default is **All**.
- **Notes:** a library list (icon in the cover colour, title, description, sections, pages,
  edited, star) beside a sticky preview of the picked notebook (≥ lg); below lg a row opens
  the notebook.
- **Resources:** title + Add, then a big centred search on a sky→aqua band (`.ocean-tint`);
  Type / Tags filters are light lists (no dark panel).
- **Favourites:** white panels of ruled rows, like the Tracker (2026-12-11). Styles in
  `app/(app)/favourites/favourites.css`; colour only on a notebook's cover, orange only for late.
- **Reports:** sprints as small pages on a desk in the open report's colour, the report as the full page over its
  edge, its actions beside it; no floating toolbar.

### Page header — `PageHead` (2026-10-11)

Every list page — Tickets, Tracker, Notes, Resources, Favourites, Profile, Achievements,
Reports — is wrapped in `.tk-focus` and starts with **`PageHead`**
(`components/shell/page-head.tsx`): optional `meta` as a small plain line **above** the `.page-title` h1 (Ocean v2, 2026-11-02; was inline beside it)
and a `description` under it, optional stat counts, actions on the right (full width on
phones; the title keeps clear of the floating avatar). The same file exports the shared
controls: **`SearchPill`** (48px, optional ⌘K) and the pill class strings
**`primaryPill`** (ink, 48px) and **`outlinePill`** (white, `--c-tk-rule` edge, 44px).
The slate `PageBand`, `bandButton`, `.wl-band` and `.wl-fit` are gone (2026-10-11), and
the last leftovers (`page-band.tsx`, `band-sx.ts`, the fields' `tone="band"`) were removed 2026-11-02. Work Logs keeps its
own header (the date, `.dw-title`); document pages (note
reader/editor, work-log editor/detail) keep theirs. **No shadows, no tinted boxes** in
the page; floating layers (menus, dialogs, toasts) keep `--sh-md` / `--sh-lg`.

### Page layouts (2026-10-08 redesign)

Every workspace page has its **own layout pattern** (owner's request: "don't use the same
components"); keep them distinct when adding to a page:

| Page | Pattern |
|---|---|
| Tracker | date and greeting + search → text tabs → add bar → **dashboard**: Today / Coming up beside the side panels; the other tabs are columns, sheets or one list |
| Work Logs | typed sheet + graphite "Your log" → sprint day tiles → the day's Tracker lists (2026-12-10) |
| Work-log editor | `.lg.lg-edit` (2026-12-11, graphite): same header as the detail page + title line and day type → `.lg-steps` sheet of numbered steps beside `.lg-finish` "Your day" (dark, sticky from 1024px), files and to-dos |
| Work-log detail | `.lg` (2026-12-11, graphite): back link and ‹ › → date, title, counts, actions → `.lg-sheet` (tickets with `.lg-history`, meetings, work done) beside the dark `.lg-ai` summary, to-dos and files |
| Tickets | `.tkb` scope (2026-12-10, graphite): `.dw-title`, `.dw-search`, `.dw-btn` → `.tkb-split`: `.tkb-cols` of `.tkb-col` (no tickets = `data-slim` strip; `data-over` = drop target) holding `.tkb-card` links (`.tkb-quiet` blue label), then the dark `.tkb-done` strip; beside them `.tkb-panel` (`.tkb-line` history, `.tkb-pill` statuses), sticky from 1280px, a right-hand layer below it and full screen on phones (`data-open`) |
| Favourites | `.fv` scope (2026-12-11, graphite): title → text tabs (`?show=`) → `.fv-cols` of white `.fv-panel`s (Important beside Notes + Resources) with ruled `.fv-item` rows and an unstar button; nothing starred = one `.fv-none` panel |
| Notes | layout "F": title + search + New note → **summary column** (notebook count, cover-colour bars, sections/pages/starred) + **bookshelf** of accent-coloured covers |
| Note reader | **three-column docs** (contents · page · on this page at xl) |
| Resources | Paper folders (2026-12-10), scope `.rf` (green actions, white page, Graphite sidebar; `data-area="resources"`): `.rf-head` → `.rf-folders` of `.rf-folder` (`.rf-tab`, papers, `.rf-front`). Open folder: `.rf-tabs` joined to `.rf-body`, holding `.rf-day` + `.rf-rows` or `.rf-sheets` of `.rf-sheet`. Nine colours as `[data-folder]` (green, yellow, pink, orange, purple, lime, coral, aqua; stone for Starred and search), each setting `--fo` / `--fo-back` / `--fo-light` / `--fo-ink`; `folderTones()` picks them. No blue or dark cards: the owner asked for that |
| Profile | `.pb` (2026-12-11, Graphite and ice): `.pb-desk`, one graphite band (`.pb-me`, `.pb-sprint` with `.pb-days`; side by side from 80rem) → `.pb-cons`, five ice tiles, each one button that opens its popup (`.pb-pop`; `data-broken` = peach; one column, two from md, five from 80rem) → `.pb-lists`: `.pb-pick` (chosen = blue) beside one white `.pb-sheet` of `.pb-row`s. `.pb-save` is the charcoal save bar |
| Achievements | `.ay` (2026-12-10, Graphite and ice): per year a large pale number, `.ay-months` behind `.ay-bars` (`--ay-before`, `--ay-width` in %; `data-flip` puts the title on the left), then `.ay-open` with `.ay-photo` or `.ay-doc`. Colours are the report tones in order of date |
| Contributions | `.ct` (2026-12-10, Graphite and ice): `.ct-head` → `.ct-steps` (six equal columns) → a section per status of `.ct-track` bars. `data-status` sets `--tr` / `--tr-line` / `--tr-light` / `--tr-ink` (you and replied orange, wait ice blue, merged green, closed grey) and `--ct-reach` the filled width. An issue without a fix (`data-issue`, 2026-12-23) is a plain `--tr-light` bar: no fill, no step dots. Under 46rem of **container** the headings go and the text stacks in the bar. `.ct-panel` opens over the right side, sticky, in the fix's colour, read-only, with the newest reply in `.ct-reply`. `.ct-sources`: quiet lines at the end. Main buttons here and in its popups are the sidebar's charcoal (`--c-sidebar`), not blue. The popup's steps are `.ct-choice` pills (`aria-pressed`). Details (2026-12-22, "the panel grown to a page"): `.cd` with the same `data-status` colours: `.cd-cover` (title, `.cd-actions` pills, `.cd-facts` boxes in `--tr-light`; "Still to check" is the graphite one) → `.cd-main`: ice `.cd-panel`s holding white `.cd-paper`, beside a sticky `.cd-steps` in `--tr-light` that reuses `.ct-ticks` and `.ct-reply`. No hairline cards. Cover and steps stay light in the dark, the panels turn dark |
| Repositories | `.gh` (2026-12-11, Graphite and ice; `(app)/repositories/repositories.css`): `.gh-head` → `.gh-two`: an ice `.gh-list` (`.gh-bar` filter and sort, white `.gh-row`s, chosen = blue) beside a graphite `.gh-open` panel from 64rem; narrower, the panel opens under the tapped row (`data-inline`). `.gh-trouble` is the orange line for a connection that stopped |
| Reports | `.dk` (2026-12-10, Graphite and ice): `.dk-desk` (the open report's `--rp-soft`) with `.dk-shelf` of `.dk-mini` pages, drawn from `reportOutline()`; the chosen one is lifted with a ring. `data-tone` 0–6 (counted from the oldest) gives each report its colour: `--rp` header, `--rp-soft` section bands, `--rp-ink` text, `--rp-line` ring and bullets. `.dk-work` overlaps the desk: `.dk-paper` and a sticky `.dk-side` with the actions from lg |
| Admin | `PageHead` → **four compact system totals** (two columns on phones) → responsive account master/detail: short scrollable directory + selected-account statistics and full-width mobile actions; stacked below `lg`; password/destructive forms use native dialogs |

Breakpoints are `xs 360 · md 768 · lg 1024 · xl 1440` — there is **no `sm` or `2xl`**.

### Feedback, status, priority, tracker tones

- **Feedback:** `danger #dc2626`, `success #15803d`, `warning #b45309`, `info #1d4ed8`,
  each with `-fg` and `-subtle`.
- **Ticket status** (`--c-status-{open,progress,blocked,waiting,testing,completed,closed}`
  + `-bg` / `-fg`). The UI shows five workflow stages mapped onto these.
- **Priority** (`--c-priority-{low,medium,high,urgent}` + `-bg`) — shown as dot + label,
  never a pill.
- **Tracker tones** `--c-tk-*` — homepage hues, deepened: `overdue #c43e3e` red, `today
  #4562c9` blue, `upcoming #9a560f` orange, `undated #62677d` muted ink (Someday), `done
  #4562c9`, `waiting #9a560f` orange (follow-up, no reply), `replied #b8395f` pink
  (follow-up, your turn), `on #ffffff`. Ticket statuses are **all the same style** —
  light tint + soft ring + dark label, never solid — told apart by hue: In progress blue,
  Sent to QA orange, Ready for production pink, Released muted ink, Done green (blocked
  red); the timeline's "Open for / Done in" pill matches; priorities low ink · medium blue · high orange · urgent pink.
  **Where a tone may appear:** the small dot in a list's uppercase section heading,
  solid date chips (overdue/today), the dot on the Follow-ups tab, and tinted chips /
  initials avatars (10% fill, text = tone + 20% ink so all tones clear 4.5:1 at 12px).
  List cards stay neutral (white + `--c-border`, `surface-2` heading strip) — no tone
  washes over large areas. The active Tracker tab and an active tag chip are solid ink
  (`bg-sidebar text-sidebar-fg`). The page uses the full shell width like other pages; Notes
  and Follow-ups put a titled form card (sticky from `lg`) beside the list.
- **Note accents** (`lib/note-colors.ts`): brand icons keep their real brand hex — the
  one deliberate exception to "tokens only". Generic icons get a stable colour picked
  from the note id.

## 3. Sign-in and registration (`.auth-shell`)

Since 2026-12-10: the workspace's Graphite and ice token values in `(auth)/auth-motion.css`, with the
homepage's fonts (DM Serif Display headings, Plus Jakarta Sans text) and charcoal submit buttons.
`AuthShell` puts the form on the left and, from 1024px, one `.auth-block` beside it: pink for sign-in
with `auth-login.webp`, blue for registration with `auth-register.webp` and the "What you get" chips.
Smaller screens show the form only. Registration is one form in two steps (both stay mounted) under a
`1 About you, 2 Password` stepper.

## 4. Homepage (`.home`)

Graphite and ice colours since 2026-12-10 (`--h-*` in `(marketing)/home.css`), charcoal pills, and
**DM Serif Display** 400 for every heading with an italic muted `<em>` ending; Plus Jakarta Sans for text.
The owner found Gabarito too bold here: keep the serif. Tones (`.tone-*` in `app/brand-art.css`) sit near
the report colours: `#a78bf0`, `#6fa0f2`, `#f490b4`, `#ff9f6b`. They are for shapes, never body text.

- **First screen** (`hero.css`, `.kp-*`, 2026-12-11): the headline in two lines with a charcoal "all"
  chip and a peach ring drawn round "place.", outline doodles on both sides (`doodles.tsx`, `.dd-*`), and
  four cards (Work logs pink, Notes lilac, Resources peach, Reports blue) with the owner's 3D characters
  (`public/home/hero-1…4.webp`). **Icons form the cards:** twelve icon tiles appear all over the screen
  (`kp-fly`), gather in threes and become the cards (`kp-form`), then the characters rise (`kp-up`). After
  that one icon at a time drops into a card (`kp-drop`) and the doodles drift. Starts are `at` in
  `home-page.tsx` (% of the screen), turned into offsets with `--cx`/`--cy` per layout. The owner wants
  both the card-forming motion and the doodles kept.
- **Sections below:** Workspace (`feature-showcase.tsx`, a tab list whose preview advances every 4s),
  AI summaries (two spines, `recap-avatar.webp`, the pitch), then three steps, the closing call and footer.
- **Screens:** from 900×560 the page snaps one viewport at a time; smaller screens scroll freely.
- **Type scale:** `--fs-xs 13 · sm 14 · base 16 · md 18 · lg 24 · xl 32 · 2xl clamp(36–48) · 3xl clamp(44–72)`.
- Under `prefers-reduced-motion` nothing moves and everything is in its final place.

## 5. Typography

Loaded in `app/src/app/layout.tsx` via `next/font` (self-hosted, no runtime Google calls).

| Face | Variable | Used for |
|---|---|---|
| **Inter** | `--font-ui` → `--font-sans` | All authenticated app UI (Ocean, 2026-11-01; was Geist) |
| **Sora** | `--font-display` → `--font-heading` (`font-heading`) | Page titles, `h1`s in `main`, big numerals (`.page-title`, `.wl-*`, `.tk-*`), sidebar brand |
| **JetBrains Mono** | `--font-code` → `--font-mono` | Ticket IDs, timestamps, commands, code (ligatures off; was Geist Mono) |
| **Gabarito** / **Geist** / **Geist Mono** | `--font-gabarito` / `--font-geist` / `--font-geist-mono` | Graphite and ice pages (2026-12-10): headings and numbers / body / ticket keys. Not preloaded; the scope re-points `--font-heading`, `--font-sans`, `--font-mono` |
| DM Serif Display (+ italic) | `--font-dm-serif` | Homepage, login, register headings |
| Plus Jakarta Sans (+ italic) | `--font-jakarta` | Homepage, login, register text |

**Type scale** (Tailwind `text-*`, 14px app base). **Phones (< 768px) step the body sizes up one notch** — 2xs 12, xs 13, sm 14, base 15, md 16 — and every form field (and the note editor) is 16px so iOS never zooms on focus (2026-10-04). The scale lives in its own non-`inline` `@theme` block so utilities read it via `var()` and the phone override in `globals.css` applies app-wide; headings and display sizes don't change.

| Class | Size | Use |
|---|---|---|
| `text-2xs` | 11 | uppercase micro-labels (+0.06em tracking) |
| `text-xs` | 12 | meta, timestamps |
| `text-sm` | 13 | table cells, badges |
| `text-base` | **14** | app default body |
| `text-md` | 15 | long-form prose (work-log notes, descriptions) |
| `text-lg` | 16 | card titles |
| `text-xl` | 18 | h3 |
| `text-2xl` | 20 | h2 |
| `text-3xl` | 24 | h1 / page title |
| `text-4xl` | 30 | large numerals |
| `text-5xl` | 36 | auth only |
| `text-6xl`–`text-9xl` | 44–72 | marketing only |

**Headings (2026-09-29 pass).** Hierarchy comes from weight and colour, not raw scale
(taste skill; Linear headline ≈ 28px/600):

| Role | Class | Weight | Tracking |
|---|---|---|---|
| Page title (h1) | `--page-title-size` (30 → 36px) | 700 | `-0.03em` |
| Work-log day h1 (read and edit) | 28→38px, `.lg h1` | 600 | `-0.03em` |
| Section h2 | `text-lg`–`text-xl` | 600 | `-0.02em` (global) |
| h3 | `text-base`–`text-lg` | 600 | `-0.01em` (global) |

No weight 750 anywhere in the app. Page description: `text-base`, muted, `max-w-[65ch]`.

**Heading semantics (2026-10-02 audit).** Every page has exactly one visible `h1`
(`PageHead`, or the page's own header) and never skips a level. Page header → body
gap is **24px** everywhere (pages laid out with `gap-6` pass
`mb-0`). A string page description renders as `<p>`. Note page content is rendered
with its heading tags shifted down so it nests: reader `h4–h6` (topic is `h3`),
editor `h3–h5`; sizes follow `data-level`, not the tag.

**Note reader scale (2026-10-02).** `.note-prose` is sized only from tokens, so a page's
own headings always sit below the reader's titles. Weight 600 throughout.

| Role | Size | Source |
|---|---|---|
| Page title inside a notebook (h2; the notebook's title is the h1) | 24 (`text-3xl`) | `NoteReader`, `PageEditor` |
| In-page h1 | 18 (`--text-xl`), 700, on a solid band with a 4px left rule (2026-11-25): `--c-sidebar-fg` text on `--c-sidebar`, `--c-primary` rule | `.note-prose [data-level="1"]` |
| In-page h2 | 16 (`--text-lg`), 700, on a tinted band with a 3px left rule — one colour for every block: `--c-status-progress-fg` text, `-bg` band, `--c-status-progress` rule (per-block colours dropped 2026-10-04) | `.note-prose [data-level="2"]` |
| In-page h3 / h4 | 15 (`--text-md`), bold; level 3 is 700 on a green band with a 2px left rule (2026-11-25; was an underline): `--c-status-completed-fg` text, `-bg` band, `--c-status-completed` rule. Topics in the reader are separated by a 2px `--c-border-strong` rule; `.note-prose hr` matches | `.note-prose` |
| Body | 15 (`--text-md`), line-height 1.75; list items 1.55 with a 0.08em gap (2026-11-25) | `.note-prose` |
| Tables | 14 (`--text-base`) | `.note-prose` |
| Code block | 13 (`--text-sm`), `--font-mono`, line-height 1.7 | `.note-prose pre` |
| Inline code | 0.875em, `--font-mono`, no ligatures (0.9em/600 inside headings) | `.note-prose code` |
| Badge (pasted pill, 2026-12-21) | 0.8em `--font-mono` 600, `--radius-sm`, tint = `--tone` 16% over `--c-surface`, ink = `--tone` 45% into `--c-text` (≥5:1 light and dark). Tones: neutral `--c-text-muted`, info `--c-status-progress`, success `--c-status-completed`, warning `--c-status-testing`, danger `--c-status-blocked`, accent `--c-primary`. A lead badge is 4.75rem wide and its paragraph hangs the next lines under the text | `.note-prose [data-badge]`, `[data-lead]` |
| Card (pasted card / flow, 2026-12-21) | 1px border (`--tone` 22% into `--c-border`), `--radius-lg`, `--c-surface` (a toned one: `--tone` 9% over it), line-height 1.6; `data-align="center"` centres; `data-layout="row"` is a wrapping flex row (boxes `flex: 1 1 6rem`); a row of panels (a pasted comparison) aligns them at the top, same height, `flex-basis: 12rem`; `data-layout="flow"` is a centred column (step boxes `min(100%, 22rem)`, lines after a step's title and the arrows in `--c-text-muted`); `data-plain` drops the frame | `.note-prose [data-card]` |
Headings `text-wrap: balance`, body `text-wrap: pretty`, numbers `tabular-nums` (all set
globally in the base layer). Use the `…` character, never `...`. Ticket keys always go
through the `TicketId` wrapper (`font-mono text-sm font-medium`).

### Icon colours (2026-10-01, re-toned 2026-10-03)

Every Lucide icon in `.app-shell` has its **own colour by meaning**. One CSS map at the
end of `globals.css` keyed on Lucide's `lucide-<name>` class — no component changes; a
new icon needs a line in the map (else it inherits the text colour). The token names
are historical; the values are the deepened homepage hues (no purple, no teal):

| Token | Hex | Meaning (icons) |
|---|---|---|
| `--c-ic-blue` | `#0369a1` | dates, time, messages (calendar-*, clock, mail, send, message-*) |
| `--c-ic-violet` | `#0369a1` | tickets, boards (ticket, folder-kanban, square-terminal…) |
| `--c-ic-amber` | `#9a560f` | notes, ideas, favourites (file-text, sticky-note, lightbulb, star) |
| `--c-ic-green` | `#0369a1` | done, add (check, list-checks, plus, upload) |
| `--c-ic-red` | `#c43e3e` | delete, alerts, sign out |
| `--c-ic-orange` | `#b8661a` | edit, tools (pencil, highlighter, wrench, briefcase) |
| `--c-ic-cyan` | `#0369a1` | people, places (user*, users, building, plane, globe) |
| `--c-ic-indigo` | `#075985` | links, library, code (link-*, library-big, app-window…) |
| `--c-ic-pink` | `#b8395f` | tags |
| `--c-ic-teal` | `#0369a1` | search, view, copy, lock |
| `--c-ic-slate` | `#475569` | structural glyphs (chevrons, ×, grip, arrows, editor toolbar) |

All ≥ 4.2:1 on white and `surface-2`. **Exceptions** (icon keeps `currentColor`):
anything inside a solid fill — `.bg-sidebar`, `.bg-primary`, `.bg-danger`,
solid tracker/status chips — and `[role="checkbox"]` ticks (hidden with
`text-transparent` until checked). Inline-styled icons (tag icons, brand logos) keep
their own colour.

### Action icons (2026-12-17)

The owner asked for colour on edit, favourite, delete and copy everywhere (it reverses the
one-colour rule for those four only). A block at the end of `globals.css` colours
`lucide-pencil` / `-pencil-line`, `lucide-star`, `lucide-trash-2` and `lucide-copy` inside a link
or button (a star anywhere), by token:

| Token | Light | Dark | Icon |
|---|---|---|---|
| `--c-act-edit` | `#1b63d6` | `#8ab4ff` | pencil |
| `--c-act-star` | `#b45f06` | `#fbbf4a` | star (outline, filled when favourite) |
| `--c-act-delete` | `#cf2f2f` | `#ff9088` | bin |
| `--c-act-copy` | `#0b7a75` | `#5fd3cb` | copy |

Dark surfaces (`.bg-sidebar`, `[data-tone="dark"|"bar"]`, `.gh-open`, `.pb-me`, code blocks) take the
dark values in light mode too; daylight islands (`.ct-track`, `.ct-panel`, `.ay-open`, `.dk-desk`,
`.rf-sheet`, `.rf-rows`, the Quick log dialog…) keep the light ones at night. On a solid blue or red
fill, in the sidebar and the tab bar the four tokens are `currentColor`. A surface changes them by
setting the tokens, never with another icon rule. A notebook cover's icon buttons sit on a chip of
the page surface, since the cover can be any colour. Checked ≥ 3:1 on every surface in both themes.

### Palette-only pages (2026-10-01)

Every workspace page has **one ink anchor** (the dark `--c-sidebar` chrome) and no
off-palette hues except semantic red/green, orange stars, and real brand logos:

| Page | Ink anchor | Notes |
|---|---|---|
| Nav | — | active link: 600 weight + 3px blue rule, no tinted column |
| Work Logs | "today" panel | unchanged |
| Tickets | list header band + open ticket header band | first ticket opens by default; selected row uses a teal tint + teal leading rule |
| Tracker | today's tile, main buttons, active tab underline | |
| Notes | stats band (notes · favourites · sections) with the white "New note" CTA | Favourites / All notes groups |
| Resources | one colour per folder (`[data-folder]`), green for actions; see the page layouts table |
| Favourites | summary band of three count tiles (jump links) | |
| Profile | graphite, ice and blue; peach only for a connection that needs you | |

- **Ticket workflow** (`.app-shell` `--c-status-*`): every stage is a light tint + soft
  ring + dark label, told apart by hue — In progress blue, Sent to QA orange, Ready for
  production pink, Released muted ink, Done green (see §2).
- **Fallback accent colours** (`lib/note-colors.ts`, notes and tags without a brand):
  deepened homepage hues (blue / pink / orange / ink), all ≥ 5:1 on white.

### Hierarchy ladder (workspace pages, 2026-10-01)

What the eye should hit, in order — one step per level, never two the same size:

| Level | Role | Style |
|---|---|---|
| 1 | Page title | the page's h1, 30 → 36px, 700 |
| 2 | **What needs you** | the header's description as a status line (e.g. Tracker: "Needs you: 1 overdue · …", links in 600 weight, overdue in `text-danger`) |
| 3 | Section | h2 `text-xl` (18) 600 |
| 4 | Focus list / card title | `text-base` 600, normal case; *focus* lists get a 4px toned left edge |
| 5 | Secondary group | 12px uppercase micro-label on a `surface-2` strip |
| 6 | Meta | `text-xs` muted/subtle |

- **One solid CTA per surface** (ink `primary`). It is **never shown disabled** for
  "empty input" — a greyed CTA reads as broken; an empty submit focuses the field and
  says what's missing. Disable only while saving.
- **Forms are recessed when content is the point** (Tracker composers: `surface-2`,
  no shadow) so the user's items, in white cards, lead.
- **Row controls are full strength** (reversed 2026-10-01 — dimmed controls read as
  disabled and the page felt washed out).
- **Reorder by handle:** ordered-list rows carry a ⋮⋮ drag handle (↑/↓ keys on it too), no position numbers.
- **No icon tile on every card** when a nav rail already shows the icons.
- Separate inline facts with spacing (`gap-x-4`) or chips, not "·" glyphs — glyphs
  dangle where the line wraps.
- Spacing groups: 32px between sections, 16–20px between cards in a section.

## 6. Layout, spacing, radius, elevation

- **Breakpoints — exactly four:** `xs` 360 · `md` 768 · `lg` 1024 · `xl` 1440.
  **`sm:` and `2xl:` do not exist** (reset on purpose).
- **Shell (Ocean, 2026-11-01):** `components/shell/app-nav.tsx` + the `Ocean` block at the
  end of `globals.css`.
  - **≥ 1024 (`lg`)**: a sticky, full-height **left sidebar** (`.app-side`, 15.5rem, frosted
    sky→aqua tint since 2026-11-14): brand (`.app-brand` + gradient `.app-mark`), the **Quick log** button
    (`.app-quicklog`), groups **Workspace** (sections from `navFor`) and **You** (Reports,
    Achievements, Claude (`/profile?section=claude`), Profile & settings, Admin for admins) as `.app-side-link`s — the current
    one is white with a sky→aqua bar on its left — and the account card at the bottom
    (menu opens upwards: Install, Log out). **Open / close (2026-12-17):** `SidebarToggle`
    (`.app-side-toggle`, panel icon) beside the brand sets `data-side="closed"` on `<html>`: a
    4.25rem strip of centred icons, words visually hidden (`.app-side-text`, labels), a `title` on
    each link, a hairline between groups, the list scrolling on its own so the account menu isn't
    cut. Kept in `localStorage` (`wn-sidebar`) and set before paint by `boot-script.ts`.
  - **< 1024**: a sticky 3.5rem **top header** (`.app-topbar`: brand, Quick log icon,
    account avatar menu with every account page and Favourites) and a fixed **bottom tab
    bar** (`.app-tabbar`, `--tabbar-h` 4.25rem + safe area) with at most five sections
    (Favourites moves to the account menu). `main` gets bottom padding to clear it; the
    Ask button (`.ask-fab`) and toasts (`--toast-bottom`) sit above it.
  - On `/work-logs`, `/tickets` and `/notes` (Graphite and ice, 2026-12-10) the sidebar and phone bars are graphite, `AppDeskBar`
    renders nothing and **Ask** is a sidebar button (`.app-side-ask`).
  - Visibility is set in CSS (`@media` rules at the end of the block), not with `hidden`
    utilities, because the unlayered rules would beat them.
  - `--dock-clearance` is the header height: 3.5rem below `lg`, **0** beside the sidebar.
    Sticky things (Note reader rails, the ticket list) offset by it.
  - Content capped at 1360px (`max-w-[85rem]`). Skip-to-content link. No horizontal body
    scroll — wide content scrolls inside itself.
- **Page rhythm:** page title block → 32px (`mb-8`) → content. Sections inside a page
  are separated by 20–24px (`gap-5`/`gap-6`).
- **Spacing:** Tailwind 4px scale. Page padding `px-4 md:px-6 lg:px-10` (Ocean, 2026-11-01) (16px on phones since 2026-10-04; the nav and any edge-to-edge sticky bar use the same values as negative margins).
- **Touch targets:** controls are at least 44px on phones, popups and editor toolbars included (checked at 320px, 2026-12-11). Text-like controls that can't grow visually ("1 overdue", "All work logs") use `.tap-area`, an invisible 8px box above/below that enlarges the hit area without moving layout; resource icon buttons are 44px, 36px from md.
- **Radius (Ocean, 2026-11-01):** `xs 3` dots · `sm 4` badges · `md 8` inputs/menu items ·
  `lg 12` panels · `xl 16` dialogs, Tracker items · `2xl 20` max (Tracker lanes). Buttons
  and chips are `rounded-full`.
- **Elevation (Ocean, 2026-11-01 — reverses 2026-10-09's "no shadows"):** in-page cards
  get a hairline plus a wide, faint blue shadow — `--sh-card` `0 1px 2px rgba(15,23,42,.04),
  0 12px 30px -18px rgba(2,132,199,.32)`, `--sh-card-hover` stronger, `--sh-button` for
  primary pills. `--sh-md` / `--sh-lg` stay for layers that float (menus, toasts, dialogs).
- **Shell additions (Ocean):** `.app-deskbar` (≥ 1024 top bar: breadcrumb + Ask, raises
  `--dock-clearance` to 3.75rem; sticky at z-index 30 — above page headers that lift to z-20); phone `.app-tabbar` = Tracker · Logs · `.app-tab-plus`
  (Quick log) · Notes · Ask; Ask opens via `openAsk()` (`ASK_OPEN_EVENT`), no floating
  bubble; Ask is a full-height right drawer from md; Quick log is `Modal size="lg"` (Paste) / `"xl"`
  (Review) with `sheetOnPhone` (2026-11-20; was `size="full"`), dressed as a pad by `className="ql"` (2026-12-11: graphite header + `.ql-tabs` index tabs, one `--ql-sheet` ice page, `.ql-ask` question, boxless `.ql-page` field; its colours are set on `dialog.ql`, so it looks the same from any page); 404 = "Lost at sea." with numbered ways out.
- **Page recipes (Ocean):** `.tk-lane[data-tone]` lanes (Follow-ups / Notes views); Follow-ups mirror Notes (composer card left, list right; follow-up rows use `Row wide` so buttons drop below the text in a narrow column); Admin directory as table + sticky drawer.
- **Tracker lanes (Ocean):** each Tracker column is a `.tk-lane` (frosted white, 20px
  radius; `.tk-lane-needs` warm when something is overdue) with a dot + Sora title + count
  pill, and each row is a `.tk-item` tile (white, 16px radius, lifts on hover).

## 7. Motion

**Authenticated app motion (2026-11-12, was GSAP from 2026-10-11).** `PageMotion` keys the
page on its pathname; CSS `.app-page-motion` drops each page root's child regions (and any
`[data-reveal]`) in over 200ms, 30ms apart, all settled by ~0.32s. One effect for every
route (the GSAP per-route families are gone). It is CSS because pages stream in behind
`(app)/loading.tsx`: GSAP wrote inline styles onto server HTML before hydration and React
reported hydration mismatches. It animates `translate` with fill `backwards`, so it never
overrides a card's own hover `transform`. Header `t-reveal` / `motion-page-enter` use
`--duration-fast`; the Tracker list swap uses `--duration-quick`. Work Logs has no
entrance of its own (2026-12-10). Nothing animates in response to scrolling. No JS and
`prefers-reduced-motion` show everything immediately.

**Local environment marker.** When Git-ignored `app/.env.local` sets
`WORKNEST_LOCAL=1`, every React route gets a full-viewport tint and border plus a large
top-centre `LOCAL DEVELOPMENT` ribbon. The tint/accent values come from ignored
`WORKNEST_LOCAL_TINT` / `WORKNEST_LOCAL_ACCENT`, not tracked CSS. The layer is
non-interactive and absent in production.

Tokens in `:root`: `--duration-{stagger 40, micro 80, quick 150, fast 250, medium 350,
slow 400, very-slow 500}ms`, `--ease-smooth-out`, `--ease-bounce`, distance/scale/blur
tokens. Utilities: `.motion-page-enter`, `.motion-stagger`, `.motion-lift`,
`.motion-disclosure-content`, `.scroll-reveal`, `.t-dropdown`, `.t-sheet`.

- Motion dial for the app: **4/10** (standard, not cinematic). State transitions
  150–250ms. Buttons press with `active:scale-[0.98]`.
- Animate `transform`/`translate` and `opacity` only; the page entrance follows the same rule. List CSS properties explicitly
  (`transition-[transform,opacity]`), never `transition-all`. Moving indicators
  (such as a sliding tab highlight) position with `translate3d`, not `left/top`.
- Navigation never animates in; only the route content well is keyed.
- `prefers-reduced-motion` disables all of it.
- Homepage: CSS keyframes, plus `ScreenMotion` (`components/home/screen-motion.tsx`), which replays each
  section's `[data-anim]` entrance on arrival. Loops pause on sections off screen. See §4.

## 8. Components

All under `app/src/components/`. Use these before writing new markup.

### Primitives — `ui/`
| Component | Notes |
|---|---|
| `Button`, `buttonVariants` | cva. Variants: `primary` (ink), `subtle`, `secondary`, `outline`, `ghost`, `danger`. Visual sizes from `md`: `xs 28` / `sm 32` / `md 36` (default) / `lg 40`; all expand to a 44px minimum touch box below `md`. Props `iconOnly`, `block`, `loading`. Rounded-full. |
| `Input`, `Select`, `Textarea` | MUI-backed fields (see §9). Never re-patch borders at call sites. |
| `Field`, `FormError` | Visible label + control + error/hint wired with ids. Never placeholder-only labels. |
| `TicketId` | Mandatory for ticket keys. |
| `TicketStatusBadge` | Status colours + labels + order (all tinted badges). |
| `ProjectInput` | MUI Autocomplete (freeSolo) of the user's project names; loads on open, no module cache. |
| `TagChip`, `tagChipClass`, `tagChipStyle` | Tag as **coloured mono text, no fill**: `--tag` from `lib/tag-colors.ts` mixed 50/50 with `--c-text` (keeps light brand colours readable); counts in muted text; hover/selected = underline. The brand/fallback hexes there are **data, not UI tokens** — the only raw colours allowed. |
| `TagInput`, `normalizeTag` | MUI Autocomplete (multiple + freeSolo) chip field over existing tags. Click or ↓+Enter picks a suggestion; Enter/comma adds typed text; blur keeps typed text. Tags normalised (lowercase, no `#`, spaces → `-`), max 25. No `autoHighlight` — in MUI 9 freeSolo, Enter commits typed text, so a pre-highlight would mislead. |
| `Modal` | Native `<dialog>`: header (eyebrow + title + close), scrolling body, optional footer; `md`/`lg`/`xl` (xl = max-w-5xl, the Tracker entry dialog); `sheetOnPhone` makes it full-screen below md with the footer at the bottom (Quick log); `className` for a popup with its own look. Backdrop close only when the press **and** the click are both on the backdrop. A successful **save closes the popup** (2026-12-17); actions that aren't a save (Check now, Remove, Disconnect) keep it open. |
| `ChecklistEditor`, `ChecklistBody` (`tracker/`) | A personal to-do's list. Editor: Enter makes a checkbox, Shift+Enter a new line, plain text in and out. Body: square 20px ticks in 44px rows (`.todo-tick`), done items muted and struck through. Plain lines render as Markdown (`MarkdownText`, `.md-text`: headings at `--text-lg`/`--text-md`/`--text-base`, code on `--c-surface-2` in `--font-mono`, tables with `--c-border` lines, links `--c-accent-text`). |
| `ConfirmationDialog` | Native `<dialog>`; `destructive` uses the danger button; async `onConfirm`. |
| `EmptyState` | Muted icon, one line, one action. |
| `Toaster`, `toast` | sonner, bottom-right **above the Ask button** (offset 88px, 76px on phones), max 2. Import `toast` from here, never from sonner. **Not for autosave.** |

### Shell — `shell/`
`AppShell`, `AppNav` (responsive full-width top bar + downward-opening account menu), `nav-items.ts`
(`PRIMARY_NAV`, `navFor(ticketsEnabled)`, `isActivePath`), `Menu` (doesn't close on a
submit button, so form actions still fire), `PageHead`. Quick log is
opened from the sidebar's Quick log button (and the phone dock's +) via `useQuickLog().open()`.

### Feature components
`work-log/*` (editor, sections, ticket search/card/history, save status, attachments,
learning, day type, copy button). On work-log detail the right column is To-dos,
Attachments & links, then Activity; the left is the AI summary, Ticket work (each ticket
carries its own history) and Meetings + Work done. Card headers: title-case 18px semibold + count chip
over a hairline.
Other feature components: `tickets/ticket-board`, `tickets/ticket-panel` (`StatusGlyph`: status by shape, for graphite pages), `tracker/tracker-board` (+ `tracker/tabs/*`, `tracker/entry-dialog`, `tracker/rows`, `tracker/kit`)
(all per-kind wording lives in `KIND_META`), `notes/*` (TipTap editors, icon picker,
viewer, TOC), `resources/resource-library`, `profile/profile-form`, `auth/*`,
`ask/ask-widget` (`AskWidget`, mounted once in `AppShell`: fixed bottom-right ink pill `h-12` → panel `md:w-[26rem]`, `md:h-[min(40rem,100dvh-7rem)]`, phones a `85dvh` bottom sheet; `shadow-lg` as a floating layer; question bubbles ink, answers plain text with `primary-subtle` citation chips, sources as bordered rows; proposal cards `surface-2` + `border-strong` with a primary confirm pill and a ghost Skip, applied state `status-completed-fg` tick, skipped at 60% opacity; `.ask-panel` rise + `.ask-thinking` breathe, both off under reduced motion), `home/*` (homepage), `quick-log/quick-log` (`QuickLogProvider` + `useQuickLog().open({ kind?, date?, text? })`; Paste → Review (2026-11-20): `.ql-tabs` kind tabs (pressed = white card on surface-2), `.ql-day` chips (pressed = ink) for Today / Yesterday / Older, review rows =
tick box + label pill (new = success-subtle, update = primary-subtle, needs you =
warning-subtle) + inline editor). Dialogs must render inside `.app-shell` or they fall
back to the old default palette.

Tracker's **Needs you** is the amber group at the top of the To-do queue. It shows
actual subjects, acts in place (Mark done / Mark nudged), and an empty group says so in
one calm line. Follow-up creation uses a searchable, free-text people autocomplete;
the reminder date is labelled **Remind me on** and includes a plain-language hint so it
cannot be mistaken for the date the follow-up was added or an expected reply date.

Notes' **artifact** pieces (2026-12-09): the reading card is a `bg-surface` row (still preview,
then title and actions; stacked below `md`); the editor block is a one-line `bg-card-tint` bar;
the study view (`notes/ArtifactStudy`) is a fixed layer inside `.app-shell` that covers the
content well but keeps the sidebar, header and tab bar, with artifact and notes side by side
from `md` and one at a time below it. Uploaded pages keep their own look inside their frame.

**Whiteboard** (2026-12-18, `data-area="whiteboard"`, styles `app/(app)/whiteboard/whiteboard.css`):
`.wb` list page — `.wb-head` (eyebrow, title, blue `.wb-new`) over `.wb-grid` of `.wb-card`s (1 → 2 columns
from md → 3 from 80rem): a 16:9 `.wb-thumb` (the board's SVG picture as an `<img>`, always on white so it reads
in dark mode too), title (the whole card is the link), ticket key and edited date, then pencil / copy / bin in
`.wb-card-actions` (action-icon colours). Start a board: `.wb-template` radio tiles (chosen = `primary-subtle`
with a blue icon tile and a tick). A board: `.wb-editor` is the screen's height minus the shell — `.wb-bar`
(back, title, ticket, save status, Details) over `.wb-canvas`, a rounded frame round Excalidraw, which keeps
its own look and follows light/dark through its `theme` prop. Phones hide the tab bar on a board (as the
Notes editor does) and show the save status under the canvas.

**Study timeline** (2026-12-18, `data-area="study"`, styles `app/(app)/study/study.css`): each subject carries one
colour as `--st` (inline, from `lib/study-colors.ts`, like a notebook's), used only for marks — strip segments,
path nodes and rail, the progress bar — and as a 13% tint mixed into the surface (`--st-tint`) for the card band
and the subject's header; text stays the page's ink. In dark mode the marks mix 55% toward white (`--st-mark`).
In progress is always the page blue (`--c-primary`), the checkpoint a graphite diamond. `.st-grid` of `.st-card`s
(1 → 2 columns from lg; the title link covers the card). A subject: `.st-hero` band, then `.st-layout` — the
`.st-path` (40px nodes on a 3px rail, `.st-step` buttons, selected = ink ring) and the sticky `.st-panel` (beside
it from lg, under it below; scrolled to on phones). Dialogs: `.st-swatch` colour radios (inset ring so Ink shows
on dark), the link picker's `.st-choice` radio rows (chosen = `primary-subtle`).

### CSS recipes in `globals.css`
`.md-compact` (Markdown field whose toolbar shows only on focus), `.wl-scroll`
(slim scrollbar), `.worklog-prose` (Markdown fields, 15px), `.note-prose` /
`.note-editor-body` (Notes editor), `.tickets-board` (fits the viewport at `lg`).

## 9. MUI inside Tailwind

Form fields use MUI (`@mui/material` 9) via `components/ui/mui-provider.tsx`, mounted
in the `(app)` layout only.

- `@layer theme, base, mui, components, utilities;` — MUI lives in `@layer mui`
  (`enableCssLayer`), so Tailwind utilities passed through `className` win.
- MUI's palette holds concrete hexes (it computes alphas); every visible colour in the
  overrides reads CSS tokens.
- **Popups inside dialogs:** MUI portals menus/listboxes to `<body>`, which sits
  *below* a native modal `<dialog>` (top layer). The theme's `MuiPopper` /
  `MuiPopover` defaults portal into the open `dialog:modal` instead (else into
  `.app-shell`, so popups inherit the workspace tokens; else `<body>`),
  and Poppers use `strategy: "fixed"` so the dialog's `overflow: hidden` can't clip
  them. Any MUI field works inside `Modal` with no extra props.
- MUI draws its own 2px blue focus border, so the global outline is suppressed on
  `.MuiInputBase-input`, `.MuiSelect-select`, `.MuiAutocomplete-input`.
- Deliberately *not* MUI: tiny inline micro-controls (e.g. the Notes move-to-section
  pill, code-block language chip).

## 10. Rules (non-negotiable)

1. **Tokens only.** No raw hex, px font sizes or ad-hoc shadows in components. The
   only exception is brand colours in `lib/note-colors.ts`.
1a. **One accent for UI chrome** (buttons = ink; links, focus, selection = blue).
   Coding colour is allowed where it helps scanning: status, priority, Tracker date
   groups, feedback, note brand colours, and **Resources types** — each of the 10 types
   keeps its own hue (`TYPE_COLOR` in `resource-library.tsx`: Documentation `#2563EB`,
   Learning `#16A34A`, Reference `#D97706`, Tool `#0D9488`, Website `#0284C7`, App
   `#7C3AED`, Link `#DB2777`, Command `#EA580C`, Snippet `#4F46E5`, Other `#284B63`).
   The owner chose these over a single accent (2026-09-29) — don't flatten them.
2. `--c-primary` is for large text, icons and fills; normal-size text uses
   `primary-strong` / `accent-text`.
3. Control edges use `border-border-strong` (≥3:1, WCAG 1.4.11); `border-border` is
   decorative only.
4. Focus is always visible: 2px `--c-ring`, 2px offset. The ring never changes a
   control's `border-radius`.
5. Icons: **Lucide** in the app (`iconLibrary: "lucide"`), react-icons for note icons
   only.
6. Minimal modals. Prefer inline creation (including the standalone New ticket form).
7. Nothing implies history can be rewritten: no edit/delete affordance on
   `TicketWorkUpdate` or `FollowUpUpdate` rows.
8. Check every new screen at 320, 375, 768, 1024 and 1440 — nav on one line, no clipped
   labels, no horizontal scroll.
9. Destructive confirmations use `ConfirmationDialog` (or an Undo), never
   `window.confirm` / `alert`.
10. Only `xs md lg xl` breakpoints exist — an `sm:` class silently does nothing.

### Sources

Rules above were checked against (2026-09-29): the **redesign-existing-projects** and
**design-taste-frontend** skills (taste-skill), **ui-ux-pro-max** (pre-delivery
checklist; its generated font/pattern suggestions didn't fit a dense app and were not
used), **Vercel Web Interface Guidelines** (vercel.com/design/guidelines) and the
**Linear** DESIGN.md from awesome-design-md (type scale, 64–72px nav, 4px spacing).
Palette and fonts are unchanged.
