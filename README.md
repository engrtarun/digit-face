# digit-face

A tiny vanilla-JS portrait page that turns your photo into cream digits on a near-black sepia background, then dissolves into the photo itself while the camera pushes in.

In 2026 a 23-second reel showed the same effect on a phone-filmed laptop screen:

1. A code editor scrolls through source code in fast motion.
2. The browser opens a local page: thousands of cream digits swirl around and snap into the shape of a portrait.
3. The digits dissolve into the sepia photo.
4. A slow, accelerating zoom pushes in until the face fills the screen.

This repo reproduces the page for a different portrait, and also includes the deterministic 1080x1920 scene renderer that rebuilds the full reel (editor, laptop, browser chrome, keyboard, grain, audio) frame by frame.

Inspired by the reel idea by [@written.ascii](https://www.instagram.com/reel/DhdEl22slA_/) ("When math meets art"). All code, page and scene renderer here were written from scratch by reverse-engineering the look frame by frame.

## Links

- **Showcase:** https://engrtarun.github.io/digit-face/
- **Live page:** https://engrtarun.github.io/digit-face/live/
- **Render v1 (video):** https://engrtarun.github.io/digit-face/media/reel_v1.mp4
- **Original reel (reference, hosted):** https://engrtarun.github.io/digit-face/media/ref_reel.mp4
- **Original reel on Instagram:** https://www.instagram.com/reel/DhdEl22slA_/
- **Portrait photo (YT channel DP, hosted):** https://engrtarun.github.io/digit-face/media/dp.jpg
- **Photo source channel:** https://www.youtube.com/@Loquacious_11
- **Release v0.0.1:** https://github.com/engrtarun/digit-face/releases/tag/v0.0.1

## What happens in the reel (timeline)

| Reel time | Beat |
| --- | --- |
| 0.00 - 1.30 s | VS Code-like editor scrolling `digit-portrait.js` with motion-blur ghosts |
| 1.30 - 1.45 s | screen near black (page loading) |
| 1.45 - 3.00 s | `DigitPortrait` page: digits swirl on black (reel 2.3s mark at 30 fps) |
| 3.00 - 4.00 s | digits lock into the face silhouette |
| 4.00 - 4.25 s | noise-threshold dissolve from digits into the sepia photo |
| 4.25 - 23.13 s | accelerating zoom into the face (4.05x power curve on the eye midpoint) |
| audio | original reel audio (`out/audio.m4a`, not committed) |
| cover | separate composite: digits-to-photo dissolve + title "When math meets art" |

The page itself (`index.html`) is standalone:

| Page time | Beat |
| --- | --- |
| 0.00 - 0.30 s | dark screen, nothing yet |
| 0.15 - 1.30 s | digits fly in from an orbital cloud |
| 1.30 - 1.80 s | digits hold in a locked face |
| 1.80 - 2.55 s | dissolve to sepia photo |
| 2.55 - 22.23 s | accelerating zoom into the eyes |
| total | 21.68 s |

## Files

```
digit-face/
  index.html            standalone portrait page (canvas, replay button)
  style.css             page chrome
  digit-portrait.js     the whole effect (window.DigitPortrait.create(canvas, opts))
  assets/dp.jpg         default portrait (1000px square)
  reel/
    index.html          render-reel wrapper page (1080x1920)
    cover.html          cover-frame wrapper page
    scene.js            deterministic laptop-filming scene, window.seek(t)
  out/
    reel.mp4            rendered reel (1080x1920, 30 fps, 23.13 s, with audio)
    cover.jpg           1080x1920 cover
    sheet.jpg           contact sheet of the rendered reel
    audio.m4a           reel audio (extracted from source video)
  tools/
    serve.mjs           optional static server (or use any static server)
  SPEC.md               extracted look spec and reproduction notes
  VERIFY.md             render verification evidence
```

## Use the page

Just open `index.html` in a modern browser, or serve the folder:

```bash
npx serve .
# or
node tools/serve.mjs 8080
```

Open `http://localhost:8080`. Autoplay starts on its own (muted browsers are fine; the page has no audio). Headless browsers (`navigator.webdriver === true`) do not autoplay; call `window.seek(t)` manually. URL query `?t=1.55` renders a single still at that page time.

### Use your own photo

Replace `assets/dp.jpg` with a square-ish, well-lit portrait (face roughly centered, eyes around 40-45% from the top). The class pixels are tiny, so a 800-1200 px image is plenty.

Two layout values in `digit-portrait.js` will need a small tweak for a new face:

```js
// Where the eyes (midpoint between them) sit in the source image, 0..1
const EYE = { x: 0.466, y: 0.405 };
// Where that eye midpoint ends up on the canvas (fractions of W/H)
// and the initial photo size as a fraction of canvas height
q = (H * 0.828) / SH; // initial photo height = 82.8% of canvas height
```

`SPEC.md` explains how the zoom was calibrated against the reference reel.

## Re-render the reel

Requires Node 22+, FFmpeg and a Chromium-based browser. `reel/scene.js` is pure `window.seek(t)` canvas code, so any deterministic frame renderer works. The original render used `opencode-motion-graphics`'s `render.mjs`:

```bash
# silent reel (694 frames at 30 fps)
node render.mjs . --page reel/index.html --out out/reel_silent.mp4 \
  --size 1080x1920 --fps 30 --dur 23.1334 --start 0

# mux audio
ffmpeg -i out/reel_silent.mp4 -i out/audio.m4a -c:v copy -c:a aac -shortest out/reel.mp4

# cover frame
node render.mjs . --page reel/cover.html --out out/cover.mp4 \
  --size 1080x1920 --fps 30 --dur 1 --start 0 --frames 1 --capture jpeg
```

`reel/scene.js` reads `index.html`, `style.css` and `digit-portrait.js` at boot to build the fake editor buffer. If you rename those files, update `buildEditor()`.

> Note: the source reel's audio belongs to its author. `out/audio.m4a` is kept out of git; use your own track or the original audio at your own discretion.

## Recreate the original-style video on your own phone (no render needed)

1. Start the page: `node tools/serve.mjs 8080`, open `http://<your-laptop-ip>:8080` in the laptop browser, fullscreen (F11).
2. Dim the room; light the keyboard from the screen only.
3. Phone: 4K 30 fps, main camera, locked exposure and focus (long-press), optical/1x zoom.
4. Hold the phone at roughly 30 degrees to the laptop screen so the screen diagonal runs from top-right to bottom-left and the keyboard sits in the lower-left of the frame.
5. Record page time 0.0 to 22.2 s; zoom in slowly at first, then faster, keeping the eyes around the center of frame.
6. Optional: same phone recording of the editor scrolling (or any dark-screen code scroll) for the first 1.3 s.
7. Edit: sepia/warm grade, grain overlay, cover title "When math meets art" in white italic serif at the top, add your audio.

## License

MIT. Portrait photo in `assets/dp.jpg` is a public YouTube channel avatar used as a demo; swap it for your own image before redistributing.
