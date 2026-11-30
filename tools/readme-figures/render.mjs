// Capture README figures for github.com/tue09/SWIFT from this project page.
//   npm i puppeteer-core@22
//   node render.mjs <out-dir>          (default: ./out)
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] || resolve(here, "out"));
mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--hide-scrollbars", "--allow-file-access-from-files"] });

async function open(file, width, dsf) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 1000, deviceScaleFactor: dsf });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(pathToFileURL(file).href, { waitUntil: "networkidle0", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 800));
  return page;
}
async function shoot(page, selector, name, pad = 14) {
  const el = await page.$(selector);
  if (!el) throw new Error("missing " + selector);
  const b = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; }, selector);
  await page.screenshot({ path: resolve(out, name), captureBeyondViewport: true, clip: { x: Math.max(0, b.x - pad), y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad } });
  console.log("wrote", name);
}

// 1) banner (transparent rounded corners)
{
  const page = await open(resolve(here, "banner.html"), 1700, 1.5);
  const el = await page.$("#banner");
  await el.screenshot({ path: resolve(out, "banner.png"), omitBackground: true });
  console.log("wrote banner.png");
}

// 2) figures and charts straight from the project page
{
  const page = await open(resolve(here, "../../index.html"), 1240, 2);
  await page.evaluate(() => {
    document.querySelectorAll(".reveal").forEach((e) => e.classList.add("in"));
    document.querySelector('.seg button[data-mode="swift"]').click();
    document.querySelector(".nav").style.display = "none";
    window.dispatchEvent(new Event("resize"));
  });
  await new Promise((r) => setTimeout(r, 900));
  await shoot(page, "#fig-overview", "overview.png");
  await shoot(page, "#explorer", "tokenizer_mapping.png");
  await shoot(page, "#strip-card", "token_strip.png");
  await shoot(page, ".chart-card:has(#ch-avg)", "results_avg.png");
  await shoot(page, ".chart-card:has(#ch-mt)", "results_mtbench.png");
  await shoot(page, ".chart-card:has(#ch-abl)", "results_ablation.png");
  await shoot(page, ".chart-card:has(#ch-cost)", "results_cost.png");
}
await browser.close();
