// Folder mode (Settings › Notebooks › Folders, docs/folders-migration.md stage 2): a folder is a notebook, a folder of
// folders a stack, a folder's index.md its text; a note is in its folder, whatever its parents: field says.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { openVault, ev, raw, settle } from "./harness.mjs";
import * as H from "./harness.mjs";

const noErrors = () => assert.equal(H.errors.length, 0, H.errors.map((e) => e.stack || e).join("\n"));
const NOTES = {
  "Home.md": "# Home\n\nSee [[Work]].\n",
  "Work/index.md": "About work.\n",
  "Work/Todo.md": "- [ ] Write\n",
  "Work/Projects/Alpha.md": "Alpha #proj\n",
  "cards/Old.md": "---\nparents:\n  - \"[[Home]]\"\n---\nOld one\n",
  "attachments/readme.md": "not a note of the board\n",
  ".supstack/notes.md": "hidden\n",
};
const open = (o = {}) => openVault({ demo: false, notes: NOTES, settings: { hierarchy: "folders" }, ...o });

describe("folder mode", () => {
  test("folders are notebooks in the folder above them; notes are in their folder; nothing is moved into cards/", async () => {
    await open();
    const g = await ev(() => ({
      roots: graph.roots().sort(),
      work: graph.childrenOf("Work/index.md").sort(),
      projects: graph.childrenOf("Work/Projects/index.md"),
      old: graph.parentsOf("cards/Old.md"),
      home: graph.childrenOf("Home.md"),
      names: ["Work/index.md", "Work/Projects/index.md", "Work/Todo.md"].map(baseName),
      atRoot: vault.notes.has("Home.md"),
      hidden: graph.has(".supstack/notes.md") || graph.has("attachments/readme.md"),
    }));
    assert.deepEqual(g.roots, ["Home.md", "Work/index.md", "cards/index.md"]);
    assert.deepEqual(g.work, ["Work/Projects/index.md", "Work/Todo.md"]);
    assert.deepEqual(g.projects, ["Work/Projects/Alpha.md"]);
    assert.deepEqual(g.old, ["cards/index.md"], "the parents: field is not read");
    assert.deepEqual(g.home, []);
    assert.deepEqual(g.names, ["Work", "Projects", "Todo"]);
    assert.equal(g.atRoot, true, "a note at the top stays there");
    assert.equal(g.hidden, false, "hidden folders and attachments/ are not notebooks");
    assert.equal(await ev(() => resolveLink("Work", "Home.md")), "Work/index.md", "[[Work]] is the folder's index.md");
    noErrors();
  });

  test("the sidebar shows a folder of folders as a stack, and a notebook opens with its index.md as its text", async () => {
    await open();
    await settle();
    const rows = await ev(() => [...document.querySelectorAll("#tree .sn-tree-row[data-path]")].map((r) => [r.dataset.path, r.textContent.trim()]));
    const work = rows.find(([p]) => p === "Work/index.md");
    assert.ok(work && /Work/.test(work[1]), JSON.stringify(rows));
    await ev(() => setTarget("Work/index.md"));
    await settle();
    const list = await ev(() => ({ desc: document.querySelector(".sn-list-desc")?.textContent || "", cards: [...document.querySelectorAll("#board .sn-card[data-path]")].map((c) => c.dataset.path) }));
    assert.match(list.desc, /About work/);
    assert.deepEqual(list.cards, ["Work/Projects/index.md", "Work/Todo.md"]);
    // a folder without an index.md opens as well, with no text of its own
    await ev(() => setTarget("Work/Projects/index.md"));
    await settle();
    assert.deepEqual(await ev(() => [...document.querySelectorAll("#board .sn-card[data-path]")].map((c) => c.dataset.path)), ["Work/Projects/Alpha.md"]);
    await ev(() => openEditor("Work/Projects/index.md"));
    assert.notEqual(await ev(() => editor.path), "Work/Projects/index.md", "a folder with no index.md has no note to open");
    noErrors();
  });

  test("a new note goes into the notebook's folder, or the top of the vault, without a parents: field", async () => {
    await open();
    const p = await ev(() => createCard("Beta", "Work/Projects/index.md"));
    assert.equal(p, "Work/Projects/Beta.md");
    assert.equal(await raw(p), "");
    assert.deepEqual(await ev(() => { setGraph(buildGraph()); return graph.parentsOf("Work/Projects/Beta.md"); }), ["Work/Projects/index.md"]);
    assert.equal(await ev(() => createCard("Top", null)), "Top.md");
    noErrors();
  });

  test("moving between notebooks and renaming a notebook say they are not there yet, and change nothing", async () => {
    await open();
    const before = await raw("Work/Todo.md");
    await ev(() => dropCards([{ child: "Work/Todo.md", from: "Work/index.md" }], "Home.md", true, null));
    await ev(() => addParent("Work/Todo.md", "Home.md"));
    assert.equal(await raw("Work/Todo.md"), before);
    assert.equal(await ev(() => renameCard("Work/index.md", "Job")), "Work/index.md");
    assert.equal(await raw("Work/index.md"), "About work.\n");
    assert.equal(await ev(() => renameCard("Work/Todo.md", "Tasks")), "Work/Tasks.md", "a note still renames");
    noErrors();
  });

  test("the note's panel has no parents row; a parents: field left in the file shows as text", async () => {
    await open();
    await ev(() => { openEditor("cards/Old.md"); if (!document.querySelector(".sn-insp")) toggleInspector(); });
    await settle();
    const r = await ev(() => [...document.querySelectorAll(".sn-insp .sn-prop")].map((x) => [x.querySelector(".sn-prop-key").textContent, !!x.querySelector(".sn-prop-add"), !!x.querySelector(".sn-prop-other")]));
    assert.deepEqual(r.find(([k]) => k === "parents"), ["parents", false, true], JSON.stringify(r));
    noErrors();
  });

  test("Settings › Notebooks switches the mode and reopens the vault", async () => {
    await openVault({ demo: false, notes: { "cards/A.md": "a\n", "cards/B/index.md": "b\n", "cards/B/C.md": "c\n" } });
    assert.deepEqual(await ev(() => graph.parentsOf("cards/B/C.md")), [], "notes with notes in them: the folder means nothing");
    await ev(() => settingsModal("appearance"));
    await H.page.selectOption(".sn-set-body select:has(option[value=folders])", "folders");
    await H.page.waitForFunction(() => S.hierarchy === "folders" && graph.has("cards/B/index.md"));
    assert.deepEqual(await ev(() => graph.parentsOf("cards/B/C.md")), ["cards/B/index.md"]);
    noErrors();
  });
});
