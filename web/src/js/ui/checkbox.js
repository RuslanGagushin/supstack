/* =========================================================
   A checklist's box, drawn instead of the [ ] or [x] in a note's text.
   ========================================================= */
import { t } from "../core/i18n.js";
import { boxState } from "../core/checklist.js";
import { h } from "./dom.js";

const RING = '<circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5"/>';
const PATHS = {
  todo: RING,
  done: '<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.9 8.2l2.1 2.1 4.1-4.4" fill="none" stroke="var(--on-accent)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
};
const svg = (id) => `<svg class="task-svg" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${PATHS[id] || PATHS.todo}</svg>`;

/** A clickable box: a click ticks or unticks it. */
export function checkBox(ch, attrs = {}) {
  const st = boxState(ch) || boxState(" ");
  const name = t(st.open ? "boxOpen" : "boxDone");
  const el = h("button", { type: "button", cls: `task-box s-${st.id}`, role: "checkbox", "aria-checked": String(!st.open), "aria-label": name, title: name, ...attrs });
  el.dataset.state = st.ch;
  el.innerHTML = svg(st.id);
  return el;
}
