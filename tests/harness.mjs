// Shared setup for the page tests: the real web/supstack.html (built from web/src by npm test) in headless Chrome, with an in-memory vault.
// Each test file runs in its own process (node --test), so one browser per file.
import { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const PAGE = pathToFileURL(fileURLToPath(new URL("../web/supstack.html", import.meta.url))).href;
let browser;
export let page;
export let errors = [];

// the installed Chrome by default; CHROME_PATH points at any other Chromium
const launch = () => (browser ||= chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }));
after(async () => (await browser)?.close());

/**
 * A fresh page with a vault in memory.
 * - demo: start from the demo vault (default) or from an empty one
 * - notes: { path: raw text or { text, mtime } }, files: { path: { data, type, mtime } } (attachments)
 * - time: freeze the clock at this date (date tests)
 * - touch: a touch screen, so (pointer: coarse) matches as on a phone
 * - openNotes: how a note opens (Settings › Open notes); "edit" here, so the editing tests can type at once — the app opens for reading
 * - settings: the vault's settings as it opens (e.g. { hierarchy: "folders" })
 */
export async function openVault({ demo = true, notes = {}, files = {}, viewport = { width: 1280, height: 800 }, time = null, lang = "en", touch = false, openNotes = "edit", settings = null } = {}) {
  await page?.close();
  page = await (await launch()).newPage({ viewport, hasTouch: touch, locale: lang === "ru" ? "ru-RU" : "en-US" });
  errors = [];
  page.setDefaultTimeout(15000); // six files run their browsers in parallel; a busy machine is slow
  page.on("pageerror", (e) => errors.push(e));
  if (time) await page.clock.setFixedTime(new Date(time));
  await page.addInitScript(({ lang, openNotes }) => { window.__SN_EXPOSE__ = true; try { localStorage.clear(); localStorage.setItem("sn-ui", JSON.stringify({ lang, openNotes })); } catch { /* file:// storage */ } }, { lang, openNotes });
  await page.goto(PAGE);
  await page.evaluate(async ({ demo, notes, files, settings }) => {
    const fs = demo ? demoVault() : new MemoryFS("Test vault", "demo");
    if (settings) localStorage.setItem("sn-settings:" + fs.name, JSON.stringify(settings));
    for (const [p, f] of Object.entries(files)) fs.add(p, new Blob([f.data ?? "x"], { type: f.type || "" }), f.mtime ?? Date.now());
    for (const [p, raw] of Object.entries(notes)) typeof raw === "string" ? fs.add(p, raw) : fs.add(p, raw.text, raw.mtime);
    await loadVault(fs);
    for (const [p, f] of Object.entries(files)) { vault.sizes.set(p, (f.data ?? "x").length); vault.mtimes.set(p, f.mtime ?? Date.now()); }
    Object.assign(FV, { kind: "all", sort: "name", unused: false, query: "", sel: null });
  }, { demo, notes, files, settings });
  return page;
}
export const ev = (fn, arg) => page.evaluate(fn, arg);
export const raw = (p) => ev((p) => vault.notes.get(p)?.raw ?? null, p);
export const fsText = (p) => ev(async (p) => { const f = vault.fs.files.get(p); return f ? (typeof f.data === "string" ? f.data : f.data.text()) : null; }, p);
export const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));
/** Wait for the page's requestAnimationFrame refresh to land. */
export const settle = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
export const SVG = { data: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="red"/></svg>', type: "image/svg+xml" };

/**
 * The page as the Tauri app runs it: window.__TAURI__ answers the vault plugin from `notes` in memory, and the page
 * reopens the last folder on its own, the way the app starts. Native-only parts (the Files button, git sync) render.
 * The modules' exports are not globals here unless `expose` (it would hide a missing import); window.SupstackApp gives the vault.
 * Every call to Tauri is recorded in window.__invokes as [command, args].
 * - watch: the plugin watches the folder, as on desktop; a test reports changes with window.__vaultChanged(changes)
 * - clock: the page's clock starts at this time and moves only with page.clock.runFor (timers included)
 * - answers: what other plugins' and the app's commands return, by full command ("plugin:notification|request_permission": "granted");
 *   "!error: why" makes the command fail
 * - userAgent: e.g. an Android one, for the app as it runs on a phone
 */
export async function openNativeApp({ notes = { "Home.md": "# Home\n\n- TODO Write" }, viewport = { width: 1280, height: 800 }, expose = false, storage = {}, watch = false, clock = null, answers = {}, userAgent = null } = {}) {
  await page?.close();
  page = await (await launch()).newPage({ viewport, locale: "en-US", ...(userAgent ? { userAgent } : {}) });
  errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e));
  if (clock) await page.clock.install({ time: new Date(clock) });
  await page.addInitScript(({ notes, expose, storage, watch, answers }) => {
    // no __SN_EXPOSE__ by default: it makes every export a global, which hides a missing import
    if (expose) window.__SN_EXPOSE__ = true;
    window.__invokes = [];
    // the disk: path → { text, mtime }; a test changes it through window.__vaultFiles as another program would
    const files = window.__vaultFiles = {};
    const dirs = window.__vaultDirs = new Set();
    for (const [p, v] of Object.entries(notes)) files[p] = typeof v === "string" ? { text: v, mtime: 1 } : { text: v.text, mtime: v.mtime ?? 1 };
    const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
    let clock = 1;
    const vault = {
      exists: (a) => a.path === "" || a.path in files || dirs.has(a.path) || Object.keys(files).some((p) => p.startsWith(a.path + "/")),
      list: () => [...[...dirs].map((path) => ({ path, directory: true })), ...Object.keys(files).filter((path) => !path.replace(/\/\.gitkeep$/, "").split("/").some((x) => x.startsWith("."))).map((path) => ({ path, mtime: files[path].mtime, size: new TextEncoder().encode(files[path].text).length }))],
      read: (a) => ({ data: a.binary ? b64(files[a.path].text) : files[a.path].text, mtime: files[a.path].mtime }),
      write: (a) => { const mtime = Math.max(Date.now(), ++clock); files[a.path] = { text: a.text ?? atob(a.base64), mtime }; return mtime; },
      remove: (a) => { delete files[a.path]; return null; },
      // a folder's files, hidden ones too; with emptyOnly, a folder is removed only when nothing is in it, as fs::remove_dir does
      list_dir: (a) => Object.keys(files).filter((p) => p.slice(0, p.lastIndexOf("/")) === a.path).map((p) => p.slice(p.lastIndexOf("/") + 1)),
      remove_dir: (a) => {
        if (!a.emptyOnly) return null;
        if (Object.keys(files).some((p) => p.startsWith(a.path + "/")) || [...dirs].some((d) => d.startsWith(a.path + "/"))) throw new Error("not empty: " + a.path);
        dirs.delete(a.path);
        return null;
      }, git_info: () => ({ repo: false }), git_save_settings: () => null,
      // Android's "Share": a test puts { text, subject } in window.__shared, the page takes it once
      take_shared: () => { const r = window.__shared || null; window.__shared = null; return r; },
    };
    // events from the app: window.__tauriEmit(name, payload) sends one to what the page listens to
    const listeners = new Map();
    window.__tauriEmit = (name, payload) => { for (const fn of listeners.get(name) || []) fn({ event: name, payload }); };
    window.__TAURI__ = { event: { listen: async (name, fn) => { (listeners.get(name) || listeners.set(name, new Set()).get(name)).add(fn); return () => listeners.get(name).delete(fn); } } };
    if (watch) {
      // the watcher's events: "vault://changed" with { root, changes: [{ path, mtime, size }] }, mtime null for a file that is gone
      Object.assign(vault, { watch: () => true, unwatch: () => null });
      window.__vaultChanged = (changes) => window.__tauriEmit("vault://changed", { root: "/vault", changes });
    }
    window.__TAURI__ = { ...window.__TAURI__, core: { invoke: async (cmd, a) => {
      window.__invokes.push([cmd, a]);
      const [plugin, c] = cmd.split("|");
      if (plugin !== "plugin:vault") {
        const v = answers[cmd];
        if (typeof v === "string" && v.startsWith("!error:")) throw new Error(v.slice(7).trim()); // a command that fails
        return v ?? null;
      }
      if (!vault[c]) throw new Error("no vault command " + c);
      return vault[c](a);
    } } };
    try { localStorage.clear(); localStorage.setItem("sn-ui", JSON.stringify({ lang: "en" })); localStorage.setItem("sn-native-last", JSON.stringify({ root: "/vault", name: "Vault" })); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v)); } catch { /* file:// storage */ }
  }, { notes, expose, storage, watch, answers });
  await page.goto(PAGE);
  await page.waitForSelector("#board", { state: "attached" });
  return page;
}
