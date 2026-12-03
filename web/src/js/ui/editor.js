/* =========================================================
   Editor pane (the note, beside the board)
   ========================================================= */
import { t, wt } from "../core/i18n.js";
import { baseName, debounce } from "../core/util.js";
import { splitNote } from "../core/frontmatter.js";
import { on } from "../services/events.js";
import { board, editor, graph, UI, vault } from "../services/state.js";
import { makeComparator } from "../services/vault.js";
import { conflictPath, writeRaw } from "../services/save.js";
import { syncHook } from "../services/sync.js";
import { $, $$, h, ic, iconBtn } from "./dom.js";
import { Menu, notice } from "./ui.js";
import { renderMarkdown, wireRendered } from "./markdown.js";
import { renameCard } from "./actions.js";
import { cardMenu, syncRowStates } from "./cards.js";
import { cardSig, setTarget } from "./board.js";
import { liveOpenAt, livePageDown, livePreviewExtensions, liveTa, liveText, refreshLiveEmbeds, renderLive, wireLive } from "./live-preview.js";
import { editorTable, editorTableOp, tableMenu } from "./table-editor.js";
import { editorKeys, renderEditorProps, renderEdToolbar, toggleReading, updateEdToolbar } from "./editor-toolbar.js";
import { downloadNote, updateFmtBar } from "./format-bar.js";
import { newNote, refresh } from "./shell.js";
import { applyLayout } from "./layout.js";
import { markOpenInTree } from "./tree.js";
import { ac, acClose, acUpdate, caretRect, outlineMenu, setFocusMode, wireEditorFiles } from "./completion.js";
import { applyInspector, inspectorPanel, toggleInspector } from "./inspector.js";
import { renderPad } from "./keypad.js";

export const scheduleSave = debounce(() => saveEditor(), 600);
export function openEditor(path, o = {}) {
  if (!vault.notes.has(path)) return;
  if (editor.path && editor.path !== path && editor.dirty) saveEditor();
  if (editor.path !== path) editor.propsCollapsed = true;
  // a note opens for reading (or as Settings › Open notes says); `edit` is an intent to write — a double click, Enter,
  // a new note, today's note — and opens it for editing, also when it is already open to read
  if (o.edit) { if (editor.mode !== "source" || o.keepMode !== true) editor.mode = "edit"; }
  else if (editor.path !== path) editor.mode = UI.openNotes === "edit" ? "edit" : "read";
  // a note opens beside the list of notes; from the files, which have no list beside it, as a page
  if (o.wide !== undefined) editor.wide = o.wide;
  else if (!editor.path) editor.wide = !!board.view;
  editor.path = path;
  if (editor.mode === "source" && o.keepMode !== true) editor.mode = "edit";
  $("#app").classList.remove("editor-idle");
  $("#app").classList.add("editor-open");
  $("#app").classList.toggle("editor-wide", editor.wide);
  applyLayout();
  renderEditor();
  $$(".sn-card.is-editing").forEach((c) => c.classList.remove("is-editing"));
  $$(`.sn-card[data-path="${CSS.escape(path)}"]`).forEach((c) => { c.classList.add("is-editing"); if (c.classList.contains("sn-row")) c.scrollIntoView({ block: "nearest" }); });
  syncRowStates();
  if (board.cardSigs) for (const p of [path, ...board.cardSigs.keys()]) if (board.cardSigs.has(p)) board.cardSigs.set(p, cardSig(p));
  markOpenInTree();
  if (o.focus === false) return;
  setTimeout(() => {
    const ta = $(".sn-editor-text");
    if (ta && editor.mode !== "read") { ta.focus(); if (!o.keepCaret) ta.setSelectionRange(ta.value.length, ta.value.length); }
  }, 0);
}
export function closeEditor(force = false) {
  if (!force && editor.dirty) saveEditor();
  const was = editor.path;
  if (was && !force) setTimeout(() => $(`#board .sn-card[data-path="${CSS.escape(was)}"]`)?.focus({ preventScroll: false }), 0);
  if (force) { scheduleSave.cancel(); editor.dirty = false; }
  editor.path = null;
  editor.live = null;
  $("#app")?.classList.remove("editor-open", "editor-wide");
  applyLayout();
  $$(".sn-card.is-editing").forEach((c) => c.classList.remove("is-editing"));
  syncRowStates();
  markOpenInTree();
  renderIdleEditor();
}
/**
 * The note's column with no note in it, as Harbor's: on a desktop the list keeps its width and the column says to pick
 * a note or make one (app.css draws it from 960px; on a phone and in a narrow window the list has the screen).
 */
