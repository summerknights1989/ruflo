// ---------------------------------------------------------------------------
// MIDNIGHT DINER — core: build id, math, color, bitmap font, pixel helpers
// ---------------------------------------------------------------------------
const BUILD = '0.4.0';
const GAME_TITLE = 'MIDNIGHT DINER';

// ---------------------------------------------------------------- math ----
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sign = (v) => (v < 0 ? -1 : 1);
const approach = (v, target, rate) => (v < target ? Math.min(target, v + rate) : Math.max(target, v - rate));
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const easeIn = (t) => t * t;
const damp = (v, target, k, dt) => lerp(v, target, 1 - Math.exp(-k * dt));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let RNG = mulberry32(20261201);
const rnd = (a = 1, b) => (b === undefined ? RNG() * a : a + RNG() * (b - a));
const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(RNG() * arr.length) % arr.length];

// --------------------------------------------------------------- color ----
// Framebuffer words are little-endian RGBA bytes: 0xAABBGGRR.
function C(hex) {
  return (0xFF000000 | ((hex & 0xFF) << 16) | (hex & 0xFF00) | ((hex >> 16) & 0xFF)) >>> 0;
}
function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (((ar + (br - ar) * t) | 0) << 16) | (((ag + (bg - ag) * t) | 0) << 8) | ((ab + (bb - ab) * t) | 0);
}
function shadeHex(hex, s) {
  const r = clamp(((hex >> 16) & 255) * s, 0, 255) | 0;
  const g = clamp(((hex >> 8) & 255) * s, 0, 255) | 0;
  const b = clamp((hex & 255) * s, 0, 255) | 0;
  return (r << 16) | (g << 8) | b;
}
function tintHex(hex, tint, amt) {
  return mixHex(hex, tint, amt);
}

// Limited palette. Authored once, used everywhere (see GAME_SPEC.md).
const PAL = {
  // warm burger-joint scheme: toasted cream, mustard, tomato, walnut, teal accent
  ink: 0x211812,
  cream: 0xf4e4c4,      // warm wall cream
  cream2: 0xdcc5a0,
  cream3: 0xbda57e,
  white: 0xfff5e4,
  red: 0xc8482f,        // tomato
  red2: 0x93301f,
  red3: 0x5d1d15,
  teal: 0x327f74,       // enamel accent
  teal2: 0x215a52,
  teal3: 0x153a35,
  mint: 0x93bda8,
  gold: 0xf2b93f,       // mustard
  amber: 0xffab52,
  wood: 0xa56d3d,       // warm oak
  wood2: 0x7c4c28,
  wood3: 0x51311a,
  steel: 0x9ba3a9,
  steel2: 0x6a737b,
  steel3: 0x3e464d,
  chrome: 0xd2dade,
  night: 0x172338,
  night2: 0x0d1526,
  purple: 0xa8558c,
  pink: 0xff7fa6,
  skin1: 0xefbf95, skin2: 0xc68f62, skin3: 0x8d5c3a, skin4: 0x6b4227,
  hair1: 0x2c211a, hair2: 0x6f4623, hair3: 0xe0c77e, hair4: 0xa73c2f, hair5: 0x8e9096,
  lettuce: 0x7fb44b,
  bun: 0xdb9c56,
  bun2: 0xbb7c3d,
  patty: 0x6e3c22,
  cheese: 0xf6c646,
  fries: 0xf5cb63,
  cup: 0xd9503f,
  cola: 0x3b1e14,
  shadow: 0x15100c,
};

