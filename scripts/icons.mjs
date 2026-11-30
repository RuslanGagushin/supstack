// The Lucide icons the page uses, and only those, into web/src/vendor/lucide.js (web/src/page.html includes it).
// lucide is a devDependency only so that its version is pinned in package.json; the page draws an icon from
// window.lucide.icons (ui/dom.js iconSvg), so the bundle holds that map alone.
//
//   npm run lucide     after adding an icon to the code, or after updating lucide
//
// An icon is used when its name is a string in web/src/js (ui/dom.js turns "file-text" into FileText); names the
// code builds at run time are listed in BUILT. tests/web-build.test.mjs checks the bundle is what this makes.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = join(app, "web", "src", "vendor", "lucide.js");
/** Icon names the code puts together itself: editor-toolbar.js shows the caret's heading level. */
const BUILT = ["heading-1", "heading-2", "heading-3", "heading-4", "heading-5", "heading-6"];

/** As ui/dom.js turns a name into the key of window.lucide.icons. */
export const pascal = (n) => n.replace(/^lucide-/, "").split(/[-_ ]+/).map((s) => (s ? s[0].toUpperCase() + s.slice(1) : "")).join("");

/** Every icon of the installed lucide: { PascalName: node }. */
export function allIcons() {
  const src = readFileSync(join(app, "node_modules", "lucide", "dist", "umd", "lucide.min.js"), "utf8");
  const sandbox = {};
  sandbox.globalThis = sandbox; sandbox.self = sandbox;
  runInNewContext(src, sandbox);
  return { icons: sandbox.lucide.icons, header: src.slice(0, src.indexOf("*/") + 2) };
}

/** The strings of the page's own scripts that could be icon names. */
export function namesInCode() {
  const names = new Set(BUILT);
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".js")) for (const m of readFileSync(p, "utf8").matchAll(/["'`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)["'`]/g)) names.add(m[1]);
    }
  };
  walk(join(app, "web", "src", "js"));
  return names;
}

/** The bundle: the license header, then window.lucide = { icons } with the icons the code names, sorted. */
export function buildIcons() {
  const { icons, header } = allIcons();
  const used = [...new Set([...namesInCode()].map(pascal))].filter((k) => icons[k]).sort();
  // ui/dom.js draws its own <svg> around an icon's shapes (node[2]): the wrapper's attributes stay out
  const map = Object.fromEntries(used.map((k) => [k, ["svg", {}, icons[k][2]]]));
  return { used, js: `${header}\n// The icons the page uses (npm run lucide): ${used.length} of ${Object.keys(icons).length}.\nwindow.lucide = { icons: ${JSON.stringify(map)} };\n` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { used, js } = buildIcons();
  writeFileSync(OUT, js);
  console.log(`${used.length} icons → web/src/vendor/lucide.js (${Math.round(js.length / 1024)} KB)`);
}
