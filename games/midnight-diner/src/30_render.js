// ---------------------------------------------------------------------------
// Software 3D renderer: perspective-correct textured rasteriser with a depth
// buffer, camera-facing sprites, additive glow pass, then a crisp pixel HUD.
// No WebGL, no dependencies - it renders into a Uint32 framebuffer that can
// also be driven headlessly for verification renders.
// ---------------------------------------------------------------------------

const NEAR = 0.07;
const FOG_HEX = 0x0d1018;

const REN = {
  W: 320, H: 180,               // logical (layout) size: the HUD and all game code use this
  RW: 320, RH: 180, S: 1,       // render size = logical * S (S=2 supersamples for sharpness)
  f: 190,
  fb: null, img: null, zb: null, vig: null,
  cam: { x: 0, y: 1.6, z: -6.2, yaw: 0, pitch: 0.0 },
  geo: [],          // static world quads
  dyn: [],          // extra quads rebuilt each frame
  sprites: [],
  hud: null,
  dbg: null,
  dpr: 1,
};

// camera basis
let CRX = 1, CRY = 0, CRZ = 0;
let CUX = 0, CUY = 1, CUZ = 0;
let CFX = 0, CFY = 0, CFZ = 1;

// fog as int channels
let FOG_R = FOG_HEX & 255, FOG_G = (FOG_HEX >> 8) & 255, FOG_B = (FOG_HEX >> 16) & 255;
const FOG_NEAR = 6.5, FOG_FAR = 24;

function renResize(W, H, S) {
  S = Math.max(1, Math.min(3, Math.round(S || 1)));
  REN.W = W; REN.H = H; REN.S = S;
  REN.RW = W * S; REN.RH = H * S;
  REN.f = REN.RH * 1.06;                  // same ~52 deg vertical fov at any scale
  REN.img = { width: REN.RW, height: REN.RH, data: null };
  if (typeof document !== 'undefined') {
    const tmp = document.createElement('canvas');
    tmp.width = REN.RW; tmp.height = REN.RH;
    REN.img = tmp.getContext('2d').createImageData(REN.RW, REN.RH);
  }
  if (!REN.img.data) REN.img.data = new Uint8ClampedArray(REN.RW * REN.RH * 4);
  REN.fb = new Uint32Array(REN.img.data.buffer);
  REN.zb = new Float32Array(REN.RW * REN.RH);
  REN.hud = { w: REN.RW, h: REN.RH, d: REN.fb };
  // vignette table, in render pixels
  const RW = REN.RW, RH = REN.RH;
  const vig = new Float32Array(RW * RH);
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
    const dx = (x - RW / 2) / (RW / 2), dy = (y - RH / 2) / (RH / 2);
    const d = Math.sqrt(dx * dx * 0.82 + dy * dy);
    vig[y * RW + x] = clamp(1.04 - Math.pow(clamp(d, 0, 1.6), 2.1) * 0.34, 0.5, 1.04);
  }
  REN.vig = vig;
}

// ------------------------------------------------------------ geometry ----
function pushQuad(q) { REN.geo.push(q); }

function quadOf(p, uv, opts) {
  // UVs are authored in "texture repeats"; convert to texel space once here so
  // the rasteriser can sample with a bitmask and wrap for free.
  if (opts.t) {
    const tw = opts.t.w, th = opts.t.h;
    for (let i = 0; i < 8; i++) uv[i] = uv[i] * (i % 2 === 0 ? tw : th);
  }
  const nx = opts.nx || 0, ny = opts.ny || 0, nz = opts.nz || 0;
  return {
    id: REN.geo.length, p, uv,
    nx, ny, nz,
    cx: (p[0] + p[3] + p[6] + p[9]) / 4,
    cy: (p[1] + p[4] + p[7] + p[10]) / 4,
    cz: (p[2] + p[5] + p[8] + p[11]) / 4,
    cull: opts.cull !== false && (nx || ny || nz) ? 1 : 0,
    t: opts.t || null,
    c: opts.c === undefined ? C(0xffffff) : opts.c,
    sr: opts.sr === undefined ? 256 : opts.sr,
    sg: opts.sg === undefined ? 256 : opts.sg,
    sb: opts.sb === undefined ? 256 : opts.sb,
    e: opts.e ? 1 : 0,
    br: opts.sr === undefined ? 256 : opts.sr,   // baked shade, before time-of-day
    bg: opts.sg === undefined ? 256 : opts.sg,
    bb: opts.sb === undefined ? 256 : opts.sb,
  };
}

