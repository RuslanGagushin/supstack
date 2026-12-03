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
    await ev(() => openEditor("This week.md", { focus: false }));
    await settle();
    assert.deepEqual(await smallTargets(), [], "a note being read (fold chevrons beside the boxes)");
    await ev(() => closeEditor());
    await ev(() => openEditor("This week.md", { edit: true, focus: false }));
    await settle();
    assert.deepEqual(await smallTargets(), [], "a note being edited");
    noErrors();
  });
});

describe("the formatting bar (UI-10)", () => {
  test("it scrolls sideways, and its edge fades where more buttons are past it", async () => {
    await openVault({ ...PHONE, viewport: { width: 280, height: 800 } }); // a narrow phone: the bar holds more than fits
    await ev(() => openEditor("This week.md", { edit: true, focus: false }));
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

/** The live note's text. */
const doc = () => ev(() => liveTa().cmView.state.doc.toString());
/** Put the caret (and the selection's other end) in the live note. */
const caret = (a, b = a) => ev(([a, b]) => { const v = liveTa().cmView; v.focus(); v.dispatch({ selection: { anchor: a, head: b } }); }, [a, b]);

describe("the keyboard bar (UI-12)", () => {
  test("while editing, the toolbar sits at the bottom with Aa, the block pad and attachments; the formatting moves into Aa", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "N.md": "Hello world" } });
    await ev(() => openEditor("N.md", { edit: true, focus: true }));
    await settle();
    const bar = await ev(() => { const b = document.querySelector(".sn-ed-toolbar"), r = b.getBoundingClientRect(), s = document.querySelector(".sn-editor-scroll").getBoundingClientRect();
      const shown = (sel) => [...b.querySelectorAll(sel)].filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.dataset.act);
      return { below: r.top >= s.bottom - 1, bottom: Math.round(r.bottom), kb: shown(".sn-kb-only[data-act]"), bold: shown('[data-act="bold"]').length }; });
    assert.deepEqual(bar, { below: true, bottom: 915, kb: ["aa", "pad", "attach"], bold: 0 });
    // Aa: bold over the selection, a heading, a footnote at the end of the note
    await caret(6, 11);
    await page().click('.sn-kb-only[data-act="aa"]');
    assert.equal(await ev(() => document.querySelector(".sn-kpad")?.dataset.pad), "aa");
    await page().click('.sn-kpad-key[data-act="bold"]');
    assert.equal(await doc(), "Hello **world**");
    await page().click('.sn-kpad-key[data-act="heading-2"]');
    assert.equal(await doc(), "## Hello **world**");
    assert.equal(await ev(() => document.querySelector('.sn-kpad-key[data-act="heading-2"]').getAttribute("aria-pressed")), "true", "the caret's heading shows");
    await caret(8);
    await page().click('.sn-kpad-key[data-act="footnote"]');
    assert.equal(await doc(), "## Hello[^1] **world**\n\n[^1]: ");
    assert.equal(await ev(() => liveTa().selectionStart), (await doc()).length, "the caret waits at the footnote's text");
    // tapped again, Aa closes
    await page().click('.sn-kb-only[data-act="aa"]');
    assert.equal(await ev(() => !!document.querySelector(".sn-kpad")), false);
    noErrors();
  });

  test("the block pad moves the caret or the selection, indents and moves lines, and inserts blocks", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "N.md": "one\ntwo" } });
    await ev(() => openEditor("N.md", { edit: true, focus: true }));
    await settle();
    await caret(0);
    await page().click('.sn-kb-only[data-act="pad"]');
    assert.equal(await ev(() => document.querySelector(".sn-kpad")?.dataset.pad), "pad");
    const sel = () => ev(() => [liveTa().selectionStart, liveTa().selectionEnd]);
    await page().click('.sn-kpad-key[data-act="right"]');
    assert.deepEqual(await sel(), [1, 1]);
    await page().click('.sn-kpad-key[data-act="select"]');
    await page().click('.sn-kpad-key[data-act="right"]');
    await page().click('.sn-kpad-key[data-act="right"]');
    assert.deepEqual(await sel(), [1, 3], "with select on, the selection grows");
    await page().click('.sn-kpad-key[data-act="select"]');
    await page().click('.sn-kpad-key[data-act="indent-increase"]');
    assert.equal(await doc(), "\tone\ntwo");
    await page().click('.sn-kpad-key[data-act="indent-decrease"]');
    await page().click('.sn-kpad-key[data-act="move-down"]');
    assert.equal(await doc(), "two\none", "the line moved down");
    await caret((await doc()).length);
    await page().click('.sn-kpad-key[data-act="math"]');
    assert.equal(await doc(), "two\none\n$$\n\n$$\n");
    noErrors();
  });

  test("in a table the block pad turns into the table's: rows and columns added, duplicated and deleted", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "T.md": "Intro\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\nEnd" } });
    await ev(() => openEditor("T.md", { edit: true, focus: true }));
    await settle();
    await page().click('.sn-kb-only[data-act="pad"]');
    await ev(() => liveCellOpen((liveTa().cmView.state.doc.toString()).indexOf("|"), 1, 0));
    await settle(); await settle();
    assert.equal(await ev(() => document.querySelector(".sn-kpad").dataset.pad), "table");
    await page().click('.sn-kpad-key[data-act="rowDuplicate"]');
    await page().click('.sn-kpad-key[data-act="right"]');
    await page().click('.sn-kpad-key[data-act="colDuplicate"]');
    assert.equal(await doc(), "Intro\n\n| A   | B   | B   |\n| --- | --- | --- |\n| 1   | 2   | 2   |\n| 1   | 2   | 2   |\n\nEnd");
    await page().click('.sn-kpad-key[data-act="colDelete"]');
    await page().click('.sn-kpad-key[data-act="rowDelete"]');
    assert.equal(await doc(), "Intro\n\n| A   | B   |\n| --- | --- |\n| 1   | 2   |\n\nEnd");
    noErrors();
  });

  test("the paperclip offers a photo, photos, and any file; on a wide screen the bar is the desktop toolbar again", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "N.md": "x" } });
    await ev(() => openEditor("N.md", { edit: true, focus: true }));
    await settle();
    await page().click('.sn-kb-only[data-act="attach"]');
    assert.deepEqual(await page().$$eval(".menu .menu-item", (xs) => xs.map((x) => x.textContent.trim())), ["Take a photo", "Photos", "Image or file…"]);
    await ev(() => closeMenu());
    await page().click('.sn-kb-only[data-act="pad"]');
    await page().setViewportSize({ width: 1280, height: 800 });
    await ev(() => renderEditor()); await settle();
    assert.deepEqual(await ev(() => [!!document.querySelector(".sn-kpad"), getComputedStyle(document.querySelector(".sn-kb-only")).display, getComputedStyle(document.querySelector('[data-act="bold"]')).display !== "none"]), [false, "none", true]);
    noErrors();
  });

  test("with the on-screen keyboard up, the note ends where it starts, so the bar rides on it", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "N.md": "x" } });
    await ev(() => openEditor("N.md", { edit: true, focus: true }));
    await settle();
    // a WebView that keeps the page's size: the visual viewport loses the keyboard's height
    await ev(() => {
      const vv = window.visualViewport;
      Object.defineProperty(vv, "height", { value: innerHeight - 300, configurable: true });
      vv.dispatchEvent(new Event("resize"));
    });
    await settle();
    const bottom = () => ev(() => Math.round(document.querySelector(".sn-ed-toolbar").getBoundingClientRect().bottom));
    assert.equal(await bottom(), 915 - 300);
    await ev(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event("resize")); });
    await settle();
    // the Android app, drawn edge to edge: the keyboard lies over the page, the visual viewport keeps its size, and the app reports the height
    await ev(() => document.documentElement.classList.add("is-android"));
    await ev(() => window.__snKeyboard(300));
    await settle();
    assert.deepEqual([await bottom(), await ev(() => document.documentElement.classList.contains("kb-open"))], [915 - 300, true]);
    await ev(() => window.__snKeyboard(0));
    await settle();
    assert.equal(await ev(() => document.documentElement.classList.contains("kb-open")), false, "the keyboard went down");
    assert.ok(await bottom() > 915 - 60, "the bar is back at the bottom, above the gesture bar");
    noErrors();
  });
});

