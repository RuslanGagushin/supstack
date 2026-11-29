// Unit tests for web/src/js/core/: the pure logic runs in Node directly, without the page or a browser.
// (The page tests in the other files drive the same code through the real page.)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";

// core/frontmatter.js reads YAML with the page's js-yaml (a global, as on the page)
runInThisContext(readFileSync(new URL("../web/src/vendor/js-yaml.js", import.meta.url), "utf8"));

const { t, pluralIndex, setLang, LANG } = await import("../web/src/js/core/i18n.js");
const { baseName, dirName, norm, esc, plainText } = await import("../web/src/js/core/util.js");
const { formatMoment } = await import("../web/src/js/core/dates.js");
const fm = await import("../web/src/js/core/frontmatter.js");
const { HierarchyGraph, reorderBlock } = await import("../web/src/js/core/graph.js");
const { computeModel, filterActive } = await import("../web/src/js/core/board-model.js");
const checklist = await import("../web/src/js/core/checklist.js");
const tables = await import("../web/src/js/core/tables.js");

const withLang = (l, fn) => { const was = LANG; setLang(l); try { return fn(); } finally { setLang(was); } };

describe("i18n and helpers", () => {
  test("t: language, English fallback, the key itself, {vars} and plural forms", () => {
    assert.equal(t("back"), "Back");
    assert.equal(withLang("ru", () => t("back")), "Назад");
    assert.equal(t("no such key"), "no such key");
    assert.equal(t("writeFailed", { name: "A", msg: "disk full" }), "Couldn't save “A”: disk full");
    assert.deepEqual(withLang("ru", () => [1, 3, 5, 11, 21, 22].map(pluralIndex)), [0, 1, 2, 2, 0, 1]);
    assert.deepEqual([1, 2].map(pluralIndex), [0, 1]);
  });

  test("paths and text", () => {
    assert.equal(baseName("Cards/Home.md"), "Home");
    assert.equal(baseName("a/b/pic.png"), "pic.png");
    assert.equal(dirName("Cards/Sub/Home.md"), "Cards/Sub");
    assert.equal(dirName("Home.md"), "");
    assert.equal(norm("Ёлка"), "елка");
    assert.equal(esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  test("formatMoment", () => {
    assert.equal(formatMoment(new Date(2026, 9, 29, 14, 5, 9), "YYYY-MM-DD HH:mm:ss"), "2026-10-29 14:05:09");
    assert.equal(formatMoment(new Date(2026, 0, 5), "YYYY/MM-DD"), "2026/01-05");
  });
});

describe("frontmatter", () => {
  test("splitNote", () => {
    assert.deepEqual(fm.splitNote("---\na: 1\n---\nbody"), { fm: "---\na: 1\n---\n", body: "body" });
    assert.deepEqual(fm.splitNote("no frontmatter\n---\n"), { fm: "", body: "no frontmatter\n---\n" });
    assert.deepEqual(fm.splitNote("---\r\na: 1\r\n---\r\nwin"), { fm: "---\r\na: 1\r\n---\r\n", body: "win" });
  });

  test("YAML in and out", () => {
    assert.deepEqual(fm.parseYaml("date: 2026-01-02\nn: 5\nyes: yes"), { date: "2026-01-02", n: 5, yes: "yes" });
    assert.deepEqual(fm.parseYaml("- a\n- b"), {});
    assert.equal(fm.dumpYaml({ parents: ["[[A]]"], title: "x: y" }), 'parents:\n  - "[[A]]"\ntitle: "x: y"\n');
  });

  test("parents, tags and links", () => {
    assert.deepEqual(fm.parentLinkpaths(["[[A]]", "[[B|x]]", "[[A]]"]), ["A", "B"]);
    assert.deepEqual(fm.parentLinkpaths(fm.parseYaml("p: [[A]]").p), ["A"]);
    assert.deepEqual(fm.parentLinkpaths(null), []);
    assert.deepEqual(fm.toStringList([["A"], "[[B]]", 3]), ["[[A]]", "[[B]]"]);
    assert.deepEqual(fm.noteTags({ tag: "a, b c" }, ""), ["#a", "#b", "#c"]);
  });

  test("templates", () => {
    assert.equal(fm.fillTemplate("{{title}} {{date}} {{time}} {{ date:YYYY/MM }}", "T", new Date(2026, 0, 5, 9, 7)), "T 2026-01-05 09:07 2026/01");
  });
});

describe("hierarchy graph", () => {
  // Home ← Garden ← Shed, Home ← Kitchen; Shed also under Kitchen (two parents)
  const g = new HierarchyGraph();
  g.setNode("Home", [], [], [], ["Kitchen", "Garden"]);
  g.setNode("Garden", ["Home"], [], ["Shed"], []);
  g.setNode("Kitchen", ["Home"], ["Missing"], [], []);
  g.setNode("Shed", ["Garden", "Kitchen"], [], [], []);
  const byName = (a, b) => a.localeCompare(b);

  test("parents, children, roots, backlinks", () => {
    assert.deepEqual(g.roots(), ["Home"]);
    assert.deepEqual(g.parentsOf("Shed").sort(), ["Garden", "Kitchen"]);
    assert.deepEqual(g.childrenOf("Home").sort(), ["Garden", "Kitchen"]);
    assert.deepEqual(g.unresolvedParentsOf("Kitchen"), ["Missing"]);
    assert.deepEqual(g.backlinksOf("Shed"), ["Garden"]);
    assert.equal(g.positionIn("Home", "Garden"), 1);
    assert.ok(g.isDescendant("Home", "Shed"));
    assert.ok(!g.isDescendant("Shed", "Home"));
  });

  test("collect walks levels once per card", () => {
    const one = g.collect(null, 1, byName);
    assert.deepEqual(one.cards.map((c) => c.path), ["Home"]);
    const all = g.collect("Home", 0, byName);
    assert.deepEqual(all.cards.map((c) => `${c.path}:${c.depth}`), ["Garden:1", "Shed:2", "Kitchen:1"]);
    assert.equal(all.skippedRepeats, 1, "Shed is shown once although it has two parents");
    assert.equal(g.collect("Home", 0, byName, 2).truncated, true);
  });

  test("countBelow counts what collect lists, once per card, and keeps the count", () => {
    for (const p of [null, "Home", "Garden", "Kitchen", "Shed"]) assert.equal(g.countBelow(p), g.collect(p, 0, byName).cards.length, String(p));
    assert.equal(g.countBelow("Home"), 3, "Shed once although it has two parents");
    assert.equal(g.counts.get("Home"), 3);
    const c = new HierarchyGraph();
    c.setNode("A", ["B"], [], [], []); c.setNode("B", ["A"], [], [], []); c.setNode("C", ["A"], [], [], []);
    assert.equal(c.countBelow("A"), c.collect("A", 0, byName).cards.length, "a cycle ends");
    c.setNode("D", ["C"], [], [], []);
    assert.equal(c.countBelow("A"), 3, "a new card clears the kept counts");
  });

  test("reorderBlock", () => {
    assert.deepEqual(reorderBlock(["a", "b", "c", "d"], ["d"], "b", "before"), ["a", "d", "b", "c"]);
    assert.deepEqual(reorderBlock(["a", "b", "c", "d"], ["a", "b"], "c", "after"), ["c", "a", "b", "d"]);
    assert.deepEqual(reorderBlock(["a", "b"], ["c"], null), ["a", "b", "c"]);
  });
});

describe("board model", () => {
  const g = new HierarchyGraph();
  for (const [p, parents] of [["Home", []], ["Red one", ["Home"]], ["Blue one", ["Home"]], ["Deep", ["Red one"]]]) g.setNode(p, parents, [], [], []);
  const cards = { cmp: (a, b) => a.localeCompare(b), tagsOf: (p) => (p === "Deep" ? ["#x"] : []), textOf: (p) => p + "\nbody of " + p, maxCards: 100 };
  const view = (o = {}) => ({ target: "Home", ...o, filter: { query: "", tags: [], ...o.filter } });
  const paths = (m) => m.shown.map((c) => c.path);

  test("the list shows the target's children, notebooks first; the total counts every level below it", () => {
    const m = computeModel(g, view(), cards);
    assert.deepEqual(paths(m), ["Red one", "Blue one"], "Red one has a child: it is a notebook");
    assert.deepEqual(m.shown.map((c) => !!c.folder), [true, false]);
    assert.equal(m.total, 3);
    assert.equal("blocks" in m, false, "no grouping");
  });

  test("a search keeps the sort order and marks no notebooks", () => {
    const m = computeModel(g, view({ filter: { query: "one" } }), cards);
    assert.deepEqual(paths(m), ["Blue one", "Red one"]);
    assert.ok(m.shown.every((c) => !c.folder));
  });

  test("filters search every level: tag, words", () => {
    assert.ok(!filterActive(view().filter));
    assert.deepEqual(paths(computeModel(g, view({ filter: { tags: ["#x"] } }), cards)), ["Deep"]);
    assert.deepEqual(paths(computeModel(g, view({ filter: { query: "BODY deep" } }), cards)), ["Deep"]);
    assert.deepEqual(paths(computeModel(g, view({ target: "Red one", filter: { query: "one" } }), cards)), [], "only below the target");
    assert.deepEqual(paths(computeModel(g, view({ target: "Red one", filter: { query: "one", scope: "all" } }), cards)), ["Blue one", "Red one"], "or the whole vault");
  });

  test("maxCards", () => {
    const m = computeModel(g, view({ filter: { query: "one" } }), { ...cards, maxCards: 1 });
    assert.equal(m.truncated, true);
    assert.equal(m.shown.length, 1);
  });
});

describe("checklists", () => {
  test("a box is open or ticked; X reads as x; any other character is not a box", () => {
    assert.equal(checklist.boxState(" ").open, true);
    assert.equal(checklist.boxState("X").id, "done");
    assert.equal(checklist.boxState("/"), null);
  });
  test("a note's boxes: outside its frontmatter and code blocks, not in a heading", () => {
    const raw = "---\ntags: [x]\n---\n## [ ] heading\n- [ ] milk\n- [x] bread\n  - [X] nested\n1. [ ] numbered\n- [/] not a box\n```\n- [ ] in code\n```\n";
    assert.deepEqual(checklist.noteChecklist(raw), { n: 4, done: 2 });
    assert.deepEqual(checklist.noteChecklist("plain text"), { n: 0, done: 0 });
  });
});

describe("tables", () => {
  test("finding and parsing", () => {
    const found = tables.findTables("```\n| a | b |\n|---|---|\n```\n> | q | w |\n> |---|---|\n\nx | y\n--|--\n1 | 2\nafter").map((x) => x.lines);
    assert.deepEqual(found, [["x | y", "--|--", "1 | 2"]]);
    assert.deepEqual(tables.tableCells("| a\\|b | | c |"), ["a\\|b", "", "c"]);
    assert.deepEqual(tables.parseTable(["| a | b | c |", "| :- | :-: | -: |", "| 1 |"]), { rows: [["a", "b", "c"], ["1", "", ""]], align: ["left", "center", "right"] });
  });

  test("formatting lines up wide characters", () => {
    assert.equal(tables.formatTable({ rows: [["Name", "N"], ["日本", "1"]], align: ["center", "right"] }).text, "| Name | N   |\n| :--: | --: |\n| 日本 | 1   |");
  });

  test("a row op rewrites the table", () => {
    const text = "| a | b |\n| - | - |\n| 1 | 2 |";
    const tb = tables.findTables(text)[0];
    const r = tables.tableEdit(text, tb, "rowBelow", 1, 0);
    assert.equal(r.insert.split("\n").length, 4);
  });

  test("range ops move, delete and paste blocks of rows and columns", () => {
    const text = "| a | b | c |\n|---|---|---|\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |\n| 7 | 8 | 9 |", tb = tables.findTables(text)[0];
    const run = (op, s, arg) => { const o = tables.tableRangeEdit(text, tb, op, s, arg); return [o.insert && tables.parseTable(o.insert.split("\n")).rows.map((r) => r.join("")), o.rect]; };
    assert.deepEqual(run("moveRows", { r0: 1, r1: 2, c0: 0, c1: 2 }, 4), [["abc", "789", "123", "456"], { r0: 2, r1: 3, c0: 0, c1: 2 }]);
    assert.deepEqual(run("moveCols", { r0: 0, r1: 3, c0: 2, c1: 2 }, 0)[0], ["cab", "312", "645", "978"]);
    assert.deepEqual(run("rowDelete", { r0: 0, r1: 2, c0: 0, c1: 2 })[0], ["abc", "789"], "the header stays");
    assert.deepEqual(run("colDelete", { r0: 0, r1: 3, c0: 0, c1: 2 }), ["", null], "every column takes the table");
    assert.deepEqual(run("paste", { r0: 3, r1: 3, c0: 2, c1: 2 }, [["x", "y"], ["z", "w"]]), [["abc", "123", "456", "78xy", "zw"], { r0: 3, r1: 4, c0: 2, c1: 3 }], "the table grows");
    assert.deepEqual(run("paste", { r0: 1, r1: 2, c0: 0, c1: 0 }, [["0"]])[0], ["abc", "023", "056", "789"], "one value fills the selection");
  });

  test("clipboard text as cells: a spreadsheet's tabs (quoted values too) or a Markdown table", () => {
    assert.deepEqual(tables.clipboardGrid('a\t"b\nc"\td\n1\t2|x\n'), [["a", "b<br>c", "d"], ["1", "2\\|x", ""]]);
    assert.deepEqual(tables.clipboardGrid("| q | w |\n|--|--|\n| 1 | 2 |"), [["q", "w"], ["1", "2"]]);
    assert.equal(tables.clipboardGrid("plain text"), null);
    assert.equal(tables.gridMarkdown([["a\\|b<br>c"]]), "a|b\nc", "one cell copies as its text");
  });
});

describe("plain text previews", () => {
  test("plainText keeps the words of a note and drops its Markdown", () => {
    const md = "## Rates\n\n| Format | Hours |\n| --- | :-: |\n| Call | 0.5–1 h |\n\n- [ ] **buy** [[Milk|milk]] at [the shop](http://x)\n> [!info]+ Tip\n> text `code`\n```js\nlet x = 1\n```\n![[a.png]] ![alt](b.jpg) end";
    assert.equal(plainText(md), "Rates · Format Hours Call 0.5–1 h · buy milk at the shop Tip text code · end");
  });
  test("plainText drops #tags that end a line or fill it (they show as chips); a tag in a sentence and #42 stay", () => {
    assert.equal(plainText("An amphitheatre.\n\n- [ ] Visit at sunrise\n\n#travel"), "An amphitheatre. Visit at sunrise");
    assert.equal(plainText("Plans #work #home\nI love #travel a lot"), "Plans I love #travel a lot");
    assert.equal(plainText("Fixed issue #42"), "Fixed issue #42");
    assert.equal(plainText("C# is a language"), "C# is a language");
  });
  test("plainText drops a checklist's boxes; any other markup in brackets or colons is the note's text (SRCH-4)", () => {
    const md = "- [x] Set up\n1. [ ] Numbered\n- [/] Book the tour :travel:\n- Time 10:30: fine";
    assert.equal(plainText(md, 1000), "Set up · Numbered · [/] Book the tour :travel: Time 10:30: fine");
  });
  test("plainText keeps list items and paragraphs apart, but not after a sentence or a label (#21)", () => {
    assert.equal(plainText("Ideas that don't belong anywhere yet.\n\n1. A notebook per project\n2. Weekly review note\n"), "Ideas that don't belong anywhere yet. A notebook per project · Weekly review note");
    assert.equal(plainText("One line\nsoft wrap\n\nSecond para\n\n\n"), "One line soft wrap · Second para", "a soft line break is a space; no separator at either end");
  });
  test("plainText drops template placeholders (#21)", () => {
    assert.equal(plainText("**Author:** \n**Read:** {{date}}\n\n## Notes\n"), "Author: Read: Notes");
    assert.equal(plainText("Made {{date:YYYY-MM-DD}} for {{title}}"), "Made for");
  });
  test("plainText links show their target or alias, and the text is cut to a length", () => {
    assert.equal(plainText("See [[Notes/Rome#Forum]] and [[Rome|the city]]"), "See Notes/Rome and the city");
    assert.equal(plainText("word ".repeat(100), 20), "word word word word ");
  });
});

const { embedSection, embedAllowed, EMBED_DEPTH } = await import("../web/src/js/core/embed.js");
describe("embedded notes (LINK-1, LINK-2)", () => {
  const body = "Intro\n\n# Trip\n\nPack.\n\n## Day 1\n\nWalk.\n\n```md\n# Not a heading\n```\n\n## Day 2  ##\n\nRest.\n\n# Home\n\nBack.\n";
  test("without a heading an embed shows the whole note", () => assert.equal(embedSection(body, ""), body));
  test("a heading's section runs to the next heading of its level or higher, past headings in code", () => {
    assert.equal(embedSection(body, "Day 1"), "## Day 1\n\nWalk.\n\n```md\n# Not a heading\n```\n");
    assert.equal(embedSection(body, "trip"), "# Trip\n\nPack.\n\n## Day 1\n\nWalk.\n\n```md\n# Not a heading\n```\n\n## Day 2  ##\n\nRest.\n");
    assert.equal(embedSection(body, "Day 2"), "## Day 2  ##\n\nRest.\n", "closing #s are not part of the name");
    assert.equal(embedSection(body, "Home"), "# Home\n\nBack.\n", "the last section runs to the end");
    assert.equal(embedSection(body, "Not a heading"), null);
    assert.equal(embedSection(body, "Nowhere"), null);
  });
  test("embeds go three levels deep and never round a cycle", () => {
    assert.equal(EMBED_DEPTH, 3);
    assert.equal(embedAllowed("B", 0, ["A"]), null);
    assert.equal(embedAllowed("D", 2, ["A", "B", "C"]), null);
    assert.equal(embedAllowed("E", 3, ["A", "B", "C", "D"]), "depth");
    assert.equal(embedAllowed("A", 1, ["A", "B"]), "cycle");
    assert.equal(embedAllowed("A", 0, ["A"]), "cycle", "a note does not embed itself");
  });
});

const { parseQuery, WordIndex, matchRank, headingsText } = await import("../web/src/js/core/search.js");
describe("search (SRCH-1, SRCH-2, SRCH-3)", () => {
  test("a query's words, and +tag / -tag as tag filters", () => {
    assert.deepEqual(parseQuery("Roman  +Travel -#draft ёлка -5 + c++"), { words: ["roman", "елка", "-5", "+", "c++"], include: ["travel"], exclude: ["draft"] });
  });
  test("the index gives every note a substring search finds, and follows changes", () => {
    const ix = new WordIndex({ commonShare: 1 }), notes = new Map();
    const put = (p, raw) => notes.set(p, { raw });
    put("a", "Gravity-fed aqueducts"); put("b", "An amphitheatre"); put("c", "Aqueduct bridges and canals");
    ix.update(notes, (n) => n.raw);
    assert.deepEqual([...ix.candidates(["aqueduct"])].sort(), ["a", "c"], "part of a word is found");
    assert.deepEqual([...ix.candidates(["aqueduct", "brid"])], ["c"]);
    assert.equal(ix.candidates(["c++"]), null, "a word with other characters narrows nothing");
    assert.deepEqual([...ix.candidates(["zzz"])], []);
    put("b", "An amphitheatre by an aqueduct");
    notes.delete("c");
    assert.equal(ix.update(notes, (n) => n.raw), 1, "only the changed note is indexed again");
    assert.deepEqual([...ix.candidates(["aqueduct"])].sort(), ["a", "b"]);
    assert.equal(ix.postings.has("canals"), false, "a deleted note's words go");
  });
  test("a word in most notes narrows nothing: reading the texts is quicker", () => {
    const ix = new WordIndex(), notes = new Map([["a", "rome forum"], ["b", "rome baths"], ["c", "paris"]].map(([p, raw]) => [p, { raw }]));
    ix.update(notes, (n) => n.raw);
    assert.equal(ix.candidates(["rome"]), null, "in two notes of three");
    assert.deepEqual([...ix.candidates(["rome", "forum"])], ["a"], "a rarer word still narrows");
  });
  test("a match in the title ranks above one in a heading, above one in the text", () => {
    assert.equal(matchRank(["rome"], "Rome trip", ""), 3);
    assert.equal(matchRank(["rome", "day"], "Rome", "Day 1\n"), 2);
    assert.equal(matchRank(["rome"], "Trip", "Plans\n"), 1);
    assert.equal(headingsText("# One\ntext #tag\n### Three ##\n    # code"), "One\nThree ##\n");
  });
});

describe("moving notebooks into folders (core/folder-migration.js)", async () => {
  const { planFolders, tagOf } = await import("../web/src/js/core/folder-migration.js");
  const graphOf = (parents) => {
    const g = new HierarchyGraph();
    for (const [p, ps] of Object.entries(parents)) g.setNode(p, ps, [], [], []);
    return g;
  };
  const plan = (parents, o = {}) => planFolders(graphOf(parents), Object.keys(parents), { nameOf: baseName, ...o });

  test("a first parent is the folder, a note with notes in it a folder with index.md, the other parents tags", () => {
    const r = plan({
      "cards/Home.md": [], "cards/Garden.md": ["cards/Home.md"], "cards/Shed.md": ["cards/Home.md"],
      "cards/Beds.md": ["cards/Garden.md", "cards/Shed.md"], "cards/Tools/Saw.md": ["cards/Shed.md"], "cards/Loose.md": [],
    });
    assert.deepEqual(Object.fromEntries(r.moves), {
      "cards/Beds.md": "Home/Garden/Beds.md", "cards/Garden.md": "Home/Garden/index.md", "cards/Home.md": "Home/index.md",
      "cards/Loose.md": "Loose.md", "cards/Shed.md": "Home/Shed/index.md", "cards/Tools/Saw.md": "Home/Shed/Saw.md",
    });
    assert.deepEqual(Object.fromEntries(r.tags), { "cards/Beds.md": ["Shed"] });
    assert.deepEqual(r.notebooks, ["cards/Garden.md", "cards/Home.md", "cards/Shed.md"]);
  });

  test("a loop of first parents is cut, names held twice get a number, index and the app's folders are not taken", () => {
    const r = plan({
      "cards/A.md": ["cards/B.md"], "cards/B.md": ["cards/A.md"],
      "cards/X/Note.md": [], "cards/Y/Note.md": [], "cards/Box/index.md": [], "cards/In/index.md": ["cards/Attachments.md"],
      "cards/Attachments.md": [], "cards/Sub/Index.md": ["cards/P.md"], "cards/P.md": [],
    }, { taken: (p) => p === "Taken.md" });
    assert.deepEqual(r.cut, ["cards/B.md"]);
    assert.equal(r.moves.get("cards/B.md"), "B/index.md");
    assert.equal(r.moves.get("cards/A.md"), "B/A.md");
    assert.deepEqual(r.tags.get("cards/B.md"), ["A"]);
    assert.deepEqual([r.moves.get("cards/X/Note.md"), r.moves.get("cards/Y/Note.md")], ["Note.md", "Note 1.md"]);
    assert.equal(r.moves.get("cards/Attachments.md"), "Attachments 1/index.md", "attachments/ stays the app's");
    assert.equal(r.moves.get("cards/Sub/Index.md"), "P/Sub.md", "an index.md is named after its folder");
    assert.equal(plan({ "cards/P.md": [], "index.md": ["cards/P.md"] }).moves.get("index.md"), "P/index 1.md", "a note called index does not become the folder's text");
    assert.equal(plan({ "cards/Taken.md": [] }, { taken: (p) => p === "Taken.md" }).moves.get("cards/Taken.md"), "Taken 1.md");
  });

  test("daily notes stay where they are and keep their parents as tags; a name as a tag", () => {
    const r = plan({ "daily notes/2026-01-01.md": ["cards/Pont du Gard.md"], "cards/Pont du Gard.md": [] }, { keep: (p) => p.startsWith("daily notes/") });
    assert.equal(r.moves.has("daily notes/2026-01-01.md"), false);
    assert.equal(r.moves.get("cards/Pont du Gard.md"), "Pont du Gard.md", "a parent that is only kept notes' is no folder");
    assert.deepEqual(r.tags.get("daily notes/2026-01-01.md"), ["Pont-du-Gard"]);
    assert.equal(tagOf("Ремонт: кухня!"), "Ремонт-кухня");
    assert.equal(tagOf("2026"), null);
  });
});
