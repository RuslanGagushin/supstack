// Note actions: create, move between notebooks, rename, delete, undo, checklists, daily notes, settings.
// Notebooks are folders (a folder's index.md is its text): tests/folders.test.mjs has the notebooks' own actions.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { openVault, ev, raw, fsText } from "./harness.mjs";

const fmOf = (p) => ev((p) => vault.notes.get(p)?.fm ?? null, p);
const parentsOf = (p) => ev((p) => { setGraph(buildGraph()); return graph.parentsOf(p).sort(); }, p);
const NOTES = {
  "Home/index.md": "---\nicon: house\n---\nThe home notebook. See [[Garden]] and [[Home/Garden|my garden]] and ![[Garden#Beds]].\n",
  "Home/Garden.md": "Beds and trees.\n- [ ] water\n- [x] plant\n```\n- [ ] not a task\n```\n- [ ] weed\n",
  "Home/Rake.md": "A rake.\n",
  "Home/Shed/index.md": "Tools.\n",
  "Home/Shed/Saw.md": "A saw.\n",
};

describe("create", () => {
  beforeEach(() => openVault({ demo: false, notes: NOTES }));

  test("a new note goes into the notebook's folder, plain: no parents field", async () => {
    const p = await ev(() => createCard("Roses", "Home/index.md", "red ones"));
    assert.equal(p, "Home/Roses.md");
    assert.equal(await raw(p), "red ones\n");
    assert.deepEqual(await parentsOf(p), ["Home/index.md"]);
    assert.equal(await ev(() => createCard("Beside", "Home/Garden.md")), "Home/Beside.md", "given a note, it goes beside it");
    assert.equal(await ev(() => createCard("Top", null)), "Top.md", "with no notebook, at the top of the vault");
  });

  test("names stay unique and clean; empty titles get a name; index is the notebook's own", async () => {
    assert.equal(await ev(() => createCard("garden", "Home/index.md")), "Home/garden 1.md", "Home/Garden.md exists: case-insensitive clash");
    assert.equal(await ev(() => createCard("a/b?", null)), "a b.md");
    assert.equal(await ev(() => createCard("   ", null)), "Untitled.md");
    assert.equal(await ev(() => createCard("index", "Home/index.md")), "Home/index 1.md");
  });

  test("a new note can take tags", async () => {
    const p = await ev(() => createCard("Tulip", "Home/index.md", "", { tags: ["spring"] }));
    assert.deepEqual(await fmOf(p), { tags: ["spring"] });
  });

  test("the composer creates a note on Enter in the open notebook, the first line is the title", async () => {
    await ev(() => setTarget("Home/index.md"));
    const page = (await import("./harness.mjs")).page;
    await page.fill(".sn-composer textarea", "Pond\nwith fish");
    await page.press(".sn-composer textarea", "Enter");
    await page.waitForFunction(() => vault.notes.has("Home/Pond.md"));
    assert.equal(await raw("Home/Pond.md"), "with fish\n");
  });
});

