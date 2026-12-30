# Spec — what the reel does, and how this repo reproduces it

Source: Instagram reel `DhdEl22slA_` by `@written.ascii`, 1080x1920, 30 fps, 23.13 s, title "When math meets art".
Downloaded for frame-by-frame study only (kept in a temp folder, not in this repo).

## Reference beats (measured from the downloaded frames)

| Time | What the frame shows |
| --- | --- |
| 0.0 - 1.3 s | Dark IDE (VS Code-like) with syntax-highlighted JS, scrolling fast with motion blur/ghost trails, warm sepia cast, heavy grain |
| 1.3 - 2.0 s | Screen goes dark, then cream digits appear on black, swirling around a centre |
| ~2.0 - 2.7 s | Digits settle into a recognisable face (luminance-sampled text) |
| ~2.7 - 3.3 s | Digits dissolve cell by cell into a sepia photo of a girl holding a dandelion |
| 3.3 - 23.1 s | Photo zooms in, accelerating, until the eyes and lips fill the screen; grain and vignette throughout |
| 0.0 - 23.1 s | Warm sepia palette (#f0e6d2 highlights → #0a0807 shadows), constant film grain, soft bloom on the screen |
| Reel cover | Composite of digits and photo mid-dissolve + white italic serif title "When math meets art" centred near the top |

Reference zoom measurements (eye distance in the 1080-wide frame):

| Reel time | Eye spacing |
| --- | --- |
| 4.3 s | ~249 px |
| 12 s | ~358 px |
| 23 s | ~1006 px |

A power curve fits: `zoom = 4.05 ^ (p ^ 1.55)` where `p` is progress through the zoom phase. The zoom centre drifts with the eye midpoint.

## Page (`index.html` + `digit-portrait.js`)

- Canvas, near-black `#040305` background.
- Photo is loaded, converted to cream/sepia luminance (contrast 1.22, warm channel weights: r = 1.15v + 0.022, g = 1.0v + 0.016, b = 0.90v + 0.01) and radially masked (spotlight on the face, background falls to black).
- Grid cells (`cell = max(6, round(W / 200))` px) inside the photo rectangle whose masked luminance exceeds a threshold become digits 0-9 set in bold Georgia, cream `#f3ead8`.
- Swirl-in: each cell orbits its target point with deterministic hash seeds, radius decays to zero, then holds as a readable digit portrait.
- Dissolve: per-cell threshold combines a left-to-right sweep (0.3 weight), a random hash (0.58) and a second hash (0.12), so the photo reveals in a noisy diagonal wave.
- Zoom on the eye midpoint with slight drift toward the frame centre, duration 21.68 s total.
- Vignette + 4-tile film grain overlay.
- Timeline: `digitIn 0.15`, `swirl0 0.30`, `lock 1.30`, `holdEnd 1.80`, `dissolveEnd 2.55`, `dur 21.68`, `zmax 4.05`, `zpow 1.55`.
- Deterministic: every pixel is a function of `t` only (`render(t)`).

## Reel scene (`reel/scene.js`)

Everything is canvas 2D, pure function of reel time `t` (`window.seek(t)`):

| Beat | Reel time | Detail |
| --- | --- | --- |
| Editor | 0.00 - 1.30 s | 1600x1000 fake VS Code texture: activity rail, breadcrumb, tab `digit-portrait.js`, tokenized source of `digit-portrait.js` + `index.html` + `style.css`, minimap, status bar; scroll 6 → 268 lines with easing; five ghost frames + speed dimming form the motion blur; fades to black 1.18-1.30 s |
| Load | 1.30 - 1.45 s | near-black screen |
| Browser | 1.45 - 23.13 s | fake Chrome texture (1600x150: tabs, traffic lights, URL `http://localhost:8080/digit-face`, toolbar icons) above the live `DigitPortrait` page canvas (1600x850) rendered at page time `t - 1.45` |
| Camera | all | laptop screen quad rotated 29.94° clockwise, scale 1.358, content top-left (-60,-150); keyboard deck quad on the hinge line, scale 0.72; handheld drift ~±3 px and ±0.2° |
| Grade | all | background #040304 + warm radial room light, bloom pass (`screen`, 0.42), warm soft-light wash, two grain layers, vignette; CSS filter `contrast(1.07) saturate(1.06)` on the canvas |
| Audio | all | original reel audio muxed after render (23.13 s) |
| Cover | still | same scene at reel t=3.56 (page mid-dissolve) with a 1.38x crop around the eye point and the title "When math meets art" in italic Palatino Linotype 106 px, y=346 |

## Geometry calibration

Laptop screen plane: a straight diagonal from top-right (1101, -21) to bottom-left (16, 1123) → slope 0.576, angle 29.94°. Content top-left placed at (-60,-150). Keyboard keys were laid out on a 2400x1000 deck texture so key `8` lands near (245,1540) and `M` near (78,1792), matching the reference framing.

## Determinism

No Date, no performance.now, no Math.random inside render paths. Hash functions are fixed-seed; grain tiles use a fixed mulberry32 seed. `window.seek(t)` can be called in any order (used for stills at arbitrary times).

## Differences from the original

- Different portrait (YouTube channel avatar of @Loquacious_11) and therefore different face geometry; only `EYE` and the initial photo scale `q` in `digit-portrait.js` encode the face layout.
- The original was filmed with a real phone on a real laptop; this rebuild simulates that rig procedurally, so keyboard legends and editor text are generated rather than filmed.
- Original reel audio is the author's; it is muxed for the user's local copy and excluded from git.
