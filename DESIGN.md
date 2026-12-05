---
name: Supstack
description: Your Markdown notes in notebooks — with git sync.
colors:
  harbor-blue: "#0061c2"
  harbor-blue-night: "#4da1fe"
  harbor-wash: "#e7f3fe"
  on-blue: "#ffffff"
  navy-ink: "#0a2540"
  deep-ink: "#061a2e"
  slate-muted: "#4b5563"
  slate-faint: "#636a72"
  chip-slate: "#3b4654"
  desk-grey: "#f9fafb"
  paper: "#ffffff"
  panel-grey: "#f2f3f5"
  selection-grey: "#eef0f3"
  hairline: "#e3e5e7"
  hairline-strong: "#d5d9de"
  danger-red: "#c42f27"
  haze-top: "#eef4fc"
  haze-bottom: "#e6eefa"
  haze-edge: "#dbe4f0"
  tile-grey: "#f5f5f6"
  hover-grey: "#f2f4f6"
  tag-green: "#1b6a41"
  tag-blue: "#01598f"
  tag-orange: "#94460a"
  tag-pink: "#a12a55"
  tag-yellow: "#7a5600"
  tag-purple: "#5a3db0"
typography:
  display:
    fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "0em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  ui:
    fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, \"SFMono-Regular\", Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  xs: "6px"
  s: "8px"
  m: "12px"
  l: "16px"
  row: "10px"
  tile: "14px"
  pill: "999px"
spacing:
  sp-2: "2px"
  sp-4: "4px"
  sp-6: "6px"
  sp-8: "8px"
  sp-10: "10px"
  sp-12: "12px"
  sp-14: "14px"
  sp-16: "16px"
  sp-20: "20px"
  sp-24: "24px"
  sp-32: "32px"
  sp-40: "40px"
  sp-48: "48px"
components:
  button-primary:
    backgroundColor: "{colors.harbor-blue}"
    textColor: "{colors.on-blue}"
    typography: "{typography.ui}"
    rounded: "{rounded.m}"
    padding: "0 16px"
    height: "36px"
  button-default:
    textColor: "{colors.slate-muted}"
    typography: "{typography.ui}"
    rounded: "{rounded.m}"
    padding: "0 10px"
    height: "32px"
  note-row:
    textColor: "{colors.deep-ink}"
    rounded: "{rounded.row}"
    padding: "8px"
  note-row-hover:
    backgroundColor: "{colors.hover-grey}"
  note-row-open:
    backgroundColor: "{colors.selection-grey}"
  notebook-tile:
    backgroundColor: "{colors.tile-grey}"
    textColor: "{colors.deep-ink}"
    rounded: "{rounded.m}"
    padding: "12px 10px"
  tag-chip:
    backgroundColor: "color-mix(in srgb, {colors.tag-green} 14%, {colors.paper})"
    textColor: "color-mix(in srgb, {colors.tag-green} 45%, {colors.deep-ink})"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "0 8px"
    height: "20px"
  sidebar-card:
    backgroundColor: "linear-gradient({colors.haze-top}, {colors.haze-bottom})"
    rounded: "{rounded.tile}"
  island:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "3px"
    height: "36px"
  search-pill:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.slate-muted}"
    typography: "{typography.ui}"
    rounded: "{rounded.pill}"
    height: "36px"
    width: "460px"
  filter-chip:
    backgroundColor: "{colors.harbor-wash}"
    textColor: "{colors.harbor-blue}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "0 8px"
    height: "24px"
  field:
    backgroundColor: "{colors.desk-grey}"
    textColor: "{colors.deep-ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.s}"
    padding: "4px 8px"
    height: "28px"
  menu:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.s}"
    padding: "4px"
  dialog:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.l}"
  segmented:
    backgroundColor: "{colors.panel-grey}"
    textColor: "{colors.slate-muted}"
    rounded: "{rounded.s}"
    padding: "2px"
  nav-row:
    textColor: "{colors.slate-muted}"
    typography: "{typography.ui}"
    rounded: "{rounded.s}"
    padding: "0 10px"
    height: "32px"
  nav-row-current:
    backgroundColor: "color-mix(in srgb, {colors.navy-ink} 8%, transparent)"
    textColor: "{colors.deep-ink}"