export function renderIdleEditor() {
  const app = $("#app"), host = $("#editor");
  if (!app || !host || editor.path) return;
  app.classList.add("editor-idle");
  const add = (cls) => {
    const b = h("button", { cls: "sn-btn " + cls, type: "button" }, ic("", "plus"), h("span", { cls: "wb-label", text: t("newShort") }));
    b.addEventListener("click", () => newNote());
    return b;
  };
  host.replaceChildren(h("div", { cls: "sn-editor-col sn-idle" },
    h("div", { cls: "sn-editor-head sn-idle-head" }, add("sn-idle-new is-quiet")),
    h("div", { cls: "sn-idle-body" },
      h("div", { cls: "sn-idle-plate", "aria-hidden": "true" }, ic("", "notebook-text")),
      h("div", { cls: "sn-idle-text" }, h("h2", { cls: "sn-idle-title", text: t("selectNote") }), h("p", { cls: "sn-idle-hint", text: t("selectNoteHint") })),
      add("sn-idle-new is-primary"))));
}
export async function saveEditor() {
  scheduleSave.cancel();
  if (!editor.path || !editor.dirty) return;
  const path = editor.path;
  const n = vault.notes.get(path);
  const ta = $(".sn-editor-text");
  if (!n || (!ta && editor.mode !== "edit")) return;
  editor.dirty = false;
  editor.saving = true;
  setSaveState();
  // the note changed on disk (another app, git sync) while there was unsaved typing: the typing is saved, and the
  // other text is kept beside it, as git sync does with a conflict
  const base = editor.base?.path === path ? editor.base.raw : n.raw;
  const theirs = n.raw !== base ? n.raw : null;
  const raw = editor.mode === "source" ? ta.value : splitNote(base).fm + (editor.mode === "edit" ? liveText() : ta.value);
  try {
    if (theirs != null && theirs !== raw) {
      const copy = conflictPath(path);
      await writeRaw(copy, theirs);
      notice(t("editConflict", { name: baseName(path), copy: baseName(copy) }));
    }
    if (raw !== n.raw) await writeRaw(path, raw, { silentEditor: true });
    if (editor.path === path) editor.base = { path, raw };
  } catch { editor.dirty = true; }
  editor.saving = false;
  setSaveState();
  refresh({ keepEditor: true });
}
export function setSaveState() {
  const el = $(".sn-save-state");
  if (!el) return;
  el.textContent = editor.saving ? t("saving") : editor.dirty ? t("unsaved") : vault.fs.kind === "disk" ? t("saved") : "";
  el.classList.toggle("is-dirty", editor.dirty);
}
export function syncEditorFromDisk() {
  const ta = $(".sn-editor-text");
  const n = vault.notes.get(editor.path);
  if (!n) { renderEditor(); return; }
  if (!editor.dirty) editor.base = { path: editor.path, raw: n.raw };
  if (editor.mode === "edit" && editor.live && !editor.dirty) {
    const L = editor.live;
    if (L.body !== n.body || liveText() !== n.body) {
      const lt = liveTa(), caret = lt && document.activeElement === lt ? [lt.selectionStart, lt.selectionEnd] : null;
      L.body = n.body;
      renderLive();
      if (caret) lt.setSelectionRange(...caret);
    }
  } else if (ta && !editor.dirty) {
    const want = editor.mode === "source" ? n.raw : n.body;
    if (ta.value !== want) {
      const s = ta.selectionStart, e = ta.selectionEnd;
      ta.value = want;
      try { ta.setSelectionRange(Math.min(s, want.length), Math.min(e, want.length)); } catch { /* not focused */ }
      autosize(ta);
    }
  }
  renderEditorProps();
  if (editor.mode === "read") renderEditor();
}
/** A textarea wraps all lines or none, so wide Markdown tables get no wrapping only while the caret is on a table row. */
function editorTableWrap(ta) {
  const pos = ta.selectionStart, v = ta.value;
  const line = v.slice(v.lastIndexOf("\n", pos - 1) + 1, (v.indexOf("\n", pos) + 1 || v.length + 1) - 1);
  const want = document.activeElement === ta && /^\s*\|.*\|/.test(line);
  if (want === !!ta.noWrap) return; // not the class: CodeMirror rewrites its content element's classes
  // keep the caret line where it is on screen while the text reflows
  const sc = $(".sn-editor-scroll"), before = caretRect(ta, pos).top;
  ta.noWrap = want;
  ta.classList.toggle("is-nowrap", want);
  if (ta.setWrap) ta.setWrap(!want); else ta.wrap = want ? "off" : "soft";
  autosize(ta);
  if (sc) sc.scrollTop += caretRect(ta, pos).top - before;
  if (!want) (ta.cmView?.scrollDOM || ta).scrollLeft = 0;
}
function autosize(ta) { if (ta.cmView) return; const sc = $(".sn-editor-scroll")?.scrollTop; ta.style.height = "auto"; ta.style.height = ta.scrollHeight + ta.offsetHeight - ta.clientHeight + "px"; /* + a sideways scrollbar */ if (sc != null) $(".sn-editor-scroll").scrollTop = sc; }
/** Where a note sits: the chain of notebooks down to it (through the list's notebook when it was opened from there,
   otherwise as the list's breadcrumbs go) and the other notebooks it is in as well. */
