/* =========================================================
   Drag & drop: notes and notebooks into a notebook (a row of the list or of the tree) or the top of the vault
   ========================================================= */
import { baseName } from "../core/util.js";
import { board, graph } from "../services/state.js";
import { isNotebook, linkText } from "../services/vault.js";
import { $$, h } from "./dom.js";
import { dropCards } from "./actions.js";

export const dnd = {
  drag: null,
  ghost: null,
  draggable(el, get) {
    el.draggable = true;
    el.addEventListener("dragstart", (e) => {
      if (e.target.closest?.("textarea, input")) return;
      const d = get();
      const extra = board.selection.has(d.child) ? [...board.selection].filter((p) => p !== d.child && graph.has(p)).map((p) => ({ child: p })) : [];
      dnd.drag = [d, ...extra];
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", dnd.drag.map((x) => `[[${linkText(x.child)}]]`).join("\n"));
      dnd.ghost = h("div", { cls: "sn-drag-ghost", text: baseName(d.child) + (extra.length ? ` +${extra.length}` : "") });
      document.body.append(dnd.ghost);
      e.dataTransfer.setDragImage(dnd.ghost, 10, 10);
      requestAnimationFrame(() => el.classList.add("is-dragging"));
      e.stopPropagation();
    });
    el.addEventListener("dragend", () => { el.classList.remove("is-dragging"); dnd.cleanup(); });
  },
  cleanup() { dnd.drag = null; dnd.ghost?.remove(); dnd.ghost = null; $$(".is-drop-inside").forEach((x) => x.classList.remove("is-drop-inside")); },
  dropTarget(el, get) {
    // into a notebook, never into itself or a notebook inside it
    const valid = (info) => dnd.drag && (info.root || isNotebook(info.path)) &&
      !dnd.drag.some((d) => d.child === info.path || (info.path && graph.isDescendant(d.child, info.path)));
    el.addEventListener("dragover", (e) => {
      if (!dnd.drag) return;
      if (!valid(get())) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      el.classList.add("is-drop-inside");
    });
    el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("is-drop-inside"); });
    el.addEventListener("drop", (e) => {
      if (!dnd.drag) return;
      const info = get();
      if (!valid(info)) return;
      e.preventDefault();
      e.stopPropagation();
      const items = dnd.drag;
      dnd.cleanup();
      dropCards(items, info.root ? null : info.path);
    });
  },
};
