/* DigitPortrait — digits assemble into a sepia portrait, then the camera pushes in.
 * Deterministic: every pixel is a pure function of page time t (seconds).
 * Shared by the standalone page (index.html) and the reel scene (reel/index.html).
 */
(function () {
  'use strict';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const clamp01 = (x) => clamp(x, 0, 1);
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };

  // Frozen page timeline (seconds since the page started loading).
  const TM = {
    digitIn: 0.15,
    swirl0: 0.30,
    lock: 1.30,
    holdEnd: 1.80,
    dissolveEnd: 2.55,
    dur: 21.68,
    zmax: 2.45,
    zpow: 1.55,
  };

  async function loadImage(url) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    if (img.decode) {
      await img.decode();
    } else {
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
      });
    }
    return img;
  }

  function makeVignette(W, H) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const cx = W * 0.5;
    const cy = H * 0.46;
    const r = Math.hypot(W, H) * 0.5;
    const grad = g.createRadialGradient(cx, cy, r * 0.28, cx, cy, r * 0.98);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.45, 'rgba(0,0,0,0.20)');
    grad.addColorStop(0.78, 'rgba(0,0,0,0.62)');
    grad.addColorStop(1, 'rgba(0,0,0,0.94)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return c;
  }

  function makeGrainTiles() {
    const tiles = [];
    const rng = mulberry32(90210);
    for (let k = 0; k < 4; k++) {
      const g = document.createElement('canvas');
      g.width = 256;
      g.height = 256;
      const gc = g.getContext('2d');
      const gid = gc.createImageData(256, 256);
      const d = gid.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = 128 + (rng() * 2 - 1) * 78 + (rng() * 2 - 1) * 44;
        const v = clamp(Math.round(n), 0, 255);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      gc.putImageData(gid, 0, 0);
      tiles.push(g);
    }
    return tiles;
  }

  function drawGrain(ctx, W, H, frame, amount, tiles) {
    const tile = tiles[((frame % tiles.length) + tiles.length) % tiles.length];
    const ox = Math.floor(hash(frame * 1.37 + 3.1) * 256);
    const oy = Math.floor(hash(frame * 2.11 + 7.7) * 256);
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = amount;
    ctx.translate(-ox, -oy);
    ctx.fillStyle = ctx.createPattern(tile, 'repeat');
    ctx.fillRect(ox, oy, W + 256, H + 256);
    ctx.restore();
  }

  async function create(canvas, opts = {}) {
    const imgUrl = opts.imgUrl || 'assets/dp.jpg';
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');
    const img = await loadImage(imgUrl);
    const SW = img.naturalWidth;
    const SH = img.naturalHeight;

    // ── 1. Sepia portrait with spotlight-to-black mask baked into pixels ──
    const proc = document.createElement('canvas');
    proc.width = SW;
    proc.height = SH;
    const pctx = proc.getContext('2d', { willReadFrequently: true });
    pctx.drawImage(img, 0, 0);
    const id = pctx.getImageData(0, 0, SW, SH);
    const px = id.data;
    const lumArr = new Float32Array(SW * SH);
    const mx = SW * 0.48;
    const my = SH * 0.44;
    const rx = SW * 0.58;
    const ry = SH * 0.6;
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const i = (y * SW + x) * 4;
        let l = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
        l = clamp01((l - 0.5) * 1.4 + 0.47);
        l = Math.pow(l, 1.02);
        const dx = (x - mx) / rx;
        const dy = (y - my) / ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        const mask = 0.008 + 0.992 * Math.pow(1 - smoothstep(0.26, 0.84, d), 1.45);
        const v = l * mask;
        // Warm-neutral film gray, not orange sepia: less "filter", more matte print.
        const r = clamp01(v * 1.1 + 0.014);
        const g = clamp01(v * 1.0 + 0.011);
        const b = clamp01(v * 0.93 + 0.008);
        px[i] = r * 255;
        px[i + 1] = g * 255;
        px[i + 2] = b * 255;
        px[i + 3] = 255;
        lumArr[y * SW + x] = 0.299 * r + 0.587 * g + 0.114 * b;
      }
    }
    pctx.putImageData(id, 0, 0);

    // ── 2. Layout at zoom 1 (portrait centred, fills ~83% of viewport height) ──
    const q = (H * 0.828) / SH;
    const dispW = SW * q;
    const dispH = SH * q;
    const drawX0 = (W - dispW) / 2;
    const drawY0 = (H - dispH) / 2;
    // Eye midpoint of this portrait, in source pixels (x, y as fractions of 1010).
    const EYE = { x: 0.463 * SW, y: 0.396 * SH };
    const f = { x: drawX0 + EYE.x * q, y: drawY0 + EYE.y * q };

    // Final push-in ends with the eye about 10% of frame width (reference end framing),
    // whatever the window aspect: on a wide laptop the portrait starts smaller, so it needs a deeper zoom.
    const IRIS_FRAC = 0.034; // iris diameter as a fraction of the square source image
    const ZMAX = opts.zmax || clamp((0.105 * W) / (IRIS_FRAC * dispW), 1.8, 8);
    // Drift so that at full zoom the midpoint between both eyes lands exactly on screen centre.
    const shift = { x: (W * 0.5 - f.x) / ZMAX, y: (H * 0.5 - f.y) / ZMAX };

    const photoBase = document.createElement('canvas');
    photoBase.width = W;
    photoBase.height = H;
    const pb = photoBase.getContext('2d');
    pb.imageSmoothingEnabled = true;
    pb.imageSmoothingQuality = 'high';
    pb.drawImage(proc, drawX0, drawY0, dispW, dispH);

    // ── 3. Digit field sampled from processed luminance ──
    const CELL = opts.cell || Math.max(6, Math.round(W / 200));
    const cols = Math.ceil(W / CELL);
    const rows = Math.ceil(H / CELL);
    const cells = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const tx = gx * CELL + CELL / 2;
        const ty = gy * CELL + CELL / 2;
        const sx = (tx - drawX0) / q;
        const sy = (ty - drawY0) / q;
        let lum = 0;
        let inside = false;
        if (sx >= 0 && sx < SW && sy >= 0 && sy < SH) {
          lum = lumArr[Math.floor(sy) * SW + Math.floor(sx)];
          inside = true;
        }
        if (!inside) continue;
        const alpha = Math.min(
          1,
          smoothstep(0.022, 0.5, lum) * (0.55 + 0.55 * Math.min(1, lum * 1.3)) * 1.15
        );
        if (alpha < 0.02) continue;
        const s1 = hash(gx * 7.13 + gy * 13.7 + 1.3);
        const s2 = hash(gx * 3.71 + gy * 17.3 + 7.9);
        const s3 = hash(gx * 11.3 + gy * 5.17 + 3.3);
        cells.push({
          tx,
          ty,
          alpha,
          digit: Math.floor(s1 * 10) % 10,
          a0: s2 * Math.PI * 2,
          r0: 80 + 520 * s3,
          dir: s1 > 0.5 ? 1 : -1,
          w: 0.8 + 1.7 * s3,
          dxn: clamp01(Math.hypot(tx - f.x, ty - f.y) / 640),
          th: clamp01(0.3 * (1 - tx / W) + 0.58 * s2 + 0.12 * s1),
        });
      }
    }

    // ── 4. Glyph atlas: digits 0-9 in warm cream serif ──
    const G = 24;
    const GLYPH = CELL * 1.55;
    const atlas = document.createElement('canvas');
    atlas.width = G * 10;
    atlas.height = G;
    const actx = atlas.getContext('2d');
    actx.fillStyle = '#f3ead8';
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    actx.font = `700 ${Math.round(G * 0.8)}px Georgia, "Times New Roman", serif`;
    for (let d = 0; d < 10; d++) actx.fillText(String(d), d * G + G / 2, G / 2 + 1);

    // Locked digits rendered once.
    const lockLayer = document.createElement('canvas');
    lockLayer.width = W;
    lockLayer.height = H;
    const lctx = lockLayer.getContext('2d');
    for (const c of cells) {
      lctx.globalAlpha = c.alpha;
      lctx.drawImage(atlas, c.digit * G, 0, G, G, c.tx - GLYPH / 2, c.ty - GLYPH / 2, GLYPH, GLYPH);
    }

    const vig = makeVignette(W, H);
    const grainTiles = makeGrainTiles();
    const GRAIN = opts.grain === undefined ? 0.42 : opts.grain;

    function zoomAt(t) {
      const p = clamp01((t - TM.dissolveEnd) / (TM.dur - TM.dissolveEnd));
      return Math.pow(ZMAX, Math.pow(p, TM.zpow));
    }

    function render(t) {
      t = clamp(t, 0, TM.dur);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#040305';
      ctx.fillRect(0, 0, W, H);

      if (t < TM.lock) {
        const vis = smoothstep(TM.digitIn, TM.digitIn + 0.3, t);
        if (vis > 0.001) {
          for (const c of cells) {
            const u = clamp01((t - TM.swirl0 - 0.26 * c.dxn) / (TM.lock - TM.swirl0 - 0.26));
            const rr = c.r0 * Math.pow(1 - u, 1.55) * (0.55 + 0.45 * vis);
            const ang = c.a0 + c.dir * c.w * (t - TM.digitIn + 0.25) * (0.55 + 0.9 * (1 - u));
            const x = c.tx + Math.cos(ang) * rr;
            const y = c.ty + Math.sin(ang) * rr * 0.92;
            ctx.globalAlpha = Math.min(1, c.alpha * vis * 1.15);
            ctx.drawImage(atlas, c.digit * G, 0, G, G, x - GLYPH / 2, y - GLYPH / 2, GLYPH, GLYPH);
          }
          ctx.globalAlpha = 1;
        }
      } else if (t < TM.holdEnd) {
        ctx.drawImage(lockLayer, 0, 0);
      } else if (t < TM.dissolveEnd) {
        const p = clamp01((t - TM.holdEnd) / (TM.dissolveEnd - TM.holdEnd));
        for (const c of cells) {
          const x0 = c.tx - CELL / 2;
          const y0 = c.ty - CELL / 2;
          const a = clamp01((p * 1.06 - c.th) / 0.1 + 0.5);
          if (a < 0.985) {
            ctx.globalAlpha = c.alpha * (1 - a);
            ctx.drawImage(atlas, c.digit * G, 0, G, G, c.tx - GLYPH / 2, c.ty - GLYPH / 2, GLYPH, GLYPH);
          }
          if (a > 0.015) {
            ctx.globalAlpha = a;
            ctx.drawImage(photoBase, x0, y0, CELL, CELL, x0, y0, CELL, CELL);
          }
        }
        ctx.globalAlpha = 1;
      } else {
        const z = zoomAt(t);
        const k = (z - 1) / (ZMAX - 1);
        const ax = f.x + shift.x * k * z;
        const ay = f.y + shift.y * k * z;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.scale(z, z);
        ctx.translate(-f.x, -f.y);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(proc, drawX0, drawY0, dispW, dispH);
        ctx.restore();
      }

      // Page film feel: radial vignette + animated grain.
      ctx.drawImage(vig, 0, 0);
      drawGrain(ctx, W, H, Math.floor(t * 30), GRAIN, grainTiles);
    }

    render(0);
    return { render, DURATION: TM.dur, timeline: TM, cells: cells.length };
  }

  window.DigitPortrait = { create, TM };
})();