---

# Design System: Supstack

## Overview

**Creative North Star: "A Super Stack of notes and notebooks"**

The interface is one white page with the stack laid on it (after Sencillo, as OpenDoist 0.10.0 did): the notebooks are a card floating at the left in a pale blue haze, the list of notes is plain lines on the white, the open note is a sheet beside them. Nothing sits on a grey desk any more and nothing in the list is a card: a note is a row of text that takes a soft plate only under the pointer or while it is open, and a notebook is a grey tile. The stack is still the product — notebooks inside notebooks, notes on top, one note open at a time — but it is drawn with air and headings rather than with paper and shadows.

The system is quiet, exact and unhurried. Nothing is decorated to look expensive: no glass, no glow, and exactly one gradient — the sidebar's haze, from `--side-a` down to `--side-b`. There is no bar across the top of the window: three small islands float over the list and the note (Back and Forward, the search pill, New note), and those chrome controls are the only pills; chips, fields and rows stay rectangles. Colour belongs to content: a tag is a plate of its own hue, and red is what destroys. The interface itself speaks in one blue, and only to say what is current, focused, linked or in progress.

The look keeps Harbor's materials (navy ink, cool greys, Inter throughout), stays visually identical on Windows, macOS and Android, and is enforced by tests rather than taste alone: five type sizes, a closed variable palette, measured contrast in both themes. Density is comfortable but decisive — a 48px row of islands, 8px row padding, 24px page gutters — and the note's text is set at 16px on a 24px line at about 80 characters, because reading is the work.

**Key Characteristics:**
- One white page; the sidebar a floating card in a pale blue haze, the app's only gradient.
- Flat rows on the white for notes, grey tiles for notebooks; no cards, no lane, no resting shadows.
- Floating islands instead of a top bar; pills only for those chrome controls.
- One blue for interface state; tags are plates of their own hue.
- Inter for everything written, JetBrains Mono for code and keys.
- Reading and editing draw the same page in the same place.

## Colors

A cool, navy-leaning neutral field with exactly one interface accent and six content hues; the palette is defined twice, light on `body` and dark on `body.theme-dark`, and components name colours only.