// Cheap global lighting: every non-emissive quad keeps its baked shade and a
// per-channel multiplier re-applies it. Only runs when the daylight shifts.
let _ambKey = '';
function setAmbient(kr, kg, kb) {
  const key = kr.toFixed(3) + kg.toFixed(3) + kb.toFixed(3);
  if (key === _ambKey) return;
  _ambKey = key;
  for (let i = 0; i < REN.geo.length; i++) {
    const q = REN.geo[i];
    if (q.e) continue;
    q.sr = Math.min(300, Math.round(q.br * kr));
    q.sg = Math.min(300, Math.round(q.bg * kg));
    q.sb = Math.min(300, Math.round(q.bb * kb));
  }
}
function setFog(hex) {
  FOG_R = hex & 255; FOG_G = (hex >> 8) & 255; FOG_B = (hex >> 16) & 255;
}

// material description helpers ------------------------------------------------
function matFlat(hex, extra) { return { c: C(hex), ...extra }; }
function matTex(tex, scale, extra) { return { t: tex, uvScale: scale || 1, ...extra }; }

// Build an axis-aligned box with per-face materials + baked lighting.
// mats: { all, top, bottom, front(+z), back(-z), left(-x), right(+x) }
function buildBox(x0, y0, z0, x1, y1, z1, mats) {
  const pick2 = (k, fb) => mats[k] || mats.all || fb;
  const faces = [
    // key, normal, corners (ccw-ish), uv axis
    ['top', [0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], 'xz'],
    ['bottom', [0, -1, 0], [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], 'xz'],
    ['front', [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 'xy'],
    ['back', [0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 'xy'],
    ['left', [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], 'zy'],
    ['right', [1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 'zy'],
  ];
  for (const [key, n, c, axis] of faces) {
    const m = pick2(key, mats.all);
    if (!m) continue;
    if (m.skip) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const [sr, sg, sb] = m.e ? [256, 256, 256] : faceShade(n, cx, cy, cz);
    const uvs = [];
    const sc = m.uvScale || 1;
    for (const p of c) {
      if (axis === 'xz') uvs.push(p[0] * sc, p[2] * sc);
      else if (axis === 'xy') uvs.push(p[0] * sc, p[1] * sc);
      else uvs.push(p[2] * sc, p[1] * sc);
    }
    pushQuad(quadOf(
      [c[0][0], c[0][1], c[0][2], c[1][0], c[1][1], c[1][2], c[2][0], c[2][1], c[2][2], c[3][0], c[3][1], c[3][2]],
      uvs,
      { t: m.t || null, c: m.c === undefined ? C(0xffffff) : m.c, sr, sg, sb, e: m.e, nx: n[0], ny: n[1], nz: n[2] }
    ));
  }
}

// Single horizontal/vertical quad, useful for signs, rugs, window panes.
function buildQuad(pts, mat, opts = {}) {
  const n = opts.n || [0, 0, 1];
  const uvs = opts.uv || [0, 0, 1, 0, 1, 1, 0, 1];
  const cx = (pts[0][0] + pts[2][0]) / 2, cy = (pts[0][1] + pts[2][1]) / 2, cz = (pts[0][2] + pts[2][2]) / 2;
  const [sr, sg, sb] = mat.e ? [256, 256, 256] : faceShade(n, cx, cy, cz);
  const p = [];
  for (const q of pts) p.push(q[0], q[1], q[2]);
  const uv = uvs.map((v, i) => (i % 2 === 0 ? v * (mat.uvScale || 1) : v * (mat.uvScale || 1)));
  pushQuad(quadOf(p, uv, {
    t: mat.t || null,
    c: mat.c === undefined ? C(0xffffff) : mat.c,
    sr, sg, sb, e: mat.e,
    nx: opts.n ? n[0] : 0, ny: opts.n ? n[1] : 0, nz: opts.n ? n[2] : 0,
    cull: opts.ds ? false : true,
  }));
}

// ------------------------------------------------------------- lighting ----
const LIGHTS = [];
function addLight(x, y, z, hex, intensity, range) {
  LIGHTS.push({
    x, y, z,
    r: ((hex >> 16) & 255) / 255, g: ((hex >> 8) & 255) / 255, b: (hex & 255) / 255,
    i: intensity, range,
  });
}
function faceShade(n, px, py, pz) {
  // key light (ceiling) + warm bounce + per-quad point lights, baked at build
  let r = 0.27, g = 0.25, b = 0.32;                        // ambient (cool night fill)
  const key = Math.max(0, n[0] * 0.25 + n[1] * 0.92 + n[2] * 0.28);
  r += key * 0.20; g += key * 0.17; b += key * 0.13;
  const wrapZ = Math.max(0, -n[2]) * 0.10;                 // room-side fill
  r += wrapZ; g += wrapZ * 0.95; b += wrapZ * 0.9;
  const bounce = Math.max(0, -n[1]) * 0.10;                // floor bounce
  r += bounce; g += bounce * 0.8; b += bounce * 0.6;
  for (let i = 0; i < LIGHTS.length; i++) {
    const L = LIGHTS[i];
    const dx = L.x - px, dy = L.y - py, dz = L.z - pz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > L.range * L.range) continue;
    const d = Math.sqrt(d2) + 0.001;
    let att = 1 - d / L.range;
    att = att * att * L.i;
    const ndl = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d);
    const wrap = 0.25 + 0.75 * ndl;
    r += L.r * att * wrap; g += L.g * att * wrap; b += L.b * att * wrap;
  }
  return [clamp(r, 0, 1.12) * 256 | 0, clamp(g, 0, 1.12) * 256 | 0, clamp(b, 0, 1.12) * 256 | 0];
}

// -------------------------------------------------------------- sprites ----
function addSprite(x, y, z, w, h, tex, opts = {}) {
  REN.sprites.push({
    x, y, z, w, h, tex,
    uw: opts.uw === undefined ? (tex.cw || tex.w) : opts.uw,
    uh: opts.uh === undefined ? (tex.ch || tex.h) : opts.uh,
    tint: opts.tint === undefined ? 0xffffff : opts.tint,
    mode: opts.add ? 1 : 0,
    flat: !!opts.flat,
    alpha: opts.alpha === undefined ? 1 : opts.alpha,
  });
}

// ------------------------------------------------------------- rasteriser --
const _cx = new Float64Array(12), _cy = new Float64Array(12), _cz = new Float64Array(12);
const _cu = new Float64Array(12), _cv = new Float64Array(12);
const _bx = new Float64Array(12), _by = new Float64Array(12), _bz = new Float64Array(12);
const _bu = new Float64Array(12), _bv = new Float64Array(12);
const _sx = new Float64Array(12), _sy = new Float64Array(12), _siw = new Float64Array(12);
const _suw = new Float64Array(12), _svw = new Float64Array(12);

function pickLevel(tex, u0, v0, u1, v1, u2, v2, x0, y0, x1, y1, x2, y2) {
  if (!tex.mips || tex.mips.length < 2) return 0;
  const uvArea = Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0));
  const scrArea = Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) * 0.5;
  if (scrArea < 0.0001) return tex.mips.length - 1;
  const ratio = Math.sqrt(uvArea / scrArea);
  let l = Math.floor(Math.log2(ratio + 0.0001));
  if (l < 0) l = 0;
  const maxL = tex.mips.length - 1;
  return l > maxL ? maxL : l;
}

