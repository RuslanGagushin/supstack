/* =========================================================
   UI: menus, modals, notices
   ========================================================= */
import { t } from "../core/i18n.js";
import { norm } from "../core/util.js";
import { on } from "../services/events.js";
import { vault } from "../services/state.js";
import { undo } from "../services/save.js";
import { $, $$, h, ic, keyName, keyText } from "./dom.js";

export let openMenuEl = null;
let menuOpener = null;
/** Closes the open menu; when the keyboard was in it, focus goes back to what opened it (if that is still there). */
export function closeMenu() {
  const back = openMenuEl?.contains(document.activeElement) && menuOpener?.isConnected ? menuOpener : null;
  openMenuEl?.remove(); openMenuEl = null; menuOpener = null;
  back?.focus({ preventScroll: true });
}
/** The keyboard in a menu: ↑ ↓ Home End move between the items, Enter or Space runs one, Escape or Tab closes it. */
function menuKeys(e) {
  const m = e.currentTarget;
  const items = [...m.querySelectorAll(".menu-item:not(.is-disabled)")];
  const i = items.indexOf(document.activeElement), k = e.key;
  const go = (el) => el?.focus();
  if (k === "ArrowDown") go(items[(i + 1) % items.length]);
  else if (k === "ArrowUp") go(items[(i - 1 + items.length) % items.length]);
  else if (k === "Home") go(items[0]);
  else if (k === "End") go(items[items.length - 1]);
  else if (k === "Enter" || k === " ") { if (i >= 0) items[i].click(); }
  else if (k === "Escape" || k === "Tab") closeMenu();
  else return;
  e.preventDefault(); e.stopPropagation();
}
export class Menu {
  constructor() { this.items = []; }
  add(title, iconName, onClick, o = {}) { this.items.push({ title, icon: iconName, onClick, ...o }); return this; }
  sep() { if (this.items.length && this.items[this.items.length - 1] !== "sep") this.items.push("sep"); return this; }
  label(text) { this.items.push({ label: text }); return this; }
  /** A row of the menu's first actions, each an icon over its name (a note's Edit, Properties and Share). */
  quick(actions) { this.items.push({ quick: actions }); return this; }
  /** o.width: at least this wide (a menu as wide as its button, as Harbor's Create); o.above: its bottom at y (a menu from the sidebar's foot) */
  showAt(x, y, o = {}) {
    const opener = document.activeElement;
    closeMenu();
    const m = h("div", { cls: "menu", role: "menu" });
    m.addEventListener("keydown", menuKeys);
    const items = this.items.filter((it, i, a) => !(it === "sep" && (i === 0 || i === a.length - 1)));
    for (const it of items) {
      if (it === "sep") { m.append(h("div", { cls: "menu-separator" })); continue; }
      if (it.label) { m.append(h("div", { cls: "menu-label", text: it.label })); continue; }
      if (it.quick) {
        m.append(h("div", { cls: "menu-quick", role: "group" }, ...it.quick.map((q) => {
          const b = h("div", { cls: "menu-item menu-quick-item", role: "menuitem", tabindex: "-1" }, ic("menu-item-icon", q.icon), h("span", { cls: "menu-item-title", text: q.title }));
          b.addEventListener("click", (e) => { e.stopPropagation(); closeMenu(); q.onClick?.(e); });
          return b;
        })));
        continue;
      }
      const row = h("div", { cls: "menu-item" + (it.warning ? " is-warn" : "") + (it.disabled ? " is-disabled" : ""), role: "menuitem" },
        it.icon ? ic("menu-item-icon", it.icon) : h("span", { cls: "menu-item-icon" }),
        it.hint ? h("span", { cls: "menu-item-title has-hint" }, h("span", { text: it.title }), h("span", { cls: "menu-item-hint", text: it.hint })) : h("span", { cls: "menu-item-title", text: it.title }),
        it.checked ? ic("menu-item-check", "check") : null);
      row.tabIndex = -1;
      if (it.disabled) row.setAttribute("aria-disabled", "true");
      // an item with a check (a sort, a filter, a mode) says whether it is on, the others with it too
      if (typeof it.checked === "boolean") { row.setAttribute("role", "menuitemcheckbox"); row.setAttribute("aria-checked", String(it.checked)); }
      row.addEventListener("click", (e) => { e.stopPropagation(); closeMenu(); it.onClick?.(e); });
      m.append(row);
    }
    if (o.width) m.style.minWidth = o.width + "px";
    document.body.append(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    m.style.top = Math.max(8, o.above ? y - r.height : y + r.height > innerHeight - 8 ? y - r.height : y) + "px";
    openMenuEl = m;
    menuOpener = opener instanceof HTMLElement && opener !== document.body ? opener : null;
    // with the keyboard in use (sn-kb, keyboard.js) the first item takes focus, so the arrow keys work at once;
    // a menu opened by the pointer leaves focus where it was (a field or the note keeps its caret and selection)
    if (document.body.classList.contains("sn-kb")) m.querySelector(".menu-item:not(.is-disabled)")?.focus({ preventScroll: true });
  }
  showAtEvent(e) {
    e.preventDefault?.(); e.stopPropagation?.();
    if (e.clientX || e.clientY) this.showAt(e.clientX, e.clientY);
    else { const r = (e.currentTarget || e.target).getBoundingClientRect(); this.showAt(r.left, r.bottom + 4); }
  }
  showBelow(el, o = {}) { const r = el.getBoundingClientRect(); this.showAt(r.left, r.bottom + 4, o.match ? { width: r.width } : {}); }
  showAbove(el, o = {}) { const r = el.getBoundingClientRect(); this.showAt(r.left, r.top - 4, { above: true, ...(o.match ? { width: r.width } : {}) }); }
}
document.addEventListener("mousedown", (e) => { if (openMenuEl && !openMenuEl.contains(e.target)) closeMenu(); }, true);
window.addEventListener("blur", closeMenu);
window.addEventListener("resize", closeMenu);

let echoTimer = null;
export function defaultEcho() {
  if (vault.fs?.kind === "demo") return t("demoBanner");
  if (vault.fs?.kind === "copy") return t("volatileBanner");
  return ""; // the line stays hidden until there is a message
}
/** The toast: one message at a time, floating over the page (bottom centre; at the top on phones). Messages wait their turn
   (spec UI-15): a new one goes in front only when nothing is shown, when the shown one stays until closed (o.keep with no
   action: it waits behind it instead), when it repeats the shown one, or when both offer Undo (only the latest can be
   undone). Up to two waiting messages show as edges behind the front one, and a message's few seconds start when it
   comes to the front. echo(defaultEcho()) closes the front one and brings the next. The vault's standing note (a demo
   or a copy) never floats here: it is a strip above the list (board.js), so it never lies over the text (#22). */
function toastBox() {
  let box = $("#toast");
  if (!box) document.body.append((box = h("div", { id: "toast", cls: "sn-toast is-blank", role: "status", "aria-live": "polite" })));
  return box;
}
let front = null;
const waiting = [];
const stays = (m) => !!m.o.keep && !m.o.action && !m.o.undo;
export function echo(text, o = {}) {
  text = keyText(text || "");
  if ((!text || text === defaultEcho()) && !o.undo && !o.action) {
    // closed, timed out, or the standing note: the next message comes to the front
    front = null;
    const next = waiting.shift();
    if (next) showFront(next); else showToast(text, o);
    return true;
  }
  const msg = { text, o };
  if (!front || front.text === text || (front.o.undo && o.undo)) showFront(msg);
  else if (stays(front) && !stays(msg)) { waiting.push(front); showFront(msg); }
  else {
    waiting.push(msg);
    while (waiting.length > 4) waiting.splice(Math.max(0, waiting.findIndex((m) => !stays(m))), 1); // the oldest passing one goes first
    toastEdges();
  }
  return true;
}
function showFront(msg) { front = msg; showToast(msg.text, msg.o); }
function showToast(text, o) {
  const box = toastBox();
  clearTimeout(echoTimer);
  let isDefault = !!text && text === defaultEcho();
  if (isDefault && !o.undo && !o.action) { text = ""; isDefault = false; } // the standing note: back to nothing
  const quiet = isDefault || !!o.hint;
  box.replaceChildren();
  box.classList.toggle("is-quiet", quiet);
  box.classList.toggle("is-blank", !text && !o.undo && !o.action);
  if (text) box.append(h("span", { cls: "sn-toast-text", text, title: text }));
  if (o.undo) box.append(h("button", { cls: "sn-toast-btn", type: "button", onClick: () => { echo(defaultEcho(), { keep: true }); undo(); } }, t("undo"), h("kbd", { text: keyText("Ctrl+Z") })));
  if (o.action) box.append(h("button", { cls: "sn-toast-btn", type: "button", text: o.action.label, onClick: () => { echo(defaultEcho(), { keep: true }); o.action.run(); } }));
  if (text && !isDefault && (o.keep || o.action)) box.append(h("button", { cls: "sn-toast-x", type: "button", "aria-label": t("close"), title: t("close"), text: "×", onClick: () => echo(defaultEcho(), { keep: true }) }));
  if (!quiet && (text || o.undo || o.action)) { box.classList.remove("is-new"); void box.offsetWidth; box.classList.add("is-new"); }
  if (!o.keep && !o.action && !isDefault && (text || o.undo)) echoTimer = setTimeout(() => echo(defaultEcho(), { keep: true }), o.undo ? 9000 : o.hint ? 12000 : 6000);
  toastEdges();
}
/** The edges of up to two waiting messages behind the front one (data-depth 1 and 2, as Obsidian draws its notices). */
function toastEdges() {
  const box = toastBox(), n = box.classList.contains("is-blank") || box.classList.contains("is-quiet") ? 0 : Math.min(2, waiting.length);
  box.dataset.waiting = String(waiting.length);
  document.querySelectorAll(".sn-toast-edge").forEach((e, i) => { if (i >= n) e.remove(); });
  for (let i = document.querySelectorAll(".sn-toast-edge").length; i < n; i++) document.body.append(h("div", { cls: "sn-toast-edge", "aria-hidden": "true", dataset: { depth: String(i + 1) } }));
  if (!n) return;
  requestAnimationFrame(() => {
    const r = box.getBoundingClientRect(), down = r.top < innerHeight / 2; // at the top (a phone) they show under it, else over it
    document.querySelectorAll(".sn-toast-edge").forEach((e) => {
      const d = +e.dataset.depth, inset = 8 * d, peek = 6 * d;
      Object.assign(e.style, { left: r.left + inset + "px", width: Math.max(0, r.width - 2 * inset) + "px", height: r.height + "px", top: (down ? r.top + peek : r.top - peek) + "px" });
    });
  });
}
/** The footer of a popup: key hints such as ↵ choose · esc dismiss */
export function promptKeys(...pairs) {
  return h("div", { cls: "prompt-instructions" }, pairs.map(([k, label]) => h("span", {}, h("kbd", { text: keyText(k) }), label)));
}
/** A popup with a title and one text field (the look of the command palette). Returns { panel, input, close }; close(v) resolves onClose(v), Escape gives undefined. */
export function promptPanel(label, { value = "", placeholder = "", extra = [], keys, onClose } = {}) {
  const input = h("input", { cls: "prompt-input", type: "text", spellcheck: "false", autocomplete: "off", enterkeyhint: "done", placeholder: placeholder || label, "aria-label": label });
  input.value = value;
  const panel = h("div", { cls: "prompt mod-ask" }, h("div", { cls: "prompt-title", text: label.replace(/[….:]+$/, "") }), h("div", { cls: "prompt-input-row" }, input), ...extra,
    promptKeys(...(keys || [["↵", t("confirm")], ["esc", t("dismiss")]])));
  const close = openLayer(panel, onClose);
  return { panel, input, close };
}
export function notice(text, o = {}) { echo(String(text).replace(/\n/g, " · "), o); }

export let modalStack = 0;
export function openLayer(panel, onClose) {
  const bg = h("div", { cls: "modal-bg" });
  const close = (v) => { bg.remove(); panel.remove(); modalStack--; document.removeEventListener("keydown", onKey, true); onClose?.(v); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(undefined); } };
  bg.addEventListener("mousedown", () => close(undefined));
  document.addEventListener("keydown", onKey, true);
  document.body.append(bg, panel);
  modalStack++;
  return close;
}
export function fuzzyScore(q, text) {
  if (!q) return 1;
  const s = norm(text);
  const words = norm(q).split(/\s+/).filter(Boolean);
  let score = 0;
  for (const w of words) {
    const i = s.indexOf(w);
    if (i < 0) {
      let j = 0;
      for (const ch of s) if (ch === w[j]) j++;
      if (j < w.length) return 0;
      score += 0.2;
    } else score += i === 0 ? 3 : /[\s/_-]/.test(s[i - 1]) ? 2 : 1;
  }
  return score;
}
/** Suggest modal (pick from a filtered list). items: [{value,title,icon,color,note}] */
export function suggestModal({ placeholder, items, allowCreate = false, render, limit = 200, current }) {
  return new Promise((resolve) => {
    const input = h("input", { cls: "prompt-input", type: "text", placeholder, spellcheck: "false", autocomplete: "off", autocapitalize: "off", autocorrect: "off", enterkeyhint: "go", "aria-label": placeholder });
    const results = h("div", { cls: "prompt-results" });
    const panel = h("div", { cls: "prompt" }, h("div", { cls: "prompt-input-row" }, input), results,
      promptKeys(["↑↓", t("navigate")], ["↵", t("choose")], ["esc", t("dismiss")]));
    let shown = [], sel = 0;
    const close = openLayer(panel, (v) => resolve(v));
    const choose = (i) => { const it = shown[i]; if (it) close(it); };
    const draw = () => {
      const q = input.value.trim();
      shown = items.map((it) => ({ it, s: fuzzyScore(q, it.title + " " + (it.keywords || "")) })).filter((x) => x.s > 0);
      if (q) shown.sort((a, b) => b.s - a.s);
      shown = shown.slice(0, limit).map((x) => x.it);
      if (allowCreate && q && !items.some((it) => norm(it.title) === norm(q))) shown.push({ create: q, title: t("createNew", { name: q }), icon: "plus" });
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      // a note every result shares (all in one folder, say) tells nothing: show notes only where they differ
      const real = shown.filter((it) => !it.create);
      const notesDiffer = real.length < 2 || real.some((it) => (it.note || "") !== (real[0].note || ""));
      results.replaceChildren();
      if (!shown.length) results.append(h("div", { cls: "suggestion-empty", text: t("noResults") }));
      shown.forEach((it, i) => {
        if (!q && it.group && it.group !== shown[i - 1]?.group) results.append(h("div", { cls: "suggestion-group", text: it.group }));
        const row = render ? render(it) : h("div", { cls: "suggestion-item" },
          it.icon ? ic("suggestion-icon", it.icon) : null, h("span", { cls: "suggestion-title", text: it.title }), it.note && notesDiffer ? h("span", { cls: "suggestion-note", text: it.note }) : null,
          it.checked ? ic("suggestion-check", "check") : null,
          it.keys ? h("span", { cls: "suggestion-keys" }, it.keys.map((k) => h("kbd", { text: keyName(k) }))) : null);
        row.classList.add("suggestion-item");
        if (current !== undefined && it.value === current) row.classList.add("is-current");
        if (i === sel) row.classList.add("is-selected");
        row.addEventListener("mousemove", () => { if (sel !== i) { sel = i; mark(); } });
        row.addEventListener("click", () => choose(i));
        results.append(row);
      });
    };
    const mark = () => { $$(".suggestion-item", results).forEach((r, i) => r.classList.toggle("is-selected", i === sel)); $$(".suggestion-item", results)[sel]?.scrollIntoView({ block: "nearest" }); };
    input.addEventListener("input", () => { sel = 0; draw(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); mark(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
      else if (e.key === "Enter") { e.preventDefault(); choose(sel); }
    });
    draw();
    input.focus(); // at once, so keys typed right after the shortcut land in the input
    setTimeout(() => input.focus(), 0);
  });
}
export function promptModal(title, value = "") {
  return new Promise((resolve) => {
    const { input, close } = promptPanel(title, { value, onClose: (v) => resolve(v ?? null) });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); close(input.value.trim() || null); } });
    input.focus(); input.select();
    setTimeout(() => { if (document.activeElement !== input) input.focus(); }, 0);
  });
}
export function confirmModal(title, text, okText, { cancelText } = {}) {
  return new Promise((resolve) => {
    const ok = h("button", { cls: "is-danger", text: okText });
    const cancel = h("button", { text: cancelText ?? t("close"), onClick: () => close(false) });
    const panel = h("div", { cls: "modal" }, h("div", { cls: "modal-title", text: title }), h("p", { cls: "modal-text", text }),
      h("div", { cls: "modal-buttons" }, cancel, ok));
    const close = openLayer(panel, (v) => resolve(!!v));
    ok.addEventListener("click", () => close(true));
    setTimeout(() => (cancelText ? cancel : ok).focus(), 0);
  });
}

on("notice", (text, opts) => notice(text, opts));

/* a box that scrolls is marked .is-scrolling until it has been still for a moment: on a touch screen with no mouse,
   its scrollbar shows only then (base.css) */
const stillTimers = new WeakMap();
document.addEventListener("scroll", (e) => {
  const el = e.target === document ? document.scrollingElement : e.target;
  if (!(el instanceof Element)) return;
  el.classList.add("is-scrolling");
  clearTimeout(stillTimers.get(el));
  stillTimers.set(el, setTimeout(() => el.classList.remove("is-scrolling"), 900));
}, { capture: true, passive: true });
