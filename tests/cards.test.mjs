// Note actions: create, move between notebooks, rename, delete, undo, checklists, daily notes, settings.
// Notebooks are folders: tests/folders.test.mjs has the notebooks' own actions.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { openVault, ev, raw, fsText } from "./harness.mjs";

const fmOf = (p) => ev((p) => vault.notes.get(p)?.fm ?? null, p);
const parentsOf = (p) => ev((p) => { setGraph(buildGraph()); return graph.parentsOf(p).sort(); }, p);
const NOTES = {
  "Home/Home.md": "---\nicon: house\n---\nThe home notebook. See [[Garden]] and [[Home/Garden|my garden]] and ![[Garden#Beds]].\n",
  "Home/Garden.md": "Beds and trees.\n- [ ] water\n- [x] plant\n```\n- [ ] not a task\n```\n- [ ] weed\n",
  "Home/Rake.md": "A rake.\n",
  "Home/Shed/Shed.md": "Tools.\n",
  "Home/Shed/Saw.md": "A saw.\n",
};

describe("create", () => {
  beforeEach(() => openVault({ demo: false, notes: NOTES }));

  test("a new note goes into the notebook's folder, plain: no parents field", async () => {
    const p = await ev(() => createCard("Roses", "Home/", "red ones"));
    assert.equal(p, "Home/Roses.md");
    assert.equal(await raw(p), "red ones\n");
    assert.deepEqual(await parentsOf(p), ["Home/"]);
    assert.equal(await ev(() => createCard("Beside", "Home/Garden.md")), "Home/Beside.md", "given a note, it goes beside it");
    assert.equal(await ev(() => createCard("Top", null)), "Top.md", "with no notebook, at the top of the vault");
  });

  test("names stay unique and clean; empty titles get a name; index is a name like any other", async () => {
    assert.equal(await ev(() => createCard("garden", "Home/")), "Home/garden 1.md", "Home/Garden.md exists: case-insensitive clash");
    assert.equal(await ev(() => createCard("a/b?", null)), "a b.md");
    assert.equal(await ev(() => createCard("   ", null)), "Untitled.md");
    assert.equal(await ev(() => createCard("index", "Home/")), "Home/index.md");
  });

  test("a new note can take tags", async () => {
    const p = await ev(() => createCard("Tulip", "Home/", "", { tags: ["spring"] }));
    assert.deepEqual(await fmOf(p), { tags: ["spring"] });
  });

  test("the composer creates a note on Enter in the open notebook, the first line is the title", async () => {
    await ev(() => setTarget("Home/"));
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
    await ev(() => dropCards([{ child: "Home/Garden.md" }], "Home/Shed/"));
    assert.deepEqual(await parentsOf("Home/Shed/Garden.md"), ["Home/Shed/"]);
    assert.equal(await fsText("Home/Garden.md"), null);
    assert.match(await raw("Home/Home.md"), /See \[\[Garden\]\] and \[\[Home\/Shed\/Garden\|my garden\]\] and !\[\[Garden#Beds\]\]/);
    await ev(() => dropCards([{ child: "Home/Shed/Garden.md" }], null));
    assert.deepEqual(await parentsOf("Garden.md"), []);
  });

  test("a notebook never goes into itself or a notebook inside it, and a drop on a note does nothing", async () => {
    await ev(() => dropCards([{ child: "Home/" }], "Home/Shed/"));
    await ev(() => dropCards([{ child: "Home/Garden.md" }], "Home/Shed/Saw.md"));
    assert.deepEqual(await ev(() => [...vault.notes.keys()].sort()), Object.keys(NOTES).sort());
  });

  test("an icon left in a note's frontmatter is kept in the file and not drawn", async () => {
    assert.equal((await fmOf("Home/Home.md")).icon, "house");
    await ev(() => addTags(["Home/Home.md"], ["home"]));
    assert.equal((await fmOf("Home/Home.md")).icon, "house");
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
    await ev(async () => { S.pinned = ["Home/Garden.md"]; openEditor("Home/Garden.md", { focus: false }); });
    const np = await ev(() => renameCard("Home/Garden.md", "Yard"));
    assert.equal(np, "Home/Yard.md");
    assert.equal(await raw("Home/Home.md"), "---\nicon: house\n---\nThe home notebook. See [[Yard]] and [[Home/Yard|my garden]] and ![[Yard#Beds]].\n");
    assert.equal(await fsText("Home/Garden.md"), null);
    assert.match(await fsText("Home/Yard.md"), /Beds and trees/);
    assert.deepEqual(await ev(() => [S.pinned, editor.path]), [["Home/Yard.md"], "Home/Yard.md"]);
  });

  test("a notebook's name is its folder's: the notes in it go along", async () => {
    assert.equal(await ev(() => renameCard("Home/Shed/", "Barn")), "Home/Barn/");
    assert.deepEqual(await parentsOf("Home/Barn/Saw.md"), ["Home/Barn/"]);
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
    assert.deepEqual(await parentsOf(p), ["daily notes/"]);
    await ev(() => openToday());
    assert.equal(await ev((p) => [...vault.notes.keys()].filter((x) => x === p).length, p), 1, "opening it again doesn't make a second note");
  });

  test("a vault on disk keeps its settings in .supstack/settings.json", async () => {
    await ev(async () => {
      vault.fs.kind = "disk";
      S.pinned = ["Home/"];
      await saveSettings();
      vault.fs.kind = "demo";
    });
    const data = JSON.parse(await fsText(".supstack/settings.json"));
    assert.deepEqual(data.pinned, ["Home/"]);
    assert.equal(data.defaultSort, "name");
    assert.equal(data.defaultDepth, undefined, "the board has no depth any more");
    assert.equal(data.hierarchy, undefined, "notebooks are folders: nothing to choose");
  });

  test("notes stay where they are: every folder but the app's own is a notebook", async () => {
    await openVault({ demo: false, notes: {
      "Top.md": "see [[Projects/Plan]]", "Projects/Plan.md": "plan", "daily notes/2026-11-05.md": "day", "attachments/readme.md": "about the files",
    } });
    assert.deepEqual(await ev(() => [...vault.notes.keys()].sort()), ["Projects/Plan.md", "Top.md", "attachments/readme.md", "daily notes/2026-11-05.md"]);
    assert.deepEqual(await ev(() => [graph.parentsOf("Projects/Plan.md"), resolveLink("Projects/Plan", "Top.md"), graph.roots().sort()]),
      [["Projects/"], "Projects/Plan.md", ["Projects/", "Top.md", "daily notes/"]]);
    assert.equal(await ev(() => isCard("attachments/readme.md")), false);
  });
});
