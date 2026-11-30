import { t } from "../core/i18n.js";
import { baseName, dirName } from "../core/util.js";
import { emit } from "./events.js";
import { KEEP_FILE } from "./fs.js";
import { board, editor, graph, S, tree, undoStack, vault } from "./state.js";
import { sync, syncHook } from "./sync.js";
import { changeFolders, followMoves, indexPaths, isNotebookDir, isNotebookPath, notebookOf, resolveLink, saveSettings } from "./vault.js";

const fileName = (p) => p.slice(p.lastIndexOf("/") + 1);
const join = (dir, name) => dir ? `${dir}/${name}` : name;
const within = (path, dir) => path === dir || path.startsWith(dir + "/");

/** Folder commands and Git both change paths on disk. Finish one before starting the other. */
export function editFolders(fn) {
  return changeFolders(async (fs) => {
    if (sync.busy) throw new Error(t("folderSyncBusy"));
    await emit("flush");
    if (editor.dirty || editor.saving) throw new Error(t("folderSaveFirst"));
    await emit("folder-busy", true);
    return fn(fs);
  });
}

async function checkDestination(fs, path, from) {
  const lower = path.toLowerCase();
  const known = [...vault.dirs, ...vault.allPaths].some((p) => p !== from && p.toLowerCase() === lower);
  // A case-only rename can refer to the source on a case-insensitive volume.
  if (known || (from?.toLowerCase() !== lower && await fs.exists(path))) throw new Error(t("renameExists", { name: fileName(path) }));
}

export function createNotebook(dir) {
  return editFolders(async (fs) => {
    if (!isNotebookDir(dir)) throw new Error(t("folderInvalidName"));
    const parent = dirName(dir);
    if (parent && !(await fs.exists(parent))) throw new Error(t("folderMissing", { name: parent }));
    await checkDestination(fs, dir);
    await fs.write(`${dir}/${KEEP_FILE}`, "");
    syncHook();
    return notebookOf(dir);
  });
}

/** Move notes and whole directory trees, then point the rest of the vault at the new paths. */
export function relocateFolderItems(paths, destination) {
  return editFolders(async (fs) => {
    const plan = [];
    const targets = new Set();
    for (const path of paths) {
      const directory = isNotebookPath(path);
      if (!graph.has(path) || (directory && !vault.dirs.has(dirName(path)))) continue;
      const from = directory ? dirName(path) : path;
      if (paths.some((p) => p !== path && isNotebookPath(p) && within(from, dirName(p)))) continue;
      const to = destination(from, directory);
      if (from === to) continue;
      if (directory && within(to, from)) throw new Error(t("cannotNest", { child: baseName(path), parent: fileName(dirName(to)) }));
      if (directory && !isNotebookDir(to)) throw new Error(t("folderInvalidName"));
      if (targets.has(to.toLowerCase())) throw new Error(t("renameExists", { name: fileName(to) }));
      await checkDestination(fs, to, from);
      targets.add(to.toLowerCase());
      plan.push({ directory, from, to });
    }
    const moves = new Map();
    try {
      const indexed = new Set([...vault.allPaths, ...graph.nodes]);
      for (const { directory, from, to } of plan) {
        await fs.movePath(from, to, directory);
        if (directory) {
          for (const p of indexed) {
            if (within(p, from)) moves.set(p, to + p.slice(from.length));
          }
        } else moves.set(from, to);
      }
    } finally {
      if (moves.size) {
        syncHook();
        await followFolderMoves(fs, moves);
      }
    }
    return moves;
  });
}

export const moveIntoNotebook = (paths, parent) => relocateFolderItems(paths, (from) => join(parent ? dirName(parent) : "", fileName(from)));

async function followFolderMoves(fs, moves) {
  const dest = (p) => moves.get(p) ?? p;
  if (editor.path) editor.path = dest(editor.path);
  if (editor.base) editor.base.path = dest(editor.base.path);
  if (board.flashPath) board.flashPath = dest(board.flashPath);
  board.selection = new Set([...board.selection].map(dest));
  const destinations = new Set(moves.values());
  discardUndo((p) => moves.has(p) || destinations.has(p));
  await followMoves(moves);

  const finalNotes = new Map([...vault.notes].map(([p, n]) => [dest(p), n]));
  const finalNames = indexPaths(finalNotes.keys());
  let changedOnDisk;
  for (const n of vault.notes.values()) {
    const newPath = dest(n.path);
    const text = n.raw.replace(/(!?\[\[)([^\]|#\n]+)([^\]\n]*\]\])/g, (match, start, link, end) => {
      const target = resolveLink(link, n.path);
      if (!target) return match;
      const newTarget = dest(target);
      const byPath = /[/\\]/.test(link);
      if ((!byPath || target === newTarget) && resolveLink(link, newPath, finalNotes, finalNames) === newTarget) return match;
      const explicitPath = /\.md$/i.test(link.trim()) ? newTarget : newTarget.replace(/\.md$/i, "");
      const title = baseName(newTarget);
      const candidate = byPath ? explicitPath : title;
      const next = !link.trimStart().startsWith("/") && resolveLink(candidate, newPath, finalNotes, finalNames) === newTarget ? candidate : `/${explicitPath}`;
      return start + next + end;
    });
    if (text === n.raw) continue;
    // An outside edit made while the files moved must not be overwritten with the old text.
    if (await fs.read(newPath) !== n.raw) { changedOnDisk ??= newPath; continue; }
    const mtime = await fs.write(newPath, text);
    // A rewrite on the same clock tick still needs to be read by the next scan.
    if (newPath === n.path && mtime <= n.mtime) n.mtime = -1;
  }
  if (changedOnDisk) throw new Error(t("folderLinkChanged", { name: changedOnDisk }));
}

export function trashNotebook(path) {
  return editFolders(async (fs) => {
    const dir = dirName(path);
    if (!vault.dirs.has(dir)) return;
    const trash = `.trash/folder-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    // Make a unique parent without touching the original. The whole tree, hidden files included, goes to trash.
    await fs.write(`${trash}/${KEEP_FILE}`, "");
    await fs.movePath(dir, `${trash}/${fileName(dir)}`, true);
    const removed = (p) => p && within(p, dir);
    const fallback = graph.parentsOf(path)[0] ?? null;
    if (removed(board.target)) board.target = fallback;
    board.history = board.history.filter((p) => !removed(p?.files ? p.target : p));
    board.selection = new Set([...board.selection].filter((p) => !removed(p)));
    tree.expanded = new Set([...tree.expanded].filter((key) => !key.split("\u0000").some(removed)));
    S.pinned = S.pinned.filter((p) => !removed(p));
    S.savedViews = S.savedViews.filter((v) => !removed(v.target));
    discardUndo(removed);
    await saveSettings();
    syncHook();
  });
}

function discardUndo(affects) {
  for (let i = undoStack.length - 1; i >= 0; i--) {
    if ([...undoStack[i].before.keys()].some(affects)) undoStack.splice(i, 1);
  }
}
