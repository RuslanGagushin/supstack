/* =========================================================
   A note's checklists: list items with a box, "- [ ] open" or "- [x] ticked". They are plain Markdown and count
   towards the note's progress; nothing else reads them.
   ========================================================= */

/** A box in a note's text, also in quotes and callouts, open or ticked ([ ], [x]). Boxes are numbered in this
 *  pattern's order (ui/markdown.js setBoxState); a box with any other character reads as text. */
export const BOX_LINE_RE = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[)([ xX])(\])(?=[ \t]|$)/gm;
const BOXES = { " ": { ch: " ", id: "todo", open: true }, x: { ch: "x", id: "done", open: false } };
/** The state of a box character ("X" reads as "x"): open or done, or null for a character that is not a box. */
export const boxState = (ch) => BOXES[ch === "X" ? "x" : ch] || null;
/** A list item with a box at the start of a line (not in a quote): its indent, marker, box and the rest. */
export const BOX_ITEM_RE = /^([ \t]*)([-*+]|\d+[.)])[ \t]+\[([ xX])\](?:[ \t]+|$)(.*)$/;
/** A list item without a box. */
export const LIST_ITEM_RE = /^([ \t]*)([-*+]|\d+[.)])[ \t]+(.*)$/;

/** The boxes in a note's text (outside its frontmatter and code blocks): how many there are and how many are ticked. */
export function noteChecklist(raw) {
  const lines = String(raw || "").split("\n");
  let i = 0, n = 0, done = 0, inCode = false;
  if (/^---\s*$/.test(lines[0] || "")) { for (i = 1; i < lines.length; i++) if (/^(---|\.\.\.)\s*$/.test(lines[i])) { i++; break; } }
  for (; i < lines.length; i++) {
    const L = lines[i].replace(/\r$/, "");
    if (/^\s*(```|~~~)/.test(L)) { inCode = !inCode; continue; }
    if (inCode) continue;
    const m = BOX_ITEM_RE.exec(L);
    if (!m) continue;
    n++;
    if (m[3] !== " ") done++;
  }
  return { n, done };
}