function rasterTri(ax, ay, aiw, auw, avw, bx2, by2, biw, buw, bvw, cx2, cy2, ciw, cuw, cvw, q, tex, lev) {
  const area = (bx2 - ax) * (cy2 - ay) - (by2 - ay) * (cx2 - ax);
  if (area > -0.0001 && area < 0.0001) return;
  const inv = 1 / area;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx2, cx2)));
  const maxX = Math.min(REN.RW - 1, Math.ceil(Math.max(ax, bx2, cx2)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by2, cy2)));
  const maxY = Math.min(REN.RH - 1, Math.ceil(Math.max(ay, by2, cy2)));
  if (minX > maxX || minY > maxY) return;

  const fb = REN.fb, zb = REN.zb, W = REN.RW;
  const mip = tex && tex.mips ? tex.mips[lev] : tex;
  const tw = mip ? mip.w : 0, th = mip ? mip.h : 0, td = mip ? mip.d : null;
  const twm = tw - 1, thm = th - 1;
  const lshift = lev || 0;
  const sr = q.sr, sg = q.sg, sb = q.sb, flatc = q.c, emis = q.e;
  const fr = FOG_R, fg = FOG_G, fb_ = FOG_B;

  // edge function setup for row 0 offset
  for (let py = minY; py <= maxY; py++) {
    const yy = py + 0.5;
    let w0 = ((by2 - cy2) * (minX + 0.5 - cx2) + (cx2 - bx2) * (yy - cy2)) * inv;
    let w1 = ((cy2 - ay) * (minX + 0.5 - cx2) + (ax - cx2) * (yy - cy2)) * inv;
    let w2 = 1 - w0 - w1;
    const d0 = (by2 - cy2) * inv, d1 = (cy2 - ay) * inv;
    let idx = py * W + minX;
    for (let px = minX; px <= maxX; px++, idx++, w0 += d0, w1 += d1, w2 = 1 - w0 - w1) {
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const iw = w0 * aiw + w1 * biw + w2 * ciw;
      if (iw <= 0.00001) continue;
      const z = 1 / iw;
      if (z >= zb[idx]) continue;
      zb[idx] = z;
      if (REN.dbg) REN.dbg[idx] = q.id;
      let col;
      if (td) {
        const u = (w0 * auw + w1 * buw + w2 * cuw) * z;
        const v = (w0 * avw + w1 * bvw + w2 * cvw) * z;
        col = td[((((v | 0) >> lshift) & thm) * tw) + (((u | 0) >> lshift) & twm)];
      } else col = flatc;
      if (col === undefined) continue;
      let r = (col & 255) * sr >> 8;
      let g = (col >> 8 & 255) * sg >> 8;
      let b = (col >> 16 & 255) * sb >> 8;
      if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
      if (!emis) {
        let f = (z - FOG_NEAR) * 0.062;
        if (f > 0) {
          if (f > 1) f = 1;
          r += (fr - r) * f; g += (fg - g) * f; b += (fb_ - b) * f;
        }
      }
      fb[idx] = (0xFF000000 | (b << 16) | (g << 8) | r) >>> 0;
    }
  }
}

