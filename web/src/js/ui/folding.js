/* =========================================================
   A note's reading view: folding its headings and checklist items, in the reading view and in embeds.
   ========================================================= */
import { ft, LANG } from "../core/i18n.js";
import { debounce } from "../core/util.js";
import { lsGet, lsSet } from "../services/storage.js";
import { $, $$, h, setIcon } from "./dom.js";
import { echo } from "./ui.js";

/** The reading view's checklist items and headings fold. */
export function decorateReading(el, path) {
  for (const blk of el.querySelectorAll("li.task-list-item")) blk.classList.add("org-entry");
  orgFoldSetup(el, path);
}

/* ---------- folding headings and boxes in the reading view and card previews */
const FOLDS = new Map(Object.entries(lsGet("sn-fold", {})));
const saveFold = debounce(() => { const o = {}; [...FOLDS.entries()].slice(-600).forEach(([k, v]) => { if (v) o[k] = 1; }); lsSet("sn-fold", o); }, 300);
const HLEVEL = (x) => (x?.nodeType === 1 && /^H[1-6]$/.test(x.tagName) ? +x.tagName[1] : 0);
function orgFoldSetup(el, path) {
  const entries = [...el.querySelectorAll(".org-entry, h1, h2, h3, h4, h5, h6")].filter((x) => !x.closest("pre, code"));
  if (!entries.length) return;
  const seen = new Map();
  for (const blk of entries) {
    const bodies = [];
    if (HLEVEL(blk)) {
      const L = HLEVEL(blk);
      for (let x = blk.nextElementSibling; x && !(HLEVEL(x) && HLEVEL(x) <= L); x = x.nextElementSibling) bodies.push(x);
    } else {
      const lineBox = blk.firstElementChild?.tagName === "P" ? blk.firstElementChild : blk;
      const br = [...lineBox.childNodes].find((x) => x.nodeType === 1 && x.tagName === "BR");
      if (br) {
        const rest = [];
        for (let x = br; x; x = x.nextSibling) { if (lineBox === blk && x.nodeType === 1 && /^(UL|OL|P|DIV|BLOCKQUOTE|PRE|TABLE)$/.test(x.tagName)) break; rest.push(x); }
        const span = h("span", { cls: "org-body" });
        br.before(span);
        span.append(...rest);
        if (span.textContent.trim() || span.querySelector("img")) bodies.push(span); else span.replaceWith(...span.childNodes);
      }
      for (const x of blk.children) if (x !== lineBox && /^(UL|OL|P|DIV|BLOCKQUOTE|PRE|TABLE)$/.test(x.tagName)) bodies.push(x);
    }
    if (!bodies.length) continue;
    const text = (blk.firstElementChild?.tagName === "P" ? blk.firstElementChild : blk).textContent.split("\n")[0].trim().slice(0, 120);
    const n0 = (seen.get(text) || 0) + 1;
    seen.set(text, n0);
    const key = `${path}\u0000${text}\u0000${n0}`;
    blk._orgBodies = bodies;
    blk._orgKey = key;
    blk.classList.add("org-foldable");
    const btn = h("button", { type: "button", cls: "org-fold", "aria-label": ft("fold") });
    setIcon(btn, "chevron-down");
    const dots = h("button", { type: "button", cls: "org-ellipsis", text: "…" });
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); orgToggleFold(blk, null, e.shiftKey ? el : null); });
    dots.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); orgToggleFold(blk, false); });
    for (const ev of ["mousedown", "dblclick"]) { btn.addEventListener(ev, (e) => e.stopPropagation()); dots.addEventListener(ev, (e) => e.stopPropagation()); }
    const host = blk.firstElementChild?.tagName === "P" ? blk.firstElementChild : blk;
    const cb = host.firstChild?.nodeType === 1 && host.firstChild.classList.contains("task-box") ? host.firstChild : null;
    (cb ? cb : host.firstChild) ? (cb || host.firstChild).before(btn) : host.append(btn);
    const lineEnd = host.querySelector(":scope > .org-body") || [...host.childNodes].find((x) => x.nodeType === 1 && /^(UL|OL)$/.test(x.tagName));
    if (lineEnd) lineEnd.before(dots); else host.append(dots);
  }
  orgApplyFold(el);
}
function orgApplyFold(el) {
  for (const blk of el.querySelectorAll(".org-foldable")) {
    const folded = !!FOLDS.get(blk._orgKey);
    blk.classList.toggle("is-collapsed", folded);
    const btn = blk.querySelector(":scope > .org-fold, :scope > p > .org-fold");
    if (btn) { btn.setAttribute("aria-expanded", String(!folded)); btn.title = folded ? ft("unfold") : ft("fold"); btn.setAttribute("aria-label", btn.title); }
    const dots = blk.querySelector(":scope > .org-ellipsis, :scope > p > .org-ellipsis");
    if (dots) dots.title = ft("unfold");
  }
  // hide in document order so nested folds and sections inside folded headings behave like Org
  const hidden = new Set();
  for (const blk of el.querySelectorAll(".org-foldable")) {
    if (!blk.classList.contains("is-collapsed")) continue;
    for (const b of blk._orgBodies) hidden.add(b);
  }
  for (const blk of el.querySelectorAll(".org-foldable")) for (const b of blk._orgBodies) b.classList.toggle("org-hidden", hidden.has(b));
}
function orgToggleFold(blk, force, scope) {
  const want = force ?? !FOLDS.get(blk._orgKey);
  const root = blk.closest(".markdown-rendered") || blk.parentElement;
  const targets = scope ? [...scope.querySelectorAll(".org-foldable")] : [blk];
  for (const b of targets) { if (want) FOLDS.set(b._orgKey, true); else FOLDS.delete(b._orgKey); }
  saveFold();
  for (const r of new Set([root, ...$$(".markdown-rendered").filter((x) => x.querySelector(".org-foldable") && !x.parentElement.closest(".markdown-rendered"))])) orgApplyFold(r);
}
/** Palette commands: fold or unfold every heading and checklist item of the note in the editor's reading view. */
export function foldNote(fold) {
  const root = $("#editor .sn-reading") || $("#editor .markdown-rendered");
  if (!root) { echo(LANG === "ru" ? "Откройте заметку в режиме чтения (Ctrl+E)" : "Open the note in reading view first (Ctrl+E)"); return; }
  const first = root.querySelector(".org-foldable");
  if (first) orgToggleFold(first, fold, root);
}