describe("moves", () => {
  beforeEach(() => openVault({ demo: false, notes: NOTES }));

  test("a drop moves a note into a notebook or to the top, and links by path follow", async () => {
    await ev(() => dropCards([{ child: "Home/Garden.md" }], "Home/Shed/index.md"));
    assert.deepEqual(await parentsOf("Home/Shed/Garden.md"), ["Home/Shed/index.md"]);
    assert.equal(await fsText("Home/Garden.md"), null);
    assert.match(await raw("Home/index.md"), /See \[\[Garden\]\] and \[\[Home\/Shed\/Garden\|my garden\]\] and !\[\[Garden#Beds\]\]/);
    await ev(() => dropCards([{ child: "Home/Shed/Garden.md" }], null));
    assert.deepEqual(await parentsOf("Garden.md"), []);
  });

  test("a notebook never goes into itself or a notebook inside it, and a drop on a note does nothing", async () => {
    await ev(() => dropCards([{ child: "Home/index.md" }], "Home/Shed/index.md"));
    await ev(() => dropCards([{ child: "Home/Garden.md" }], "Home/Shed/Saw.md"));
    assert.deepEqual(await ev(() => [...vault.notes.keys()].sort()), Object.keys(NOTES).sort());
  });

  test("an icon left in a note's frontmatter is kept in the file and not drawn", async () => {
    assert.equal((await fmOf("Home/index.md")).icon, "house");
    await ev(() => addTags(["Home/index.md"], ["home"]));
    assert.equal((await fmOf("Home/index.md")).icon, "house");
    assert.equal(await ev(() => typeof globalThis.cardIcon), "undefined");
  });

  test("a broken frontmatter is never overwritten", async () => {
    await ev(() => writeRaw("Bad.md", "---\na: [\n---\nkeep me\n"));
    await ev(() => addTags(["Bad.md"], ["star"]));
    assert.equal(await raw("Bad.md"), "---\na: [\n---\nkeep me\n");
  });
});

describe("rename", () => {
  beforeEach(() => openVault({ demo: false, notes: NOTES }));

  test("renames the file and every link to it, keeping aliases and headings; pins and the list follow", async () => {
    await ev(async () => { S.pinned = ["Home/Garden.md"]; setTarget("Home/Garden.md"); });
    const np = await ev(() => renameCard("Home/Garden.md", "Yard"));
    assert.equal(np, "Home/Yard.md");
    assert.equal(await raw("Home/index.md"), "---\nicon: house\n---\nThe home notebook. See [[Yard]] and [[Home/Yard|my garden]] and ![[Yard#Beds]].\n");
    assert.equal(await fsText("Home/Garden.md"), null);
    assert.match(await fsText("Home/Yard.md"), /Beds and trees/);
    assert.deepEqual(await ev(() => [S.pinned, board.target]), [["Home/Yard.md"], "Home/Yard.md"]);
  });

  test("a notebook's name is its folder's: the notes in it go along", async () => {
    assert.equal(await ev(() => renameCard("Home/Shed/index.md", "Barn")), "Home/Barn/index.md");
    assert.deepEqual(await parentsOf("Home/Barn/Saw.md"), ["Home/Barn/index.md"]);
  });

  test("refuses a name that exists", async () => {
    assert.equal(await ev(() => renameCard("Home/Garden.md", "rake")), "Home/Garden.md");
    assert.notEqual(await raw("Home/Garden.md"), null);
  });
});

describe("delete and undo", () => {
  beforeEach(() => openVault({ demo: false, notes: NOTES }));

  test("undo reverts a change, then nothing is left to undo", async () => {
    const before = await raw("Home/Rake.md");
    await ev(() => addTags(["Home/Rake.md"], ["hammer"]));
    await ev(() => undo());
    assert.equal(await raw("Home/Rake.md"), before);
    assert.equal(await ev(() => undoStack.length), 0);
  });

  test("undo removes a created note", async () => {
    await ev(() => createCard("Temp", null));
    await ev(() => undo());
    assert.equal(await raw("Temp.md"), null);
    assert.equal(await fsText("Temp.md"), null);
  });

  test("delete puts a copy in .trash on disk vaults, undo brings the note back", async () => {
    await ev(() => { vault.fs.kind = "disk"; });
    await ev(() => deleteCards(["Home/Garden.md"]));
    const st = await ev(async () => ({ gone: !vault.notes.has("Home/Garden.md"), trash: await vault.fs.read(".trash/Garden.md") }));
    await ev(() => { vault.fs.kind = "demo"; });
    assert.equal(st.gone, true);
    assert.match(st.trash, /Beds and trees/);
    await ev(() => undo());
    assert.match(await raw("Home/Garden.md"), /Beds and trees/);
  });

  test("deleting several notes asks first", async () => {
    const page = (await import("./harness.mjs")).page;
    const done = ev(() => deleteCards(["Home/Rake.md", "Home/Garden.md"]));
    await page.click(".modal .is-danger");
    await done;
    assert.deepEqual(await ev(() => [vault.notes.has("Home/Rake.md"), vault.notes.has("Home/Garden.md")]), [false, false]);
  });

  test("the undo stack keeps the last 20 actions", async () => {
    await ev(async () => { for (let i = 0; i < 25; i++) await addTags(["Home/Rake.md"], [`t${i}`]); });
    assert.equal(await ev(() => undoStack.length), 20);
  });
});

describe("checklists, daily notes and settings", () => {
  beforeEach(() => openVault({ demo: false, notes: NOTES }));

  test("toggleBox ticks the n-th checkbox, skipping code blocks", async () => {
    await ev(() => toggleBox("Home/Garden.md", 2, true));
    assert.match(await raw("Home/Garden.md"), /- \[ \] water\n- \[x\] plant\n```\n- \[ \] not a task\n```\n- \[x\] weed\n/);
    await ev(() => toggleBox("Home/Garden.md", 1, false));
    assert.match(await raw("Home/Garden.md"), /- \[ \] plant/);
  });

  test("checklist progress on a note counts checkboxes", async () => {
    assert.deepEqual(await ev(() => checklistProgress("Home/Garden.md")), { done: 1, n: 3 });
    assert.equal(await ev(() => checklistProgress("Home/Rake.md")), null);
  });

  test("a tasks file from before 0.51 stays as it was, and a note's task markup is its text", async () => {
    const TASKS = '{"id":"t1","state":" ","title":"Old task","sched":"<2026-10-29 Thu>"}\n';
    const NOTE = "- [/] [#A] Book the tour\n  SCHEDULED: <2026-11-05 Thu>\n- [ ] milk\n";
    await openVault({ demo: false, notes: { "Old.md": NOTE, ".supstack/tasks.jsonl": TASKS } });
    await ev(() => toggleBox("Old.md", 0));
    assert.equal(await raw("Old.md"), NOTE.replace("- [ ] milk", "- [x] milk"), "only [ ] and [x] are boxes");
    assert.equal(await fsText(".supstack/tasks.jsonl"), TASKS);
    assert.deepEqual(await ev(() => checklistProgress("Old.md")), { done: 1, n: 1 });
  });

  test("today's note is daily notes/YYYY-MM-DD.md, a note in the daily notes notebook", async () => {
    await ev(() => openToday());
    const name = await ev(() => formatMoment(new Date(), "YYYY-MM-DD"));
    const p = `daily notes/${name}.md`;
    assert.equal(await raw(p), "");
    assert.equal(await ev(() => editor.path), p);
    assert.equal(await ev((p) => isCard(p), p), true);
    assert.deepEqual(await parentsOf(p), ["daily notes/index.md"]);
    await ev(() => openToday());
    assert.equal(await ev((p) => [...vault.notes.keys()].filter((x) => x === p).length, p), 1, "opening it again doesn't make a second note");
  });

  test("a vault on disk keeps its settings in .supstack/settings.json", async () => {
    await ev(async () => {
      vault.fs.kind = "disk";
      S.pinned = ["Home/index.md"];
      await saveSettings();
      vault.fs.kind = "demo";
    });
    const data = JSON.parse(await fsText(".supstack/settings.json"));
    assert.deepEqual(data.pinned, ["Home/index.md"]);
    assert.equal(data.defaultSort, "name");
    assert.equal(data.defaultDepth, undefined, "the board has no depth any more");
    assert.equal(data.hierarchy, undefined, "notebooks are folders: nothing to choose");
  });

  test("settings from where versions up to 0.15 kept them move to .supstack/settings.json", async () => {
    await openVault({ demo: false, notes: { "A.md": "a" } });
    const r = await ev(async () => {
      const fs = vault.fs;
      fs.kind = "disk";
      fs.add(".obsidian/plugins/supsidian/data.json", JSON.stringify({ pinned: ["A.md"], defaultSort: "modified", parentsField: "up", unknown: 1 }));
      await loadVault(fs);
      fs.kind = "demo";
      return { pinned: S.pinned, sort: S.defaultSort };
    });
    assert.deepEqual(r, { pinned: ["A.md"], sort: "modified" });
    const data = JSON.parse(await fsText(".supstack/settings.json"));
    assert.deepEqual([data.pinned, data.defaultSort, data.parentsField, data.unknown], [["A.md"], "modified", undefined, undefined], "settings that no longer exist are dropped");
  });

  test("a vault saved by an older version drops the settings that are gone, and its manual order becomes by name", async () => {
    await openVault({ demo: false, notes: { "A/index.md": "a", "A/B.md": "b" } });
    const retired = ["defaultLayout", "cardFace", "previewLength", "cardMaxHeight", "defaultDepth", "defaultGrouped", "hierarchy"];
    const r = await ev(async (retired) => {
      const fs = vault.fs;
      fs.kind = "disk";
      fs.add(".supstack/settings.json", JSON.stringify({ pinned: [], defaultLayout: "columns", cardFace: "compact", previewLength: 200, cardMaxHeight: 100, defaultDepth: 0, defaultGrouped: true, hierarchy: "parents", defaultSort: "manual", outlineSort: "manual" }));
      localStorage.setItem("sn-board:disk:" + fs.name, JSON.stringify({ target: "A/index.md", layout: "columns", heroCollapsed: true, depth: 0, grouped: true, sort: "manual" }));
      await loadVault(fs);
      await saveSettings();
      fs.kind = "demo";
      return {
        retired: retired.filter((k) => k in S), sorts: [S.defaultSort, S.outlineSort],
        board: [board.target, board.sort, ...["layout", "heroCollapsed", "depth", "grouped"].map((k) => k in board)],
        rows: [...document.querySelectorAll("#board .sn-rows .sn-row")].map((x) => x.dataset.path), notes: $("#app").classList.contains("notes-layout"),
      };
    }, retired);
    assert.deepEqual(r.retired, []);
    assert.deepEqual(r.sorts, ["name", "name"]);
    assert.deepEqual(r.board, ["A/index.md", "name", false, false, false, false]);
    assert.deepEqual(r.rows, ["A/B.md"], "A's own text is the list's description, not a row");
    assert.equal(r.notes, true);
    const data = JSON.parse(await fsText(".supstack/settings.json"));
    assert.deepEqual(retired.filter((k) => k in data), []);
  });

  test("notes stay where they are: every folder but the app's own is a notebook", async () => {
    await openVault({ demo: false, notes: {
      "Top.md": "see [[Projects/Plan]]", "Projects/Plan.md": "plan", "daily notes/2026-11-05.md": "day", "attachments/readme.md": "about the files",
    } });
    assert.deepEqual(await ev(() => [...vault.notes.keys()].sort()), ["Projects/Plan.md", "Top.md", "attachments/readme.md", "daily notes/2026-11-05.md"]);
    assert.deepEqual(await ev(() => [graph.parentsOf("Projects/Plan.md"), resolveLink("Projects/Plan", "Top.md"), graph.roots().sort()]),
      [["Projects/index.md"], "Projects/Plan.md", ["Projects/index.md", "Top.md", "daily notes/index.md"]]);
    assert.equal(await ev(() => isCard("attachments/readme.md")), false);
  });
});