function rasterTriSpr(ax, ay, aiw, auw, avw, bx2, by2, biw, buw, bvw, cx2, cy2, ciw, cuw, cvw, tex, tint, mode, alpha) {
  const area = (bx2 - ax) * (cy2 - ay) - (by2 - ay) * (cx2 - ax);
  if (area > -0.0001 && area < 0.0001) return;
  const inv = 1 / area;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx2, cx2)));
  const maxX = Math.min(REN.RW - 1, Math.ceil(Math.max(ax, bx2, cx2)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by2, cy2)));
  const maxY = Math.min(REN.RH - 1, Math.ceil(Math.max(ay, by2, cy2)));
  if (minX > maxX || minY > maxY) return;
  const fb = REN.fb, zb = REN.zb, W = REN.RW;
  const tw = tex.w, th = tex.h, td = tex.d, twm = tw - 1, thm = th - 1;
  const tr = (tint >> 16) & 255, tg = (tint >> 8) & 255, tb = tint & 255;
  const am = alpha === undefined ? 1 : alpha;
  for (let py = minY; py <= maxY; py++) {
    const yy = py + 0.5;
    let w0 = ((by2 - cy2) * (minX + 0.5 - cx2) + (cx2 - bx2) * (yy - cy2)) * inv;
    let w1 = ((cy2 - ay) * (minX + 0.5 - cx2) + (ax - cx2) * (yy - cy2)) * inv;
    let w2 = 1 - w0 - w1;
    const d0 = (by2 - cy2) * inv, d1 = (cy2 - ay) * inv;
    let idx = py * W + minX;
    for (let px = minX; px <= maxX; px++, idx++, w0 += d0, w1 += d1, w2 = 1 - w0 - w1) {
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const iw = w0 * aiw + w1 * biw + w2 * ciw;
      if (iw <= 0.00001) continue;
      const z = 1 / iw;
      if (z >= zb[idx] + 0.02) continue;
      const u = (w0 * auw + w1 * buw + w2 * cuw) * z;
      const v = (w0 * avw + w1 * bvw + w2 * cvw) * z;
      const texel = td[((v | 0) & thm) * tw + ((u | 0) & twm)];
      let a = (texel >>> 24) & 255;
      if (a < 12) continue;
      if (am < 1) a *= am;
      let sr = ((texel & 255) * tr) >> 8;
      let sg = ((texel >> 8 & 255) * tg) >> 8;
      let sb = ((texel >> 16 & 255) * tb) >> 8;
      if (sr > 255) sr = 255; if (sg > 255) sg = 255; if (sb > 255) sb = 255;
      // sprites share the room's fog so distant figures sit in the scene
      let fg2 = (z - FOG_NEAR) * 0.062;
      if (fg2 > 0) {
        if (fg2 > 0.85) fg2 = 0.85;
        sr += (FOG_R - sr) * fg2; sg += (FOG_G - sg) * fg2; sb += (FOG_B - sb) * fg2;
      }
      const d = fb[idx];
      const dr = d & 255, dg = (d >> 8) & 255, db = (d >> 16) & 255;
      let r, g, b;
      if (mode === 1) {
        r = dr + (sr * a) / 255; g = dg + (sg * a) / 255; b = db + (sb * a) / 255;
        if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
      } else {
        const k = a / 255;
        r = dr + (sr - dr) * k; g = dg + (sg - dg) * k; b = db + (sb - db) * k;
      }
      fb[idx] = (0xFF000000 | (b << 16) | (g << 8) | r) >>> 0;
    }
  }
}

