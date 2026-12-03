/* =========================================================
   The phone's keyboard bar (spec UI-12): while a note is edited on a touch screen up to 820px wide, the formatting
   toolbar sits at the bottom, on top of the on-screen keyboard. Two of its buttons open a pad between the text and the bar:
   - Aa: headings, inline formatting, a link, a footnote and lists;
   - the block pad ("gamepad"): a cross that moves the caret (or, with select on, the selection), lines that indent and
     move, and blocks to insert. In a table it turns into the table's pad: rows and columns added, moved, duplicated,
     aligned and deleted.
   The keyboard's height comes from window.visualViewport: --kb-h on <html>, and html.kb-open while it is up.
   ========================================================= */
import { t, wt } from "../core/i18n.js";
import { editor } from "../services/state.js";
import { $, h, setIcon } from "./dom.js";
import { Menu } from "./ui.js";
import { edFootnote, edIndent, edInsert, edLineState, edLinkStart, edPrefix, edWrap, updateEdToolbar } from "./editor-toolbar.js";
import { edSetHeading } from "./format-bar.js";
import { liveActivateEnd } from "./live-preview.js";
import { editorTable, editorTableOp, liveCellGo } from "./table-editor.js";
import { acUpdate, attachFiles, pickAndAttach, runSlash } from "./completion.js";

/** A phone's touch screen: the toolbar is the keyboard bar there (app.css draws it at the bottom). */
export const isKeyboardBar = () => matchMedia("(pointer: coarse) and (max-width: 820px)").matches;

/* ---------- the on-screen keyboard */
let kbH = -1, nativeKb = 0;
function measureKeyboard() {
  const vv = window.visualViewport;
  // a WebView that does not resize the page leaves the keyboard over its bottom: what the visual viewport lost, or,
  // in the Android app (drawn edge to edge, where the visual viewport keeps its size), what the app reports
  const lost = vv ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0;
  const hidden = Math.max(lost, nativeKb);
  if (hidden === kbH) return;
  kbH = hidden;
  const root = document.documentElement;
  root.style.setProperty("--kb-h", hidden + "px");
  root.classList.toggle("kb-open", hidden > 80 || (isKeyboardBar() && typing() && innerHeight < tallest - 120));
}
/** The Android app's report of the keyboard's height in CSS pixels, 0 when it is down (VaultPlugin.kt). */
export function setKeyboardHeight(px) { nativeKb = Math.max(0, Math.round(Number(px) || 0)); kbH = -1; measureKeyboard(); }
window.__snKeyboard = setKeyboardHeight;
let tallest = 0;
const typing = () => !!document.activeElement?.closest?.(".cm-content, textarea, input, [contenteditable]");
const onViewport = () => { tallest = Math.max(tallest, innerHeight); kbH = -1; measureKeyboard(); };
if (window.visualViewport) {
  visualViewport.addEventListener("resize", onViewport);
  visualViewport.addEventListener("scroll", onViewport);
}
addEventListener("resize", onViewport);
document.addEventListener("focusin", onViewport);
document.addEventListener("focusout", () => setTimeout(onViewport, 50));
onViewport();

/* ---------- the pads */
/** "aa", "pad" or null: the pad open over the keyboard bar. It stays open across notes until it is closed. */
export let padOpen = null;
const ta = () => $(".sn-editor-text") || (editor.mode === "edit" ? liveActivateEnd() : null);

/** The keyboard bar's own buttons, at the start of the formatting toolbar (editor-toolbar.js renderEdToolbar). */
export function keyboardBarButtons() {
  const btn = (icon, act, title, fn, cls = "") => {
    const x = h("button", { type: "button", cls: "sn-tb-btn sn-kb-only " + cls, title, "aria-label": title, dataset: { act } });
    setIcon(x, icon);
    x.addEventListener("mousedown", (e) => e.preventDefault()); // the caret and the keyboard stay
    x.addEventListener("click", fn);
    return x;
  };
  const aa = btn("type", "aa", t("kbFormat"), () => togglePad("aa"));
  const pad = btn("gamepad-2", "pad", t("kbBlocks"), () => togglePad("pad"));
  const clip = btn("paperclip", "attach", t("kbAttach"), (e) => attachMenu(e.currentTarget));
  for (const [x, k] of [[aa, "aa"], [pad, "pad"]]) { x.setAttribute("aria-expanded", String(padOpen === k)); x.classList.toggle("is-active", padOpen === k); }
  return [aa, pad, clip];
}
export function togglePad(which) {
  padOpen = padOpen === which ? null : which;
  renderPad();
  if (padOpen && document.activeElement?.closest?.(".sn-editor") == null) ta()?.focus({ preventScroll: true });
}
// the caret going into or out of a table cell (a different element takes the focus) turns the block pad into the table's and back
document.addEventListener("focusin", () => { if (padOpen === "pad") requestAnimationFrame(renderPad); });
export function closePad() { if (padOpen) { padOpen = null; renderPad(); } }

