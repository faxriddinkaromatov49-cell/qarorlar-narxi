import { chromium } from "playwright-core";
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const here = import.meta.dirname;
// Uses the browser in $CHROME, or the headless one that Playwright keeps in its cache.
function browserPath() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
  for (const d of fs.existsSync(cache) ? fs.readdirSync(cache) : []) if (d.startsWith("chromium_headless_shell"))
    for (const s of fs.readdirSync(path.join(cache, d))) for (const n of ["headless_shell", "chrome-headless-shell"]) {
      const f = path.join(cache, d, s, n); if (fs.existsSync(f)) return f;
    }
  throw new Error("No browser found: set CHROME to a Chrome or Chromium executable");
}
export async function open(glb) {
  const js = (await build({ entryPoints: [path.join(here, "page.js")], bundle: true, write: false, format: "iife" })).outputFiles[0].text;
  const browser = await chromium.launch({ executablePath: browserPath(), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => console.error(e)); page.on("console", (m) => { if (m.type() === "error") console.error(m.text()); });
  await page.setContent("<body style='margin:0;background:transparent'></body>");
  await page.addScriptTag({ content: js });
  await page.evaluate((b) => window.load(b), fs.readFileSync(glb).toString("base64"));
  const shot = async (view, file) => {
    await page.evaluate((v) => window.draw(v), view);
    await page.locator("canvas").screenshot({ path: file, omitBackground: !!view.clear });
  };
  return { shot, close: () => browser.close() };
}
