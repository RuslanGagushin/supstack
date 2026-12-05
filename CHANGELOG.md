# Changelog

One line per release, newest first: what changed for you.

## 1.2.0

- A new look after Sencillo: the sidebar floats as a card in a pale blue haze, Back, Forward, Go to note… (press /) and New note float over the list instead of a top bar, notes are plain rows on a white page, notebooks grey tiles, and tags show in their own colour.

## 1.1.4

- The Android launcher icon fits inside the launcher's mask instead of being cut off at the edges, and the sidebar and welcome screen show the new icon.

## 1.1.3

- A new app icon: three layers stacked on a soft plate, on Windows, macOS and Android.

## 1.1.2

- The note list now fills the screen on Android phones while respecting the device safe area.

## 1.1.1

- The formatting bar now stays visible above the on-screen keyboard on Android.

## 1.1.0

- A new phone interface for editing, in the spirit of Obsidian 1.16's: the formatting bar now sits at the bottom, on top of the keyboard. Aa opens headings, bold, italic, strikethrough, highlight, code, link, footnote and lists; the block pad has a cross that moves the caret (or the selection), keys to indent and move lines, and inserts dividers, callouts, code and math blocks, embeds and tables; in a table it turns into the table's pad, with rows and columns added, moved, duplicated, aligned and deleted. The paperclip takes a photo with the camera or attaches photos and files.
- On a phone the note's header slides away while you scroll down through the text and comes back when you scroll up; pulling the list of notes down syncs with Git (or looks through the folder for changes without it); Settings opens as a list of sections, each a page that goes back with ‹ Settings, Back or a swipe from its edge.
- A note's ⋮ menu starts with Edit (or Read), Properties and Share, has Copy as Markdown (the whole file, properties included) and ends with Close. Messages no longer replace each other: they wait their turn, the next ones peeking out behind the one in front. Search fields no longer autocorrect or capitalize, renaming shows Done on the keyboard, Escape closes an open drawer first, and on a touch screen without a mouse scrollbars show only while scrolling.

## 1.0.0

- Supstack is 1.0: notebooks are folders, notes stay plain Markdown, and Git syncs the vault between Windows, macOS and Android. A notebook's name no longer breaks inside a word in a narrow list, and the design system, README and docs now describe the app as it is.

## 0.54.0

- A notebook is just its folder, as in Harbor: a folder of folders is a stack, and a notebook has no text of its own — an `index.md` in it is an ordinary note, so the list no longer shows a description under its title. The one-off Move into folders… is gone, with the other upgrades from old versions. Counts of notes on all levels count only notes, not notebooks, and a link, Go to note or Recent opens the note beside its notebook's list.

## 0.53.0

- Notebooks are the vault's folders: every folder is a notebook (its text in `index.md`), a folder of folders a stack, a note sits in its folder and tags cut across them. New notebook makes a folder, dragging or Move to… moves the file or the whole notebook, renaming a notebook renames its folder and deleting one sends the folder to `.trash`; an empty notebook keeps a hidden `.gitkeep` so Git carries it to your other devices. A vault from before 0.53 is moved once with Settings › Move into folders…: it shows every move first, syncs, keeps a copy of each note it changes in `.supstack/backup/`, turns extra parents into tags and rewrites links by path.
- Gone with it: a note's parents, the manual order, child templates and a note's own icon and colour — every note shows the same page icon, and `icon:` or `color:` in the frontmatter stay in the file. The app loads a smaller icon set (29 KB instead of 356 KB).

## 0.52.0