describe("the note's header while scrolling (UI-13)", () => {
  test("it slides away as the text scrolls down and comes back as it scrolls up", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "Long.md": Array.from({ length: 120 }, (_, i) => `Line ${i}`).join("\n\n") } });
    await ev(() => openEditor("Long.md", { focus: false }));
    await settle();
    const away = () => ev(() => document.querySelector(".sn-editor-col").classList.contains("is-head-away"));
    await ev(() => { const s = document.querySelector(".sn-editor-scroll"); s.scrollTop = 400; s.dispatchEvent(new Event("scroll")); });
    assert.equal(await away(), true);
    await ev(() => { const s = document.querySelector(".sn-editor-scroll"); s.scrollTop = 200; s.dispatchEvent(new Event("scroll")); });
    assert.equal(await away(), false);
    noErrors();
  });
});

describe("the note's menu (UI-14)", () => {
  test("Copy as Markdown puts the whole file, properties and all, on the clipboard; Close closes the note", async () => {
    await openVault({ ...PHONE, demo: false, notes: { "N.md": "---\ntags: [a]\n---\nBody" } });
    await ev(() => { window.__copied = null; navigator.clipboard.writeText = async (s) => { window.__copied = s; }; });
    await ev(() => openEditor("N.md", { focus: false }));
    await settle();
    await page().click(".sn-editor-more");
    await page().click(".menu > .menu-item >> text=Copy as Markdown");
    assert.equal(await ev(() => window.__copied), "---\ntags: [a]\n---\nBody");
    await page().click(".sn-editor-more");
    await page().click(".menu > .menu-item >> text=Close");
    assert.equal(await ev(() => editor.path), null);
    noErrors();
  });
});