function notePlaces(path) {
  const cmp = makeComparator("name");
  const parents = graph.parentsOf(path).filter((p) => graph.has(p));
  const here = parents.includes(board.target) && !board.tagView ? board.target : null;
  const chain = here ? [...graph.ancestry(here, cmp), here] : graph.has(path) ? graph.ancestry(path, cmp) : [];
  return { chain, others: parents.filter((p) => p !== chain[chain.length - 1]), cmp };
}
const isPhone = () => matchMedia("(max-width: 820px)").matches;
/** The editor's header: the notebooks the note sits in, each one a link to its list; "+N" lists the other places a note
   with several parents is in. On a phone only "‹ Its notebook", which closes the note onto that notebook's list. */
function notebookPath(path) {
  const { chain, others, cmp } = notePlaces(path);
  const box = h("div", { cls: "sn-editor-path", title: path });
  // the note's own name is its title just below, so the path names only where it sits: its notebooks, or All notes at the top.
  // The farther a notebook, the sooner its name gives way when the header is narrow (app.css)
  const places = chain.length ? chain : [null];
  const near = places[places.length - 1], nearName = near ? baseName(near) : t("allCards");
  const back = h("a", { cls: "sn-editor-back", href: "#", title: nearName, onClick: (e) => { e.preventDefault(); closeEditor(); setTarget(near); } },
    ic("", "chevron-left"), h("span", { text: nearName }));
  places.forEach((p, i) => {
    if (i) box.append(ic("sn-editor-crumb-sep", "chevron-right"));
    const name = p ? baseName(p) : t("allCards");
    const a = h("a", { cls: "sn-editor-crumb", href: "#", text: name, title: name, onClick: (e) => { e.preventDefault(); setTarget(p); } });
    a.style.flexShrink = String((places.length - i) * 4);
    box.append(a);
  });
  // then the note's own name, plain and last: it gives way first when the header is narrow (restyle RS-36)
  const wrap = h("div", { cls: "sn-editor-where" }, back, box, ic("sn-editor-crumb-sep sn-editor-self-sep", "chevron-right"), h("span", { cls: "sn-editor-self", text: baseName(path) }));
  if (others.length) {
    wrap.append(h("button", { cls: "sn-editor-places", type: "button", title: t("alsoIn"), text: "+" + others.length, onClick: (e) => {
      const m = new Menu();
      m.label(t("alsoIn"));
      for (const p of others) m.add([...graph.ancestry(p, cmp), p].map(baseName).join(" / "), "folder", () => setTarget(p));
      m.showBelow(e.currentTarget);
    } }));
  }
  return wrap; // "Move to…" is in the ⋮ menu
}
/** The note's ⋮ menu: the view (outline, focus, source) first, then what the card menu does with a note. */
function editorMenu(path, anchor) {
  const m = new Menu();
  // first the actions a note is opened for, then its views, its places and the card's menu; Close last (spec UI-14)
  const reading = editor.mode === "read";
  m.quick([
    { title: reading ? t("modeEdit") : t("modeRead"), icon: reading ? "square-pen" : "book-open", onClick: () => toggleReading() },
    { title: t("properties"), icon: "tags", onClick: () => toggleInspector() },
    navigator.share
      ? { title: t("shareNote"), icon: "share-2", onClick: () => shareNote(path) }
      : { title: t("copyMarkdown"), icon: "copy", onClick: () => copyMarkdown(path) },
  ]);
  m.add(wt("outline"), "table-of-contents", () => outlineMenu(anchor));
  m.add(wt("focus"), "focus", () => setFocusMode(!UI.focus), { checked: !!UI.focus });
  m.add(t("sourceMode"), "code-2", () => toggleSource(), { checked: editor.mode === "source" });
  m.sep();
  // a phone's header has no "+N": the note's other places are here
  const { others, cmp } = notePlaces(path);
  if (isPhone() && others.length) {
    m.label(t("alsoIn"));
    for (const p of others) m.add([...graph.ancestry(p, cmp), p].map(baseName).join(" / "), "folder", () => { closeEditor(); setTarget(p); });
    m.sep();
  }
  // then the card menu, without its "Edit": the note is open already
  for (const it of cardMenu(path, null).items) {
    if (it === "sep") m.sep();
    else if (it.title !== t("menuEdit")) m.items.push(it);
  }
  // Download goes with Pin and Copy link, above the group that ends with Delete
  if (vault.fs.kind !== "disk") {
    const del = m.items.findIndex((it) => it.warning);
    m.items.splice(del > 0 && m.items[del - 1] === "sep" ? del - 1 : m.items.length, 0, { title: t("downloadNote"), icon: "download", onClick: () => downloadNote(path) });
  }
  // Copy as Markdown goes with the other copies, before Download and the group that ends with Delete
  const del = m.items.findIndex((it) => it.warning);
  m.items.splice(del > 0 && m.items[del - 1] === "sep" ? del - 1 : m.items.length, 0, { title: t("copyMarkdown"), icon: "clipboard-copy", onClick: () => copyMarkdown(path) });
  m.sep().add(t("close"), "x", () => closeEditor());
  m.showBelow(anchor);
}
/** The whole note as Markdown, its properties (frontmatter) included, on the clipboard. */
export async function copyMarkdown(path) {
  if (editor.dirty && editor.path === path) await saveEditor();
  const raw = vault.notes.get(path)?.raw ?? "";
  try { await navigator.clipboard.writeText(raw); notice(t("markdownCopied")); } catch { notice(t("copyFailed")); }
}
/** The system's share sheet with the note's text, where the page has one. */
async function shareNote(path) {
  if (editor.dirty && editor.path === path) await saveEditor();
  const n = vault.notes.get(path);
  if (n) navigator.share({ title: baseName(path), text: n.raw }).catch(() => { /* dismissed */ });
}
/** The whole file as text, frontmatter included, or back to editing it as a note. */
export async function toggleSource() {
  if (!editor.path) return;
  if (editor.dirty) await saveEditor();
  editor.mode = editor.mode === "source" ? "edit" : "source";
  renderEditor();
  $(".sn-editor-text")?.focus();
}
/** The list moved to another notebook while the note stays open: only its path in the header changes. */
export function refreshNotebookPath() {
  const old = $("#editor .sn-editor-where");
  if (old && editor.path) old.replaceWith(notebookPath(editor.path));
}
export function renderEditor() {
  const host = $("#editor");
  if (!host) return;
  const path = editor.path;
  if (editor.live?.path === path && liveTa()) editor.live.body = liveText(); // unsaved typing survives a re-render
  host.replaceChildren();
  if (!path) return;
  const n = vault.notes.get(path);
  if (n && (!editor.dirty || editor.base?.path !== path)) editor.base = { path, raw: n.raw };
  // the note's column (header, toolbar, text) and the note's panel beside it (ui/inspector.js)
  const col = h("div", { cls: "sn-editor-col" });
  host.append(col);
  if (n) host.append(...inspectorPanel());
  const head = h("div", { cls: "sn-editor-head" });
  head.append(iconBtn("x", t("closeEditor"), () => closeEditor(), "sn-editor-close")); // on a phone "‹ notebook" does its work
  head.append(iconBtn(editor.wide ? "minimize-2" : "maximize-2", editor.wide ? t("collapseEditor") : t("expandEditor"), () => { editor.wide = !editor.wide; $("#app").classList.toggle("editor-wide", editor.wide); renderEditor(); }, "sn-hide-narrow"));
  head.append(notebookPath(path));
  head.append(h("span", { cls: "sn-save-state" }));
  if (n) {
    // one labelled action, reading ↔ editing (Ctrl+E); the rest of the note's tools are in ⋮
    const reading = editor.mode === "read";
    head.append(h("button", { cls: "sn-mode-btn" + (reading ? "" : " is-editing"), type: "button", title: (reading ? t("editingView") : t("readingView")) + " · Ctrl+E", onClick: () => toggleReading() },
      ic("", reading ? "square-pen" : "check"), h("span", { cls: "sn-mode-label", text: reading ? t("modeEdit") : t("modeDone") })));
    head.append(iconBtn("panel-right", t("inspector"), () => toggleInspector(), "sn-insp-btn"));
    head.append(iconBtn("ellipsis-vertical", t("more"), (e) => editorMenu(path, e.currentTarget), "sn-editor-more"));
  }
  col.append(head);
  host.classList.toggle("is-read", !!n && editor.mode === "read");
  if (n && editor.mode !== "read") {
    // the reading view keeps the toolbar's room above the note, so the title doesn't move when editing starts (app.css)
    const bar = renderEdToolbar();
    col.append(bar);
    const hgt = bar.getBoundingClientRect().height; // not offsetHeight, which rounds to a whole pixel
    if (hgt) document.documentElement.style.setProperty("--ed-toolbar-h", hgt + "px");
    renderPad();
  }
  const scroll = h("div", { cls: "sn-editor-scroll" });
  // on a phone the note's header slides away while the text scrolls down and comes back when it scrolls up (spec UI-13)
  let lastY = 0;
  scroll.addEventListener("scroll", () => {
    if ($(".sn-fmtbar")) updateFmtBar($(".sn-editor-text"));
    const y = scroll.scrollTop;
    if (Math.abs(y - lastY) < 6) return;
    col.classList.toggle("is-head-away", isPhone() && y > lastY && y > 48);
    lastY = y;
  }, { passive: true });
  const page = h("div", { cls: "sn-editor-page" });
  scroll.append(page);
  col.append(scroll);
  applyInspector();
  if (!n) { page.append(h("div", { cls: "sn-editor-empty", text: t("noteGone") })); return; }

  if (editor.mode !== "source") {
    // the note opens straight with its title: what it is shows in the tree, its icon is picked from its menu or Properties
    const title = h("textarea", { cls: "sn-inline-title", rows: "1", spellcheck: "false", enterkeyhint: "done", "aria-label": t("noteTitle") });
    title.value = baseName(path);
    const growT = () => { title.style.height = "auto"; title.style.height = title.scrollHeight + "px"; };
    title.addEventListener("input", growT);
    const commit = async () => {
      if (editor.path !== path || vault.changingFolders) return;
      const v = title.value.replace(/\n/g, " ").trim();
      if (v && v !== baseName(path)) { const np = await renameCard(path, v); title.value = baseName(np); renderEditor(); }
      else title.value = baseName(path);
    };
    title.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); title.blur(); const lv = liveTa(); if (lv) liveOpenAt(lv.selectionStart); else $(".sn-editor-text")?.focus(); } if (e.key === "Escape") { e.stopPropagation(); title.value = baseName(editor.path); title.blur(); } });
    title.addEventListener("blur", commit);
    // the title field sits in the note's heading, so a screen reader that goes by headings finds the note by its name (spec A11Y-1)
    page.append(h("h1", { cls: "sn-title-h" }, title));
    requestAnimationFrame(growT);
    // the pane can still be settling when the title is measured: a title that wrapped then kept a second, empty line,
    // so it measures again whenever its width changes
    let titleW = 0;
    new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== titleW) { titleW = w; growT(); } }).observe(title);
    if (n.fmError) page.append(h("div", { cls: "sn-fm-error", text: t("fmError", { msg: n.fmError }) }));
    page.append(h("div", { id: "editor-props" }));
  }
  if (editor.mode === "read") {
    const rd = h("div", { cls: "sn-reading markdown-rendered" });
    renderMarkdown(n.body, path, { into: rd, pdf: true });
    wireRendered(rd, path);
    rd.addEventListener("dblclick", (e) => { if (!e.target.closest("a, input")) { editor.mode = "edit"; renderEditor(); $(".sn-editor-text")?.focus(); } });
    page.append(rd);
  } else if (editor.mode === "source") {
    page.append(edDom(editorTextarea(n.raw)));
  } else {
    if (!editor.live || editor.live.path !== path || (!editor.dirty && editor.live.body !== n.body)) editor.live = { path, body: n.body };
    const box = h("div", { cls: "sn-live sn-reading markdown-rendered" });
    wireLive(box, path);
    page.addEventListener("mousedown", livePageDown);
    page.append(box);
    renderLive();
  }
  page.append(h("div", { id: "editor-foot" }));
  renderEditorProps();
  setSaveState();
}
/** macOS turns -- into an em dash as you type, which breaks table separators (|---|), --- rules and frontmatter fences:
   on a line of only dashes, pipes, colons and spaces the dashes go back to hyphens. */
