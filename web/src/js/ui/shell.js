/* =========================================================
   App shell
   ========================================================= */
import { ft, fvt, LANG, setLang, st, t, ut, wt } from "../core/i18n.js";
import { on } from "../services/events.js";
import { board, editor, graph, S, saveUI, setGraph, tree, UI, vault } from "../services/state.js";
import { buildGraph, isNotebook, persistBoard, readVault, saveSettings } from "../services/vault.js";
import { undo } from "../services/save.js";
import { runSync, stopSync, sync, syncAvailable, syncBoot } from "../services/sync.js";
import { upd } from "../services/updates.js";
import { lsGet, lsSet } from "../services/storage.js";
import { $, h, ic, iconBtn, keyName, keyText } from "./dom.js";
import { defaultEcho, echo, Menu, notice, openLayer, promptModal, suggestModal } from "./ui.js";
import { createCard, promptAddTag, promptNotebook, quickOpen, saveCurrentView, tagTargets, togglePin } from "./actions.js";
import { goBack, goForward, patchBoard, renderBoard, setTarget, toggleSearch } from "./board.js";
import { expandTo, notesButton, renderTree, renderTreeSoft, revealInTree } from "./tree.js";
import { closeEditor, openEditor, renderEditor, renderIdleEditor, syncEditorFromDisk, toggleSource } from "./editor.js";
import { renderEditorProps, toggleReading } from "./editor-toolbar.js";
import { pickVault, showWelcome } from "./welcome.js";
import { APP_ICON } from "./app-icon.js";
import { syncButton, syncSettingsBody, syncSettingsModal } from "./sync-panel.js";
import { openToday, outlineMenu, setFocusMode } from "./completion.js";
import { foldNote } from "./folding.js";
import { applyLayout, foldDrawer, sideIsDrawer, sideSetByHand } from "./layout.js";
import { filesButton, openFilesView } from "./files.js";
import { aboutBody } from "./about.js";
import { inspectorShown, toggleInspector } from "./inspector.js";

