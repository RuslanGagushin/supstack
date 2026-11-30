/* =========================================================
   Notebooks as folders (docs/folders-migration.md stage 3): where each note goes when the notes with notes in
   them become folders. Pure: services/migrate-folders.js reads the vault, asks this for the plan and writes it.
   ========================================================= */

/** A name as a #tag: spaces become dashes, what a tag cannot hold is left out; null when nothing a tag needs is left. */
export function tagOf(name) {
  const s = String(name).trim().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_/-]/gu, "");
  return /[\p{L}_/-]/u.test(s) ? s : null;
}

/** Folder names at the top of the vault that stay the app's own. */
const RESERVED_TOP = ["attachments", "daily notes", "cards"];

/**
 * The plan for a vault whose notebooks are notes with notes in them (the parents: field).
 * - hierarchy: the graph as it is (core/graph.js), parents in the order the field lists them
 * - paths: the notes to place (the board's cards)
 * - nameOf(path): a note's name
 * - keep(path): a note that stays where it is (one outside cards/: a daily note, say); its parents all become tags
 * - taken(path): a path that something else holds (a file that is not moving)
 * A note's first parent becomes its folder; a note that is the first parent of another becomes a folder of its own,
 * with its text in index.md; the other parents become tags. A loop of first parents is cut where it closes.
 * Returns { moves: Map old → new path (only the notes that move), tags: Map path → tags to add,
 *   notebooks: the notes that became folders, cut: the notes whose first parent was dropped to cut a loop }.
 */
/**
 * @param {import("./graph.js").HierarchyGraph} hierarchy
 * @param {string[]} paths
 * @param {{ nameOf: (p: string) => string, keep?: (p: string) => boolean, taken?: (p: string) => boolean }} o
 */
export function planFolders(hierarchy, paths, { nameOf, keep = () => false, taken = () => false }) {
  const all = new Set(paths);
  const primary = new Map(), extra = new Map();
  for (const p of paths) {
    const ps = hierarchy.parentsOf(p).filter((q) => all.has(q) && q !== p);
    if (keep(p)) { extra.set(p, ps); continue; }
    const usable = ps.filter((q) => !keep(q));
    primary.set(p, usable[0] ?? null);
    extra.set(p, [...usable.slice(1), ...ps.filter((q) => keep(q))]);
  }
  // a loop of first parents (A in B, B in A) has no top: cut it where it closes, the dropped parent becomes a tag
  const cut = [];
  for (const p of [...primary.keys()].sort()) {
    const seen = new Set([p]);
    let prev = p, q = primary.get(p);
    while (q) {
      if (seen.has(q)) { primary.set(prev, null); extra.get(prev).unshift(q); cut.push(prev); break; }
      seen.add(q); prev = q; q = primary.get(q);
    }
  }
  const isBook = new Set([...primary.values()].filter(Boolean));
  // names inside each folder, apart for files (f:) and folders (d:), in any letter case
  const used = new Map();
  const claim = (dir, kind, name) => {
    const k = dir.toLowerCase();
    let set = used.get(k);
    if (!set) used.set(k, (set = new Set()));
    const free = (n) => {
      if (set.has(kind + n.toLowerCase())) return false;
      if (kind === "d" && !dir && RESERVED_TOP.includes(n.toLowerCase())) return false;
      if (kind === "f" && dir && n.toLowerCase() === "index") return false; // a folder's index.md is its notebook's text
      const path = (dir ? dir + "/" : "") + n + (kind === "f" ? ".md" : "");
      return kind === "d" || !taken(path);
    };
    let n = name, i = 1;
    while (!free(n)) n = `${name} ${i++}`;
    set.add(kind + n.toLowerCase());
    return n;
  };
  const folderOf = new Map();
  const dirOf = (p) => { const q = primary.get(p); return q ? folder(q) : ""; };
  const folder = (b) => {
    let f = folderOf.get(b);
    if (f === undefined) { const d = dirOf(b); f = (d ? d + "/" : "") + claim(d, "d", nameOf(b)); folderOf.set(b, f); }
    return f;
  };
  const moves = new Map();
  for (const p of [...primary.keys()].sort()) {
    const to = isBook.has(p) ? folder(p) + "/index.md" : (() => { const d = dirOf(p); return (d ? d + "/" : "") + claim(d, "f", nameOf(p)) + ".md"; })();
    if (to !== p) moves.set(p, to);
  }
  const tags = new Map();
  for (const [p, qs] of extra) {
    const ts = [...new Set(qs.map((q) => tagOf(nameOf(q))).filter(Boolean))];
    if (ts.length) tags.set(p, ts);
  }
  return { moves, tags, notebooks: [...isBook].sort(), cut };
}