// ---------------------------------------------------------------- font ----
// 5x7 glyphs, authored as pixel rows so they stay legible at HUD size.
const FONT = {
  A: '01110/10001/10001/11111/10001/10001/10001',
  B: '11110/10001/10001/11110/10001/10001/11110',
  C: '01110/10001/10000/10000/10000/10001/01110',
  D: '11110/10001/10001/10001/10001/10001/11110',
  E: '11111/10000/10000/11110/10000/10000/11111',
  F: '11111/10000/10000/11110/10000/10000/10000',
  G: '01110/10001/10000/10111/10001/10001/01111',
  H: '10001/10001/10001/11111/10001/10001/10001',
  I: '01110/00100/00100/00100/00100/00100/01110',
  J: '00111/00010/00010/00010/00010/10010/01100',
  K: '10001/10010/10100/11000/10100/10010/10001',
  L: '10000/10000/10000/10000/10000/10000/11111',
  M: '10001/11011/10101/10101/10001/10001/10001',
  N: '10001/11001/10101/10011/10001/10001/10001',
  O: '01110/10001/10001/10001/10001/10001/01110',
  P: '11110/10001/10001/11110/10000/10000/10000',
  Q: '01110/10001/10001/10001/10101/10010/01101',
  R: '11110/10001/10001/11110/10100/10010/10001',
  S: '01111/10000/10000/01110/00001/00001/11110',
  T: '11111/00100/00100/00100/00100/00100/00100',
  U: '10001/10001/10001/10001/10001/10001/01110',
  V: '10001/10001/10001/10001/10001/01010/00100',
  W: '10001/10001/10001/10101/10101/11011/10001',
  X: '10001/10001/01010/00100/01010/10001/10001',
  Y: '10001/10001/01010/00100/00100/00100/00100',
  Z: '11111/00001/00010/00100/01000/10000/11111',
  0: '01110/10011/10101/10101/10101/11001/01110',
  1: '00100/01100/00100/00100/00100/00100/01110',
  2: '01110/10001/00001/00010/00100/01000/11111',
  3: '11110/00001/00001/01110/00001/00001/11110',
  4: '00010/00110/01010/10010/11111/00010/00010',
  5: '11111/10000/11110/00001/00001/10001/01110',
  6: '00110/01000/10000/11110/10001/10001/01110',
  7: '11111/00001/00010/00100/01000/01000/01000',
  8: '01110/10001/10001/01110/10001/10001/01110',
  9: '01110/10001/10001/01111/00001/00010/01100',
  ' ': '00000/00000/00000/00000/00000/00000/00000',
  '.': '00000/00000/00000/00000/00000/01100/01100',
  ',': '00000/00000/00000/00000/00110/00110/01100',
  ':': '00000/01100/01100/00000/01100/01100/00000',
  '!': '00100/00100/00100/00100/00100/00000/00100',
  '?': '01110/10001/00001/00110/00100/00000/00100',
  "'": '00100/00100/00000/00000/00000/00000/00000',
  '-': '00000/00000/00000/11111/00000/00000/00000',
  '+': '00000/00100/00100/11111/00100/00100/00000',
  '/': '00001/00010/00010/00100/01000/01000/10000',
  '$': '00100/01111/10100/01110/00101/11110/00100',
  '%': '11001/11010/00100/00100/01000/01011/10011',
  x: '00000/00000/10001/01010/00100/01010/10001',
  '>': '01000/00100/00010/00001/00010/00100/01000',
  '<': '00010/00100/01000/10000/01000/00100/00010',
  '(': '00010/00100/01000/01000/01000/00100/00010',
  ')': '01000/00100/00010/00010/00010/00100/01000',
  '*': '00000/10101/01110/11111/01110/10101/00000',
  '=': '00000/00000/11111/00000/11111/00000/00000',
  '_': '00000/00000/00000/00000/00000/00000/11111',
};
const FONT_ROWS = {};
for (const k in FONT) FONT_ROWS[k] = FONT[k].split('/');
const GLYPH_W = 5, GLYPH_H = 7, ADVANCE = 6;

