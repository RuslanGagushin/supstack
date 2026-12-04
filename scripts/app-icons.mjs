// The icons that are cut from icon-master.png (1024 px, full-bleed plate, the stack at ~46% so it stays inside
// Android's adaptive safe zone, a 66dp circle of the 108dp canvas), in headless Chrome:
//   - Android: the adaptive foreground (the launcher applies its own mask), the legacy square and round icons
//   - the page: the icon in the sidebar and on the welcome screen (web/src/js/ui/app-icon.js)
// The desktop icons (icns, ico, Windows tiles) stay with `tauri icon icon.png`: icon.png is the plate with the
// margin macOS expects. npm run icons runs both, this one last, since `tauri icon` writes Android icons too.
// Set CHROME_PATH to use another Chromium.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const art = pathToFileURL(join(root, "icon-master.png")).href;
const res = join(root, "src-tauri", "icons", "android");
const APP_ICON_JS = join(root, "web", "src", "js", "ui", "app-icon.js");

// shape: "tile" rounded square, "round" circle, "adaptive" the full square for Android's own mask.
// zoom enlarges the artwork past the canvas, so the stack fills more of the smaller legacy icons.
const jobs = [];
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${d}`);
  jobs.push({ out: join(dir, "ic_launcher.png"), size: 48 * k, shape: "tile", zoom: 1.5 });
  jobs.push({ out: join(dir, "ic_launcher_round.png"), size: 48 * k, shape: "round", zoom: 1.38 });
  jobs.push({ out: join(dir, "ic_launcher_foreground.png"), size: 108 * k, shape: "adaptive", zoom: 1 });
}
// The page's icon: 144 px, drawn at 20 px in the sidebar and 72 px on the welcome screen
jobs.push({ out: APP_ICON_JS, size: 144, shape: "tile", zoom: 1.5 });

const tmp = mkdtempSync(join(tmpdir(), "supstack-icon-"));
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
try {
  for (const { out, size, shape, zoom } of jobs) {
    const radius = shape === "round" ? "50%" : shape === "tile" ? "22%" : "0";
    // A file page, so the artwork loads by its file:// URL (too large for a data: URL)
    const page = join(tmp, "icon.html");
    writeFileSync(page, `<!doctype html><html><body style="margin:0;background:transparent">
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:${radius};overflow:hidden">
        <img src="${art}" style="position:absolute;left:50%;top:50%;width:${zoom * size}px;transform:translate(-50%,-50%)"></div></body></html>`);
    const tab = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await tab.goto(pathToFileURL(page).href);
    await tab.locator("img").evaluate((img) => img.decode());
    const png = await tab.screenshot({ omitBackground: true });
    await tab.close();
    mkdirSync(dirname(out), { recursive: true });
    if (out === APP_ICON_JS) {
      const src = readFileSync(out, "utf8");
      writeFileSync(out, src.replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/, `data:image/png;base64,${png.toString("base64")}`));
    } else writeFileSync(out, png);
    console.log(relative(root, out), size);
  }
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
