/* reel/scene.js — deterministic 1080x1920 phone-films-laptop scene.
 * Every frame is a pure function of reel time t (seconds): window.seek(t).
 * 0.00-1.35  IDE scrolls index.html source fast (motion-blur ghosts)
 * 1.35-1.45  screen near black (page loading)
 * 1.45-23.13 browser shows DigitPortrait page (page time = reel time - 1.45)
 */
(function () {
  'use strict';

  const W = 1080;
  const H = 1920;
  const DUR = 23.1334;
  const FPS = 30;

  // Rig geometry: laptop screen plane is rotated ~29.94 deg (slope 0.576).
  const THETA = Math.atan(0.576);
  const SCALE = 1.358;
  const TEX_W = 1600;
  const CHROME = 150;
  const PAGE_H = 850;
  const TEX_H = CHROME + PAGE_H;
  const COS = Math.cos(THETA);
  const SIN = Math.sin(THETA);
  // Content top-left corner (texture 0,150) in 1080x1920 frame coordinates.
  const CONTENT_TL = { x: -60, y: -150 };
  // Texture (0,0) position.
  const SCREEN_TL = {
    x: CONTENT_TL.x + SIN * CHROME * SCALE,
    y: CONTENT_TL.y - COS * CHROME * SCALE,
  };
  // Keyboard deck plane (texture top-left sits on the hinge line).
  const DECK_SCALE = 0.72;
  const DECK_TL = { x: -453.5, y: 954.8 };

  const clamp01 = (x) => Math.min(1, Math.max(0, x));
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
  function rrect(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  // ── palette / grain / vignette ─────────────────────────────────────────
  function makeGrainTiles() {
    const tiles = [];
    const rng = mulberry32(424242);
    for (let k = 0; k < 5; k++) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      const id = g.createImageData(256, 256);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        let n = 128 + (rng() * 2 - 1) * 70 + (rng() * 2 - 1) * 45;
        // Sparse salt noise for gritty film texture.
        if (rng() > 0.985) n += 70;
        const v = Math.max(0, Math.min(255, Math.round(n)));
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      tiles.push(c);
    }
    return tiles;
  }

  function drawGrain(g, w, h, frame, amount, tiles, mode) {
    const tile = tiles[((frame % tiles.length) + tiles.length) % tiles.length];
    const ox = Math.floor(hash(frame * 1.37 + 3.1) * 256);
    const oy = Math.floor(hash(frame * 2.11 + 7.7) * 256);
    g.save();
    g.globalCompositeOperation = mode || 'overlay';
    g.globalAlpha = amount;
    g.translate(-ox, -oy);
    g.fillStyle = g.createPattern(tile, 'repeat');
    g.fillRect(ox, oy, w + 256, h + 256);
    g.restore();
  }

  function makeVignette() {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(W * 0.54, H * 0.42, H * 0.28, W * 0.54, H * 0.42, H * 0.78);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    grad.addColorStop(0.82, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0.86)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return c;
  }

  // ── keyboard deck texture ──────────────────────────────────────────────
  function drawMediaIcon(g, kind, cx, cy) {
    g.save();
    g.fillStyle = 'rgba(214,214,220,0.9)';
    g.strokeStyle = 'rgba(214,214,220,0.9)';
    g.lineWidth = 4;
    const tri = (x, dir) => {
      g.beginPath();
      g.moveTo(x, cy - 12);
      g.lineTo(x + dir * 16, cy);
      g.lineTo(x, cy + 12);
      g.closePath();
      g.fill();
    };
    if (kind === 'rew') {
      tri(cx - 6, -1);
      tri(cx + 12, -1);
    } else if (kind === 'ff') {
      tri(cx - 12, 1);
      tri(cx + 6, 1);
    } else if (kind === 'playpause') {
      g.beginPath();
      g.moveTo(cx - 18, cy - 12);
      g.lineTo(cx - 4, cy);
      g.lineTo(cx - 18, cy + 12);
      g.closePath();
      g.fill();
      g.fillRect(cx, cy - 12, 6, 24);
      g.fillRect(cx + 10, cy - 12, 6, 24);
    } else if (kind === 'play') {
      tri(cx - 8, 1);
    } else if (kind === 'mute') {
      g.beginPath();
      g.moveTo(cx - 20, cy - 6);
      g.lineTo(cx - 10, cy - 6);
      g.lineTo(cx + 2, cy - 16);
      g.lineTo(cx + 2, cy + 16);
      g.lineTo(cx - 10, cy + 6);
      g.lineTo(cx - 20, cy + 6);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(cx + 8, cy - 8);
      g.lineTo(cx + 22, cy + 8);
      g.moveTo(cx + 22, cy - 8);
      g.lineTo(cx + 8, cy + 8);
      g.stroke();
    } else if (kind === 'vol') {
      g.beginPath();
      g.moveTo(cx - 22, cy - 6);
      g.lineTo(cx - 12, cy - 6);
      g.lineTo(cx, cy - 16);
      g.lineTo(cx, cy + 16);
      g.lineTo(cx - 12, cy + 6);
      g.lineTo(cx - 22, cy + 6);
      g.closePath();
      g.fill();
      g.beginPath();
      g.arc(cx + 2, cy, 12, -0.8, 0.8);
      g.stroke();
      g.beginPath();
      g.arc(cx + 2, cy, 20, -0.8, 0.8);
      g.stroke();
    } else if (kind === 'mic') {
      g.beginPath();
      rrect(g, cx - 7, cy - 18, 14, 24, 7);
      g.fill();
      g.beginPath();
      g.arc(cx, cy - 2, 14, 0.15, Math.PI - 0.15);
      g.stroke();
      g.beginPath();
      g.moveTo(cx, cy + 12);
      g.lineTo(cx, cy + 20);
      g.stroke();
    } else if (kind === 'moon') {
      g.beginPath();
      g.arc(cx, cy, 15, 0.4, Math.PI * 1.7);
      g.arc(cx + 8, cy - 4, 12, Math.PI * 1.4, 0.7, true);
      g.closePath();
      g.fill();
    } else if (kind === 'prev') {
      g.fillRect(cx - 16, cy - 12, 4, 24);
      tri(cx - 8, -1);
    }
    g.restore();
  }

  function buildDeck() {
    const TW = 2400;
    const TH = 1000;
    const c = document.createElement('canvas');
    c.width = TW;
    c.height = TH;
    const g = c.getContext('2d');

    // Dark aluminium body, slightly lighter near hinge.
    const bg = g.createLinearGradient(0, 0, 0, TH);
    bg.addColorStop(0, '#0b0b0d');
    bg.addColorStop(0.35, '#08080a');
    bg.addColorStop(1, '#050506');
    g.fillStyle = bg;
    g.fillRect(0, 0, TW, TH);
    // Hinge shadow line at the very top.
    const hinge = g.createLinearGradient(0, 0, 0, 46);
    hinge.addColorStop(0, 'rgba(0,0,0,0.95)');
    hinge.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hinge;
    g.fillRect(0, 0, TW, 46);

    const KW = 118;
    const KH = 120;
    const GAP = 18;
    const PITCH = KW + GAP;

    function key(x, y, w, h, label, sub, opts = {}) {
      g.save();
      const grad = g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, '#101012');
      grad.addColorStop(0.55, '#0a0a0c');
      grad.addColorStop(1, '#060607');
      rrect(g, x, y, w, h, 16);
      g.fillStyle = grad;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = 'rgba(150,150,160,0.34)';
      g.stroke();
      // faint inner top bevel
      g.strokeStyle = 'rgba(255,255,255,0.045)';
      g.lineWidth = 1.5;
      rrect(g, x + 4, y + 4, w - 8, h - 8, 13);
      g.stroke();

      g.fillStyle = 'rgba(224,224,230,0.92)';
      g.textBaseline = 'middle';
      if (opts.icon) {
        drawMediaIcon(g, opts.icon, x + w / 2, y + h * 0.36);
        g.font = '600 21px "Segoe UI", Arial, sans-serif';
        g.textAlign = 'right';
        g.fillStyle = 'rgba(210,210,216,0.85)';
        g.fillText(label, x + w - 14, y + h - 22);
      } else if (opts.small) {
        g.font = '600 24px "Segoe UI", Arial, sans-serif';
        g.textAlign = 'left';
        g.fillStyle = 'rgba(200,200,208,0.85)';
        g.fillText(label, x + 18, y + h / 2 + 2);
      } else {
        if (sub) {
          g.font = '500 20px "Segoe UI", Arial, sans-serif';
          g.textAlign = 'left';
          g.fillStyle = 'rgba(190,190,198,0.78)';
          g.fillText(sub, x + 18, y + 26);
        }
        g.font = '600 30px "Segoe UI", Arial, sans-serif';
        g.textAlign = label.length > 2 ? 'center' : 'left';
        g.fillStyle = 'rgba(226,226,232,0.94)';
        if (label.length > 2) g.fillText(label, x + w / 2, y + h * (sub ? 0.64 : 0.5) + 2);
        else g.fillText(label, x + 20, y + h * (sub ? 0.66 : 0.5) + 2);
      }
      g.restore();
    }

    // F-row: esc, F1..F12, blank
    let x = 100;
    const yF = 62;
    key(x, yF, 108, 76, 'esc', null, { small: true });
    x += 108 + GAP;
    const fKeys = [
      ['F1', 'moon'], ['F2', 'moon'], ['F3', 'rew'], ['F4', 'playpause'],
      ['F5', 'mic'], ['F6', 'moon'], ['F7', 'rew'], ['F8', 'playpause'],
      ['F9', 'ff'], ['F10', 'mute'], ['F11', 'vol'], ['F12', 'vol'],
    ];
    for (const [lab, ic] of fKeys) {
      key(x, yF, KW, 76, lab, null, { icon: ic });
      x += KW + GAP;
    }

    // Number row
    let y = 152;
    x = 100;
    const nums = [
      ['`', '~'], ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'],
      ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'], ['-', '_'], ['=', '+'],
    ];
    for (const [main, sub] of nums) {
      key(x, y, KW, KH, main, sub);
      x += PITCH;
    }
    key(x, y, 158, KH, 'delete', null, { small: true });

    // QWERTY row
    y = 288;
    x = 108;
    key(x, y, 136, KH, 'tab', null, { small: true });
    x += 136 + GAP;
    for (const ch of 'QWERTYUIOP') {
      key(x, y, KW, KH, ch);
      x += PITCH;
    }
    key(x, y, KW, KH, '[', '{');
    x += PITCH;
    key(x, y, KW, KH, ']', '}');
    x += PITCH;
    key(x, y, KW, KH, '\\', '|');

    // Home row
    y = 424;
    x = 152;
    key(x, y, 170, KH, 'caps', null, { small: true });
    x += 170 + GAP;
    for (const ch of 'ASDFGHJKL') {
      key(x, y, KW, KH, ch);
      x += PITCH;
    }
    key(x, y, KW, KH, ';', ':');
    x += PITCH;
    key(x, y, KW, KH, "'", '"');
    x += PITCH;
    key(x, y, 152, KH, 'return', null, { small: true });

    // ZXCV row
    y = 560;
    x = 196;
    key(x, y, 196, KH, 'shift', null, { small: true });
    x += 196 + GAP;
    for (const ch of 'ZXCVBNM') {
      key(x, y, KW, KH, ch);
      x += PITCH;
    }
    key(x, y, KW, KH, ',', '<');
    x += PITCH;
    key(x, y, KW, KH, '.', '>');
    x += PITCH;
    key(x, y, KW, KH, '/', '?');
    x += PITCH;
    key(x, y, 176, KH, 'shift', null, { small: true });

    // Bottom row (mostly cut off at the bottom of frame)
    y = 696;
    x = 240;
    key(x, y, 105, KH, 'fn', null, { small: true });
    x += 105 + 14;
    key(x, y, 105, KH, 'ctrl', null, { small: true });
    x += 105 + 14;
    key(x, y, 105, KH, 'opt', null, { small: true });
    x += 105 + 14;
    key(x, y, 120, KH, 'cmd', null, { small: true });
    x += 120 + 14;
    key(x, y, 520, KH, '', null);
    x += 520 + 14;
    key(x, y, 120, KH, 'cmd', null, { small: true });
    x += 120 + 14;
    key(x, y, 105, KH, 'opt', null, { small: true });
    // arrows cluster
    x += 105 + 14;
    g.save();
    g.fillStyle = 'rgba(214,214,220,0.85)';
    const ay = y + KH / 2;
    const tri = (tx, ty, dx, dy) => {
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(tx + dx, ty + dy);
      g.lineTo(tx + dx - dy * 0.2, ty + dy + dx * 0.2);
      g.closePath();
      g.fill();
    };
    tri(x + 20, ay - 14, 0, 12);
    tri(x + 20, ay + 14, 0, -12);
    tri(x + 12, ay, -12, 0);
    tri(x + 46, ay, 12, 0);
    g.restore();

    return c;
  }

  // ── editor texture ─────────────────────────────────────────────────────
  const ED = {
    bg: '#1e1e1e',
    rail: '#252526',
    bar: '#2d2d30',
    gutter: '#858585',
    line: 31,
    font: '22px Consolas, "Cascadia Mono", "Courier New", monospace',
    startY: 84,
    gutterX: 96,
  };

  function tokenizeLine(line) {
    const out = [];
    const re = /(\/\/.*$|\/\*.*?\*\/|<!--.*?-->)|('(?:\\.|[^'])*'|"(?:\\.|[^"])*"|`(?:\\.|[^`])*`)|(\b(?:const|let|var|function|return|if|else|for|while|await|async|new|true|false|null|undefined|this|class|typeof|of|in|try|catch)\b)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$-]*)|(\s+)|(.)/g;
    let m;
    let tagDepth = false;
    while ((m = re.exec(line))) {
      let color = '#d4d4d4';
      const text = m[0];
      if (m[1]) color = '#6a9955';
      else if (m[2]) color = '#ce9178';
      else if (m[3]) color = '#569cd6';
      else if (m[4]) color = '#b5cea8';
      else if (m[5]) {
        color = tagDepth ? '#569cd6' : '#9cdcfe';
        if (line[re.lastIndex] === '(') color = '#dcdcaa';
      } else if (m[6]) color = '#d4d4d4';
      else {
        color = '#d4d4d4';
        if (text === '<') tagDepth = true;
        if (text === '>') tagDepth = false;
        if ('{}()[];,.=+-*/<>!&|?:'.includes(text)) color = '#cccccc';
      }
      if (tagDepth && m[5] && !line.includes('<')) color = '#569cd6';
      out.push({ text, color });
    }
    return out;
  }

  async function buildEditor() {
    const [html, js, css] = await Promise.all([
      fetch('../index.html').then((r) => r.text()),
      fetch('../digit-portrait.js').then((r) => r.text()),
      fetch('../style.css').then((r) => r.text()),
    ]);
    const lines = [];
    lines.push('/* digit-face/digit-portrait.js */');
    for (const l of js.split(/\r?\n/)) lines.push(l);
    lines.push('/* digit-face/index.html */');
    for (const l of html.split(/\r?\n/)) lines.push(l);
    lines.push('/* digit-face/style.css */');
    for (const l of css.split(/\r?\n/)) lines.push('  ' + l);
    const tokenized = lines.map(tokenizeLine);
    return { lines, tokenized };
  }

  function drawEditorFrame(g, ed, scrollLines, alpha) {
    const Wt = 1600;
    const Ht = 1000;
    g.save();
    g.globalAlpha = alpha === undefined ? 1 : alpha;

    // Base
    g.fillStyle = ED.bg;
    g.fillRect(0, 0, Wt, Ht);

    // Activity rail
    g.fillStyle = ED.rail;
    g.fillRect(0, 0, 58, Ht);
    g.strokeStyle = 'rgba(255,255,255,0.10)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(58, 0);
    g.lineTo(58, Ht);
    g.stroke();
    const icons = ['docs', 'search', 'git', 'bug', 'grid', 'ext'];
    for (let i = 0; i < icons.length; i++) {
      const iy = 34 + i * 58;
      g.strokeStyle = i === 0 ? '#e8e8e8' : 'rgba(190,190,195,0.55)';
      g.lineWidth = 2.6;
      if (icons[i] === 'docs') {
        g.strokeRect(18, iy, 20, 24);
        g.beginPath();
        g.moveTo(23, iy + 7);
        g.lineTo(33, iy + 7);
        g.moveTo(23, iy + 13);
        g.lineTo(33, iy + 13);
        g.moveTo(23, iy + 19);
        g.lineTo(30, iy + 19);
        g.stroke();
      } else if (icons[i] === 'search') {
        g.beginPath();
        g.arc(26, iy + 10, 8, 0, Math.PI * 2);
        g.moveTo(32, iy + 16);
        g.lineTo(38, iy + 23);
        g.stroke();
      } else if (icons[i] === 'git') {
        g.beginPath();
        g.arc(21, iy + 5, 3.5, 0, 7);
        g.moveTo(21, iy + 9);
        g.lineTo(21, iy + 20);
        g.arc(21, iy + 23, 3.5, 0, 7);
        g.moveTo(21, iy + 10);
        g.lineTo(32, iy + 10);
        g.arc(32, iy + 15, 4, 0, 7);
        g.stroke();
      } else if (icons[i] === 'bug') {
        g.beginPath();
        g.ellipse(28, iy + 14, 7, 9, 0, 0, 7);
        g.moveTo(21, iy + 8);
        g.lineTo(35, iy + 8);
        g.moveTo(19, iy + 14);
        g.lineTo(37, iy + 14);
        g.stroke();
      } else if (icons[i] === 'grid') {
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) g.strokeRect(18 + c * 12, iy + 2 + r * 12, 9, 9);
      } else {
        g.strokeRect(19, iy + 2, 7, 7);
        g.strokeRect(31, iy + 2, 7, 7);
        g.strokeRect(19, iy + 14, 7, 7);
        g.strokeRect(31, iy + 14, 7, 7);
      }
    }

    // Breadcrumb bar
    g.fillStyle = ED.bar;
    g.fillRect(58, 0, Wt - 58, 44);
    g.fillStyle = 'rgba(210,210,215,0.85)';
    g.font = '21px "Segoe UI", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText('share', 84, 23);
    g.fillStyle = 'rgba(150,150,158,0.8)';
    g.fillText('›', 158, 22);
    g.fillStyle = 'rgba(210,210,215,0.85)';
    g.fillText('digit-face', 184, 23);
    g.fillStyle = 'rgba(150,150,158,0.8)';
    g.fillText('›', 296, 22);
    g.fillStyle = '#ffffff';
    g.fillText('digit-portrait.js', 322, 23);

    // Tab bar
    g.fillStyle = '#252526';
    g.fillRect(58, 44, Wt - 58, 40);
    g.fillStyle = '#1e1e1e';
    g.fillRect(66, 44, 260, 40);
    g.fillStyle = '#f0f0f0';
    g.font = '21px "Segoe UI", Arial, sans-serif';
    g.fillStyle = '#e8e8e8';
    g.fillText('digit-portrait.js', 98, 65);
    g.fillStyle = '#7d7d82';
    g.font = '20px "Segoe UI", Arial, sans-serif';
    g.fillText('×', 380, 64);
    g.fillStyle = '#1e1e1e';
    g.fillRect(66, 82, 350, 2);

    // Editor body
    g.save();
    g.beginPath();
    g.rect(58, 84, Wt - 58 - 170, 882);
    g.clip();

    g.font = ED.font;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const chW = g.measureText('M').width || 13.2;
    const LH = ED.line;
    const firstIdx = Math.max(0, Math.floor(scrollLines));
    const frac = scrollLines - firstIdx;
    const rowsVisible = Math.ceil(882 / LH) + 1;
    const codeX = ED.gutterX + 22;
    for (let r = 0; r < rowsVisible; r++) {
      const idx = firstIdx + r;
      if (idx >= ed.tokenized.length) break;
      const y = ED.startY + 16 + r * LH - frac * LH;
      // line number
      g.fillStyle = ED.gutter;
      g.textAlign = 'right';
      g.font = ED.font;
      g.fillText(String(idx + 1), ED.gutterX, y);
      g.textAlign = 'left';
      let cx = codeX;
      const toks = ed.tokenized[idx];
      for (let k = 0; k < toks.length; k++) {
        const tk = toks[k];
        g.fillStyle = tk.color;
        g.fillText(tk.text, cx, y);
        cx += tk.text.length * chW;
      }
    }
    g.restore();

    // Minimap (pre-rendered static)
    if (ed.minimap) {
      g.drawImage(ed.minimap, 1380, 84);
    }

    // Status bar
    g.fillStyle = '#232324';
    g.fillRect(0, 966, Wt, 34);
    g.fillStyle = '#e6e6e6';
    g.font = '18px "Segoe UI", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText('main', 16, 984);
    g.fillText('0 errors  0 warnings', 120, 984);
    g.textAlign = 'right';
    g.fillText('Ln ' + (Math.floor(scrollLines) + 1) + ', Col 1    Spaces: 2    UTF-8    LF    JavaScript', Wt - 20, 984);
    g.restore();
  }

  function buildMinimap(ed) {
    const c = document.createElement('canvas');
    c.width = 190;
    c.height = 882;
    const g = c.getContext('2d');
    g.fillStyle = '#1e1e1e';
    g.fillRect(0, 0, c.width, c.height);
    const total = ed.tokenized.length;
    const lh = Math.max(1.2, 882 / total);
    for (let i = 0; i < total; i++) {
      const y = i * lh;
      const toks = ed.tokenized[i];
      let x = 10;
      for (let k = 0; k < toks.length && x < 180; k++) {
        const tk = toks[k];
        const w = Math.min(170 - x, tk.text.length * 1.55);
        if (w > 0.4 && tk.text.trim()) {
          g.globalAlpha = 0.72;
          g.fillStyle = tk.color;
          g.fillRect(x, y, w, Math.max(1, lh * 0.62));
        }
        x += tk.text.length * 1.55;
      }
    }
    g.globalAlpha = 1;
    // viewport indicator
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(0, 0, c.width, Math.min(882, 28 * lh + 10));
    return c;
  }

  // ── browser chrome texture (1600x150) ──────────────────────────────────
  function buildChrome() {
    const c = document.createElement('canvas');
    c.width = TEX_W;
    c.height = CHROME;
    const g = c.getContext('2d');
    // Tab strip
    g.fillStyle = '#121214';
    g.fillRect(0, 0, TEX_W, 70);
    // traffic lights
    const dots = ['#ff5f57', '#febc2e', '#28c840'];
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(30 + i * 28, 35, 9, 0, Math.PI * 2);
      g.fillStyle = dots[i];
      g.globalAlpha = 0.85;
      g.fill();
    }
    g.globalAlpha = 1;
    // active tab
    g.fillStyle = '#26262a';
    rrect(g, 122, 10, 300, 60, 12);
    g.fill();
    g.fillRect(122, 40, 300, 30);
    // favicon: tiny cream "1"
    g.fillStyle = '#3a3a3c';
    rrect(g, 142, 24, 26, 26, 6);
    g.fill();
    g.fillStyle = '#f3ead8';
    g.font = '700 18px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('1', 155, 38);
    g.textAlign = 'left';
    g.fillStyle = '#ececee';
    g.font = '22px "Segoe UI", Arial, sans-serif';
    g.fillText('index.html', 182, 37);
    g.fillStyle = '#a9a9ae';
    g.font = '22px "Segoe UI", Arial, sans-serif';
    g.fillText('×', 384, 36);
    g.fillStyle = '#b8b8bd';
    g.font = '30px "Segoe UI", Arial, sans-serif';
    g.fillText('+', 446, 36);

    // Toolbar
    g.fillStyle = '#1c1c1f';
    g.fillRect(0, 70, TEX_W, 80);
    g.strokeStyle = '#a6a6ac';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const arrow = (x, dir) => {
      g.beginPath();
      g.moveTo(x + dir * 7, 100);
      g.lineTo(x - dir * 7, 110);
      g.lineTo(x + dir * 7, 120);
      g.stroke();
    };
    arrow(48, -1);
    arrow(88, 1);
    // reload
    g.beginPath();
    g.arc(128, 110, 9, -0.6, Math.PI * 1.4);
    g.stroke();
    // URL pill
    g.fillStyle = '#101012';
    rrect(g, 176, 84, 1180, 52, 26);
    g.fill();
    // lock
    g.strokeStyle = '#9a9aa0';
    g.lineWidth = 2.5;
    rrect(g, 204, 106, 14, 12, 3);
    g.stroke();
    g.beginPath();
    g.arc(211, 105, 6, Math.PI, 0);
    g.stroke();
    g.fillStyle = '#d6d6da';
    g.font = '25px "Segoe UI", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText('http://localhost:8080/digit-face', 238, 111);
    // right icons: star, share, avatar
    g.strokeStyle = '#a6a6ac';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 11 : 5;
      const px = 1410 + Math.cos(a) * r;
      const py = 110 + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(1490, 110, 14, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(1490, 105, 4, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(1490, 121, 8, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
    g.beginPath();
    g.arc(1556, 110, 13, 0, Math.PI * 2);
    g.fillStyle = '#4a4a4e';
    g.fill();
    g.fillStyle = '#c9c9ce';
    g.font = '600 16px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('D', 1556, 111);
    // divider line under toolbar
    g.fillStyle = '#171719';
    g.fillRect(0, CHROME - 2, TEX_W, 2);
    return c;
  }

  // ── boot ───────────────────────────────────────────────────────────────
  async function main() {
    const canvas = document.getElementById('shot');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const coverMode = window.SCENE_COVER === true;
    const COVER_T = 3.56;

    // Screen texture + page canvas
    const screenTex = document.createElement('canvas');
    screenTex.width = TEX_W;
    screenTex.height = TEX_H;
    const sctx = screenTex.getContext('2d');
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = TEX_W;
    pageCanvas.height = PAGE_H;
    const page = await window.DigitPortrait.create(pageCanvas, { imgUrl: '../assets/dp.jpg' });

    const chromeTex = buildChrome();
    const deckTex = buildDeck();
    const ed = await buildEditor();
    ed.minimap = buildMinimap(ed);
    const grainTiles = makeGrainTiles();
    const vignette = makeVignette();

    // Glow buffer (low-res for cheap wide blur)
    const glow = document.createElement('canvas');
    glow.width = 270;
    glow.height = 480;
    const gctx = glow.getContext('2d');

    window.DURATION = DUR;
    window.FPS = FPS;

    function scrollAt(t) {
      const p = clamp01(t / 1.35);
      return 6 + 268 * (0.22 * p + 0.78 * Math.pow(p, 1.6));
    }

    function drawEditor(t) {
      const s = scrollAt(t);
      const v = (scrollAt(t) - scrollAt(Math.max(0, t - 0.02))) / 0.02; // lines / sec
      // Ghost trails of earlier positions (content lags behind while scrolling down).
      sctx.globalAlpha = 1;
      sctx.fillStyle = '#1e1e1e';
      sctx.fillRect(0, 0, TEX_W, TEX_H);
      const lags = [0.05, 0.036, 0.024, 0.014, 0.007];
      const alphas = [0.14, 0.18, 0.24, 0.32, 0.44];
      for (let i = 0; i < lags.length; i++) {
        const gs = Math.max(0, s - v * lags[i]);
        drawEditorFrame(sctx, ed, gs, alphas[i]);
      }
      drawEditorFrame(sctx, ed, s, 1);
      sctx.globalAlpha = 1;
      // motion streak overlay when moving fast
      if (v > 60) {
        sctx.fillStyle = `rgba(30,30,30,${Math.min(0.22, (v - 60) / 900)})`;
        sctx.fillRect(0, 0, TEX_W, TEX_H);
      }
    }

    function drawScreenTexture(t) {
      if (t < 1.30) {
        drawEditor(t);
        // fade out into load black
        const fade = smoothstep(1.18, 1.30, t);
        if (fade > 0) {
          sctx.fillStyle = `rgba(2,2,3,${fade})`;
          sctx.fillRect(0, 0, TEX_W, TEX_H);
        }
      } else if (t < 1.45) {
        sctx.fillStyle = '#020203';
        sctx.fillRect(0, 0, TEX_W, TEX_H);
      } else {
        const pageT = t - 1.45;
        page.render(pageT);
        sctx.drawImage(chromeTex, 0, 0);
        if (coverMode) {
          // Cover crop: push in ~1.38x around the eye midpoint so the face dominates the glass.
          const z = 1.38;
          const fx = 776;
          const fy = 358;
          sctx.drawImage(pageCanvas, fx - fx / z, fy - fy / z, TEX_W / z, PAGE_H / z, 0, CHROME, TEX_W, PAGE_H);
        } else {
          sctx.drawImage(pageCanvas, 0, CHROME);
        }
        // screen glass reflection sheen
        const sheen = sctx.createLinearGradient(0, CHROME, TEX_W, 200);
        sheen.addColorStop(0, 'rgba(255,255,255,0.03)');
        sheen.addColorStop(0.35, 'rgba(255,255,255,0.0)');
        sheen.addColorStop(1, 'rgba(255,240,220,0.025)');
        sctx.fillStyle = sheen;
        sctx.fillRect(0, CHROME, TEX_W, PAGE_H);
      }
    }

    function drawQuad(tl, scale, angle, tex) {
      ctx.save();
      ctx.translate(tl.x, tl.y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      ctx.drawImage(tex, 0, 0);
      ctx.restore();
    }

    function seek(t) {
      t = Math.max(0, Math.min(DUR, Number(t) || 0));
      const frame = Math.round(t * FPS);
      drawScreenTexture(t);

      // 1. Room background
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#040304';
      ctx.fillRect(0, 0, W, H);
      const room = ctx.createRadialGradient(W * 0.5, H * 0.42, 50, W * 0.5, H * 0.42, H * 0.75);
      room.addColorStop(0, 'rgba(26,20,15,0.55)');
      room.addColorStop(0.6, 'rgba(10,8,6,0.3)');
      room.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, W, H);

      // Handheld micro-drift
      const dx = 3.2 * Math.sin(0.9 * t + 0.4) + 1.4 * Math.sin(2.27 * t + 1.1);
      const dy = 2.6 * Math.sin(0.62 * t + 1.2) + 1.1 * Math.sin(1.83 * t);
      const dr = 0.0032 * Math.sin(0.47 * t + 0.6) + 0.0014 * Math.sin(1.31 * t + 0.2);
      ctx.save();
      ctx.translate(W / 2 + dx, H / 2 + dy);
      ctx.rotate(dr);
      ctx.translate(-W / 2, -H / 2);

      // 2. Keyboard deck
      drawQuad(DECK_TL, DECK_SCALE, THETA, deckTex);

      // 3. Laptop screen
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      drawQuad(SCREEN_TL, SCALE, THETA, screenTex);

      // Screen-cast light on the deck near the hinge (warm spill)
      const spill = ctx.createLinearGradient(0, 1150, 0, 1480);
      spill.addColorStop(0, 'rgba(255,214,170,0.05)');
      spill.addColorStop(1, 'rgba(255,214,170,0)');
      ctx.save();
      ctx.translate(DECK_TL.x, DECK_TL.y);
      ctx.rotate(THETA);
      ctx.scale(DECK_SCALE, DECK_SCALE);
      ctx.fillStyle = spill;
      ctx.fillRect(0, 0, 2400, 760);
      ctx.restore();
      ctx.restore();

      // 4. Bloom
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      gctx.globalAlpha = 1;
      gctx.globalCompositeOperation = 'source-over';
      gctx.clearRect(0, 0, glow.width, glow.height);
      gctx.filter = 'blur(6px)';
      gctx.drawImage(canvas, 0, 0, glow.width, glow.height);
      gctx.filter = 'none';
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.42;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(glow, 0, 0, W, H);
      ctx.restore();

      // 5. Warm color wash + film grain + vignette
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = 'rgb(168,124,88)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      drawGrain(ctx, W, H, frame, 0.36, grainTiles, 'overlay');
      drawGrain(ctx, W, H, frame + 2, 0.16, grainTiles, 'soft-light');
      ctx.drawImage(vignette, 0, 0);

      // 6. Cover title
      if (coverMode) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.font = 'italic 106px "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
        ctx.fillStyle = '#f5f2eb';
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 4;
        ctx.fillText('When math meets art', W / 2, 346);
        ctx.restore();
      }
    }

    window.seek = coverMode ? () => seek(COVER_T) : seek;
    seek(coverMode ? COVER_T : 0);
    await document.fonts.ready;
    requestAnimationFrame(() => {
      window.READY = true;
    });
  }

  main().catch((err) => {
    console.error(err);
    window.SCENE_ERROR = String(err && err.stack ? err.stack : err);
    // Still mark ready so the renderer reports quickly instead of timing out silently.
    window.seek = window.seek || function () {};
    window.READY = true;
  });
})();