- A new look, after the Harbor notes app: cool blue-grey surfaces, navy text and a calmer blue; the list of notes is white cards on a grey lane with the open note ringed in blue; the note's title, headings and text are larger (16px text), blocks sit closer together, links to notes are blue chips and quotes, code and menus are quieter. The sidebar is laid out as Harbor's: Create (a new note or today's note), Notes and Files, then Recent, the notebooks — a notebook of notebooks is a stack that folds by its icon — and Tags, with the vault, its settings and the theme at the bottom. On a desktop the window always has three columns: with no note open, the note's side says "Select a note" and offers a new one.

## 0.51.0

- Supstack is now a notes app: tasks, the agenda, Capture, reminders, the quick capture shortcut and the Android task widget are gone, as task management has moved to a separate app. Checklists in notes stay (`- [ ]` and `- [x]`, a click or Ctrl+Enter ticks them), and a vault's `.supstack/tasks.jsonl` from earlier versions is left as it is and still synced by git. Org-style `:tags:` at the end of a heading or a line are no longer drawn as chips: they are the note's text, and only `#tags` are tags.
- The macOS app is built for Apple Silicon only: Intel Macs stay on 0.50, the last version that runs on them.

## 0.50.0

- Agenda rows look like the Android widget's: a task's open circle takes its priority's colour (A red, B orange, C blue) instead of the grey A plate, and under the title the time shows in green with a small calendar, the note on the right with a # in its colour; there is no time column on the left any more. In every day, tasks without a time now come first, above the ones at a time, so a task for today no longer sinks below what is still to come — in the agenda and in the widget.

## 0.49.1

- On Android, typing a note's name after @ in the capture line now narrows the list as you type, where the phone keyboard used to keep showing the last changed notes until a space. The widget's rows show the time in green with a small calendar on the left and the note on the right, with a # whose colour stays the same for that note.

## 0.49.0

- The Android widget's title switches between Today and Upcoming (overdue, then the coming week), and each widget keeps its own view. A row now shows the task's time and the note it belongs to, and its open circle takes the priority's colour: A red, B orange, C blue. Tapping a row opens that day's agenda; stale, renamed or cross-vault rows say so instead of acting on the wrong task, and a task title with a [[link]] no longer breaks the agenda.

## 0.48.0

- Android has a Today home-screen widget: see overdue and today's tasks, tap a row to open the task, or tap `+` to quickly add one.

## 0.47.1

- New note in the sidebar no longer shouts in solid blue: it is a white button with a thin border like Today and the Go to note field beside it, its + in the accent colour.

## 0.47.0

- Softer, rounder look: shadows under menus, popups, dialogs and a card under the pointer are lighter and spread wider, so things lift without a grey smudge (and still show in the dark theme); cards, menus, floating bars and buttons have rounder 12px corners, with the items inside a menu rounded to match.

## 0.46.1

- The sidebar marks the open notebook or place with its grey alone, without the blue bar at its edge (in the light theme the grey is a step darker, so it still stands out). Notes synced with git on Windows keep the line endings they came with, where a common Git for Windows setting used to turn the phone's line endings into Windows ones on the desktop.

## 0.46.0

- The sidebar works from the keyboard: Recent and saved views move with the arrow keys like Notebooks, the menu key (or Shift+F10) opens a row's menu, and every menu in the app now takes the arrow keys, Enter and Escape, and says which options are ticked. The Agenda counts overdue and today's tasks apart (overdue a solid red plate, today an orange one), where one red number used to call today's tasks overdue. On a touch screen a notebook's fold arrow is much easier to hit, a big vault's sidebar keeps up when you save or switch notebooks (about seven times faster with every branch open), and a narrow sidebar or a longer language no longer cuts New note: Today becomes its calendar icon instead.

## 0.45.0

- Notes work better with a screen reader: the note's title is its heading, its text is named, and each row of the list says when it changed, its tasks, tags and notebook. Large vaults switch lists faster (about twice as fast on 10 000 notes). With reduced motion turned on, nothing slides or spins any more, but spinners still show they're busy and a new note still lights up. The note panel shows a notebook's order (child_order) as its notes in order, each one opening, instead of raw YAML. Also: switching a note to editing no longer nudges headings, previews leave out the #tags already shown as chips, a tag chip that runs out of room ends in … instead of being cut, and "Add tag…" is readable in both themes.

## 0.44.0

- A note stays put when you switch between reading and editing: every line, box, bullet and tag stands where it was, a box's fold arrow hangs in the margin (shown on hover), a nested box or a line under one starts under its parent's text, and a long item wraps under its own text in both views; a #tag looks the same grey chip with a dot while editing. A note's boxes are a checklist again everywhere: only [ ] and [x] are boxes, and [/], [#A] or a SCHEDULED date in a note's text show as written (tasks with states and dates live in the agenda). Also: the waiting state's icon is an hourglass, the note's text column holds about 80 characters a line, and the Checklist panel shows its count once.

## 0.43.0

- The list of notes reads more clearly: a note's preview leaves out headings and empty labels, so a template no longer previews as "Author: Read: Notes"; the list's order is named at the end of its count (Manual ▾), and its menu sorts the list and turns the previews off for compact rows, the same on a desktop and a phone; the count says "4 notes here · 16 in all"; the top of the vault says Vault, not Notebook; the field for a new note starts with a + and says "New note…"; every note has an icon, so the titles line up; tags everywhere are grey chips with a dot in their colour, as in the sidebar; and a phone's notebook tiles show how many notes they hold.

## 0.42.0

- The sidebar reads more clearly: Capture has its own inbox icon instead of a second +, and its tooltip says what it does; a notebook's tile in the list counts every note inside it, as its row in the sidebar does, and a list with notebooks in it adds how many notes it holds in all; the open notebook or place is marked by an accent bar; Notebooks, Recent and Tags have the same headings, and each folds from the keyboard too; tags are quiet grey chips with a coloured dot; Recent sits above Tags; and Files has a files icon instead of the paperclip.

## 0.41.0

- The agenda reads more clearly: the line for now sits before what starts at that minute, with its time on a plate, and empty hours are one mark; the days' navigation is beside the title (the title opens Go to…, then Day · Week · Month and ‹ Today ›); tag filters and Archive are under one Filters button that counts the tags in use, so the agenda usually has no second bar; every day shows its date; red is only for what is due or late (priority A is grey, the now line blue); a tag a task takes from its note keeps its colour; the note's name under a task opens it; and a late task whose deadline is still ahead says when.

## 0.40.0

- Capture is one line, as a quick add: the date is read from the words (fri 14:00, завтра в 10:00, 24 nov), #tag tags the task and @ picks its note from a list that narrows as you type, each marked in the line in its colour; the + adds a priority or a deadline. Capture has its own button in the sidebar, Files moved to an icon at its foot, and the agenda lost Match, the Log switch (closed tasks always stay on their day), the calendar export and the grey line of keys.

## 0.39.0

- Capture makes only tasks: the note, meeting and journal templates are gone. The note a task belongs to is found by typing its name and picking it from the matches; left empty, the task belongs to no note.

## 0.38.1

- After updating on Android, sync copies tasks to the phone if it has never had them, instead of treating their absence as a deletion and removing them from other devices.

## 0.38.0

- Tasks live apart from the notes, in `.supstack/tasks.jsonl` (one task a line), each linked to a note by the note's `id:`. They show only in the agenda; deleting a note keeps its tasks, and the link works again if the note comes back. Boxes in a note are plain checklists again (open or done, no dates), left out of the agenda. A vault from an earlier version offers to move its dated, prioritised and in-progress tasks and its events out of the notes once, keeping a copy of each note in `.supstack/backup/`. The agenda can rename, delete and link tasks to notes and archive closed ones; Capture and Share can make a task with or without a note; git sync merges the tasks file task by task, Android included.

## 0.37.2

- On a phone, three notebook tiles fit a 360px list from the first paint, and an agenda row without a time keeps its date chip beside its tags. The demo vault no longer says «Not saved» twice, the colour property gets a palette icon, the agenda's tag chips say what they do, and Settings keeps one size when you switch sections.

## 0.37.1

- Thirteen small fixes from a close look at the page on desktop and phone: subtasks line up, headings fold tidily on narrow screens, the search bar and notebook tiles fit without cutting words, card previews and the demo notice read cleanly, agenda rows and the side panel line up, tags look the same everywhere, an empty search offers a way out, and Russian says «Повестка».

## 0.37.0

- Tables can be worked on as a whole: handles select rows and columns, a drag moves them, dragging across cells or Shift+arrows selects a block, and the bar above it inserts, aligns, sorts, clears or deletes it. Copy, cut and paste work on selections (including spreadsheet cells or a Markdown table), and on a phone a tap low in the last row edits its cell instead of adding a row.

## 0.36.9

- On desktop, opening a notebook with its own text shows that text beside the list of child notes instead of opening the first child.

## 0.36.8

- A note that starts or ends with a table: click or tap under the last table, or between the title and the first one, to write a paragraph there. Enter in the title and ↑ from a table's header row also open a line above it, and text typed right against a table no longer becomes a table row.

## 0.36.7

- Notes read lighter: the text is 14px instead of 16px, the note's title 30px instead of 40px, and the headings scale with them, as in Evernote. Inline code matches the text around it.

## 0.36.6

- Phone: a tapped button or row no longer stays highlighted, toasts wrap instead of cutting the message short, and the settings tabs wrap so About is no longer hidden off the edge. The agenda's Day/Week/Month switch fades at the edge when it scrolls.
- Easier to read: the primary button when pressed in dark mode, delete buttons in dark mode, and the text of a chip that is on. The sidebar's open tag and the Files "unused" filter show a check when on, and blue tags no longer look like the accent.
- Quick capture: labels line up and no longer run into their fields in Russian, Save stays in view when the window is zoomed in, and the date field's full syntax shows under it. Disabled menu items look disabled again.

## 0.36.5

- Task rows: in edit mode, away from the caret, dates show as the same chips as in reading view ("Tomorrow" with the repeat icon) and `[#A]` as the A badge; the caret brings back the Markdown of just the line it is in. In reading view a wrapped task title continues under its text, not under the box, and on a phone the fold arrow has its own tap area apart from the box.
- Phone sync: a sync that stopped partway no longer misses a note that the other device changed to text of the same length.

## 0.36.4

- Icons in the notebook's bar, the note's header and its toolbar are one size: 16px on a desktop, 20px with a full tap area on a phone. On a narrow note, Done is a blue check instead of a filled blue square.

## 0.36.3

- The note's header: the edit pencil and ⋮ are new icons at one size with a full tap area on a phone, and the side panel opens with the same panel icon on a phone as on a desktop (no more "i").

## 0.36.2

- Looks: hover changes ease in one speed, a press answers at once, the floating "demo vault" notice has a border and shadow,
  the properties panel's tag field and add button line up with the values, and `npm run visual` checks six key screens.
- Phone: the note's top bar shows a back arrow and the note's full name, the Edit pencil looks like the icons beside it, and the title sits higher. Agenda: empty days use the same heading type as the others, only quieter, and the filter chips have more room under the toolbar.
