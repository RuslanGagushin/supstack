# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person keeping their own Markdown notes, usually someone whose notes already live in a folder they own — often the same folder Obsidian, another editor, Git or Syncthing also touch. They read and write on their own Windows or macOS machine and on an Android phone, and the job is to jot, find and read notes quickly on either, with the vault staying a plain, portable folder.

## Product Purpose

Supstack shows a folder of Markdown notes (a *vault*) as notebooks — a list of notes with the open note beside it — and syncs that vault between the person's devices with Git. Success means they can capture and read notes anywhere they are, and the vault remains a folder of ordinary `.md` files they could walk away with.

## Positioning

The hierarchy is the filesystem and the editor edits the file in place: a notebook is a folder, a stack is a folder of folders, tags cut across them, and Markdown renders around the caret while the bytes on disk stay plain Markdown. Git sync is built into the app, so a neighbouring notes app with its own account, database or sync service could not truthfully claim the same result — the same folder keeps working in Obsidian, any editor, Git and Syncthing.

## Operating Context

- The vault is a plain folder of `.md` files. Supstack's own folders: `attachments/` for pasted, dropped and uploaded files, and `daily notes/YYYY-MM-DD.md`. Vault settings (pins, saved views, list options) live in `.supstack/settings.json`; app settings and fold state live per installation.
- Git sync: the vault folder is a repository; the person sets an HTTPS remote and a personal access token in Settings › Git. The token never enters the vault (OS keychain on desktop, app-private storage on Android); conflicting edits are kept side by side as `Note (conflict …).md`; a `.gitignore` for `.trash` and temporary files is created on first sync.
- Changes made outside the app are expected: the vault folder is watched on Windows and macOS, and swept periodically on Android and in a browser.
- Shells: Tauri 2 on Windows 10/11 (WebView2), macOS 11+ (Apple Silicon) and Android 7+ (64-bit ARM); the Windows installer is about 10 MB. The interface is one hand-written HTML page with ES modules in three layers (`core/` → `services/` → `ui/`), bundled by `scripts/page.mjs`.
- Desktop habits are Emacs-flavoured: a minibuffer with key hints, and most actions have shortcuts. On Android the list fills the screen, a note opens over it, the sidebar is a drawer, and the system Back button closes the editor, menus and dialogs before leaving the app.
- Updates come from GitHub Releases: the desktop apps check at start and twice a day and install signed updates only after asking; Android cannot update its own APK and opens the new APK's download instead.
- Development and review: `npm run dev` for the desktop app, `npm test` runs the real page in headless Chrome on an in-memory vault plus unit tests and the layer check. `docs/design-system.md` is the visual authority and the tests enforce it.

## Capabilities and Constraints

Confirmed capabilities: notebooks as folders and stacks, tags across them; a CodeMirror 6 live-preview editor with callouts, tables, checklists, embeds three levels deep, source mode, focus and full-width modes; reading mode with an optional note panel (properties, checklist progress, outline, links, word count, dates, file); search with `+tag`/`-tag` filters and ranked results; saved views, sorting, quick capture, drag-and-drop moves, select mode and undo; Sync now plus automatic sync; Share to Supstack on Android; light and dark themes following the system; English and Russian interface strings; a built-in demo vault that saves nothing.

Constraints that later work must respect:

- Checklist boxes in notes stay (`- [ ]`, `- [x]`), but task management, the agenda, reminders and the Android task widget are gone since 0.51 and belong to a separate app. A vault's older `.supstack/tasks.jsonl` is left untouched and still synced by Git; Org markup left in a note shows as the note's text.
- Notes are plain `.md` files in plain folders. The app never moves a note by itself, and every feature must leave the vault usable by other tools.
- The interface ships in English and Russian; no other locales are promised.
- No iOS or iPadOS support yet: Tauri could build it, but the vault plugin has no iOS side. The macOS app is Apple Silicon only and not notarized. Android keeps the repository in app-private storage and copies it to and from the chosen folder on every sync, so the vault takes space twice there.
- Undecided: whether iOS/iPadOS will ever be supported.

## Brand Commitments

- The product is named **Supstack**; `icon.png` is the source of every app icon.
- MIT licence, free and open source, with no account or cloud service of its own.
- The incumbent visual system — recorded as tokens in `DESIGN.md` and narrated in `docs/design-system.md`, with the tests that hold styles to them — is binding authority for later design work. It is recorded there, not restated here: one palette defined twice for light and dark, five type sizes, hairlines rather than shadows, the accent for the interface's own state and colour for content.
- The written record (README, CHANGELOG, UI strings) is plain, concrete and exact: it names the action and says what happens, without marketing adjectives. The CHANGELOG is one line per release.

## Evidence on Hand

- The README's feature description and its screenshots in `docs/screenshots/`, taken from the built-in demo vault with `npm run screenshots`; `npm run visual` compares five key screens with their references.
- `docs/design-system.md`, `CONTRIBUTING.md`, `CHANGELOG.md` (one line per release since the beginning) and `RELEASING.md`.
- A demo vault in the tests, used as the working example for screenshots and visual checks.
- No testimonials, customer logos, press coverage, benchmarks, pricing or public marketing site exist in the repository. Later work must not invent any.

## Product Principles

1. **The vault is the truth.** Every feature has to leave plain `.md` files in plain folders that Obsidian, an editor, Git and Syncthing still understand; the app never takes ownership of the notes.
2. **Folders are the structure.** A notebook is a folder and a stack is a folder of folders; tags are the only cross-cutting layer, so do not invent a parallel tree, order or parent system.
3. **Sync must not lose text.** Conflicts are kept side by side, task files from older versions are never rewritten, and the token never enters the vault.
4. **Small, native and quick.** A Tauri shell, an installer around 10 MB, keyboard-first on desktop and one-hand reachable on Android; performance on large vaults is a feature, not a polish item.
5. **One system, enforced.** A new colour, size, spacing, radius, shadow or duration is a variable in `base.css` first, and the tests are the definition of done — consistency is measured, not aspirational.

## Accessibility & Inclusion

- Every text is measured against its background in both themes (4.5:1, 3:1 for large text), and every Tab stop must show its focus; defects are treated as bugs.
- Reduced motion is honoured: nothing slides, turns or spins, and scrolls jump.
- Touch targets keep a 40px minimum; screen readers get the note's title and text named and each list row described.
- Interaction works with the keyboard alone on desktop: arrows navigate lists, trees and menus, and the minibuffer has key hints.