// transform world -> camera space into scratch arrays for n points
function camPts(pts, n) {
  const cx = REN.cam.x, cy = REN.cam.y, cz = REN.cam.z;
  for (let i = 0; i < n; i++) {
    const dx = pts[i * 3] - cx, dy = pts[i * 3 + 1] - cy, dz = pts[i * 3 + 2] - cz;
    _cx[i] = dx * CRX + dy * CRY + dz * CRZ;
    _cy[i] = dx * CUX + dy * CUY + dz * CUZ;
    _cz[i] = dx * CFX + dy * CFY + dz * CFZ;
  }
}

// clip polygon in camera space against z > NEAR, keeping uv + w attributes
function clipNear(n) {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const zi = _cz[i], zj = _cz[j];
    const ini = zi > NEAR, inj = zj > NEAR;
    if (ini) {
      _bx[m] = _cx[i]; _by[m] = _cy[i]; _bz[m] = zi; _bu[m] = _cu[i]; _bv[m] = _cv[i]; m++;
    }
    if (ini !== inj) {
      const t = (NEAR - zi) / (zj - zi);
      _bx[m] = _cx[i] + (_cx[j] - _cx[i]) * t;
      _by[m] = _cy[i] + (_cy[j] - _cy[i]) * t;
      _bz[m] = NEAR;
      _bu[m] = _cu[i] + (_cu[j] - _cu[i]) * t;
      _bv[m] = _cv[i] + (_cv[j] - _cv[i]) * t;
      m++;
      if (m >= 11) return 0;
    }
  }
  return m;
}

const FOCAL_HALF_W = () => REN.RW * 0.5;
const FOCAL_HALF_H = () => REN.RH * 0.5;

function drawQuadGeo(q) {
  if (q.cull) {
    const dx = REN.cam.x - q.cx, dy = REN.cam.y - q.cy, dz = REN.cam.z - q.cz;
    if (dx * q.nx + dy * q.ny + dz * q.nz < 0) return;   // facing away
  }
  const p = q.p, uv = q.uv;
  for (let i = 0; i < 4; i++) { _cu[i] = uv[i * 2]; _cv[i] = uv[i * 2 + 1]; }
  camPts(p, 4);
  // reject quads entirely behind the camera
  if (_cz[0] <= NEAR && _cz[1] <= NEAR && _cz[2] <= NEAR && _cz[3] <= NEAR) return;
  const n = clipNear(4);
  if (n < 3) return;
  const hw = FOCAL_HALF_W(), hh = FOCAL_HALF_H(), f = REN.f;
  for (let i = 0; i < n; i++) {
    const iw = 1 / _bz[i];
    _sx[i] = hw + f * _bx[i] * iw;
    _sy[i] = hh - f * _by[i] * iw;
    _siw[i] = iw;
    _suw[i] = _bu[i] * iw;
    _svw[i] = _bv[i] * iw;
  }
  // screen-space bbox reject: skip quads that cannot touch the framebuffer
  {
    let mnx = _sx[0], mxx = _sx[0], mny = _sy[0], mxy = _sy[0];
    for (let i = 1; i < n; i++) {
      const x = _sx[i], y = _sy[i];
      if (x < mnx) mnx = x; else if (x > mxx) mxx = x;
      if (y < mny) mny = y; else if (y > mxy) mxy = y;
    }
    if (mxx < 0 || mnx > REN.RW || mxy < 0 || mny > REN.RH) return;
  }
  const lev = q.t ? pickLevel(q.t, _suw[0] / _siw[0], _svw[0] / _siw[0], _suw[1] / _siw[1], _svw[1] / _siw[1],
    _suw[2] / _siw[2], _svw[2] / _siw[2], _sx[0], _sy[0], _sx[1], _sy[1], _sx[2], _sy[2]) : 0;
  for (let i = 1; i < n - 1; i++) {
    rasterTri(_sx[0], _sy[0], _siw[0], _suw[0], _svw[0],
      _sx[i], _sy[i], _siw[i], _suw[i], _svw[i],
      _sx[i + 1], _sy[i + 1], _siw[i + 1], _suw[i + 1], _svw[i + 1], q, q.t, lev);
  }
}

