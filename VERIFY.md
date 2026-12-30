# Verification

Checked on 2026-12-30, Windows, Node v24.18.0, Edge, FFmpeg 9.0.

## Output files

| File | What | Facts |
|---|---|---|
| `out/reel.mp4` | final reel | 1080x1920, 30 fps, 23.126 s, H.264 + AAC stereo 192k, 212,649,713 bytes |
| `out/reel_silent.mp4` | rendered video before audio mux | 4 segments concatenated with `-c copy` |
| `out/cover.jpg` | cover still (t = 3.56 s, framed) | 1080x1920, from `reel/cover.html` |
| `out/sheet.jpg` | contact sheet, 8 frames | frames 12, 60, 102, 150, 270, 390, 570, 684 |
| `out/audio.m4a` | audio copied from reference reel | 23.1256 s |

## Commands used

Render is split into 4 frame ranges (PNG capture via CDP was ~0.4 fps and
stalled; JPEG capture with 4 parallel chunks finished in ~3 min):

```powershell
node render.mjs . --page reel/index.html --out seg_i.mp4 --size 1080x1920 --fps 30 `
  --start <0|5.8|11.6|17.366667> --frames <174|174|173|173> --capture jpeg --preset medium
ffmpeg -f concat -safe 0 -i list.txt -c copy out/reel_silent.mp4
ffmpeg -i out/reel_silent.mp4 -i out/audio.m4a -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out/reel.mp4
ffmpeg -i out/reel.mp4 -vf "select='eq(n,12)+eq(n,60)+eq(n,102)+eq(n,150)+eq(n,270)+eq(n,390)+eq(n,570)+eq(n,684)',scale=270:480,tile=4x2" -frames:v 1 out/sheet.jpg
node render.mjs . --page reel/cover.html --size 1080x1920 --frames 1 --capture jpeg --out out/_cover_tmp.mp4 --dump-frame out/cover.jpg
```

## Visual checks (contact sheet)

| Frame | t (s) | Expected | Observed |
|---|---|---|---|
| 12 | 0.40 | code editor, `digit-portrait.js` | scrolling JS, tab + breadcrumb visible |
| 60 | 2.00 | 9-12k dim digit particles swirling | particle cloud, sparse, warm white |
| 102 | 3.40 | portrait forming, locked cells brighter | face outline in numeric cells |
| 150 | 5.00 | 36x72 sepia portrait on dark page, glow | face readable, background black |
| 270 | 9.00 | page hold | portrait + warm glow |
| 390 | 13.00 | page with gentle zoom | slightly tighter |
| 570 | 19.00 | zoom into face (page space) | face fills frame, no editor |
| 684 | 22.80 | full-bleed face close-up | tight on eyes/lips, screen pixels soften |

`out/cover.jpg` shows the "When math meets art" white serif title, the tilted
laptop with the digit-mosaic portrait on screen and keyboard in frame.

## Known differences from reference

- Screen text is real `digit-portrait.js` in a VS Code-like editor, not the
  reference's own code.
- The face is the channel DP of `@Loquacious_11` (sepia), not the reel's
  original subject.
- Page zoom is a camera zoom inside the 3D laptop scene (same idea as the
  original page's Ken Burns zoom), not a real screen recording.
- JPEG capture + H.264 crf 18 makes fine grain slightly softer than a PNG
  capture would.

## Local server

`node tools/serve.mjs 8080` serves the project root:
`http://localhost:8080/out/reel.mp4`, `/out/cover.jpg`, `/reference/ref_reel.mp4`.