export function applyTheme() {
  const dark = UI.theme === "dark" || (UI.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  // the swap is instant: transitions are off while the new colours are worked out, so no button or chip fades between the themes
  const root = document.documentElement;
  root.classList.add("is-theming");
  document.body.classList.toggle("theme-dark", dark);
  document.body.classList.toggle("theme-light", !dark);
  void document.body.offsetHeight;
  root.classList.remove("is-theming");
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
export function applyLanguage() {
  const pref = UI.lang !== "auto" ? UI.lang : S.language && S.language !== "auto" ? S.language : (navigator.language || "en").slice(0, 2);
  setLang(pref);
  document.documentElement.lang = LANG;
}
export function setSide(open) {
  // a drawer the layout put over the page closes without changing the setting (ui/layout.js)
  if (!open && sideIsDrawer()) { foldDrawer(); return; }
  UI.sideOpen = open;
  saveUI();
  sideSetByHand(open);
  $("#app").classList.toggle("side-closed", !open);
}
function showLoading(on) {
  $(".sn-loading")?.remove();
  if (on) document.body.append(h("div", { cls: "sn-loading" }, ic("sn-spin", "loader-2"), h("span", { text: t("indexing") })));
}
let refreshQueued = false;
export function refresh(o = {}) {
  if (refreshQueued) return;
  refreshQueued = true;
  requestAnimationFrame(() => {
    refreshQueued = false;
    setGraph(buildGraph());
    patchBoard();
    renderTreeSoft();
    if (editor.path) {
      if (!vault.notes.has(editor.path)) renderEditor();
      else if (!o.keepEditor && !editor.dirty) syncEditorFromDisk();
      else renderEditorProps();
    }
  });
}
function commandList() {
  const c = [];
  // on: a setting this command switches, or the board's current sort; the palette ticks it
  let group = null;
  const section = (name) => { group = name; };
  const add = (title, icon, run, key, on) => c.push({ title, icon, keys: key ? key.split("+") : null, run, checked: !!on, group });
  section(t("cmdGroupGo"));
  add(t("goToNote"), "search", quickOpen, "Ctrl+O");
  add(wt("todayHint"), "calendar-days", openToday, "Ctrl+Shift+D");
  add(t("allCards"), "home", () => setTarget(null));
  if (board.target) add(t("toParent"), "arrow-up", () => { const ps = graph.parentsOf(board.target).filter((p) => graph.has(p)); setTarget(ps[0] ?? null); }, "Alt+↑");
  add(t("back"), "arrow-left", goBack, "Alt+←");
  add(fvt("files"), "files", () => openFilesView(), "Ctrl+Shift+E");
  if (editor.path) section(t("cmdGroupNote"));
  if (editor.path) { add(ft("foldAll"), "chevrons-down-up", () => foldNote(true)); add(ft("unfoldAll"), "chevrons-up-down", () => foldNote(false)); }
  if (editor.path) {
    // the note's header has only Edit / Done and ⋮: what was a button there is a command here too
    add(wt("outline"), "table-of-contents", () => outlineMenu($("#editor .sn-editor-more") || $("#editor .sn-editor-head") || document.body));
    add(editor.mode === "read" ? t("editingView") : t("readingView"), editor.mode === "read" ? "pencil" : "book-open", () => toggleReading(), "Ctrl+E");
    add(t("sourceMode"), "code-2", () => toggleSource(), null, editor.mode === "source");
  }
  section(t("cmdGroupList"));
  add(t("newCard"), "plus", async () => { const title = await promptModal(t("newCard")); if (title) createCard(title, board.target, "", { open: true }); });
  add(t("folderNew"), "folder-plus", () => promptNotebook(isNotebook(board.target) ? board.target : null));
  add(t("searchAndFilters").replace(/ \(.*\)$/, ""), "search", () => toggleSearch(true), "Ctrl+F");
  // one command for the four orders; the next step picks one, the current one ticked
  add(t("cmdSortPick"), "arrow-up-down", async () => {
    const orders = [["name", "sortName"], ["modified", "sortModified"], ["created", "sortCreated"]];
    const pick = await suggestModal({ placeholder: t("cmdSortPick"), items: orders.map(([v, k]) => ({ title: t(k), value: v, icon: "arrow-up-down", checked: board.sort === v })), current: board.sort });
    if (pick) { board.sort = pick.value; persistBoard(); renderBoard(); }
  });
  add(t("selectMode"), "check-square", () => { board.selectMode = !board.selectMode; if (!board.selectMode) board.selection.clear(); renderBoard(); }, null, board.selectMode);
  const tagPaths = tagTargets();
  if (tagPaths.length) add(t("menuAddTag"), "tag", () => promptAddTag(tagPaths), "Ctrl+Shift+T");
  add(t("saveView"), "bookmark-plus", saveCurrentView);
  if (board.target) add(t("pin"), "pin", () => togglePin(board.target), null, S.pinned.includes(board.target));
  add(t("revealCurrent"), "crosshair", () => revealInTree(board.target));
  add(t("collapseAll"), "chevrons-down-up", () => { tree.expanded.clear(); persistBoard(); renderTree(); });
  section(t("cmdGroupView"));
  add(wt("focus"), "focus", () => setFocusMode(!UI.focus), "Ctrl+Shift+F", UI.focus);
  if (editor.path) add(t("inspector"), "panel-right", () => toggleInspector(), null, inspectorShown());
  add(t("cmdSidebar"), "panel-left", () => setSide($("#app").classList.contains("side-closed")), "Ctrl+\\", !$("#app").classList.contains("side-closed"));
  add(t("cmdDark"), "moon", () => { const dark = document.body.classList.contains("theme-dark"); UI.theme = dark ? "light" : "dark"; saveUI(); applyTheme(); }, null, document.body.classList.contains("theme-dark"));
  section(t("cmdGroupApp"));
  add(t("undo"), "undo-2", undo, "Ctrl+Z");
  if (vault.fs.kind === "disk") add(t("reload"), "refresh-cw", async () => { await loadVault(vault.fs); notice(t("vaultReloaded")); });
  add(t("openOther"), "folder-open", pickVault);
  add(t("settings"), "settings", settingsModal);
  add(t("hotkeys"), "keyboard", hotkeysModal, "?");
  if (syncAvailable()) {
    add("Git: " + st("cmdNow"), "git-branch", () => runSync());
    add("Git: " + st("cmdSettings"), "settings-2", syncSettingsModal);
  }
  return c;
}
/** The palette lists the last few commands run first (by title, kept per device). */
const RECENT_KEY = "sn-cmd-recent", RECENT_MAX = 5;
export async function commandPalette() {
  const all = commandList();
  const recent = lsGet(RECENT_KEY, []).map((title) => all.find((c) => c.title === title)).filter(Boolean);
  const items = [...recent.map((c) => ({ ...c, group: t("cmdRecent") })), ...all.filter((c) => !recent.includes(c))];
  const pick = await suggestModal({ placeholder: t("cmdPalette"), items });
  if (!pick) return;
  lsSet(RECENT_KEY, [pick.title, ...lsGet(RECENT_KEY, []).filter((x) => x !== pick.title)].slice(0, RECENT_MAX));
  pick.run();
}
export function wbBtn(iconName, label, onClick, cls = "", kbd = null) {
  const b = h("button", { cls: "sn-btn " + cls, type: "button", title: label }, iconName ? ic("", iconName) : null, h("span", { cls: "wb-label", text: label }), kbd ? h("kbd", { text: kbd }) : null);
  if (onClick) b.addEventListener("click", onClick);
  return b;
}
/** The button that opens the sidebar from a view's own bar; it shows only while the sidebar is closed (board.css) */
export function sideToggle() { return iconBtn("panel-left", t("toggleSidebar"), () => setSide(true), "sn-side-toggle"); }
/** A new note in the list on screen, its name asked first (Create › New note, the empty note column's buttons). */
export async function newNote() { const title = await promptModal(t("newCard")); if (title) createCard(title, board.target, "", { open: true }); }
function renderAll() {
  applyLanguage();
  const app = $("#app");
  app.replaceChildren();
  app.classList.toggle("side-closed", !UI.sideOpen || innerWidth <= 820);
  app.classList.toggle("focus-mode", !!UI.focus);
  document.documentElement.style.setProperty("--side-w", UI.sideW + "px");
  document.documentElement.style.setProperty("--editor-w", UI.editorW + "px");
  document.documentElement.style.setProperty("--list-w", (UI.listW || 360) + "px");
  // The sidebar, laid out as Harbor's: the app and the sidebar's close button; Go to note…; Create (a note, today's
  // note); Notes and Files; then the tree's sections (tree.js); at the foot sync, and the vault with
  // its menu (settings, shortcuts, commands, the theme, other vaults), where Harbor has the account.
  const theme = (v) => { UI.theme = v; saveUI(); applyTheme(); };
  const vaultMenu = (e) => {
    const m = new Menu();
    m.label(vault.fs.name);
    m.sep();
    m.add(t("settings"), "settings", () => settingsModal());
    m.add(t("hotkeys"), "keyboard", hotkeysModal);
    m.add(t("commands") + "…", "terminal", () => commandPalette());
    m.sep();
    m.label(t("setTheme"));
    m.add(t("themeLight"), "sun", () => theme("light"), { checked: UI.theme === "light" });
    m.add(t("themeDark"), "moon", () => theme("dark"), { checked: UI.theme === "dark" });
    m.add(t("themeAuto"), "monitor", () => theme("auto"), { checked: UI.theme === "auto" });
    m.sep();
    if (vault.fs.kind === "disk") m.add(t("reload"), "refresh-cw", async () => { await loadVault(vault.fs); notice(t("vaultReloaded")); });
    m.add(t("openOther"), "folder-open", () => pickVault());
    m.add(t("closeVault"), "log-out", async () => { closeEditor(); await stopSync(); vault.fs = null; showWelcome(); }, { warning: true });
    m.showAbove(e.currentTarget, { match: true });
  };
  // there is no top bar: search, Create, Files, sync, settings and the vault live in the sidebar,
  // and each view's own bar opens the sidebar when it is closed (sideToggle)
  const brand = h("div", { cls: "sb-brand" },
    h("span", { cls: "sb-brand-name" }, h("img", { cls: "sb-brand-icon", src: APP_ICON, alt: "", width: "20", height: "20" }), h("span", { text: "Supstack" })),
    iconBtn("panel-left-close", t("toggleSidebar"), () => setSide(false), "sb-collapse"));
  // finding a note by its name; searching the text is the list's own (its magnifier, Ctrl+F)
  const search = h("button", { cls: "sb-search", type: "button", title: t("goToNote") + " · " + keyText("Ctrl+O") }, ic("", "search"), h("span", { cls: "wb-label", text: t("goToNote") }),
    h("kbd", { cls: "sb-key", "aria-hidden": "true", text: keyText("Ctrl+O") }));
  search.addEventListener("click", () => quickOpen());
  // Create, as Harbor's: one blue button whose menu, as wide as it, makes a note or opens today's note
  const create = h("button", { cls: "sn-btn sb-new", type: "button", "aria-haspopup": "menu" }, ic("", "plus"), h("span", { cls: "wb-label", text: t("create") }), ic("sb-new-caret", "chevron-down"));
  create.addEventListener("click", (e) => {
    const m = new Menu();
    m.add(t("newShort"), "file-text", newNote, { hint: t("createNoteHint") });
    m.add(t("folderNew"), "folder-plus", () => promptNotebook(isNotebook(board.target) ? board.target : null));
    m.add(t("todayShort"), "calendar-days", () => openToday(), { hint: t("createTodayHint") });
    m.showBelow(e.currentTarget, { match: true });
  });
  const sideHead = h("div", { cls: "sb-head" }, brand, search, create);
  // Notes (the whole vault, with its count) and Files: the places, as Harbor's Notes and Files
  const sideNav = h("nav", { cls: "sb-nav", "aria-label": t("tabbar") }, notesButton(), filesButton());
  // a demo or a copy says so under the vault's name, where Harbor has the account's address
  const standing = defaultEcho();
  const note = vault.fs.kind === "demo" ? t("demoShort") : vault.fs.kind === "copy" ? t("copyShort") : "";
  const account = h("button", { cls: "sb-account", type: "button", "aria-haspopup": "menu", "aria-label": t("vaultMenu"), title: standing ? vault.fs.name + " — " + standing : vault.fs.name },
    h("span", { cls: "sb-avatar", text: (vault.fs.name || "S").trim().charAt(0).toUpperCase() }),
    h("span", { cls: "sb-account-text" }, h("span", { cls: "sb-account-name", text: vault.fs.name }), h("span", { cls: "sb-account-sub" + (note ? " is-unsaved" : ""), text: note || t("vaultLabel") })),
    ic("wb-caret", "chevrons-up-down"));
  account.addEventListener("click", vaultMenu);
  const foot = h("div", { cls: "sb-foot" }, h("nav", { cls: "sb-nav is-foot", "aria-label": t("vaultLabel") }, syncButton()), account);
  const side = h("div", { cls: "sn-side" }, sideHead, sideNav, h("div", { cls: "sn-outline", id: "tree" }), foot);
  const sideRes = h("div", { cls: "sn-resizer is-side" });
  makeResizer(sideRes, (dx, start) => { UI.sideW = Math.max(180, Math.min(520, start + dx)); document.documentElement.style.setProperty("--side-w", UI.sideW + "px"); }, () => UI.sideW);
  const main = h("div", { cls: "sn-main win" }, h("div", { cls: "sn-board-host" }, h("div", { id: "board", cls: "sn-board", tabindex: "0" })));
  const edRes = h("div", { cls: "sn-resizer is-editor" });
  // the same handle sizes the note beside the board, or, in the list of notes, the list beside the note
  const sideNow = () => (document.getElementById("app").classList.contains("side-closed") ? 0 : UI.sideW);
  const listing = () => document.getElementById("app").classList.contains("notes-layout");
  makeResizer(edRes, (dx, start) => {
    if (listing()) { UI.listW = Math.max(260, Math.min(innerWidth - 420 - sideNow(), 640, start + dx)); document.documentElement.style.setProperty("--list-w", UI.listW + "px"); return; }
    UI.editorW = Math.max(340, Math.min(innerWidth - 440 - sideNow(), start - dx)); document.documentElement.style.setProperty("--editor-w", UI.editorW + "px");
  }, () => (listing() ? UI.listW || 360 : UI.editorW));
  const ed = h("div", { cls: "sn-editor win", id: "editor" });
  const scrim = h("div", { cls: "sn-side-scrim", onClick: () => setSide(false) });
  const frame = h("div", { cls: "wb-frame" }, side, scrim, sideRes, renderIslands(), main, edRes, ed);
  app.append(frame, tabBar());
  renderIdleEditor(); // the note's column waits with its "Select a note" until a note opens (it does, below, when one was open)
  echo(defaultEcho(), { keep: true });
  expandTo(board.target); // a vault reopens on its last list: the tree shows that notebook too
  renderTree();
  renderBoard(true);
  applyLayout();
}
/** The islands over the list and the note on a desktop (after Sencillo; app.css hides them on a phone): Back and
   Forward, the search pill that finds a note by its name (/ or Ctrl+O) in the middle, New note at the right. While the
   sidebar is closed its opener leads the first island. No bar under them: they float on the page. */
function renderIslands() {
  const back = iconBtn("chevron-left", t("back"), () => goBack(), "sn-island-btn");
  back.id = "isl-back"; back.disabled = !board.history.length;
  const fwd = iconBtn("chevron-right", t("forward"), () => goForward(), "sn-island-btn");
  fwd.id = "isl-fwd"; fwd.disabled = !board.future.length;
  const open = iconBtn("panel-left", t("toggleSidebar"), () => setSide(true), "sn-island-btn sn-island-side");
  const search = h("button", { cls: "sn-island-search", type: "button", title: t("goToNote") + " · / · " + keyText("Ctrl+O"), "aria-keyshortcuts": "/" },
    ic("", "search"), h("span", { cls: "wb-label", text: t("goToNote") }), h("kbd", { cls: "sb-key", "aria-hidden": "true", text: "/" }));
  search.addEventListener("click", () => quickOpen());
  const add = h("button", { cls: "sn-island-new", type: "button", title: t("newShort") }, ic("", "plus"), h("span", { cls: "wb-label", text: t("newShort") }));
  add.addEventListener("click", () => newNote());
  return h("div", { cls: "sn-islands" },
    h("div", { cls: "sn-island", role: "group", "aria-label": t("back") + " / " + t("forward") }, open, back, fwd),
    search,
    h("div", { cls: "sn-island is-end" }, add));
}
/** The phone's bottom bar (shown only on touch screens, see app.css): the board, finding a card by name, and a new note.
   It slides away while a list scrolls down and comes back when it scrolls up. */
function tabBar() {
  const tab = (id, icon, label, run) => h("button", { cls: "sn-tab", type: "button", dataset: { tab: id }, "aria-label": label, onClick: run }, ic("", icon), h("span", { text: label }));
  const bar = h("nav", { cls: "sn-tabbar", "aria-label": t("tabbar") },
    tab("board", "notebook", t("tabBoard"), () => { closeEditor(); setTarget(null); }),
    tab("search", "search", t("tabSearch"), () => quickOpen()),
    tab("new", "plus", t("newShort"), async () => { const title = await promptModal(t("newCard")); if (title) createCard(title, board.target, "", { open: true }); }));
  const last = new WeakMap();
  document.addEventListener("scroll", (e) => {
    const el = e.target === document ? document.scrollingElement : e.target;
    if (!(el instanceof Element)) return;
    const y = el.scrollTop, prev = last.get(el) ?? y;
    last.set(el, y);
    if (Math.abs(y - prev) < 6) return;
    bar.classList.toggle("is-hidden", y > prev && y > 40);
  }, true);
  return bar;
}
function makeResizer(el, onMove, getStart) {
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const x0 = e.clientX, start = getStart();
    el.classList.add("is-dragging");
    el.setPointerCapture(e.pointerId);
    const move = (ev) => onMove(ev.clientX - x0, start);
    const up = () => { el.classList.remove("is-dragging"); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); saveUI(); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  });
}
/** Settings, one tab per group. `tab` picks the tab (the last one used otherwise); with the dialog open it just switches to it. */
let settingsOpen = null;
/** Settings: sections in a list on the left (with a search over all of them), their options on the right, in groups
   of rows on cards. Opening it again while it is open switches the section. */
