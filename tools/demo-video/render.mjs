// Render demo.html to an MP4 (and optional preview stills) with headless Chrome + ffmpeg.
//
//   npm i puppeteer-core@22          (uses your installed Google Chrome)
//   node render.mjs                    -> ../../static/videos/swift_demo.mp4
//   node render.mjs --stills 3,25,50   -> stills/frame_<t>.png only
//
// Options: --fps 30  --out path.mp4  --chrome "/path/to/chrome"  --from 0 --to 95
import puppeteer from "puppeteer-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// usage from tools/: node demo-video/render.mjs [--stills 3,25] [--fps 30] [--out file.mp4]
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith("--") ? [...acc, [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true]] : acc), []));
const fps = +(args.fps || 30);
const out = resolve(args.out || resolve(here, "../../static/videos/swift_demo.mp4"));
const chrome = args.chrome || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--hide-scrollbars", "--force-device-scale-factor=1"] });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(pathToFileURL(resolve(here, "demo.html")).href, { waitUntil: "networkidle0", timeout: 90000 });
await page.evaluate(() => window.ready);
const duration = await page.evaluate(() => window.DURATION);

if (args.stills) {
  mkdirSync(resolve(here, "stills"), { recursive: true });
  for (const t of String(args.stills).split(",").map(Number)) {
    await page.evaluate((t) => window.renderAt(t), t);
    await page.screenshot({ path: resolve(here, `stills/frame_${t}.png`) });
    console.log("still", t);
  }
  await browser.close();
  process.exit(0);
}

const from = +(args.from || 0), to = +(args.to || duration);
const frames = Math.round((to - from) * fps);
mkdirSync(dirname(out), { recursive: true });
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", "20", "-tune", "animation", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
const t0 = Date.now();
for (let f = 0; f < frames; f++) {
  const t = from + f / fps;
  await page.evaluate((t) => window.renderAt(t), t);
  const buf = await page.screenshot({ type: "png", optimizeForSpeed: true });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  if (f % (fps * 5) === 0) console.log(`frame ${f}/${frames}  t=${t.toFixed(1)}s  ${((Date.now() - t0) / 1000).toFixed(0)}s elapsed`);
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
console.log("wrote", out);