/** Draw the open pad (or none) above the keyboard bar of the open note. */
export function renderPad() {
  const bar = $("#editor .sn-ed-toolbar");
  let box = $("#editor .sn-kpad");
  for (const b of bar?.querySelectorAll(".sn-kb-only[data-act=aa], .sn-kb-only[data-act=pad]") || []) {
    const on = b.dataset.act === padOpen;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-expanded", String(on));
  }
  if (!bar || !padOpen || !isKeyboardBar()) { box?.remove(); return; }
  if (!box) { box = h("div", { cls: "sn-kpad", role: "toolbar" }); bar.before(box); }
  const table = tableHere();
  box.dataset.pad = padOpen === "pad" && table ? "table" : padOpen;
  box.setAttribute("aria-label", padOpen === "aa" ? t("kbFormat") : table ? wt("tblBar") : t("kbBlocks"));
  box.replaceChildren(...(padOpen === "aa" ? aaPad() : table ? [cross(), tablePad()] : [cross(), blockPad()]));
}
/** A pad's button: it keeps the caret (and the keyboard) where they are; held, a repeating one goes on every 90ms. */
function key(icon, title, fn, o = {}) {
  const x = h("button", { type: "button", cls: "sn-kpad-key" + (o.cls ? " " + o.cls : ""), title, "aria-label": title, dataset: { act: o.act || icon } });
  if (o.text) x.append(h("span", { cls: "sn-kpad-text", text: o.text })); else setIcon(x, icon);
  if (o.on != null) { x.classList.toggle("is-active", !!o.on); x.setAttribute("aria-pressed", String(!!o.on)); }
  x.addEventListener("mousedown", (e) => e.preventDefault());
  let timer = 0, held = false;
  const stop = () => { clearTimeout(timer); clearInterval(timer); timer = 0; };
  if (o.repeat) {
    x.addEventListener("pointerdown", (e) => {
      e.preventDefault(); held = false; stop(); fn(); held = true;
      timer = setTimeout(() => { timer = setInterval(fn, 90); }, 380);
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) x.addEventListener(ev, stop);
    x.addEventListener("click", (e) => { if (held && e.detail) { held = false; return; } fn(); }); // a click from the keyboard or a screen reader
  } else x.addEventListener("click", () => { fn(); if (!o.keep) refresh(); });
  return x;
}
const row = (cls, ...keys) => h("div", { cls: "sn-kpad-row " + cls }, ...keys);
const refresh = () => requestAnimationFrame(() => { updateEdToolbar(); renderPad(); });

function aaPad() {
  const el = ta();
  const st = el ? edLineState(el) : {};
  const run = (fn) => () => { const x = ta(); if (x) fn(x); };
  return [
    row("is-heads",
      key("heading-1", wt("c_h1"), run((x) => edSetHeading(x, 1)), { on: st.heading === 1 }),
      key("heading-2", wt("c_h2"), run((x) => edSetHeading(x, 2)), { on: st.heading === 2 }),
      key("heading-3", wt("c_h3"), run((x) => edSetHeading(x, 3)), { on: st.heading === 3 }),
      key("pilcrow", wt("c_text"), run((x) => edSetHeading(x, 0)), { on: st.heading === 0 })),
    row("is-marks",
      key("bold", t("tbBold").replace(/ \(.*\)$/, ""), run((x) => edWrap(x, "**")), { on: st.bold }),
      key("italic", t("tbItalic").replace(/ \(.*\)$/, ""), run((x) => edWrap(x, "*")), { on: st.italic }),
      key("strikethrough", t("tbStrike"), run((x) => edWrap(x, "~~")), { on: st.strikethrough }),
      key("highlighter", wt("highlight"), run((x) => edWrap(x, "==")), { on: st.highlighter }),
      key("code", t("tbCode"), run((x) => edWrap(x, "`")), { on: st.code })),
    row("is-lists",
      key("link", t("tbLink").replace(/ \(.*\)$/, ""), run((x) => edLinkStart(x))),
      key("superscript", t("kbFootnote"), run((x) => edFootnote(x)), { act: "footnote" }),
      key("list", wt("c_bullet"), run((x) => edPrefix(x, "- ")), { on: st.list }),
      key("list-ordered", wt("c_num"), run((x) => edPrefix(x, "1. ")), { on: st.num }),
      key("list-checks", wt("c_task"), run((x) => edPrefix(x, "- [ ] ")), { on: st.task }),
      key("text-quote", wt("c_quote"), run((x) => edPrefix(x, "> ")), { on: st.quote })),
  ];
}

/* the cross: the caret one step, or the selection with select on; in a table cell, the next cell */
let selecting = false;
function cross() {
  const step = (dir) => () => {
    const c = editor.cell;
    if (c) {
      const last = c.t.rows.length - 1, cols = c.t.align.length;
      const to = { up: [Math.max(0, c.row - 1), c.col], down: [Math.min(last, c.row + 1), c.col], left: [c.row, Math.max(0, c.col - 1)], right: [c.row, Math.min(cols - 1, c.col + 1)] }[dir];
      if (to[0] !== c.row || to[1] !== c.col) liveCellGo(to[0], to[1], "format", { select: true });
      return;
    }
    const x = ta(), view = x?.cmView;
    if (!x) return;
    if (view) {
      const cmd = (selecting ? { up: CM.selectLineUp, down: CM.selectLineDown, left: CM.selectCharLeft, right: CM.selectCharRight } : { up: CM.cursorLineUp, down: CM.cursorLineDown, left: CM.cursorCharLeft, right: CM.cursorCharRight })[dir];
      cmd(view);
      view.dispatch({ effects: CM.EditorView.scrollIntoView(view.state.selection.main.head, { y: "nearest", yMargin: 48 }) });
    } else {
      // a plain textarea: left and right only move by a character; up and down by a line's length
      const { selectionStart: s, selectionEnd: e, value: v } = x;
      const head = selecting ? (x.selectionDirection === "backward" ? s : e) : (dir === "left" || dir === "up" ? s : e);
      const ls = v.lastIndexOf("\n", head - 1) + 1, col = head - ls;
      let to = head;
      if (dir === "left") to = Math.max(0, head - (s !== e && !selecting ? 0 : 1));
      if (dir === "right") to = Math.min(v.length, head + (s !== e && !selecting ? 0 : 1));
      if (dir === "up") { if (ls === 0) to = 0; else { const ps = v.lastIndexOf("\n", ls - 2) + 1; to = Math.min(ps + col, ls - 1); } }
      if (dir === "down") { const le = v.indexOf("\n", head); if (le < 0) to = v.length; else { const ne = v.indexOf("\n", le + 1); to = Math.min(le + 1 + col, ne < 0 ? v.length : ne); } }
      const anchor = selecting ? (head === e ? s : e) : to;
      x.setSelectionRange(Math.min(anchor, to), Math.max(anchor, to), to < anchor ? "backward" : "forward");
    }
    updateEdToolbar();
  };
  const sel = key("text-select", t("kbSelect"), () => { selecting = !selecting; sel.classList.toggle("is-active", selecting); sel.setAttribute("aria-pressed", String(selecting)); }, { on: selecting, keep: true, cls: "is-mid", act: "select" });
  if (editor.cell) sel.disabled = true;
  return h("div", { cls: "sn-kpad-cross", role: "group", "aria-label": t("kbCaret") },
    key("chevron-up", t("kbUp"), step("up"), { repeat: true, cls: "is-up", act: "up" }),
    key("chevron-left", t("kbLeft"), step("left"), { repeat: true, cls: "is-left", act: "left" }),
    sel,
    key("chevron-right", t("kbRight"), step("right"), { repeat: true, cls: "is-right", act: "right" }),
    key("chevron-down", t("kbDown"), step("down"), { repeat: true, cls: "is-down", act: "down" }));
}
function blockPad() {
  const run = (fn) => () => { const x = ta(); if (x) fn(x); };
  const move = (up) => run((x) => { if (x.cmView) { (up ? CM.moveLineUp : CM.moveLineDown)(x.cmView); x.dispatchEvent(new Event("input")); } });
  return h("div", { cls: "sn-kpad-grid" },
    key("indent-decrease", t("kbOutdent"), run((x) => edIndent(x, true))),
    key("indent-increase", t("kbIndent"), run((x) => edIndent(x))),
    key("move-up", t("kbLineUp"), move(true)),
    key("move-down", t("kbLineDown"), move(false)),
    key("minus", wt("c_divider"), run((x) => runSlash("divider", x))),
    key("message-square-warning", wt("c_callout"), run((x) => runSlash("callout", x))),
    key("code-2", wt("c_code"), run((x) => runSlash("code", x))),
    key("sigma", t("kbMath"), run((x) => insertMath(x)), { act: "math" }),
    key("file-input", t("kbEmbed"), run((x) => { const s = x.selectionStart; edInsert(x, s, x.selectionEnd, "![["); acUpdate(x); }), { act: "embed" }),
    key("table", wt("c_table"), run((x) => runSlash("table", x))));
}
function insertMath(x) {
  const v = x.value, s = x.selectionStart, ls = v.lastIndexOf("\n", s - 1) + 1;
  let le = v.indexOf("\n", s); if (le < 0) le = v.length;
  const blank = !v.slice(ls, le).trim(), pre = blank ? "" : "\n", at = blank ? ls : le;
  edInsert(x, at, blank ? le : le, pre + "$$\n\n$$\n", at + pre.length + 3);
}

/* ---------- the table's pad */
/** The table the caret is in: a cell being edited in live preview, or the caret in a table's source. */
function tableHere() {
  if (editor.cell?.el?.isConnected) return { live: true };
  const x = $(".sn-editor-text");
  if (!x || document.activeElement !== x) return null;
  const at = editorTable(x);
  return at ? { at } : null;
}
function tablePad() {
  const op = (name) => () => {
    const c = editor.cell;
    if (c) { liveCellGo(c.row, c.col, name, { select: true }); return; }
    const x = $(".sn-editor-text"), at = x && editorTable(x);
    if (at) editorTableOp(x, name, at);
  };
  const k = (icon, label, name) => key(icon, wt(label), op(name), { act: name });
  return h("div", { cls: "sn-kpad-grid is-table" },
    k("arrow-up-to-line", "tblRowAbove", "rowAbove"), k("arrow-down-to-line", "tblRowBelow", "rowBelow"), k("chevron-up", "tblRowUp", "rowUp"), k("chevron-down", "tblRowDown", "rowDown"), k("copy-plus", "tblRowDuplicate", "rowDuplicate"),
    k("arrow-left-to-line", "tblColLeft", "colLeft"), k("arrow-right-to-line", "tblColRight", "colRight"), k("chevron-left", "tblColMoveLeft", "colMoveLeft"), k("chevron-right", "tblColMoveRight", "colMoveRight"), k("columns-3", "tblColDuplicate", "colDuplicate"),
    k("align-left", "tblAlignLeft", "alignLeft"), k("align-center", "tblAlignCenter", "alignCenter"), k("align-right", "tblAlignRight", "alignRight"),
    key("trash-2", wt("tblRowDelete"), op("rowDelete"), { act: "rowDelete", cls: "is-warn" }),
    key("trash", wt("tblColDelete"), op("colDelete"), { act: "colDelete", cls: "is-warn" }));
}

/* ---------- attachments: a photo taken now, or pictures and files picked */
export function attachMenu(anchor) {
  const x = ta();
  if (!x) return;
  const pick = (o) => {
    const input = h("input", { type: "file", accept: o.accept || "", multiple: !o.capture, style: "display:none" });
    if (o.capture) input.setAttribute("capture", "environment");
    input.addEventListener("change", () => { const el = ta(); if (el) attachFiles(el, [...input.files]); input.remove(); });
    document.body.append(input);
    input.click();
  };
  const m = new Menu();
  m.add(t("kbCamera"), "camera", () => pick({ accept: "image/*", capture: true }));
  m.add(t("kbPhotos"), "image-plus", () => pick({ accept: "image/*" }));
  m.add(wt("c_image"), "paperclip", () => pickAndAttach(x));
  m.showAbove(anchor); // the bar is at the bottom
}