export function settingsModal(tab) {
  if (settingsOpen) { settingsOpen(tab); return; }
  const panel = h("div", { cls: "modal mod-settings" });
  const leaveTab = () => { sync.panel = null; upd.view = null; };
  // on a narrow screen a section is a page over the list of sections (spec UI-17): Escape and Android's Back go back to the list first
  const backKey = (e) => { if (e.key === "Escape" && pageShown()) { e.preventDefault(); e.stopImmediatePropagation(); backToList(); } };
  document.addEventListener("keydown", backKey, true); // before the dialog's own Escape, which closes it
  const close = openLayer(panel, () => { document.removeEventListener("keydown", backKey, true); leaveTab(); settingsOpen = null; renderAll(); if (editor.path) openEditor(editor.path, { keepCaret: true }); });
  const item = (name, desc, control) => h("div", { cls: "setting-item" }, h("div", { cls: "setting-item-info" }, h("div", { cls: "setting-item-name", text: name }), desc ? h("div", { cls: "setting-item-description", text: desc }) : null), h("div", { cls: "setting-item-control" }, control));
  const heading = (text) => h("h3", { cls: "sn-set-heading", text });
  const select = (value, options, onChange) => { const s = h("select", {}, options.map(([v, l]) => h("option", { value: v, text: l, selected: String(v) === String(value) }))); s.addEventListener("change", () => onChange(s.value)); return s; };
  const text = (value, ph, onChange, type = "text") => { const i = h("input", { type, value: String(value ?? ""), placeholder: ph || "" }); i.addEventListener("change", () => onChange(i.value)); return i; };
  const toggle = (value, onChange) => {
    const c = h("div", { cls: "checkbox-container" + (value ? " is-active" : ""), role: "switch", tabindex: "0", "aria-checked": String(!!value) });
    const flip = () => { const on = c.classList.toggle("is-active"); c.setAttribute("aria-checked", String(on)); onChange(on); };
    c.addEventListener("click", flip);
    c.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } });
    return c;
  };
  const save = () => { saveSettings(); setGraph(buildGraph()); };
  // where the board's options are kept; nothing to say before a vault is open (Appearance opens without one)
  const storedIn = () => (vault.fs ? h("p", { cls: "sn-set-note", text: vault.fs.kind === "disk" ? t("settingsShared") : t("settingsLocal") }) : null);
  const sections = [
    // one section for how things look: the interface (language, theme), then the board's defaults
    ["appearance", t("sectionAppearance"), "palette", "options", () => [
      heading(t("setGroupUi")),
      item(t("setLanguage"), null, select(UI.lang, [["auto", "Auto"], ["en", "English"], ["ru", "Русский"]], (v) => { UI.lang = v; saveUI(); applyLanguage(); close(); settingsModal("appearance"); })),
      item(t("setTheme"), null, select(UI.theme, [["auto", t("themeAuto")], ["light", t("themeLight")], ["dark", t("themeDark")]], (v) => { UI.theme = v; saveUI(); applyTheme(); })),
      item(t("setOpenNotes"), null, select(UI.openNotes === "edit" ? "edit" : "read", [["read", t("openRead")], ["edit", t("openEdit")]], (v) => { UI.openNotes = v; saveUI(); })),
      heading(t("setGroupView")),
      item(t("setDefaultSort"), null, select(S.defaultSort,
        [["name", t("sortName")], ["modified", t("sortModified")], ["created", t("sortCreated")]],
        (v) => { S.defaultSort = v; save(); })),
      item(t("setMaxCards"), null, text(S.maxCards, "1000", (v) => { const n = Number(v); if (Number.isFinite(n) && n > 0) { S.maxCards = Math.floor(n); save(); } }, "number")),
      storedIn(),
    ]],
    ["keys", t("hotkeys"), "keyboard", "options", () => [
      ...hotkeyGroups().flatMap(([name, rows]) => [heading(name), ...rows.map(([k, d]) => item(keyText(d), null, k))]),
    ]],
    syncAvailable() && ["sync", "Git", "git-branch", "app", () => syncSettingsBody(item, toggle, heading)],
    ["about", ut("about"), "info", "app", () => aboutBody(item, toggle)],
  ].filter(Boolean);
  // consecutive rows become one card; headings, notes and buttons sit between the cards
  const cards = (nodes) => {
    const out = [];
    let card = null;
    for (const n of nodes.flat().filter(Boolean)) {
      if (n.classList?.contains("setting-item")) { if (!card) out.push((card = h("div", { cls: "sn-set-group" }))); card.append(n); }
      else { card = null; out.push(n); }
    }
    return out;
  };
  const search = h("input", { cls: "sn-set-search", type: "search", placeholder: t("setSearch"), "aria-label": t("setSearch"), spellcheck: "false", autocomplete: "off", autocapitalize: "off", autocorrect: "off", enterkeyhint: "search" });
  const nav = h("div", { cls: "sn-set-tabs", role: "tablist", "aria-orientation": "vertical" });
  const body = h("div", { cls: "sn-set-body", role: "tabpanel" });
  const narrow = () => matchMedia("(max-width: 720px)").matches;
  const pageTitle = h("h2", { cls: "sn-set-page-title" });
  const backBtn = h("button", { cls: "sn-set-back", type: "button", "aria-label": t("back") + " · " + t("settings"), onClick: () => backToList() }, ic("", "chevron-left"), h("span", { text: t("settings") }));
  const page = h("div", { cls: "sn-set-page" }, h("div", { cls: "sn-set-page-head" }, backBtn, pageTitle), body);
  const layout = h("div", { cls: "sn-set-layout" });
  const pageShown = () => narrow() && layout.classList.contains("is-page");
  const backToList = () => { layout.classList.remove("is-page"); page.style.transform = ""; buttons.get(UI.settingsTab)?.focus({ preventScroll: true }); };
  const buttons = new Map();
  const mark = (id) => { for (const [k, b] of buttons) { b.classList.toggle("is-active", k === id); b.setAttribute("aria-selected", String(k === id)); b.tabIndex = k === id ? 0 : -1; } };
  const show = (id) => {
    if (id === "board") id = "appearance"; // the board options moved into Appearance: old links and a remembered tab land there
    const sec = sections.find((x) => x[0] === id) || sections[0];
    leaveTab();
    if (search.value) search.value = "";
    body.replaceChildren(...cards(sec[4]()));
    body.scrollTop = 0;
    pageTitle.textContent = sec[1];
    layout.classList.remove("is-searching");
    layout.classList.add("is-page");
    mark(sec[0]);
    buttons.get(sec[0]).scrollIntoView?.({ block: "nearest", inline: "nearest" });
    if (UI.settingsTab !== sec[0]) { UI.settingsTab = sec[0]; saveUI(); }
  };
  // the search looks through every section's rows by name and description
  const find = () => {
    const q = search.value.trim().toLowerCase();
    if (!q) { show(UI.settingsTab); if (narrow()) layout.classList.remove("is-page"); return; }
    leaveTab();
    layout.classList.add("is-searching"); // on a narrow screen the results take the list's place under the field
    layout.classList.remove("is-page");
    const out = [];
    for (const [, label, , , make] of sections) {
      const hits = make().flat().filter((n) => n?.classList?.contains("setting-item") && n.textContent.toLowerCase().includes(q));
      if (hits.length) out.push(heading(label), ...hits);
    }
    body.replaceChildren(...(out.length ? cards(out) : [h("p", { cls: "sn-set-note", text: t("setNoMatch") })]));
    body.scrollTop = 0;
    mark(null);
  };
  search.addEventListener("input", find);
  search.addEventListener("keydown", (e) => { if (e.key === "Escape" && search.value) { e.stopPropagation(); search.value = ""; find(); } });
  let group = null;
  for (const [id, label, icon, grp] of sections) {
    if (grp !== group) { group = grp; nav.append(h("div", { cls: "sn-set-nav-group", text: t(grp === "app" ? "setGroupApp" : "setGroupOptions") })); }
    const b = h("button", { cls: "sn-set-tab", type: "button", role: "tab", onClick: () => show(id) }, ic("sn-set-tab-icon", icon), h("span", { text: label }), ic("sn-set-tab-go", "chevron-right"));
    buttons.set(id, b);
    nav.append(b);
  }
  // arrow keys move between sections
  nav.addEventListener("keydown", (e) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = sections.findIndex((x) => x[0] === UI.settingsTab), n = sections.length;
    const next = sections[(i + d + n) % n][0];
    show(next);
    buttons.get(next).focus();
  });
  const side = h("div", { cls: "sn-set-side" }, h("div", { cls: "sn-set-search-row" }, ic("sn-set-search-icon", "search"), search), nav);
  layout.append(side, page);
  swipeBack(page, () => pageShown(), backToList);
  panel.append(iconBtn("x", t("close"), () => close(), "modal-close"), h("div", { cls: "modal-title", text: t("settings") }), layout);
  settingsOpen = (id) => show(id || UI.settingsTab);
  show(tab || UI.settingsTab);
  if (!tab && narrow()) layout.classList.remove("is-page"); // opened plainly on a phone: the list of sections first
}
/** A page that slides back to the list under it: a finger from its left edge drags it to the right, and past a third of
   its width, let go, it goes back; short of that it springs back into place. */