function textWidth(str, scale = 1) {
  return str.length * ADVANCE * scale - scale;
}
function drawText(buf, str, x, y, scale, color, opts = {}) {
  const s = scale | 0;
  const shadow = opts.shadow === undefined ? 1 : opts.shadow; // 1 = auto dark shadow
  if (shadow) {
    const sc = opts.shadowColor === undefined ? C(0x120d0b) : opts.shadowColor;
    drawTextRaw(buf, str, x + s, y + s, s, sc);
  }
  drawTextRaw(buf, str, x, y, s, color);
}
function drawTextRaw(buf, str, x, y, s, color) {
  let cx = x;
  const W = buf.w, H = buf.h;
  for (let i = 0; i < str.length; i++) {
    const ch = String.fromCharCode(str.charCodeAt(i));
    const rows = FONT_ROWS[ch] || FONT_ROWS[ch.toUpperCase()] || FONT_ROWS['?'];
    for (let ry = 0; ry < GLYPH_H; ry++) {
      const row = rows[ry];
      for (let rx = 0; rx < GLYPH_W; rx++) {
        if (row.charCodeAt(rx) !== 49) continue; // '1'
        const px0 = cx + rx * s, py0 = y + ry * s;
        if (px0 < 0 || py0 < 0 || px0 >= W || py0 >= H) continue;
        const d = buf.d;
        for (let yy = 0; yy < s; yy++) {
          const py = py0 + yy;
          if (py < 0 || py >= H) break;
          const o = py * W;
          for (let xx = 0; xx < s; xx++) {
            const px = px0 + xx;
            if (px < 0 || px >= W) break;
            d[o + px] = color;
          }
        }
      }
    }
    cx += ADVANCE * s;
  }
}

// ------------------------------------------------------- pixel drawing ----
function newBuf(w, h) { return { w, h, d: new Uint32Array(w * h) }; }
function bPix(b, x, y, c) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
  b.d[y * b.w + x] = c;
}
function bRect(b, x, y, w, h, c) {
  x |= 0; y |= 0; w |= 0; h |= 0;
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(b.w, x + w), y1 = Math.min(b.h, y + h);
  for (let yy = y0; yy < y1; yy++) {
    const o = yy * b.w;
    for (let xx = x0; xx < x1; xx++) b.d[o + xx] = c;
  }
}
function bFrame(b, x, y, w, h, c) {
  bRect(b, x, y, w, 1, c); bRect(b, x, y + h - 1, w, 1, c);
  bRect(b, x, y, 1, h, c); bRect(b, x + w - 1, y, 1, h, c);
}
function bLine(b, x0, y0, x1, y1, c) {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (let i = 0; i < 512; i++) {
    bPix(b, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = err * 2;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}
function bEllipse(b, cx, cy, rx, ry, c) {
  for (let y = -ry; y <= ry; y++) {
    const t = 1 - (y * y) / (ry * ry);
    if (t <= 0) continue;
    const w = Math.sqrt(t) * rx;
    bRect(b, Math.round(cx - w), Math.round(cy + y), Math.round(w * 2) + 1, 1, c);
  }
}
function bCopy(dst, src, ox, oy) {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const c = src.d[y * src.w + x];
      if ((c >>> 24) === 0) continue;
      bPix(dst, ox + x, oy + y, c);
    }
  }
}
// Alpha-blend a sprite onto a buffer (used by UI panels over the 3D view).
function bBlend(dst, src, ox, oy, alpha = 1) {
  for (let y = 0; y < src.h; y++) {
    const py = oy + y;
    if (py < 0 || py >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const px = ox + x;
      if (px < 0 || px >= dst.w) continue;
      const s = src.d[y * src.w + x];
      const sa = ((s >>> 24) & 255) / 255 * alpha;
      if (sa <= 0) continue;
      const o = py * dst.w + px;
      const d = dst.d[o];
      const dr = d & 255, dg = (d >> 8) & 255, db = (d >> 16) & 255;
      const sr = s & 255, sg = (s >> 8) & 255, sb = (s >> 16) & 255;
      dst.d[o] = (0xFF000000 |
        (((db + (sb - db) * sa) | 0) << 16) |
        (((dg + (sg - dg) * sa) | 0) << 8) |
        ((dr + (sr - dr) * sa) | 0)) >>> 0;
    }
  }
}
function bFillAlpha(buf, c, alpha) {
  const a = clamp(alpha, 0, 1);
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  for (let i = 0; i < buf.d.length; i++) {
    const d = buf.d[i];
    buf.d[i] = (0xFF000000 |
      ((((d >> 16) & 255) + (b - ((d >> 16) & 255)) * a) | 0) << 16 |
      ((((d >> 8) & 255) + (g - ((d >> 8) & 255)) * a) | 0) << 8 |
      (((d & 255) + (r - (d & 255)) * a) | 0)) >>> 0;
  }
}
