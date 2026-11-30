/* =========================================================
   Welcome, opening vaults, demo
   ========================================================= */
import { APP_ICON } from "./app-icon.js";
import { nt, t } from "../core/i18n.js";
import { HandleFS, idb, MemoryFS } from "../services/fs.js";
import { IS_ANDROID, IS_NATIVE, lastNative } from "../services/native.js";
import { saveUI, UI, vault } from "../services/state.js";
import { OLD_SETTINGS_PATH, SETTINGS_PATH } from "../services/vault.js";
import { $, h, ic, iconBtn } from "./dom.js";
import { Menu, notice } from "./ui.js";
import { applyLanguage, applyTheme, loadVault } from "./shell.js";
import { nativePick, nativeReopen } from "./native-shell.js";

export const hasFsApi = typeof window.showDirectoryPicker === "function";
export async function pickVault() {
  if (IS_NATIVE) return nativePick();
  if (!hasFsApi) { $("#folder-input").click(); return; }
  try {
    const handle = await window.showDirectoryPicker({ id: "supstack-vault", mode: "readwrite" });
    await idb.set("lastVault", handle);
    await loadVault(new HandleFS(handle));
  } catch (e) { if (e.name !== "AbortError") notice(String(e.message || e)); }
}
async function reopenVault(handle) {
  try {
    let perm = await handle.queryPermission({ mode: "readwrite" });
    if (perm !== "granted") perm = await handle.requestPermission({ mode: "readwrite" });
    if (perm === "granted") await loadVault(new HandleFS(handle));
  } catch (e) { notice(String(e.message || e)); }
}
export async function loadCopy(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  const rootName = (files[0].webkitRelativePath || files[0].name).split("/")[0];
  const fs = new MemoryFS(rootName, "copy");
  for (const f of files) {
    const rel = (f.webkitRelativePath || f.name).split("/").slice(1).join("/");
    if (!rel) continue;
    if (/\.md$/i.test(rel)) fs.add(rel, await f.text(), f.lastModified);
    else if (rel === SETTINGS_PATH || rel === OLD_SETTINGS_PATH) fs.add(rel, await f.text(), f.lastModified); // the settings (also where they were kept before)
    else fs.add(rel, f, f.lastModified);
  }
  await loadVault(fs);
}
/** The demo: notebooks are folders (a folder's index.md is its text), a folder of folders is a stack, tags cut across. */
export function demoVault() {
  const fs = new MemoryFS("Demo vault", "demo");
  const now = Date.now();
  const d = (days) => now - days * 86400000;
  const note = (path, fm, body, days = 3) => fs.add(`${path}.md`, (fm ? `---\n${fm.trim()}\n---\n` : "") + body.trim() + "\n", d(days));
  note("History/index", "", `Everything about the past.\n\nSee also [[Knowledge]].`, 20);
  note("History/Roman Empire/index", "", `The state that existed from 27 BC.\n\nSee also [[Colosseum]].`, 12);
  note("History/Roman Empire/Colosseum", "", `An amphitheatre for 50,000 spectators.\n\n- [x] Read about the hypogeum\n- [ ] Visit at sunrise\n\n#travel`, 0.02);
  note("History/Roman Empire/Aqueducts/index", "tags: [engineering]", `A notebook is a folder, and this text is its index.md.\n\n- gravity-fed channels\n- arched bridges\n\n> [!tip] Try it\n> Drag a note onto a notebook to move it there. A tag finds notes in every notebook.`, 1);
  note("History/Roman Empire/Aqueducts/Pont du Gard", "tags: [engineering, travel]", `A Roman aqueduct bridge in southern France, built in the 1st century AD.\n\n| Fact | Value |\n|---|---|\n| Height | 48.8 m |\n| Tiers | 3 |`, 6);
  note("Architecture/index", "", `Buildings, bridges and the people who built them.`, 18);
  note("Architecture/Architectural Marvels", "tags: [engineering]", `The most impressive structures ever made: the [[Colosseum]], the [[Pont du Gard]].`, 9);
  note("Knowledge/index", "", `How to learn and keep what you learn.`, 30);
  note("Knowledge/Terms/index", "", `Short definitions worth remembering.`, 25);
  note("Knowledge/Terms/Choice paralysis", "tags:\n  - productivity\n  - definition", `When there are too many options, choosing gets harder, not easier. Instead of a decision you get endless comparison — and no progress.`, 4);
  note("Knowledge/Terms/Manual mode", "tags: [definition]", `The simplest way to test a service is to do everything by hand behind the scenes for a while.\n\nIf people pay for the manual version, automation will surely pay off. If they don't, you've saved months of development.`, 2);
  note("Knowledge/Terms/Back-of-napkin math", "tags: [definition]", `A rough estimate that's good enough to decide whether an idea is worth a closer look.\n\n==Order of magnitude beats precision.==`, 7);
  note("This week", "tags: [plans]", `Plans for the week, as a checklist: click a box to tick it, or press Ctrl+Enter on its line while editing.\n\n## Packing\n\n- [x] Passport\n- [ ] Camera\n- [ ] A guidebook on [[Aqueducts]]\n`, 0.01);
  note("Draft thoughts", "", `Ideas that don't belong anywhere yet.\n\n1. A notebook per project\n2. Weekly review note\n\n\`\`\`js\n// code is rendered too\nconst notes = vault.filter(isNote);\n\`\`\``, 0.3);
  note("Templates/Book", "tags: [book]", `**Author:** \n**Read:** {{date}}\n\n## Notes`, 40);
  return fs;
}
export async function showWelcome() {
  applyLanguage();
  $("#app").replaceChildren();
  $("#welcome")?.remove();
  const last = IS_NATIVE ? null : hasFsApi ? await idb.get("lastVault") : null;
  if (vault.fs) return; // a vault opened while this waited
  const card = h("div", { cls: "sn-welcome-card" },
    h("img", { cls: "sn-welcome-logo", src: APP_ICON, alt: "", width: "72", height: "72" }),
    h("h1", { cls: "sn-welcome-title", text: "Supstack" }), h("p", { cls: "sn-welcome-sub", text: t("welcomeSub") }));
  const actions = h("div", { cls: "sn-welcome-actions" });
  if (IS_NATIVE) {
    const ln = lastNative();
    if (ln) actions.append(h("button", { cls: "sn-btn is-primary", onClick: () => nativeReopen(ln) }, ic("", "history"), t("reopen", { name: ln.name })));
    actions.append(h("button", { cls: "sn-btn" + (ln ? "" : " is-primary"), onClick: () => nativePick() }, ic("", "folder-open"), nt("openFolder")));
  } else if (hasFsApi) {
    actions.append(h("button", { cls: "sn-btn is-primary", onClick: () => pickVault() }, ic("", "folder-open"), t("openVault")));
    if (last) actions.append(h("button", { cls: "sn-btn", onClick: () => reopenVault(last) }, ic("", "history"), t("reopen", { name: last.name })));
  } else {
    actions.append(h("button", { cls: "sn-btn is-primary", onClick: () => $("#folder-input").click() }, ic("", "folder-open"), t("loadCopy")));
  }
  actions.append(h("button", { cls: "sn-btn", onClick: () => loadVault(demoVault()) }, ic("", "flask-conical"), t("demo")));
  card.append(actions, h("p", { cls: "sn-welcome-note", text: IS_NATIVE ? nt(IS_ANDROID ? "appNoteAndroid" : "appNote") : hasFsApi ? t("browserNote") : t("noFsApi") }));
  const corner = h("div", { cls: "sn-welcome-corner" },
    iconBtn("languages", "Language", (e) => { const m = new Menu(); for (const [v, l] of [["auto", "Auto"], ["en", "English"], ["ru", "Русский"]]) m.add(l, null, () => { UI.lang = v; saveUI(); showWelcome(); }, { checked: UI.lang === v }); m.showBelow(e.currentTarget); }),
    iconBtn("sun-moon", "Theme", () => { const dark = document.body.classList.contains("theme-dark"); UI.theme = dark ? "light" : "dark"; saveUI(); applyTheme(); }));
  document.body.append(h("div", { cls: "sn-welcome", id: "welcome" }, corner, card));
}