function drawSprite(s) {
  const sx = s.x, sy = s.y, sz = s.z;
  const hw = s.w * 0.5;
  let ax, ay, az, bx2, by2, bz, upx, upy, upz;
  if (s.flat) { ax = CRX * hw; ay = CRY * hw; az = CRZ * hw; upx = CUX * s.h; upy = CUY * s.h; upz = CUZ * s.h; }
  else { ax = CRX * hw; ay = CRY * hw; az = CRZ * hw; upx = 0; upy = s.h; upz = 0; }
  const p0x = sx - ax, p0y = sy - ay, p0z = sz - az;
  const p1x = sx + ax, p1y = sy + ay, p1z = sz + az;
  const pts = [p0x, p0y, p0z, p1x, p1y, p1z, p1x + upx, p1y + upy, p1z + upz, p0x + upx, p0y + upy, p0z + upz];
  camPts(pts, 4);
  if (_cz[0] <= NEAR && _cz[1] <= NEAR && _cz[2] <= NEAR && _cz[3] <= NEAR) return;
  const tw = s.uw, th = s.uh;
  // texture row 0 is the top of the image, so v runs bottom(th) -> top(0)
  _cu[0] = 0; _cv[0] = th;
  _cu[1] = tw; _cv[1] = th;
  _cu[2] = tw; _cv[2] = 0;
  _cu[3] = 0; _cv[3] = 0;
  // keep uv in texel units; texture wraps by mask so exact size is fine
  const n = clipNear(4);
  if (n < 3) return;
  const hw2 = FOCAL_HALF_W(), hh2 = FOCAL_HALF_H(), f = REN.f;
  for (let i = 0; i < n; i++) {
    const iw = 1 / _bz[i];
    _sx[i] = hw2 + f * _bx[i] * iw;
    _sy[i] = hh2 - f * _by[i] * iw;
    _siw[i] = iw;
    _suw[i] = _bu[i] * iw;
    _svw[i] = _bv[i] * iw;
  }
  for (let i = 1; i < n - 1; i++) {
    rasterTriSpr(_sx[0], _sy[0], _siw[0], _suw[0], _svw[0],
      _sx[i], _sy[i], _siw[i], _suw[i], _svw[i],
      _sx[i + 1], _sy[i + 1], _siw[i + 1], _suw[i + 1], _svw[i + 1],
      s.tex, s.tint, s.mode, s.alpha);
  }
}

// ----------------------------------------------------------------- frame ---
function renFrame() {
  const c = REN.cam;
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  // forward (yaw 0 looks +z), right, up
  CFX = sy * cp; CFY = sp; CFZ = cy * cp;
  CRX = cy; CRY = 0; CRZ = -sy;
  CUX = CFY * CRZ - CFZ * CRY;
  CUY = CFZ * CRX - CFX * CRZ;
  CUZ = CFX * CRY - CFY * CRX;

  REN.fb.fill(C(0x0b0e15));
  REN.zb.fill(1e9);

  for (let i = 0; i < REN.geo.length; i++) drawQuadGeo(REN.geo[i]);
  for (let i = 0; i < REN.dyn.length; i++) drawQuadGeo(REN.dyn[i]);

  // sprites sorted far -> near so soft alpha layers stack plausibly
  const camx = c.x, camy = c.y, camz = c.z;
  const list = REN.sprites.slice();
  for (const s of list) {
    const dx = s.x - camx, dy = s.y - camy, dz = s.z - camz;
    s._d = dx * CFX + dy * CFY + dz * CFZ;
  }
  list.sort((a, b) => b._d - a._d);
  for (let i = 0; i < list.length; i++) if (list[i]._d > -2) drawSprite(list[i]);

  postProcess();
}