function swipeBack(page, active, back) {
  let drag = null;
  page.addEventListener("touchstart", (e) => {
    const r = page.getBoundingClientRect(), x = e.touches[0].clientX;
    drag = active() && e.touches.length === 1 && x - r.left < 28 ? { x0: x, y0: e.touches[0].clientY, dx: 0, on: false, w: r.width } : null;
  }, { passive: true });
  page.addEventListener("touchmove", (e) => {
    if (!drag) return;
    const dx = e.touches[0].clientX - drag.x0, dy = Math.abs(e.touches[0].clientY - drag.y0);
    if (!drag.on && (dx < 8 || dy > dx)) { if (dy > 12) drag = null; return; }
    drag.on = true; drag.dx = Math.max(0, dx);
    page.classList.add("is-dragging");
    page.style.transform = `translateX(${drag.dx}px)`;
  }, { passive: true });
  const end = () => {
    if (!drag) return;
    const { on, dx, w } = drag;
    drag = null;
    page.classList.remove("is-dragging");
    if (on && dx > w / 3) back();
    page.style.transform = "";
  };
  page.addEventListener("touchend", end, { passive: true });
  page.addEventListener("touchcancel", end, { passive: true });
}
/** Every keyboard shortcut: [keys, what it does]. */
/** The shortcuts by what they work in (spec UI-28): [heading, [[keys, what they do]]]; an action with two shortcuts is one row. */
function hotkeyGroups() {
  const kb = (...keys) => h("span", { cls: "suggestion-keys" }, keys.map((k) => h("kbd", { text: keyName(k) })));
  const or = (...alts) => h("span", { cls: "sn-keys-or" }, alts.flatMap((a, i) => (i ? [h("span", { cls: "sn-or", text: t("keysOr") }), a] : [a])));
  return [
    [t("keysGroupGeneral"), [[or(kb("Ctrl", "P"), kb("Alt", "X")), t("k_palette")], [or(kb("/"), kb("Ctrl", "O")), t("k_open")], [kb("Ctrl", "F"), t("k_find")], [kb("Ctrl", "Z"), t("k_undo")], [kb("Esc"), t("k_esc")],
      [kb("Ctrl", "Shift", "D"), wt("todayHint")], [kb("Ctrl", "Shift", "E"), fvt("filesHint")]]],
    [t("keysGroupList"), [[kb("click"), t("k_click")], [kb("dbl-click"), t("k_dbl")], [kb("←", "↑", "→", "↓"), t("k_arrows")], [kb("Enter"), t("k_enter")], [kb("Alt", "↑"), t("k_parent")], [kb("Alt", "←"), t("k_back")], [kb("Alt", "→"), t("forward")],
      [kb("Shift", "Enter"), t("k_shiftEnter")], [kb("Ctrl", "Enter"), t("k_modEnter")], [kb("Space"), t("k_space")], [kb("Shift", "click"), t("k_shiftClick")], [kb("Ctrl", "A"), t("k_selectAll")],
      [kb("Delete"), t("k_delete")], [kb("a…z"), t("k_type")], [kb("Ctrl", "Alt"), t("k_drag")]]],
    [t("keysGroupNote"), [[kb("Ctrl", "E"), t("k_reading")], [or(kb("[["), kb("Ctrl", "L")), t("k_link")], [kb("/"), wt("slashHint")], [kb("#"), wt("tagsSection")],
      [kb("Ctrl", "Shift", "T"), t("menuAddTag").replace("…", "")], [kb("Ctrl", "Shift", "F"), wt("focus")], [kb("Ctrl", "Enter"), t("k_box")]]],
  ];
}
/** The keyboard shortcuts are a section of the settings. */
export function hotkeysModal() { settingsModal("keys"); }

/** Open a vault: read it (services/vault.js readVault), then show it and start syncing. */
export async function loadVault(fs) {
  showLoading(true);
  try {
    await readVault(fs);
    applyLanguage();
    closeEditor(true);
    $("#welcome")?.remove();
    renderAll();
    $("#board")?.focus();
    syncBoot();
  } finally { showLoading(false); }
}
on("changed", () => refresh());
