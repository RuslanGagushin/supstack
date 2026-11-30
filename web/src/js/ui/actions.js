/* =========================================================
   Note actions: create, move between notebooks, delete, rename, pins and views; notebooks (folders) too
   ========================================================= */
import { t } from "../core/i18n.js";
import { baseName, dirName } from "../core/util.js";
import { composeBody, dumpYaml, toStringList } from "../core/frontmatter.js";
import { board, editor, graph, S, setGraph, vault } from "../services/state.js";
import { buildGraph, isFolderOnly, isIndexNote, isNotebook, persistBoard, saveSettings } from "../services/vault.js";
import { createNotebook, editFolders, moveIntoNotebook, relocateFolderItems, trashNotebook } from "../services/folder-actions.js";
import { removeNote, txn, updateFM, writeRaw } from "../services/save.js";
import { confirmModal, notice, promptModal, suggestModal } from "./ui.js";
import { renderBoard, setTarget } from "./board.js";
import { renderTree } from "./tree.js";
import { closeEditor, openEditor } from "./editor.js";

export const sanitizeTitle = (s) => s.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
function uniquePath(folder, title) {
  const base = (folder ? folder + "/" : "") + title;
  let p = base + ".md", i = 1;
  // a folder's index.md is its notebook's text, never a new note's file
  const taken = (x) => isIndexNote(x) || [...vault.allPaths, ...vault.dirs].some((y) => y.toLowerCase() === x.toLowerCase());
  while (taken(p)) p = `${base} ${i++}.md`;
  return p;
}
const folderError = (e) => notice(t("folderFailed", { msg: e?.message ?? e }));
const folderTitle = (s) => sanitizeTitle(s).replace(/[. ]+$/, "");
export async function promptNotebook(parent = null) {
  const title = await promptModal(t("folderName"));
  if (!title) return;
  const clean = folderTitle(title);
  if (!clean || clean.startsWith(".")) return folderError(t("folderInvalidName"));
  const dir = parent ? `${dirName(parent)}/${clean}` : clean;
  try {
    const path = await createNotebook(dir);
    if (path) { setGraph(buildGraph()); setTarget(path); }
  } catch (e) { folderError(e); }
}
export async function addNotebookDescription(path) {
  try {
    await editFolders(async (fs) => {
      if (isFolderOnly(path) && !(await fs.exists(path))) await writeRaw(path, "");
    });
    openEditor(path, { edit: true });
  } catch (e) { folderError(e); }
}
/** A new note in the notebook `parentPath` (its folder), or beside the note `parentPath`, or at the top of the vault. */
export async function createCard(title, parentPath, body = "", { open = false, tags = [] } = {}) {
  const clean = sanitizeTitle(title) || t("untitled");
  const path = uniquePath(parentPath ? dirName(parentPath) : "", clean);
  const fm = {};
  if (tags.length) fm.tags = [...new Set([...toStringList(fm.tags), ...tags])];
  const raw = (Object.keys(fm).length ? "---\n" + dumpYaml(fm) + "---\n" : "") + composeBody("", body);
  await txn(null, async () => { await writeRaw(path, raw); return t("cardCreated", { name: baseName(path) }); });
  board.flashPath = path;
  if (open) openEditor(path, { focus: true, edit: true });
  return path;
}
/** Drop or bulk move: items [{child}] into the notebook `toParent` (null — the top of the vault). */
export async function dropCards(items, toParent) {
  if (toParent && !isNotebook(toParent)) return;
  try { await moveIntoNotebook([...new Set(items.map(({ child }) => child))], toParent); }
  catch (e) { folderError(e); }
}
export async function deleteCards(paths) {
  for (const path of paths.filter(isNotebook)) {
    if (!vault.dirs.has(dirName(path))) continue;
    if (!(await confirmModal(t("folderTrashTitle"), t("folderTrashBody", { name: baseName(path) }), t("folderTrash"), { cancelText: t("folderCancel") }))) continue;
    const open = editor.path;
    try {
      await trashNotebook(path);
      if (open && editor.path === open && !vault.notes.has(open)) closeEditor(true);
    } catch (e) { folderError(e); }
  }
  paths = paths.filter((p) => !isIndexNote(p) && vault.notes.has(p));
  if (!paths.length) return;
  if (paths.length > 1) {
    const ok = await confirmModal(t("confirmDeleteTitle"), t("confirmDeleteMany", { n: paths.length }), t("menuDelete"));
    if (!ok) return;
  }
  await txn(null, async () => {
    for (const p of paths) {
      const n = vault.notes.get(p);
      if (!n) continue;
      if (vault.fs.kind === "disk") {
        let tp = ".trash/" + p.split("/").pop(), i = 1;
        while (await vault.fs.exists(tp)) tp = `.trash/${baseName(p)} ${i++}.md`;
        await vault.fs.write(tp, n.raw);
      }
      await removeNote(p);
      board.selection.delete(p);
      if (editor.path === p) closeEditor(true);
    }
    return paths.length === 1 ? t("deletedUndo", { name: baseName(paths[0]) }) : t("deletedMany", { n: paths.length });
  });
}
/** Rename a note (its file) or a notebook (its folder); links to it follow (services/folder-actions.js). */
export async function renameCard(path, newTitle) {
  const clean = folderTitle(newTitle);
  if (clean === baseName(path)) return path;
  if (!clean || clean.startsWith(".")) { folderError(t("folderInvalidName")); return path; }
  const dir = isIndexNote(path);
  const from = dir ? dirName(path) : path;
  const to = `${dirName(from) ? dirName(from) + "/" : ""}${clean}${dir ? "" : ".md"}`;
  try {
    const moves = await relocateFolderItems([path], () => to);
    return moves?.get(path) ?? path;
  } catch (e) {
    folderError(e);
    const names = dir ? vault.dirs : vault.allPaths;
    return names.has(to) && !names.has(from) ? (dir ? `${to}/${path.split("/").at(-1)}` : to) : path;
  }
}
export async function togglePin(path) {
  S.pinned = S.pinned.includes(path) ? S.pinned.filter((p) => p !== path) : [...S.pinned, path];
  await saveSettings();
  renderTree();
}
export async function saveCurrentView() {
  const name = await promptModal(t("viewName"), board.target ? baseName(board.target) : t("allCards"));
  if (!name) return;
  S.savedViews = [...S.savedViews, {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, target: board.target,
    sort: board.sort, filter: structuredClone(board.filter),
  }];
  await saveSettings();
  renderTree();
  notice(t("viewSaved", { name }));
}
export function applyView(v) {
  board.history.push(board.target);
  Object.assign(board, { target: v.target && graph.has(v.target) ? v.target : null, sort: v.sort ?? board.sort });
  board.filter = { query: v.filter?.query || "", tags: v.filter?.tags || [] };
  board.searchOpen = !!(board.filter.query || board.filter.tags.length);
  board.selection.clear(); board.rendered = 60;
  persistBoard();
  renderBoard(); renderTree();
}

