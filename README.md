# SWIFT project page

Source of the project page for **SWIFT: Token-Level Self-Play with Importance-Aware Guidance for Large Language Models** (NeurIPS 2025).

- Live page: https://tue09.github.io/SWIFT.github.io/
- Code: https://github.com/tue09/SWIFT
- Paper: https://openreview.net/forum?id=3VvdoCcVPU

## Layout

```text
index.html                     # the page (static HTML, no build step)
static/css/style.css           # "Deep ocean" theme: teal → cyan → blue
static/js/main.js              # animations, token strip, tokenizer explorer, charts, sound toggle
static/images/                 # favicon, paper figures, video poster, social preview
static/videos/swift_demo.mp4   # demo video (rendered from tools/demo-video)
tools/demo-video/              # deterministic HTML animation + renderer for the demo video
tools/readme-figures/          # banner + figure capture for the code repo README
```

## Local preview

```bash
python3 -m http.server 8000    # then open http://localhost:8000
```

## Re-rendering the video and README figures

Both renderers drive your local Google Chrome through `puppeteer-core`; the video also needs `ffmpeg`, and the soundtrack needs Python with `numpy` + `scipy`.

```bash
cd tools
npm install
python3 demo-video/make_audio.py demo-video/soundtrack.wav             # original synthesized score + sound cues
node demo-video/render.mjs --audio demo-video/soundtrack.wav           # -> static/videos/swift_demo.mp4
node demo-video/render.mjs --stills 5,47,56                            # preview single frames
node readme-figures/render.mjs ../../SWIFT/assets                      # -> README images for the code repo
```

The soundtrack is generated procedurally (no samples or third-party music). Its cues are timed to the scenes in `demo.html`, and each importance-weight reveal is a chime pitched by its ω, so higher-weight tokens sound higher. If you retime the animation, update the cue times in `make_audio.py` too.

Open `tools/demo-video/demo.html?play=1` in a browser to preview the animation in real time, or `?t=47` to jump to a timestamp.

## Deploying

GitHub Pages: *Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`*. The `.nojekyll` file makes Pages serve the files as they are.
