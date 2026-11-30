/* =========================================================
   A vault from before 0.53, whose notes were all in cards/ with their notebooks in the parents: field, moves into
   folders, once, by Settings › Move into folders…. core/folder-migration.js makes the plan; this reads the vault
   for it, works out each note's new text and writes it all, with a copy of every note it changes in .supstack/backup/.
   ========================================================= */
import { baseName, dirName } from "../core/util.js";
import { planFolders } from "../core/folder-migration.js";
import { dumpYaml, parentLinkpaths, splitNote } from "../core/frontmatter.js";
import { HierarchyGraph } from "../core/graph.js";
import { board, S, tree, vault } from "./state.js";
import { inFolder } from "./folders.js";
import { isCard, persistBoard, resolveLink, saveSettings } from "./vault.js";
import { syncHook } from "./sync.js";
import { FOLDER_LITTER } from "./fs.js";

/** Frontmatter that means nothing once notebooks are folders: the hierarchy, the manual order, a note's icon and colour. */
export const DROPPED_FIELDS = ["parents", "child_order", "order", "icon", "color"];

/** Where versions before 0.53 kept every note. */
const OLD_CARDS = "cards";
/** The vault still has notes as versions before 0.53 kept them: in cards/, or in notebooks by a parents: field. */
export function needsFolderMigration() {
  for (const n of vault.notes.values()) if (isCard(n.path) && (inFolder(n.path, OLD_CARDS) || "parents" in n.fm || "child_order" in n.fm)) return true;
  return false;
}
/** The notebooks as versions before 0.53 saw them: each note in the notes its parents: field names. */
function parentsGraph() {
  const g = new HierarchyGraph();
  for (const n of vault.notes.values()) {
    if (!isCard(n.path)) continue;
    g.setNode(n.path, parentLinkpaths(n.fm.parents).map((lp) => resolveLink(lp, n.path)).filter(Boolean));
  }
  return g;
}
function tagList(fm) {
  const v = fm.tags ?? fm.tag;
  const raw = Array.isArray(v) ? v.flat() : typeof v === "string" ? v.split(/[,\s]+/) : [];
  return raw.map((x) => String(x).trim().replace(/^#+/, "")).filter(Boolean);
}
/** The note's text without the dropped fields and with `add` in its tags; the same text when nothing changes or its frontmatter cannot be read. */
function withFrontmatter(n, add) {
  if (n.fmError) return n.raw;
  const drop = DROPPED_FIELDS.filter((k) => k in n.fm);
  const have = new Set(tagList(n.fm).map((x) => x.toLowerCase()));
  const tags = add.filter((x) => !have.has(x.toLowerCase()));
  if (!drop.length && !tags.length) return n.raw;
  const fm = { ...n.fm };
  for (const k of drop) delete fm[k];
  if (tags.length) { const cur = tagList(fm); delete fm.tag; fm.tags = [...cur, ...tags]; }
  return (Object.keys(fm).length ? "---\n" + dumpYaml(fm) + "---\n" : "") + splitNote(n.raw).body;
}

/**
 * What moving into folders would do to this vault (its notebooks read from the parents: field):
 * { moves: old → new path, tags: path → tags added, texts: path → new text (the notes whose text changes),
 *   notebooks, cut (core/folder-migration.js), links: how many links are rewritten }.
 */
export function folderPlan() {
  const graph = parentsGraph();
  const paths = [...graph.nodes].filter((p) => vault.notes.has(p)).sort();
  const taken = new Set([...vault.allPaths].map((p) => p.toLowerCase()));
  const plan = planFolders(graph, paths, { nameOf: baseName, keep: (p) => !inFolder(p, OLD_CARDS), taken: (p) => taken.has(p.toLowerCase()) });
  // a link by name still finds a note that moved under the same name; one by path, or to a name now held twice, is rewritten
  const finalPath = (p) => plan.moves.get(p) ?? p;
  const names = new Map();
  for (const p of vault.notes.keys()) { const k = baseName(finalPath(p)).toLowerCase(); names.set(k, (names.get(k) ?? 0) + 1); }
  const linkTo = (np) => (names.get(baseName(np).toLowerCase()) > 1 ? np.replace(/\.md$/i, "") : baseName(np));
  const texts = new Map();
  let links = 0;
  for (const n of vault.notes.values()) {
    let raw = graph.has(n.path) ? withFrontmatter(n, plan.tags.get(n.path) ?? []) : n.raw;
    raw = raw.replace(/(!?\[\[)([^\]|#\n]+)([^\]\n]*\]\])/g, (m, open, lp, rest) => {
      const to = resolveLink(lp.trim(), n.path);
      const np = to && plan.moves.get(to);
      if (!np) return m;
      const same = !lp.includes("/") && baseName(np).toLowerCase() === lp.trim().toLowerCase() && names.get(lp.trim().toLowerCase()) === 1;
      if (same) return m;
      links++;
      return open + linkTo(np) + rest;
    });
    if (raw !== n.raw) texts.set(n.path, raw);
  }
  return { ...plan, texts, links };
}

/** The folders the notes moved out of (cards/ and the ones in it), removed once nothing but system litter is left in them,
 *  deepest first, so they do not stay behind as empty notebooks. A folder with anything else in it stays. */
async function pruneEmptied(fs, plan) {
  if (!fs.listDir || !fs.removeEmptyDir) return;
  const filled = new Set();
  for (const p of vault.allPaths) if (!plan.moves.has(p)) for (let d = dirName(p); d && !filled.has(d); d = dirName(d)) filled.add(d);
  for (const p of plan.moves.values()) for (let d = dirName(p); d && !filled.has(d); d = dirName(d)) filled.add(d);
  const emptied = new Set();
  for (const p of plan.moves.keys()) for (let d = dirName(p); d && !filled.has(d); d = dirName(d)) emptied.add(d);
  // a folder that stays (with something else in it) keeps the folders above it too
  const stays = (d) => { for (; d && !filled.has(d); d = dirName(d)) filled.add(d); };
  for (const d of vault.dirs) if (!emptied.has(d)) stays(dirName(d));
  for (const d of [...emptied].sort((a, b) => b.split("/").length - a.split("/").length)) {
    if (filled.has(d)) continue;
    try {
      const files = await fs.listDir(d);
      if (files.some((f) => !FOLDER_LITTER.has(f))) { stays(d); continue; }
      for (const f of files) await fs.remove(`${d}/${f}`);
      await fs.removeEmptyDir(d);
    } catch { stays(d); /* something else is in it (a hidden folder): it stays */ }
  }
}
/** Write the plan: a copy of every note it touches in .supstack/backup/folders-<time>/ (with moves.json), then the
 *  notes at their new paths; pins and saved views follow, and the vault's notebooks become its folders. The caller reopens the vault. */
export async function migrateToFolders(plan) {
  const fs = vault.fs;
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const backup = `.supstack/backup/folders-${stamp}/`;
  const touched = [...new Set([...plan.moves.keys(), ...plan.texts.keys()])].sort();
  for (const p of touched) await fs.write(backup + p, vault.notes.get(p).raw);
  await fs.write(backup + "moves.json", JSON.stringify(Object.fromEntries(plan.moves), null, 2) + "\n");
  for (const p of touched) {
    const to = plan.moves.get(p) ?? p;
    await fs.write(to, plan.texts.get(p) ?? vault.notes.get(p).raw);
    if (to !== p) await fs.remove(p);
  }
  await pruneEmptied(fs, plan);
  const m = (p) => plan.moves.get(p) ?? p;
  S.pinned = S.pinned.map(m);
  S.savedViews = S.savedViews.map((v) => (v.target ? { ...v, target: m(v.target) } : v));
  board.target = board.target && m(board.target);
  board.history = [];
  tree.expanded = new Set();
  await saveSettings();
  persistBoard();
  syncHook();
  return { backup, touched: touched.length };
}