### Primary
- **Harbor Blue** (`harbor-blue`, #0061c2): the interface's only blue — links, focus rings, the current row or segment, checklist progress, included filters, the primary button. In dark themes it steps to **Harbor Blue Night** (`harbor-blue-night`, #4da1fe) so the same role keeps its contrast.
- **Harbor Wash** (`harbor-wash`, #e7f3fe): the blue's plate — an included filter, a picked card. Text on it is Harbor Blue itself (`--accent-ink`).

### Secondary
- **The Content Hues** — tag-green (#1b6a41), tag-blue (#01598f), tag-orange (#94460a), tag-pink (#a12a55), tag-yellow (#7a5600), tag-purple (#5a3db0): the six hues a tag can carry, picked from its name. A tag is a plate of its hue: 14% of it over the page, its text the hue mixed 45% into Deep Ink (dark themes: 22% over the page, 55% into white). They never colour chrome.

### Neutral
- **Navy Ink** (`navy-ink`, #0a2540): body text and titles at rest.
- **Deep Ink** (`deep-ink`, #061a2e): text that must lead — page titles, the active segment, the open note's title.
- **Slate Muted** (`slate-muted`, #4b5563): secondary text, control labels at rest; readable on every surface, plates included.
- **Slate Faint** (`slate-faint`, #636a72): optional detail (dates, counts, key hints) — 4.5:1 on Desk Grey and Paper only.
- **Chip Slate** (`chip-slate`, #3b4654): a tag chip's text.
- **Haze** (`haze-top` #eef4fc → `haze-bottom` #e6eefa, edge `haze-edge` #dbe4f0): the sidebar card's vertical gradient and its 1px edge (`--side-a`, `--side-b`, `--side-line`; dark: #1f242c → #1b1f26, edge #2c323c). The only tinted chrome and the only gradient.
- **Desk Grey** (`desk-grey`, #f9fafb): the note panel, field fills, the welcome screen.
- **Paper** (`paper`, #ffffff): the window itself — the list, the note sheet, islands, menus, dialogs.
- **Tile Grey** (`tile-grey`, #f5f5f6; dark #20242a): a notebook's tile (`--card-grey`), a step darker under the pointer (`--card-grey-hover`).
- **Hover Grey** (`hover-grey`, #f2f4f6): a row or ghost button under the pointer (`--hover-bg`).
- **Panel Grey** (`panel-grey`, #f2f3f5): chips, segment tracks, code plates, hovered rows.
- **Selection Grey** (`selection-grey`, #eef0f3): the open note's row, the pressed control. In the sidebar the current place is see-through instead — navy at 8% (`--sel-nav`; white at 8% in dark themes) — and its hover navy at 5% (`--side-hover`), so the haze shows through rather than a grey box.
- **Hairline** (`hairline`, #e3e5e7) and **Hairline Strong** (`hairline-strong`, #d5d9de): the 1px structure between columns and around cards.
- **Danger Red** (`danger-red`, #c42f27): destructive actions, errors, an invalid field. In dark themes `--todo` lightens to #ff7c70 for text, while the destructive *fill* stays #c42f27 so white text keeps its contrast.

### Named Rules
**The One Pen Rule.** Blue is the app's own voice, not decoration. It marks what is linked, focused, selected, included or in progress — and the one primary action in a place. If a surface is blue and none of those is true, it is wrong.

**The Colour Is Content Rule.** Hue belongs to what the person wrote: tags. A tag is a plate of its own colour — the hue at `--chip-plate-k` (14%) over `--win`, its text the hue at `--chip-ink-k` (45%) mixed into `--ink`; in dark themes 22% and 55% into white — with no dot, and the same in the list, the note, the editor and the sidebar. Chrome — the sidebar's haze aside — stays grey and navy; a hue never colours a bar, a button or a row. (This replaces 0.43's grey chip with a dot.)

**The Faint Stays On Paper Rule.** `--faint` clears 4.5:1 on Desk Grey and Paper only. On `--panel`, `--sel`, `--hover-bg`, a tile or the sidebar's haze and its plates, step up to `--muted`; the tests measure the plates, and the haze was measured at its darker end (`--faint` 4.69:1 there, too close once a hover plate lies over it).

**The Red Does One Thing Rule.** Red means destruction, error or invalidity. It is never a highlight, a category or emphasis.

## Typography

**Display Font:** Inter (with system-ui, Segoe UI, Roboto)
**Body Font:** Inter (with the same fallbacks)
**Label/Mono Font:** JetBrains Mono (with ui-monospace, Menlo, Consolas)

**Character:** One humanist sans carries the interface and the note itself — embedded, so a note looks the same on every device — while a mono face steps in only for code, keys and Markdown source. Hierarchy comes from size and weight, never from a second display face. Titles are tight-tracked and confident; everything else stays plain and legible. Note text sits at 16px on a 24px line, close to a printed page.

### Hierarchy
- **Display** (600, 24px, 1.25, −0.02em): a page's title — the open note's title and a phone list's heading. The list's heading is the same size at 700.
- **Headline** (600, 20px, 1.25): section titles in the note panel and a note's H2. A note's own H1 is 24px, its H3 18px; below that everything is 16px.
- **Title** (500, 14px, 1.25): a note's card title in the list — at most two lines — and a menu item's label.
- **Body** (400, 16px, 1.5): the note's text, about 80 characters to the line (40 × 16px), and the interface's larger text.
- **UI** (400, 14px, 1.5): the interface's default — rows, buttons, fields, menus.
- **Label** (500, 12px, 1.5): dates, counts, chips, key hints. Section headings in the sidebar are 12px, 600, sentence case, in Slate Muted.
- **Code** (400, 14px, 1.5): code blocks, inline code, keys, Markdown source.

### Named Rules
**The Five Sizes Rule.** The interface uses 12, 14, 16, 20 and 24px and nothing else; `tests/typography.test.mjs` measures them on the page. A note's own headings are the one document exception (24, 20, 18, 16).

**The One Face Rule.** Inter is embedded and used for the interface *and* the notes, so a vault looks the same on every device. Do not introduce a second text face for expression.

**The Title Is Tight Rule.** Titles at 24px carry −0.02em tracking and a 1.25 line; body text carries none and a 1.5 line. The contrast between the two is the page's hierarchy.

## Layout

A desktop window is one white page in columns. The sidebar (256px, draggable) is a card 8px in from the window's top, left and bottom edges, with 14px corners, a 1px `--side-line` edge and the haze inside; its resizer stands in the 8px gap at its right, and folded it is gone. Across the list and the note runs a 48px row with no fill and no line, holding three islands: Back and Forward at the left, the search pill (36px high, up to 460px, “Go to note…” with its key `/`) in the middle, New note at the right; while the sidebar is folded its opener leads the first island. Under that row stand the list of notes and the note's column (540px by default, draggable), parted by a hairline, and — from a 760px-wide note pane — the note's panel (280px) on Desk Grey with a hairline at its left. The note's head keeps its 48px but loses its line. From 960px all three stand side by side; under 960px the list takes the window; under 820px the layout is a phone's: no card and no islands — the list fills the screen with its own white bar, a note opens over it with `‹ Its notebook`, and the sidebar becomes a drawer in the same haze, with a hairline and `--shadow-4` at its edge.

The list is the white page itself: notes are flat full-width rows, 2px apart, with 8px padding and 10px corners that show only as a plate — `--hover-bg` under the pointer, `--sel` while the note is open; notebooks are grey tiles in a grid with 8px gaps, never narrower than the longest word in their name (96–200px, measured), three to a row in a 360px list. The page's gutters are 24px at the sides, 14px above and 48px below. The note's column holds about 80 characters of text (640px at 16px) and centres nothing — it reads like a page on a desk.

Spacing is a named scale in pixels — 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 40, 48 — and every padding, margin and gap uses it; the few measured offsets are listed in `tests/architecture.test.mjs` with their reasons. Controls come in fixed heights: 20px small chips, 24px chips, 28px fields and bar buttons, 30px round buttons inside an island, 32px sidebar rows and labelled buttons, 34px search fields, 36px islands and the search pill, and 40px as the least a finger gets.

### Named Rules
**The Island Row Rule.** There is no bar across the window. On a desktop the islands stand in one 48px row over the list and the note, with no fill and no line of their own; the sidebar's brand line sits level with them inside its card. A new control over the list or the note joins an island in that row or it does not exist; it never brings back a full-width bar or its hairline. (This replaces the One Line Rule: a phone's list bar and note head keep their 48px and their hairline, as before.)

**The 40px Finger Rule.** Every tap target is at least 40px on a touch screen, even when its visible mark is 16px.

**The Desk Stays Still Rule.** Switching a note between reading and editing moves nothing: every line stays within a pixel or two of where the other view draws it. Layout must serve that, not fight it.

## Elevation & Depth

Flat page, floating chrome. Surfaces are flat at rest: the list's rows have no edge at all, tiles are a grey plate, the sidebar card is held by its 1px edge and its haze. A shadow appears only when something floats — the islands, a menu, a dialog, a toast — and never under a row, a tile or a card at rest. Depth is not used to separate columns — hairlines and one step of tone do that. Whatever floats keeps a hairline (or, for the islands, a 1px outline) as its edge.

### Shadow Vocabulary
- **`--island`** (`0 1px 3px` shade at 8% plus a `0 0 0 1px` outline at 6%; dark themes: the white outline at 7% alone): the islands and the search pill.
- **`--shadow-1`** (`0 1px 3px …, 0 1px 2px -1px …`, shade at 10%): a raised segment, a switch knob, the edge of a page or image.
- **`--shadow-2`** (4px/6px): menus.
- **`--shadow-3`** (10px/15px): popups, the toast, bars that float over content (selection, format, table).
- **`--shadow-4`** (20px/25px): dialogs, and the sidebar when it becomes a drawer.
- Dark themes multiply the shadow alpha by `--sh-k: 2.5`, because 10% of black barely reads on a dark page.

### Named Rules
**The Flat Sheet Rule.** A surface at rest is flat: a hairline, a tone, or nothing. A note in the list is not a card at all — a line of text on the page that takes a plate only when hovered or open — and a tile is a grey plate with no edge and no shadow, a step darker under the pointer. If anything at rest needs a shadow to be seen, the layout or the tone is wrong.

**The Floating Keeps Its Edge Rule.** Menus, dialogs and popups keep their 1px hairline even with a large shadow; the line is the edge, the shadow is the lift.

## Shapes

Corners are a closed scale: 6px for inline things (chips, tags, keys, inline code), 8px for small controls and sidebar rows (fields, dialog buttons, menu items, a floating bar's buttons), 10px for the list's note rows (`--r-row`), 12px for surfaces, tiles and labelled buttons (menus, notebook tiles, the note's sheet, `.sn-btn`), 14px for the sidebar card (`--r-tile`), 16px only for dialogs, and a pill for the switch, progress, the note panel's grab handle and the islands' chrome — the islands, the search pill and the buttons inside them. An item 4px inside a 12px surface is 8px, so corners stay concentric (12 = 8 + 4). Circles are 50%: task boxes, a tag's hue dot, a vault's letter.

Borders are 1px hairlines; focus is a 2px accent ring, outside a control or inset on a row or pane. There is no heavy border, no double line, no clipping that cuts text. Icons are Lucide with one 1.75px stroke: 12, 14, 16 and 18px, up to 22px in a phone's bars. Images get 6px corners and a 1px edge that is pure black (white in dark themes) at 10%, never a tinted grey.

### Named Rules
**The Concentric Corner Rule.** A child 4px inside a 12px surface gets 8px. A 6px item inside an 8px menu gets 4px of visual inset. Corners nest; they do not fight.

**The Rectangle Rule.** Plates are rectangles with 6–16px corners: chips, tags, fields, rows, tiles and labelled buttons stay rectangles. A pill is allowed in two places only — things that are not controls (the switch, progress, the note panel's grab handle) and the floating chrome controls: the islands, the search pill and the round buttons inside them (Back, Forward, New note). Nothing else becomes a pill.

## Components

### Buttons
- **Shape:** 32px high, 10px side padding, 12px corners (labelled `.sn-btn`); icon-only buttons are 28–32px with 8px corners.
- **Default:** transparent, Slate Muted text, no border; under the pointer it takes a `--hover-bg` plate and Navy Ink text.
- **Primary:** Harbor Blue fill, white text, 36px, 8–12px corners; hover darkens to `--cta-hover`. One primary button per place: a dialog's main action, the note's Done, the empty note column's New note.
- **Create (sidebar):** not a filled button but a 32px row like Notes and Files, its + on a 20px round Harbor Blue plate and its name in Harbor Blue at 600; its menu makes a note, a notebook or opens today's note.
- **Island buttons:** 30px circles inside a 36px white pill with 3px padding and `--island`, 16px icons in Slate Muted that take a `--hover-bg` circle under the pointer; Back is `disabled` when there is nowhere to go. New note is the right island's labelled pill: a Harbor Blue + and its name in Ink.
- **Danger:** the fill is Danger Red with white text; the label itself may be red only when it is a text action.
- **Hover / Focus:** hover only inside `@media (hover: hover)`; keyboard focus is a 2px Harbor Blue outline (or `--ring-inset` on rows and panes). Pressing answers at once with no transition; only hover eases, at 120ms.

### Chips
- **Style:** a flat plate, 6px corners, 12px medium text, no border. 24px when the chip is a control; 20px in a row or a line of text. A plain chip (a link to a note, a notebook) is grey (`--panel`, Chip Slate text); a tag is a plate of its own hue (see the Colour Is Content Rule), a step stronger under the pointer.
- **State:** on or included chips take the Harbor Wash plate with Harbor Blue text and a check.
- **Never:** a pill, a dot, or a hue on anything but a tag.

### Rows and tiles
- **Note row:** flat on the white page, 8px padding, 10px corners, no edge and no shadow. Under the pointer a `--hover-bg` plate; the open note a `--sel` plate with its title at 600; picked in select mode a Harbor Wash plate; keyboard focus a 2px inset accent ring. Its date steps from Slate Faint to Slate Muted on a plate.
- **Notebook tile:** a `--card-grey` plate, 12px corners, 12px × 10px padding, no edge and no shadow, a step darker (`--card-grey-hover`) under the pointer and `--sel` while its list holds the open note; its folder icon, its name on up to two lines and its count.
- **High contrast:** tiles keep a real border; the open row becomes a 2px Highlight outline, since its plate is dropped.

### Inputs / Fields
- **Style:** Desk Grey fill, 1px hairline, 8px corners, 28px high (34px for a search field), 14px text.
- **Focus:** the edge turns Harbor Blue and a 2px `--ring` joins it.
- **Error / Disabled:** `aria-invalid="true"` gives a Danger Red edge and a soft 20% red ring; disabled is 40% opacity with no pointer.
- **Composer:** the “New note…” field is a 40px Paper plate with a 12px corner and a 1px hairline ring; focus turns the ring Harbor Blue.

### Navigation
- **Sidebar:** a 256px card in the haze, 8px from the window's edges, 14px corners, a `--side-line` edge. Brand (level with the islands), then the Create row, then Notes and Files, then the tree (Recent, Pinned, Notebooks, saved views, Tags), then the vault at the foot. Rows are 32px (tree rows 28px), Slate Muted at 400; under the pointer navy at 5%; the current place is navy at 8% (`--sel-nav`) with Ink at 600 and its icon in Harbor Blue — the icon is an addition to the plate and the weight, never the only sign. Counts are Slate Muted. Section headings are 12px sentence-case labels at 600 in Slate Muted. Go to note… lives in the sidebar only on a phone; on a desktop it is the search pill.
- **Islands:** see Buttons. The search pill is a button labelled “Go to note…” that announces the slash as its key shortcut (aria-keyshortcuts); its key cap is hidden from screen readers. The slash key anywhere outside a field opens the finder, as Ctrl+O does; Alt+← and Alt+→ go Back and Forward.
- **The list's own bar:** on a desktop a 40px row of ghost icons (up a level, search and filters, select, save the view) on the page, with no fill and no line; on a phone the 48px white bar with its hairline, as before.
- **Phone tab bar:** on a touch screen up to 820px wide, a 54px white bar with a hairline on top holds Notes, Search and New note; 22px icons over 12px labels, the current place in Harbor Blue. It slides away as a list scrolls down and returns as it scrolls up.
- **Phone note header:** the open note's 48px head slides up and away as its text scrolls down and returns as it scrolls up, so the text gets the screen and the caret never hides under it.
- **Pull to sync:** pulling a phone's list down from its top fills a 40px Paper ring around the action's icon (Sync now, or a look through the folder without Git); full, it turns Harbor Blue, and it spins while the sync runs.
- **Settings on a phone:** up to 720px the sections are a list of 40px rows with a chevron; a section slides in over it as a page with “‹ Settings” in Harbor Blue and its name, and slides back with that button, Escape, Android's Back or a finger from its left edge.
- **Menu:** Paper, 1px hairline, 8px corners, 4px padding, 6px × 8px items with 6px corners, 16px icons, `--shadow-2`; the chosen item is a `--selection-grey` plate, a destructive item is Danger Red. A menu can start with a row of quick actions, each a 20px icon over its 12px name, with a hairline under the row: a note's ⋮ starts with Edit (Read while editing), Properties and Share (Copy as Markdown where there is no share sheet), and ends with Close.
- **Dialog:** Paper, 16px corners, `--shadow-4` over a 28% scrim; 36px buttons, the plain one white with a hairline, the main one Harbor Blue.

### The note sheet (signature)
The note is a white page: title at 24px/600, text at 16px on a 24px line, 640px wide, 24px from the top of its column. Links to other notes are Harbor Blue chips on 10% of the accent with a page icon before the name; inline code is 87.5% of the text on a grey plate; quotes are muted italic behind a 3px hairline rule; code blocks are grey plates with 8px corners; images get a 6px corner and a 1px edge. Reading and editing use the same metrics, so a line wraps where it did in the other view.

### Segmented control
A `--panel` track with 2px padding and 8px corners; segments are 28px (24px small) icon buttons; the chosen one is a Paper plate with `--shadow-1` and Navy Ink text. When it switches views it is a real tablist.

### The note's panel
280px on Desk Grey, a hairline at its left, with a 52px head; it starts under the islands' row. Sections fold (Properties, Checklist, Outline, Links, Info) with 12px side padding and a hairline between; keys are Slate Faint, values Navy Ink. On a narrow pane it becomes a peek over the text; on a phone, a sheet from the bottom with 16px top corners and a grab handle.

### Floating bars and toast
A format bar over selected text and a table bar over a table selection: Paper, 1px hairline, 12px corners around 8px buttons, `--shadow-3`. The toast sits at the bottom (top on a phone), 12px corners, `--shadow-3`, one line with an action and a close; quiet news uses the smaller grey plate. Messages wait their turn: one in front, the next two as edges peeking out behind it (8px narrower each side and 6px further out per step), and a message's seconds start when it comes to the front. A message that stays until closed lets newer ones go first; a new Undo replaces the Undo in front.

### The phone's keyboard bar
While a note is edited on a touch screen up to 820px wide, the formatting toolbar is a white bar with a hairline on top at the bottom of the screen, riding on the on-screen keyboard. It starts with Aa, the block pad and the paperclip; the inline formatting and headings live in Aa rather than in the bar. A pad opens between the text and the bar on Desk Grey: 40px Paper keys with 8px corners and a hairline, the active one on `--accent-soft` in Harbor Blue. Aa holds headings, inline marks, link, footnote and lists in three rows; the block pad has a cross of 40px keys for the caret (with Select in the middle) beside indent, move line, divider, callout, code, math, embed and table. In a table cell it becomes the table's pad: add, move, duplicate, align and delete rows and columns. The paperclip offers Take a photo, Photos and Image or file.

## Do's and Don'ts

### Do:
- **Do** add every new colour, size, spacing, radius, shadow, layer and duration to `base.css` as a variable first; components name variables only, and `npm test` enforces it.
- **Do** draw structure with a 1px hairline and one step of tone; use a shadow only when something floats.
- **Do** keep Harbor Blue for interface state — link, focus, current, included, progress, primary action — and content hues for tags.
- **Do** keep the five type sizes, the 1.5 line for text, and −0.02em on 24px titles.
- **Do** gate hover behind `@media (hover: hover)`, give every Tab stop a 2px accent focus, and keep touch targets at 40px.
- **Do** keep reading and editing on the same metrics, and keep the desktop's chrome in the islands' 48px row.
- **Do** measure contrast in both themes: 4.5:1 for text, 3:1 for large text, and never put `--faint` on a plate or on the sidebar's haze.

### Don't:
- **Don't** use gradients, glass, glow or neon. The one named exception is the sidebar's haze, `--side-a` → `--side-b`; no other surface gets a gradient. Marketing gloss is a named rejection: this is a notes app, not a landing page.
- **Don't** make chips, fields, rows or labelled buttons pill-shaped — pills are for the islands' chrome only — and don't push corners past 16px. “Pill everything” is a named rejection.
- **Don't** bring back a full-width top bar, a grey lane behind the list, or cards and shadows for notes in the list.
- **Don't** tint chrome with a content hue, or use red for anything but destruction, error and invalidity.
- **Don't** put a shadow under a surface at rest, or drop the hairline from something that floats.
- **Don't** write raw hex, pixel spacing, radii, shadows, z-index or durations in a component rule.
- **Don't** uppercase anything; don't introduce a second text face.
- **Don't** use an emoji where a Lucide icon exists, or mix icon stroke weights.
