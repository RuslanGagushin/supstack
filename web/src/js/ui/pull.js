/* =========================================================
   Pull down to sync (spec UI-16): on a touch screen, pulling the list of notes down from its top fills a ring around the
   action's icon; let go once it is full and the vault syncs with Git (Sync now), or, with no Git set up, the folder is
   looked through again for changes made outside the app. The ring spins while that runs.
   ========================================================= */
import { t } from "../core/i18n.js";
import { pollChanges } from "../services/vault.js";
import { runSync, syncConfigured } from "../services/sync.js";
import { vault } from "../services/state.js";
import { h, ic } from "./dom.js";
import { notice } from "./ui.js";

/** How far the finger travels to fill the ring, in CSS pixels. */
export const PULL_FULL = 72;
let drag = null;

const scroller = (e) => e.target.closest?.(".sn-board.is-notes .sn-scroll");
function ring() {
  let el = document.querySelector(".sn-pull");
  if (!el) {
    el = h("div", { cls: "sn-pull", role: "progressbar", "aria-label": syncConfigured() ? t("pullSync") : t("pullCheck"), "aria-valuemin": "0", "aria-valuemax": "100" }, ic("sn-pull-icon", syncConfigured() ? "refresh-cw" : "folder-sync"));
    document.body.append(el);
  }
  return el;
}
function place(el, scroll, dy) {
  const r = scroll.getBoundingClientRect(), p = Math.min(1, dy / PULL_FULL);
  el.style.setProperty("--pull", String(p));
  el.style.top = r.top + Math.min(dy, PULL_FULL) * 0.6 + "px";
  el.style.left = r.left + r.width / 2 + "px";
  el.setAttribute("aria-valuenow", String(Math.round(p * 100)));
  el.classList.toggle("is-full", p >= 1);
}
document.addEventListener("touchstart", (e) => {
  const scroll = scroller(e);
  if (!scroll || scroll.scrollTop > 0 || e.touches.length !== 1 || !vault.fs || document.querySelector(".sn-pull.is-busy")) { drag = null; return; }
  drag = { scroll, y0: e.touches[0].clientY, x0: e.touches[0].clientX, dy: 0, on: false };
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (!drag) return;
  const dy = e.touches[0].clientY - drag.y0, dx = Math.abs(e.touches[0].clientX - drag.x0);
  if (!drag.on && (dy < 8 || dx > dy || drag.scroll.scrollTop > 0)) { if (dy < 0 || dx > 12) drag = null; return; } // a scroll or a sideways swipe
  drag.on = true;
  drag.dy = Math.max(0, dy - 8);
  place(ring(), drag.scroll, drag.dy);
}, { passive: true });
document.addEventListener("touchend", () => finishPull(), { passive: true });
document.addEventListener("touchcancel", () => { drag = null; document.querySelector(".sn-pull:not(.is-busy)")?.remove(); }, { passive: true });

/** The finger let go: run the action once the ring is full, else put it away. */
export async function finishPull(dy = drag?.on ? drag.dy : -1) {
  drag = null;
  const el = document.querySelector(".sn-pull");
  if (dy < PULL_FULL) { el?.remove(); return false; }
  el?.classList.add("is-busy");
  try {
    if (syncConfigured()) await runSync();
    else { await pollChanges({ force: true }); notice(t("pullChecked")); }
  } finally { el?.remove(); }
  return true;
}