function postProcess() {
  const fb = REN.fb, vig = REN.vig, n = fb.length;
  for (let i = 0; i < n; i++) {
    const v = vig[i];
    if (v >= 0.999) continue;
    const d = fb[i];
    let r = (d & 255) * v, g = ((d >> 8) & 255) * v, b = ((d >> 16) & 255) * v;
    fb[i] = (0xFF000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
  }
}

// ------------------------------------------------------------------ HUD ----
// The HUD draws into the same framebuffer after post, so it stays crisp.
function hRect(x, y, w, h, hex, alpha) {
  const k = REN.S;
  if (k !== 1) { x *= k; y *= k; w *= k; h *= k; }
  const buf = REN.hud;
  if (alpha === undefined || alpha >= 1) { bRect(buf, x, y, w, h, C(hex)); return; }
  // manual alpha rect
  const c = C(hex), a = alpha;
  const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0);
  const x1 = Math.min(buf.w, (x + w) | 0), y1 = Math.min(buf.h, (y + h) | 0);
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
    const o = yy * buf.w + xx, d = buf.d[o];
    const dr = d & 255, dg = (d >> 8) & 255, db = (d >> 16) & 255;
    buf.d[o] = (0xFF000000
      | (((db + ((c >> 16 & 255) - db) * a) | 0) << 16)
      | (((dg + ((c >> 8 & 255) - dg) * a) | 0) << 8)
      | ((dr + ((c & 255) - dr) * a) | 0)) >>> 0;
  }
}
function hFrame(x, y, w, h, hex) {
  const k = REN.S;
  bFrame(REN.hud, Math.round(x * k), Math.round(y * k), Math.round(w * k), Math.round(h * k), C(hex));
}
function hText(str, x, y, scale, hex, shadow = true) {
  const k = REN.S;
  drawText(REN.hud, str, Math.round(x * k), Math.round(y * k), scale * k, C(hex), shadow ? {} : { shadow: 0 });
}
function hTextC(str, cx, y, scale, hex, shadow = true) {
  hText(str, Math.round(cx - textWidth(str, scale) / 2), y, scale, hex, shadow);
}
function hTextR(str, rx, y, scale, hex, shadow = true) {
  hText(str, Math.round(rx - textWidth(str, scale)), y, scale, hex, shadow);
}
function hSprite(tex, x, y, scale = 1, alpha = 1) {
  const k = REN.S;
  x *= k; y *= k; scale = scale * k;
  const buf = REN.hud;
  for (let sy = 0; sy < tex.h; sy++) for (let sx = 0; sx < tex.w; sx++) {
    const c = tex.d[sy * tex.w + sx];
    const a = ((c >>> 24) & 255) / 255 * alpha;
    if (a <= 0.01) continue;
    for (let yy = 0; yy < scale; yy++) for (let xx = 0; xx < scale; xx++) {
      const px = x + sx * scale + xx, py = y + sy * scale + yy;
      if (px < 0 || py < 0 || px >= buf.w || py >= buf.h) continue;
      const o = py * buf.w + px, d = buf.d[o];
      const dr = d & 255, dg = (d >> 8) & 255, db = (d >> 16) & 255;
      buf.d[o] = (0xFF000000
        | (((db + ((c >> 16 & 255) - db) * a) | 0) << 16)
        | (((dg + ((c >> 8 & 255) - dg) * a) | 0) << 8)
        | ((dr + ((c & 255) - dr) * a) | 0)) >>> 0;
    }
  }
}
function hBar(x, y, w, h, frac, fg, bg, border) {
  hRect(x, y, w, h, bg);
  const fw = Math.round(w * clamp(frac, 0, 1));
  if (fw > 0) hRect(x, y, fw, h, fg);
  if (border !== undefined) hFrame(x - 1, y - 1, w + 2, h + 2, border);
}
