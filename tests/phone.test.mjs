// A phone (spec §5.3): a touch screen 412px wide, where (pointer: coarse) and (hover: none) match.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { openVault, ev, settle } from "./harness.mjs";
import * as H from "./harness.mjs";

const page = () => H.page;
const PHONE = { viewport: { width: 412, height: 915 }, touch: true, openNotes: "read" };
const noErrors = () => assert.equal(H.errors.length, 0, H.errors.map((e) => e.stack || e).join("\n"));

/** The buttons on top whose tap area is under 40px (a task's box: under 32px), with their size; a hit area drawn by ::after counts. */
const smallTargets = () => ev(() => {
  const out = [];
  for (const e of document.querySelectorAll("button, a[href], [role=button], [role=tab], [role=checkbox], select")) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    if (!top || !(e === top || e.contains(top) || top.contains(e))) continue; // under the note, a toast…
    if (!e.matches("button") && e.closest(".cm-content, .sn-reading, .sn-row-snippet")) continue; // a link in the text
    let [w, h] = [r.width, r.height];
    const a = getComputedStyle(e, "::after");
    if (a.content !== "none" && a.position === "absolute") { w -= (parseFloat(a.left) || 0) + (parseFloat(a.right) || 0); h -= (parseFloat(a.top) || 0) + (parseFloat(a.bottom) || 0); }
    if (Math.min(w, h) < (e.matches(".task-box") ? 32 : 40) - 0.5) out.push(`${(e.getAttribute("aria-label") || e.textContent.trim() || e.className).slice(0, 30)} ${Math.round(w)}×${Math.round(h)}`);
  }
  return out;
});

describe("tap targets (UI-9)", () => {
  test("in the list and a note being read or edited, every button is at least 40px, a checklist's box 32px", async () => {
    await openVault(PHONE);
    assert.deepEqual(await smallTargets(), [], "the list");
    await ev(() => openEditor("cards/This week.md", { focus: false }));
    await settle();
    assert.deepEqual(await smallTargets(), [], "a note being read (fold chevrons beside the boxes)");
    await ev(() => closeEditor());
    await ev(() => openEditor("cards/This week.md", { edit: true, focus: false }));
    await settle();
    assert.deepEqual(await smallTargets(), [], "a note being edited");
    noErrors();
  });
});

describe("the formatting bar (UI-10)", () => {
  test("it scrolls sideways, and its edge fades where more buttons are past it", async () => {
    await openVault({ ...PHONE, viewport: { width: 280, height: 800 } }); // a narrow phone: the bar holds more than fits
    await ev(() => openEditor("cards/This week.md", { edit: true, focus: false }));
    await settle();
    const state = () => ev(() => { const b = document.querySelector(".sn-ed-toolbar"); return { scrolls: b.scrollWidth > b.clientWidth, start: b.classList.contains("fade-start"), end: b.classList.contains("fade-end"), mask: getComputedStyle(b).maskImage !== "none" }; });
    assert.deepEqual(await state(), { scrolls: true, start: false, end: true, mask: true });
    await ev(() => { const b = document.querySelector(".sn-ed-toolbar"); b.scrollLeft = b.scrollWidth; });
    await settle();
    assert.deepEqual(await state(), { scrolls: true, start: true, end: false, mask: true });
    await page().setViewportSize({ width: 1280, height: 800 });
    await settle(); await settle();
    assert.deepEqual(await state(), { scrolls: false, start: false, end: false, mask: false }, "wide: no scrolling, no fade");
    noErrors();
  });
});

describe("keyboard hints (UI-11)", () => {
  test("a device without hover shows none in the palette", async () => {
    await openVault(PHONE);
    assert.equal(await ev(() => matchMedia("(hover: none)").matches), true);
    const shown = (sel) => ev((sel) => [...document.querySelectorAll(sel)].some((e) => getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0), sel);
    await ev(() => { commandPalette(); });
    await settle();
    assert.equal(await shown(".prompt .suggestion-item"), true);
    assert.deepEqual([await shown(".prompt-instructions"), await shown(".prompt .suggestion-item .suggestion-keys")], [false, false], "the palette's foot and its rows' keys");
    await page().keyboard.press("Escape");
    await ev(() => settingsModal("keys"));
    await settle();
    assert.equal(await shown(".mod-settings .suggestion-keys"), true, "Settings › Keyboard shortcuts still lists them");
  });
});