describe("notices wait their turn (UI-15)", () => {
  test("one at a time in the order they came, the next two as edges behind; Undo replaces Undo; a lasting one lets others first", async () => {
    await openVault(PHONE);
    const shown = () => ev(() => [document.querySelector("#toast .sn-toast-text")?.textContent ?? "", document.querySelectorAll(".sn-toast-edge").length]);
    await ev(() => { echo("First"); echo("Second"); echo("Third"); echo("Fourth"); });
    await settle();
    assert.deepEqual(await shown(), ["First", 2]);
    await ev(() => echo(defaultEcho(), { keep: true })); // closed, or its time is up
    assert.deepEqual(await shown(), ["Second", 2]);
    await ev(() => { echo(defaultEcho(), { keep: true }); echo(defaultEcho(), { keep: true }); echo(defaultEcho(), { keep: true }); });
    assert.deepEqual(await shown(), ["", 0]);
    await ev(() => { echo("Deleted A", { undo: true }); echo("Deleted B", { undo: true }); });
    assert.deepEqual(await shown(), ["Deleted B", 0], "only the latest can be undone");
    await ev(() => { echo(defaultEcho(), { keep: true }); echo("Indexing…", { keep: true }); echo("Saved"); });
    assert.deepEqual(await shown(), ["Saved", 1], "the lasting one waits behind");
    await ev(() => echo(defaultEcho(), { keep: true }));
    assert.deepEqual(await shown(), ["Indexing…", 0]);
    noErrors();
  });
});

describe("pull down to sync (UI-16)", () => {
  const touch = (type, y) => ev(([type, y]) => {
    const el = document.querySelector(".sn-board .sn-scroll"), t = new Touch({ identifier: 1, target: el, clientX: 200, clientY: y });
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] }));
  }, [type, y]);
  test("pulled past the ring's full turn, the list is looked through again (with no Git set up); short of it, nothing runs", async () => {
    await openVault(PHONE);
    await ev(() => { window.__pulls = 0; });
    await touch("touchstart", 200);
    await touch("touchmove", 240);
    assert.equal(await ev(() => +getComputedStyle(document.querySelector(".sn-pull")).getPropertyValue("--pull")), 32 / 72);
    await touch("touchend", 240);
    assert.equal(await ev(() => !!document.querySelector(".sn-pull")), false, "let go early: the ring goes, nothing runs");
    await touch("touchstart", 200);
    await touch("touchmove", 300);
    assert.equal(await ev(() => document.querySelector(".sn-pull").classList.contains("is-full")), true);
    await touch("touchend", 300);
    await settle();
    assert.match(await page().textContent("#toast"), /Looked through the folder/);
    noErrors();
  });
});

describe("settings on a phone (UI-17)", () => {
  test("the sections are a list; a section slides in as a page and goes back with ‹ Settings, Escape or a swipe from its edge", async () => {
    await openVault(PHONE);
    await ev(() => settingsModal());
    await settle();
    const state = () => ev(() => ({ page: !!document.querySelector(".sn-set-layout")?.classList.contains("is-page"), open: !!document.querySelector(".mod-settings") }));
    assert.deepEqual(await state(), { page: false, open: true }, "the list first");
    await page().click(".sn-set-tab:has-text('Appearance')");
    assert.deepEqual(await state(), { page: true, open: true });
    assert.equal(await page().textContent(".sn-set-page-title"), "Appearance");
    await page().click(".sn-set-back");
    assert.deepEqual(await state(), { page: false, open: true });
    await page().click(".sn-set-tab:has-text('About')");
    await page().keyboard.press("Escape");
    assert.deepEqual(await state(), { page: false, open: true }, "Escape (and Android's Back) goes back to the list first");
    await page().click(".sn-set-tab:has-text('About')");
    await ev(() => {
      const el = document.querySelector(".sn-set-page"), r = el.getBoundingClientRect();
      const fire = (type, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] })); };
      fire("touchstart", r.left + 6); fire("touchmove", r.left + 60); fire("touchmove", r.left + 260); fire("touchend", r.left + 260);
    });
    assert.deepEqual(await state(), { page: false, open: true }, "swiped back");
    await page().keyboard.press("Escape");
    assert.deepEqual(await state(), { page: false, open: false }, "from the list, Escape closes Settings");
    noErrors();
  });
});

describe("small things (UI-18)", () => {
  test("search fields neither correct nor capitalize; a rename says Done; Escape closes the drawer", async () => {
    await openVault(PHONE);
    await ev(() => { quickOpen(); });
    await settle();
    assert.deepEqual(await page().$eval(".prompt-input", (i) => [i.getAttribute("autocapitalize"), i.getAttribute("autocorrect"), i.getAttribute("spellcheck")]), ["off", "off", "false"]);
    await page().keyboard.press("Escape");
    await ev(() => openEditor("This week.md", { focus: false }));
    await settle();
    assert.equal(await page().$eval(".sn-inline-title", (i) => i.getAttribute("enterkeyhint")), "done");
    await ev(() => closeEditor());
    await ev(() => setSide(true));
    await settle();
    assert.equal(await ev(() => document.querySelector("#app").classList.contains("side-closed")), false);
    await page().keyboard.press("Escape");
    assert.equal(await ev(() => document.querySelector("#app").classList.contains("side-closed")), true);
    noErrors();
  });
});
