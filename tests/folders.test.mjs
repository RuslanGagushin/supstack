// Folder mode (Settings › Notebooks › Folders, docs/folders-migration.md stage 2): a folder is a notebook, a folder of
// folders a stack, a folder's index.md its text; a note is in its folder, whatever its parents: field says.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { openNativeApp, openVault, ev, fsText, raw, settle } from "./harness.mjs";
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

  test("move and rename update disk files, wikilinks and pinned paths", async () => {
    await open();
    await ev(async () => {
      S.pinned = ["Work/Todo.md"];
      await writeRaw("Home.md", "See [[Work]], ![[Work/Todo#Write|task]] and [[Work/Projects/Alpha]].");
    });
    await ev(() => dropCards([{ child: "Work/Todo.md", from: "Work/index.md" }], "Home.md", true, null));
    assert.equal(await raw("Work/Todo.md"), "- [ ] Write\n", "a note isn't a folder destination");
    await ev(() => dropCards([{ child: "Work/Todo.md", from: "Work/index.md" }], "Work/Projects/index.md", true, null));
    assert.equal(await raw("Work/Todo.md"), null);
    assert.equal(await raw("Work/Projects/Todo.md"), "- [ ] Write\n");
    await settle();
    assert.equal(await ev(() => renameCard("Work/index.md", "Job")), "Job/index.md");
    assert.equal(await raw("Job/index.md"), "About work.\n");
    assert.equal(await raw("Home.md"), "See [[Job]], ![[Job/Projects/Todo#Write|task]] and [[Job/Projects/Alpha]].");
    assert.deepEqual(await ev(() => S.pinned), ["Job/Projects/Todo.md"]);
    await settle();
    assert.equal(await ev(() => renameCard("Job/Projects/Todo.md", "Tasks")), "Job/Projects/Tasks.md");
    noErrors();
  });

  test("dropping a note on a notebook row moves it into that folder", async () => {
    await open();
    await H.page.locator("#board [data-path='Home.md']").dragTo(H.page.locator("#board [data-path='Work/index.md']"));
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
    await H.page.waitForFunction(() => board.target === "00-Inbox/index.md");
    assert.equal(await fsText("00-Inbox/.gitkeep"), "");
    assert.equal(await raw("00-Inbox/index.md"), null);
    await ev(() => createCard("New", "00-Inbox/index.md"));
    await settle();
    await ev(() => dropCards([{ child: "00-Inbox/New.md" }], null, true, null));
    assert.equal(await raw("New.md"), "");
    await ev(() => loadVault(vault.fs));
    assert.equal(await fsText("00-Inbox/.gitkeep"), "");
    assert.equal(await H.page.locator("#tree [data-path='00-Inbox/index.md']").count(), 1);
    assert.equal(await ev(() => vault.allPaths.has("00-Inbox/.gitkeep")), false);
    noErrors();
  });

  test("only an empty notebook gets a .gitkeep: one with notes or notebooks in it is kept by Git anyway", async () => {
    await openNativeApp({ expose: true, notes: { ".supstack/settings.json": '{"hierarchy":"folders"}', "Work/a.md": "a\n" } });
    await ev(async () => { for (const d of ["Work", "Stack", "Stack/Empty", "attachments"]) window.__vaultDirs.add(d); await loadVault(vault.fs); });
    const marks = await ev(() => Object.keys(window.__vaultFiles).filter((p) => p.endsWith(".gitkeep")).sort());
    assert.deepEqual(marks, ["Stack/Empty/.gitkeep"]);
    assert.deepEqual(await ev(() => graph.childrenOf("Stack/index.md")), ["Stack/Empty/index.md"]);
    assert.equal(await ev(() => graph.has("attachments/index.md")), false, "attachments/ is the vault's attachments, not a notebook");
    noErrors();
  });

  test("the watcher discovers and protects an empty folder created outside the app", async () => {
    await openNativeApp({ notes: { ".supstack/settings.json": '{"hierarchy":"folders"}' }, watch: true, expose: true });
    await H.page.waitForFunction(() => vault.watching);
    await ev(() => {
      window.__vaultDirs.add("00-Inbox");
      window.__vaultChanged([{ path: "00-Inbox", mtime: 0, directory: true }]);
    });
    await H.page.waitForFunction(() => graph.has("00-Inbox/index.md") && "00-Inbox/.gitkeep" in window.__vaultFiles);
    await ev(() => {
      window.__vaultDirs.delete("00-Inbox");
      delete window.__vaultFiles["00-Inbox/.gitkeep"];
      window.__vaultChanged([{ path: "00-Inbox", mtime: null }]);
    });
    await H.page.waitForFunction(() => !graph.has("00-Inbox/index.md"));
    noErrors();
  });

  test("confirmed deletion preserves nested notes and attachments in the trash", async () => {
    await open({ files: { "Work/Projects/diagram.svg": { data: "drawing" } } });
    await ev(() => vault.fs.add("Work/Projects/.gitkeep", ""));
    await ev(() => { void deleteCards(["Work/index.md"]); });
    const dialog = H.page.locator(".modal");
    assert.match(await dialog.textContent(), /Work.*subfolders/);
    await dialog.getByRole("button", { name: "Move to Trash" }).click();
    await H.page.waitForFunction(() => !graph.has("Work/index.md"));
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

describe("moving notebooks into folders (stage 3)", () => {
  const VAULT = {
    "cards/Home.md": "Home text\n",
    "cards/Garden.md": "---\nparents:\n  - \"[[Home]]\"\norder: 2\n---\nGarden\n",
    "cards/Beds.md": "---\nparents:\n  - \"[[Garden]]\"\n  - \"[[Shed]]\"\ntags: [soil]\n---\nBeds\n",
    "cards/Shed.md": "---\nparents: \"[[Home]]\"\nicon: hammer\ncolor: green\nchild_order:\n  - \"[[Saw]]\"\n---\nShed\n",
    "cards/Tools/Saw.md": "---\nparents: \"[[Shed]]\"\n---\nSaw\n",
    "cards/Loose.md": "See [[cards/Tools/Saw]], [[Garden|the garden]] and ![[Shed#Top]].\n",
    "daily notes/2026-01-01.md": "---\nparents: \"[[Home]]\"\n---\nDay\n",
    "attachments/pic.png": "x",
  };
  const files = () => ev(() => [...vault.fs.files.keys()].filter((p) => !p.startsWith(".") && !p.endsWith("/.gitkeep")).sort());

  test("the plan says what will happen, and the move writes it: folders, index.md, tags, links, a copy of each note", async () => {
    await openVault({ demo: false, notes: VAULT });
    await ev(() => { S.pinned = ["cards/Shed.md"]; });
    const plan = await ev(() => { const p = folderPlan(); return { moves: Object.fromEntries(p.moves), notebooks: p.notebooks, links: p.links }; });
    assert.deepEqual(plan.notebooks, ["cards/Garden.md", "cards/Home.md", "cards/Shed.md"]);
    assert.equal(plan.links, 1, "only the link by path changes");
    // the dialog lists it, and its button does it
    await ev(() => openFolderMigration());
    const text = await H.page.textContent(".sn-mig");
    assert.match(text, /3 notebooks become folders/);
    assert.match(text, /Home\/Shed\/Saw\.md← cards\/Tools\/Saw\.md/);
    await H.page.click(".sn-mig .is-primary");
    await H.page.waitForFunction(() => S.hierarchy === "folders" && graph.has("Home/index.md"));
    assert.deepEqual(await files(), [
      "Home/Garden/Beds.md", "Home/Garden/index.md", "Home/Shed/Saw.md", "Home/Shed/index.md", "Home/index.md", "Loose.md",
      "attachments/pic.png", "daily notes/2026-01-01.md",
    ]);
    assert.equal(await raw("Home/Garden/Beds.md"), "---\ntags:\n  - soil\n  - Shed\n---\nBeds\n");
    assert.equal(await raw("Home/Shed/index.md"), "Shed\n", "icon, colour, order and parents are gone");
    assert.equal(await raw("Home/Garden/index.md"), "Garden\n");
    assert.equal(await raw("Home/index.md"), "Home text\n", "a note that does not change keeps its text as it was");
    assert.equal(await raw("Loose.md"), "See [[Saw]], [[Garden|the garden]] and ![[Shed#Top]].\n");
    assert.equal(await raw("daily notes/2026-01-01.md"), "---\ntags:\n  - Home\n---\nDay\n");
    assert.deepEqual(await ev(() => [graph.parentsOf("Home/Garden/Beds.md"), resolveLink("Shed", "Loose.md"), S.pinned]),
      [["Home/Garden/index.md"], "Home/Shed/index.md", ["Home/Shed/index.md"]]);
    const backup = await ev(() => [...vault.fs.files.keys()].filter((p) => p.startsWith(".supstack/backup/folders-")).map((p) => p.replace(/folders-[^/]+/, "folders-T")).sort());
    assert.deepEqual(backup, [".supstack/backup/folders-T/cards/Beds.md", ".supstack/backup/folders-T/cards/Garden.md", ".supstack/backup/folders-T/cards/Home.md",
      ".supstack/backup/folders-T/cards/Loose.md", ".supstack/backup/folders-T/cards/Shed.md", ".supstack/backup/folders-T/cards/Tools/Saw.md",
      ".supstack/backup/folders-T/daily notes/2026-01-01.md", ".supstack/backup/folders-T/moves.json"]);
    assert.equal(await ev(() => vault.fs.files.get([...vault.fs.files.keys()].find((p) => /^\.supstack\/backup\/folders-[^/]+\/cards\/Shed\.md$/.test(p))).data), VAULT["cards/Shed.md"], "the copy is the note as it was");
    noErrors();
  });

  test("the folders the notes moved out of are removed, system litter and all, so cards/ is no empty notebook", async () => {
    await openNativeApp({ expose: true, notes: {
      "cards/Home.md": "home\n", "cards/Garden.md": "---\nparents: \"[[Home]]\"\n---\ng\n", "cards/Tools/Saw.md": "saw\n",
      "cards/.DS_Store": "x", "cards/Keep/.hidden/x": "y", "cards/Keep/Note.md": "n\n",
    } });
    await ev(async () => {
      for (const d of ["cards", "cards/Tools", "cards/Keep"]) window.__vaultDirs.add(d);
      await migrateToFolders(folderPlan());
      await loadVault(vault.fs);
    });
    const r = await ev(() => ({ dirs: [...window.__vaultDirs].sort(), files: Object.keys(window.__vaultFiles).filter((p) => !p.startsWith(".supstack")).sort(), roots: graph.roots().sort() }));
    assert.deepEqual(r.dirs, ["cards", "cards/Keep"], "cards/Tools is gone; cards/Keep has a hidden folder, so it and cards stay");
    assert.equal(r.files.includes("cards/.DS_Store"), true, "a folder that stays keeps its files");
    assert.deepEqual(r.roots, ["Home/index.md", "Note.md", "Saw.md", "cards/index.md"].sort());
    assert.equal(r.files.some((p) => p.startsWith("Home/") && p.endsWith(".gitkeep")), false, "a notebook with notes needs no .gitkeep");
    noErrors();
  });

  test("Settings offers the move only while notebooks are notes; the palette has it too", async () => {
    await openVault({ demo: false, notes: VAULT });
    await ev(() => settingsModal("appearance"));
    assert.equal(await ev(() => !!document.querySelector(".sn-mig-open")), true);
    await H.page.click(".sn-mig-open");
    assert.equal(await ev(() => !!document.querySelector(".sn-mig")), true);
    await H.page.keyboard.press("Escape");
    assert.deepEqual(await files(), Object.keys(VAULT).sort(), "closing the dialog changes nothing");
    await openVault({ demo: false, notes: VAULT, settings: { hierarchy: "folders" } });
    await ev(() => settingsModal("appearance"));
    assert.equal(await ev(() => !!document.querySelector(".sn-mig-open")), false);
    noErrors();
  });
});
