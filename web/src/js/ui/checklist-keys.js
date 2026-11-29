/* =========================================================
   Ctrl+Enter in the editor: tick or untick the box on the caret's line; a plain line or list item gets a box.
   ========================================================= */
import { t } from "../core/i18n.js";
import { BOX_ITEM_RE, LIST_ITEM_RE } from "../core/checklist.js";
import { isMod } from "./dom.js";
import { echo } from "./ui.js";
import { edInsert, updateEdToolbar } from "./editor-toolbar.js";

/** The caret line's box toggled ("- [ ]" ⇄ "- [x]"), or a box added to it; null for a heading. */
export function toggledBoxLine(line) {
  let m = BOX_ITEM_RE.exec(line);
  if (m) {
    const to = m[3] === " " ? "x" : " ";
    const at = line.indexOf("[", m[1].length + m[2].length);
    return { text: line.slice(0, at + 1) + to + line.slice(at + 2), ticked: to === "x" };
  }
  if (/^#{1,6}[ \t]/.test(line)) return null;
  if ((m = LIST_ITEM_RE.exec(line))) return { text: `${m[1]}${m[2]} [ ] ${m[3]}`, ticked: false };
  const lead = /^[ \t]*/.exec(line)[0];
  return { text: lead + "- [ ] " + line.slice(lead.length), ticked: false };
}
function toggleBoxAtCaret(ta) {
  const v = ta.value, s = ta.selectionStart;
  const ls = v.lastIndexOf("\n", s - 1) + 1;
  let le = v.indexOf("\n", s); if (le < 0) le = v.length;
  const line = v.slice(ls, le), r = toggledBoxLine(line);
  if (!r) return;
  const caret = Math.max(ls, Math.min(ls + r.text.length, s + r.text.length - line.length));
  edInsert(ta, ls, le, r.text, caret);
  echo(r.ticked ? t("boxOn") : t("boxOff"));
  updateEdToolbar?.();
}
/** The editor's checklist key; true when handled. */
export function checklistKey(e, ta) {
  if (isMod(e) && !e.shiftKey && !e.altKey && e.key === "Enter") { e.preventDefault(); toggleBoxAtCaret(ta); return true; }
  return false;
}