function undoSmartDashes(ta) {
  const { value: v, selectionStart: s, selectionEnd: e } = ta;
  if (s !== e || !/[–—]/.test(v)) return;
  const a = v.lastIndexOf("\n", s - 1) + 1, b = v.indexOf("\n", s) < 0 ? v.length : v.indexOf("\n", s);
  const line = v.slice(a, b);
  if (!/[–—]/.test(line) || !/^[\s|:\-–—]+$/.test(line)) return;
  const fix = (t) => t.replace(/—/g, "--").replace(/–/g, "-");
  ta.setRangeText(fix(line), a, b, "preserve");
  const caret = a + fix(v.slice(a, s)).length;
  ta.setSelectionRange(caret, caret);
}
/* ---------- The editor is CodeMirror 6 behind a textarea-shaped element, so the editing helpers (edInsert, autocomplete, tables, org keys…)
   keep working with value, selectionStart / selectionEnd, setSelectionRange and setRangeText. The element is the view's content, which
   holds the focus; .cmView is the view and .cmView.dom goes into the page. keydown, paste and drag events reach our listeners before
   CodeMirror's own handling (a listener that calls preventDefault keeps CodeMirror out of it), input and select come after each update. */
const cmViews = new Set();
const cmMarkdown = new CM.LanguageSupport(new CM.Language(CM.defineLanguageFacet(), CM.markdownParser.configure(CM.GFM), [], "markdown"));
function cmEditor(value, o = {}) {
  for (const v of cmViews) if (!v.dom.isConnected) { v.destroy(); cmViews.delete(v); }
  const own = { input: [], select: [], keydown: [], paste: [], drop: [], dragover: [], dragleave: [] };
  const fire = (type, e) => { for (const fn of own[type]) { fn(e); if (e.cancelBubble) break; } };
  const later = (type, from) => queueMicrotask(() => { const e = new Event(type); e.fromUser = from; fire(type, e); }); // not inside CodeMirror's update
  const wrap = new CM.Compartment();
  const view = new CM.EditorView({
    doc: value,
    extensions: [
      CM.history(),
      wrap.of(CM.EditorView.lineWrapping),
      cmMarkdown,
      CM.placeholder(o.placeholder || ""),
      CM.EditorView.contentAttributes.of({ class: "sn-editor-text" + (o.cls ? " " + o.cls : ""), spellcheck: "true", autocapitalize: "sentences", "aria-label": o.label || t("noteBody") }),
      CM.Prec.highest(CM.EditorView.domEventHandlers(Object.fromEntries(["keydown", "paste", "drop", "dragover", "dragleave"].map((type) => [type, (e) => { fire(type, e); return e.defaultPrevented; }])))),
      CM.keymap.of([...CM.historyKeymap, ...CM.defaultKeymap]),
      o.extensions || [],
      CM.EditorView.updateListener.of((u) => {
        if (u.docChanged && u.transactions.some((tr) => tr.annotation(CM.Transaction.userEvent))) later("input", true);
        if (u.selectionSet) later("select");
      }),
    ],
  });
  cmViews.add(view);
  const ta = view.contentDOM, main = () => view.state.selection.main, len = () => view.state.doc.length;
  ta.cmView = view;
  Object.defineProperties(ta, {
    value: { get: () => view.state.doc.toString(), set: (v) => { view.dispatch({ changes: { from: 0, to: len(), insert: v }, selection: { anchor: v.length }, annotations: CM.Transaction.addToHistory.of(false) }); } },
    selectionStart: { get: () => main().from },
    selectionEnd: { get: () => main().to },
  });
  ta.setSelectionRange = (a, b = a) => view.dispatch({ selection: { anchor: Math.min(a, len()), head: Math.min(b, len()) } });
  ta.setRangeText = (text, from = main().from, to = main().to, mode = "preserve") => view.dispatch({
    changes: { from, to, insert: text },
    selection: mode === "end" ? { anchor: from + text.length } : mode === "start" ? { anchor: from } : mode === "select" ? { anchor: from, head: from + text.length } : undefined,
  });
  ta.setWrap = (on) => view.dispatch({ effects: wrap.reconfigure(on ? CM.EditorView.lineWrapping : []) });
  const add = ta.addEventListener, dispatch = ta.dispatchEvent;
  ta.addEventListener = function (type, fn, opts) { if (own[type]) own[type].push(fn); else add.call(this, type, fn, opts); };
  // our input and select events come from the update listener, not the DOM, so a dispatched one goes straight to the listeners;
  // a keydown goes through the DOM: CodeMirror dispatches its own Enter and Backspace there for Android keyboards, and its keymap has to see them
  ta.dispatchEvent = function (e) { if (e.type !== "input" && e.type !== "select") return dispatch.call(this, e); fire(e.type, e); return !e.defaultPrevented; };
  return ta;
}
/** Where an editor element goes in the page: a CodeMirror view's outer element, or the element itself. */
export const edDom = (ta) => ta.cmView?.dom || ta;
/** The editor: the whole note in source mode, the block being edited in live preview. */
export function editorTextarea(value, live = false) {
  const ta = cmEditor(value, { extensions: live ? livePreviewExtensions() : [], cls: (editor.mode === "source" ? "is-source" : "") + (live ? " is-live" : ""), placeholder: editor.mode === "source" ? t("emptyBody") : t("emptyBody") + " " + wt("slashHint") });
  ta.addEventListener("input", (e) => {
    undoSmartDashes(ta);
    editor.dirty = true; setSaveState(); autosize(ta); scheduleSave();
    syncHook("modify", editor.path, 250);
    if (e.isTrusted || e.fromUser || ac.el) acUpdate(ta);
  });
  ta.addEventListener("keydown", editorKeys);
  ta.addEventListener("blur", () => { if (editor.dirty) saveEditor(); });
  ta.addEventListener("select", () => updateFmtBar(ta));
  ta.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== ta) updateFmtBar(null); }, 0));
  ta.addEventListener("keyup", (e) => { updateFmtBar(ta); editorTableWrap(ta); updateEdToolbar(); if (ac.el && /^(Arrow(Left|Right)|Home|End)$/.test(e.key)) acUpdate(ta); });
  ta.addEventListener("mouseup", () => { editorTableWrap(ta); updateEdToolbar(); setTimeout(() => updateFmtBar(ta), 0); });
  ta.addEventListener("input", () => { editorTableWrap(ta); updateEdToolbar(); });
  ta.addEventListener("focus", () => { editorTableWrap(ta); updateEdToolbar(); });
  ta.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== ta) editorTableWrap(ta); }, 150));
  ta.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== ta) acClose(); }, 120));
  wireEditorFiles(ta);
  ta.addEventListener("contextmenu", (e) => {
    // a selection keeps the system menu (copy, paste); a caret in a table gets the table menu
    if (ta.selectionStart !== ta.selectionEnd) return;
    const at = editorTable(ta);
    if (at) tableMenu((op) => editorTableOp(ta, op, at), at.row).showAtEvent(e);
  });
  requestAnimationFrame(() => autosize(ta));
  return ta;
}

// what services/ report about notes (services/events.js)
on("flush", async (path) => { if (editor.dirty && (path === undefined || editor.path === path)) await saveEditor(); });
on("folder-busy", (busy) => { const pane = $("#editor"); if (pane) pane.inert = busy; });
on("written", (path, { silentEditor }) => { if (!silentEditor && editor.path === path && !editor.dirty) syncEditorFromDisk(); });
on("changed", (o) => { if (o?.disk && editor.path && !editor.dirty) syncEditorFromDisk(); });
/** Another note changed while the open one shows notes inside it (![[Note]]): draw those again. */
function refreshEmbeds(path) {
  if (!editor.path || path === editor.path || !document.querySelector("#editor .internal-embed[data-embed-note], #editor .sn-note-embed")) return;
  const n = vault.notes.get(editor.path);
  if (!n) return;
  const rd = editor.mode === "read" && $("#editor .sn-reading:not(.sn-live)");
  if (rd) renderMarkdown(n.body, editor.path, { into: rd, pdf: true });
  else if (editor.mode === "edit") refreshLiveEmbeds();
}
on("written", (path) => refreshEmbeds(path));
on("changed", () => refreshEmbeds(null));