/* Prompts for actions */
function cardItems(exclude = new Set()) {
  return [...graph.nodes].filter((p) => !exclude.has(p)).sort((a, b) => baseName(a).localeCompare(baseName(b), undefined, { numeric: true })).map((p) => ({
    value: p, title: baseName(p), icon: "file-text", note: dirName(p),
  }));
}
export async function promptMove(items) {
  const ex = new Set(items.map((i) => i.child));
  const targets = cardItems(ex).filter((item) => isNotebook(item.value) && !items.some((i) => graph.isDescendant(i.child, item.value)));
  for (const item of targets) item.icon = "notebook";
  const pick = await suggestModal({ placeholder: t("pickMoveTarget"), items: [{ value: null, title: t("rootTarget"), icon: "home" }, ...targets] });
  if (!pick) return;
  await dropCards(items, pick.value);
}
export async function quickOpen() {
  const pick = await suggestModal({ placeholder: t("pickCard"), items: cardItems(), allowCreate: true, hint: true });
  if (!pick) return;
  if (pick.create) { await createCard(pick.create, board.target, "", { open: true }); return; }
  setTarget(pick.value);
}


/* ---------- tags */
/** The tags a note's frontmatter lists (tags: or tag:), without the #. */
export function fmTagList(fm) {
  const v = fm?.tags ?? fm?.tag;
  const raw = Array.isArray(v) ? v.flat() : typeof v === "string" ? v.split(/[,\s]+/) : [];
  return raw.map((x) => String(x).trim().replace(/^#+/, "")).filter(Boolean);
}
/** A typed tag as it goes into the frontmatter: no #, spaces become dashes, only tag characters. */
export function cleanTag(s) { return String(s).trim().replace(/^#+/, "").replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_/-]/gu, ""); }
/** Every tag in the vault with the number of notes that have it, most used first. */
export function vaultTags() {
  const counts = new Map();
  for (const n of vault.notes.values()) for (const tg of n.tags) {
    const name = tg.replace(/^#/, ""), k = name.toLowerCase();
    const c = counts.get(k);
    if (c) c.n++; else counts.set(k, { name, n: 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
export async function addTags(paths, tags) {
  tags = tags.map(cleanTag).filter(Boolean);
  if (!tags.length) return;
  await txn(null, async () => {
    for (const p of paths) await updateFM(p, (fm) => {
      const cur = fmTagList(fm);
      const have = new Set(cur.map((x) => x.toLowerCase()));
      const add = tags.filter((x) => !have.has(x.toLowerCase()));
      if (!add.length) return;
      delete fm.tag;
      fm.tags = [...cur, ...add];
    });
  });
}
export async function removeTag(path, tag) {
  await txn(null, () => updateFM(path, (fm) => {
    const l = fmTagList(fm).filter((x) => x.toLowerCase() !== tag.toLowerCase());
    delete fm.tag;
    if (l.length) fm.tags = l; else delete fm.tags;
  }));
}
/** The notes a tag command acts on: the open note while typing in it, else the selection, the focused card, the open note, the board's card. */
export function tagTargets(focusEl = document.activeElement) {
  if (editor.path && focusEl?.closest?.(".sn-editor")) return [editor.path];
  const sel = [...board.selection].filter((p) => vault.notes.has(p));
  if (sel.length) return sel;
  const card = focusEl?.closest?.(".sn-card")?.dataset.path;
  if (card && vault.notes.has(card)) return [card];
  return [editor.path, board.target].filter((p) => p && vault.notes.has(p)).slice(0, 1);
}
/** Pick a tag (an existing one or a new one) and add it to the notes. */
export async function promptAddTag(paths) {
  paths = paths.filter((p) => vault.notes.has(p));
  if (!paths.length) return;
  const hasAll = (k) => paths.every((p) => vault.notes.get(p).tags.some((x) => x.replace(/^#/, "").toLowerCase() === k));
  const items = vaultTags().filter((x) => !hasAll(x.name.toLowerCase())).map((x) => ({ value: x.name, title: x.name, note: String(x.n), icon: "hash" }));
  const pick = await suggestModal({ placeholder: t("pickTag"), items, allowCreate: true });
  if (!pick) return;
  const tag = cleanTag(pick.create ?? pick.value);
  if (!tag) return;
  await addTags(paths, [tag]);
  notice(t("tagAdded", { tag, n: paths.length }));
}
