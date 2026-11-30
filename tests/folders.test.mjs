// Notebooks are folders: a folder is a notebook, a folder of folders a stack; an index.md is a note like any other, and a
// note is in its folder, whatever a parents: field in it says.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { openNativeApp, openVault, ev, fsText, raw, settle } from "./harness.mjs";
import * as H from "./harness.mjs";

const noErrors = () => assert.equal(H.errors.length, 0, H.errors.map((e) => e.stack || e).join("\n"));
const NOTES = {
  "Home.md": "# Home\n\nSee [[Work]].\n",
  "Work/Work.md": "About work.\n",
  "Work/Todo.md": "- [ ] Write\n",
  "Work/Projects/Alpha.md": "Alpha #proj\n",
  "cards/Old.md": "---\nparents:\n  - \"[[Home]]\"\n---\nOld one\n",
  "attachments/readme.md": "not a note of the board\n",
  ".supstack/notes.md": "hidden\n",
};
const open = (o = {}) => openVault({ demo: false, notes: NOTES, ...o });

describe("notebooks are folders", () => {
  test("folders are notebooks in the folder above them; notes are in their folder; nothing is moved into cards/", async () => {
    await open();
    const g = await ev(() => ({
      roots: graph.roots().sort(),
      work: graph.childrenOf("Work/").sort(),
      projects: graph.childrenOf("Work/Projects/"),
      old: graph.parentsOf("cards/Old.md"),
      home: graph.childrenOf("Home.md"),
      names: ["Work/", "Work/Projects/", "Work/Todo.md"].map(baseName),
      atRoot: vault.notes.has("Home.md"),
      hidden: graph.has(".supstack/notes.md") || graph.has("attachments/readme.md"),
    }));
    assert.deepEqual(g.roots, ["Home.md", "Work/", "cards/"]);
    assert.deepEqual(g.work, ["Work/Projects/", "Work/Todo.md", "Work/Work.md"]);
    assert.deepEqual(g.projects, ["Work/Projects/Alpha.md"]);
    assert.deepEqual(g.old, ["cards/"], "the parents: field is not read");
    assert.deepEqual(g.home, []);
    assert.deepEqual(g.names, ["Work", "Projects", "Todo"]);
    assert.equal(g.atRoot, true, "a note at the top stays there");
    assert.equal(g.hidden, false, "hidden folders and attachments/ are not notebooks");
    assert.equal(await ev(() => resolveLink("Work", "Home.md")), "Work/Work.md", "[[Work]] is the note named Work, not the folder");
    noErrors();
  });

  test("the sidebar shows a folder of folders as a stack, and a notebook opens as the list of what is in it", async () => {
    await open();
    await settle();
    const rows = await ev(() => [...document.querySelectorAll("#tree .sn-tree-row[data-path]")].map((r) => [r.dataset.path, r.textContent.trim()]));
    const work = rows.find(([p]) => p === "Work/");
    assert.ok(work && /Work/.test(work[1]), JSON.stringify(rows));
    await ev(() => setTarget("Work/"));
    await settle();
    const cards = await ev(() => [...document.querySelectorAll("#board .sn-card[data-path]")].map((c) => c.dataset.path));
    assert.deepEqual(cards, ["Work/Projects/", "Work/Todo.md", "Work/Work.md"], "the note named after its folder is a row like the others");
    await ev(() => setTarget("Work/Projects/"));
    await settle();
    assert.deepEqual(await ev(() => [...document.querySelectorAll("#board .sn-card[data-path]")].map((c) => c.dataset.path)), ["Work/Projects/Alpha.md"]);
    await ev(() => openEditor("Work/Projects/"));
    assert.notEqual(await ev(() => editor.path), "Work/Projects/", "a notebook has no text of its own to open");
    noErrors();
  });

  test("a new note goes into the notebook's folder, or the top of the vault, without a parents: field", async () => {
    await open();
    const p = await ev(() => createCard("Beta", "Work/Projects/"));
    assert.equal(p, "Work/Projects/Beta.md");
    assert.equal(await raw(p), "");
    assert.deepEqual(await ev(() => { setGraph(buildGraph()); return graph.parentsOf("Work/Projects/Beta.md"); }), ["Work/Projects/"]);
    assert.equal(await ev(() => createCard("Top", null)), "Top.md");
    noErrors();
  });

  test("move and rename update disk files, wikilinks and pinned paths", async () => {
    await open();
    await ev(async () => {
      S.pinned = ["Work/Todo.md"];
      await writeRaw("Home.md", "See [[Work]], ![[Work/Todo#Write|task]] and [[Work/Projects/Alpha]].");
    });
    await ev(() => dropCards([{ child: "Work/Todo.md", from: "Work/" }], "Home.md", true, null));
    assert.equal(await raw("Work/Todo.md"), "- [ ] Write\n", "a note isn't a folder destination");
    await ev(() => dropCards([{ child: "Work/Todo.md", from: "Work/" }], "Work/Projects/", true, null));
    assert.equal(await raw("Work/Todo.md"), null);
    assert.equal(await raw("Work/Projects/Todo.md"), "- [ ] Write\n");
    await settle();
    assert.equal(await ev(() => renameCard("Work/", "Job")), "Job/");
    assert.equal(await raw("Job/Work.md"), "About work.\n");
    assert.equal(await raw("Home.md"), "See [[Work]], ![[Job/Projects/Todo#Write|task]] and [[Job/Projects/Alpha]].");
    assert.deepEqual(await ev(() => S.pinned), ["Job/Projects/Todo.md"]);
    await settle();
    assert.equal(await ev(() => renameCard("Job/Projects/Todo.md", "Tasks")), "Job/Projects/Tasks.md");
    noErrors();
  });

  test("dropping a note on a notebook row moves it into that folder", async () => {
    await open();
    await H.page.locator("#board [data-path='Home.md']").dragTo(H.page.locator("#board [data-path='Work/']"));
    await H.page.waitForFunction(() => vault.notes.has("Work/Home.md"));
    assert.equal(await raw("Home.md"), null);
    noErrors();
  });

  test("an empty notebook stays visible after moving its last note and reopening", async () => {
    await open();
    await H.page.locator(".sb-new").click();
    await H.page.getByText("New notebook…", { exact: true }).click();
    await H.page.keyboard.type("00-Inbox");
    await H.page.keyboard.press("Enter");
    await H.page.waitForFunction(() => board.target === "00-Inbox/");
    assert.equal(await fsText("00-Inbox/.gitkeep"), "");
    assert.equal(await raw("00-Inbox/"), null);
    await ev(() => createCard("New", "00-Inbox/"));
    await settle();
    await ev(() => dropCards([{ child: "00-Inbox/New.md" }], null, true, null));
    assert.equal(await raw("New.md"), "");
    await ev(() => loadVault(vault.fs));
    assert.equal(await fsText("00-Inbox/.gitkeep"), "");
    assert.equal(await H.page.locator("#tree [data-path='00-Inbox/']").count(), 1);
    assert.equal(await ev(() => vault.allPaths.has("00-Inbox/.gitkeep")), false);
    noErrors();
  });

  test("only an empty notebook gets a .gitkeep: one with notes or notebooks in it is kept by Git anyway", async () => {
    await openNativeApp({ expose: true, notes: { ".supstack/settings.json": '{"hierarchy":"folders"}', "Work/a.md": "a\n" } });
    await ev(async () => { for (const d of ["Work", "Stack", "Stack/Empty", "attachments"]) window.__vaultDirs.add(d); await loadVault(vault.fs); });
    const marks = await ev(() => Object.keys(window.__vaultFiles).filter((p) => p.endsWith(".gitkeep")).sort());
    assert.deepEqual(marks, ["Stack/Empty/.gitkeep"]);
    assert.deepEqual(await ev(() => graph.childrenOf("Stack/")), ["Stack/Empty/"]);
    assert.equal(await ev(() => graph.has("attachments/")), false, "attachments/ is the vault's attachments, not a notebook");
    noErrors();
  });

  test("the watcher discovers and protects an empty folder created outside the app", async () => {
    await openNativeApp({ notes: { ".supstack/settings.json": '{"hierarchy":"folders"}' }, watch: true, expose: true });
    await H.page.waitForFunction(() => vault.watching);
    await ev(() => {
      window.__vaultDirs.add("00-Inbox");
      window.__vaultChanged([{ path: "00-Inbox", mtime: 0, directory: true }]);
    });
    await H.page.waitForFunction(() => graph.has("00-Inbox/") && "00-Inbox/.gitkeep" in window.__vaultFiles);
    await ev(() => {
      window.__vaultDirs.delete("00-Inbox");
      delete window.__vaultFiles["00-Inbox/.gitkeep"];
      window.__vaultChanged([{ path: "00-Inbox", mtime: null }]);
    });
    await H.page.waitForFunction(() => !graph.has("00-Inbox/"));
    noErrors();
  });

  test("confirmed deletion preserves nested notes and attachments in the trash", async () => {
    await open({ files: { "Work/Projects/diagram.svg": { data: "drawing" } } });
    await ev(() => vault.fs.add("Work/Projects/.gitkeep", ""));
    await ev(() => { void deleteCards(["Work/"]); });
    const dialog = H.page.locator(".modal");
    assert.match(await dialog.textContent(), /Work.*subfolders/);
    await dialog.getByRole("button", { name: "Move to Trash" }).click();
    await H.page.waitForFunction(() => !graph.has("Work/"));
    const trash = await ev(() => [...vault.fs.files.keys()].find((p) => p.endsWith("/Work/Projects/Alpha.md")));
    assert.match(trash, /^\.trash\//);
    assert.equal(await fsText(trash.replace("Alpha.md", "diagram.svg")), "drawing");
    assert.equal(await fsText(trash.replace("Alpha.md", ".gitkeep")), "");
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
});
