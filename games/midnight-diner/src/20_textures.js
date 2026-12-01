// ---------------------------------------------------------------------------
// Procedural art: textures, icons, characters. Everything is drawn from code
// with the shared palette - no external image assets.
// ---------------------------------------------------------------------------

function hash2(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function mkTex(w, h, draw) {
  const t = { w, h, d: new Uint32Array(w * h) };
  draw(t);
  buildMips(t);
  return t;
}

// Box-filtered mip chain; the rasteriser picks a level per triangle so floors
// and walls stop shimmering at grazing angles.
function buildMips(t) {
  t.mips = [{ w: t.w, h: t.h, d: t.d }];
  let cur = t.mips[0];
  while (cur.w > 1 && cur.h > 1 && t.mips.length < 5) {
    const nw = Math.max(1, cur.w >> 1), nh = Math.max(1, cur.h >> 1);
    const nd = new Uint32Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const o0 = (y * 2) * cur.w + x * 2;
      const a = cur.d[o0], b = cur.d[o0 + 1], c = cur.d[o0 + cur.w], d = cur.d[o0 + cur.w + 1];
      const r = (((a & 255) + (b & 255) + (c & 255) + (d & 255)) >> 2);
      const g = ((((a >> 8) & 255) + ((b >> 8) & 255) + ((c >> 8) & 255) + ((d >> 8) & 255)) >> 2);
      const bb = ((((a >> 16) & 255) + ((b >> 16) & 255) + ((c >> 16) & 255) + ((d >> 16) & 255)) >> 2);
      nd[y * nw + x] = (0xFF000000 | (bb << 16) | (g << 8) | r) >>> 0;
    }
    cur = { w: nw, h: nh, d: nd };
    t.mips.push(cur);
  }
}

// Local helper: hex + shade written straight into a texture buffer.
function tRect(t, x, y, w, h, hex) {
  const c = C(hex);
  for (let yy = Math.max(0, y); yy < Math.min(t.h, y + h); yy++)
    for (let xx = Math.max(0, x); xx < Math.min(t.w, x + w); xx++)
      t.d[yy * t.w + xx] = c;
}
function tPix(t, x, y, hex) {
  if (x < 0 || y < 0 || x >= t.w || y >= t.h) return;
  t.d[y * t.w + x] = C(hex);
}

const TEX = {};

// --- diner floor: cream field tiles with red accents ----------------------
TEX.floor = mkTex(32, 32, (t) => {
  // classic diner checker: toasted cream against tomato, thin worn grout
  const cell = 16;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const cx = (x / cell) | 0, cy = (y / cell) | 0;
      const gx = x % cell, gy = y % cell;
      let hex = (cx + cy) % 2 === 0 ? 0xf0dfba : 0xa83c28;
      if (gx === 0 || gy === 0) hex = 0xc9b48f;
      else {
        const n = hash2(x, y, 3) * 0.09 - 0.045;
        hex = shadeHex(hex, 1 + n);
        if (gx === 1 || gy === 1) hex = shadeHex(hex, 1.07);
        if (gx === cell - 1 || gy === cell - 1) hex = shadeHex(hex, 0.9);
        if (hash2(x, y, 31) > 0.972) hex = shadeHex(hex, 0.86);   // scuff
      }
      tPix(t, x, y, hex);
    }
  }
});

// --- kitchen floor: grey quarry tile --------------------------------------
TEX.floorKitchen = mkTex(32, 32, (t) => {
  // warm quarry tile, greasy sheen in the corners
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const gx = x % 16, gy = y % 16;
    let hex = ((x >> 4) + (y >> 4)) % 2 ? 0x7b6152 : 0x6e5546;
    if (gx === 0 || gy === 0) hex = 0xc2ac8b;
    else if (gx < 2 || gy < 2) hex = shadeHex(hex, 1.1);
    else if (gx > 13 || gy > 13) hex = shadeHex(hex, 0.92);
    const n = hash2(x, y, 9);
    if (n > 0.955) hex = shadeHex(hex, 0.82);
    tPix(t, x, y, hex);
  }
});

// --- mint subway tile (kitchen backsplash + dining wainscot) --------------
TEX.tile = mkTex(32, 32, (t) => {
  // cream subway tile with a teal-dark grout: the backsplash everywhere
  for (let y = 0; y < 32; y++) {
    const row = (y / 8) | 0;
    for (let x = 0; x < 32; x++) {
      const off = row % 2 ? 8 : 0;
      const gx = (x + off) % 16, gy = y % 8;
      let hex = 0xeadcc0;
      if (gx === 0 || gy === 0) hex = 0x6d6152;
      else if (gy === 1) hex = 0xfff4dd;
      else if (gy === 6 || gy === 7) hex = shadeHex(hex, 0.93);
      else if (gx === 1) hex = shadeHex(hex, 1.04);
      tPix(t, x, y, hex);
    }
  }
});

// --- dining wall: cream with teal pinstripes ------------------------------
TEX.wall = mkTex(32, 32, (t) => {
  // warm cream paper with a mustard pinstripe and a faint woven tooth
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let hex = PAL.cream;
    if (x % 16 === 0) hex = 0xd9ab52;          // soft mustard pinstripe
    else if (x % 16 === 1) hex = 0xe9d4ab;
    else if (x % 16 === 8) hex = 0xefdcb6;
    else if (x % 16 === 9) hex = 0xf7e8cb;
    const n = hash2(x, y, 5) * 0.05 - 0.025;
    if (hash2(x, y, 12) > 0.93) hex = shadeHex(hex, 0.97);
    tPix(t, x, y, shadeHex(hex, 1 + n));
  }
});

// --- counter top: warm planks --------------------------------------------
TEX.wood = mkTex(32, 32, (t) => {
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let hex = PAL.wood;
    if (y % 8 === 0) hex = PAL.wood3;
    else {
      const grain = hash2((x / 3) | 0, y, 11);
      hex = shadeHex(PAL.wood, 0.86 + grain * 0.26);
      if ((y % 8 === 1) || (y % 8 === 2)) hex = shadeHex(hex, 1.1);
    }
    tPix(t, x, y, hex);
  }
});

// --- brushed stainless ---------------------------------------------------
TEX.steel = mkTex(32, 32, (t) => {
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const streak = hash2(0, y, 17) * 0.16 - 0.08;
    let hex = shadeHex(PAL.steel, 0.92 + streak + Math.sin(y * 1.7) * 0.03);
    if (y % 16 === 0) hex = shadeHex(hex, 0.72);
    tPix(t, x, y, hex);
  }
});

// --- ceiling: acoustic panels -------------------------------------------
TEX.ceiling = mkTex(32, 32, (t) => {
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let hex = 0xe9dfc8;
    if (x % 16 === 0 || y % 16 === 0) hex = 0xa2957d;
    else if (hash2(x, y, 21) > 0.93) hex = 0xc7bba0;
    else if (x % 16 === 1 || y % 16 === 1) hex = 0xf3ead6;
    tPix(t, x, y, hex);
  }
});

// --- window: night street ------------------------------------------------
TEX.night = mkTex(64, 64, (t) => {
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const sky = mixHex(0x121e33, 0x243a58, clamp((y / 64) * 1.4, 0, 1));
    tPix(t, x, y, sky);
  }
  // stars
  for (let i = 0; i < 18; i++) {
    const x = (hash2(i, 1, 31) * 64) | 0, y = (hash2(i, 2, 31) * 22) | 0;
    tPix(t, x, y, hash2(i, 3, 31) > 0.6 ? 0xdfe8ff : 0x8fa2c4);
  }
  // far buildings
  const buildings = [[0, 30, 12, 34], [10, 22, 16, 42], [24, 34, 11, 30], [34, 26, 14, 38], [46, 36, 18, 28]];
  for (const [bx, by, bw, bh] of buildings) {
    for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
      if (x >= 64 || y >= 64) continue;
      const lit = hash2((x / 2) | 0, (y / 3) | 0, bx) > 0.84;
      tPix(t, x, y, lit ? 0x9a7c46 : 0x111a29);
    }
  }
  // street lamp glow
  for (let y = 44; y < 64; y++) for (let x = 8; x < 22; x++) {
    const dx = (x - 15) / 7, dy = (y - 50) / 12;
    const d = dx * dx + dy * dy;
    if (d < 1) tPix(t, x, y, mixHex(0x141d2e, 0xffcf7a, (1 - d) * 0.55));
  }
});

// --- menu board ----------------------------------------------------------
TEX.menu = mkTex(64, 32, (t) => {
  tRect(t, 0, 0, 64, 32, 0x1f3230);
  tRect(t, 0, 0, 64, 1, 0x3d5a52);
  tRect(t, 0, 31, 64, 1, 0x142220);
  const chalk = 0xe8e0c8, dim = 0x9fb0a2;
  drawText(t, 'TODAY', 18, 3, 1, C(chalk), { shadow: 0 });
  tRect(t, 8, 12, 46, 1, 0x6f8478);
  drawText(t, 'BURGER  5', 6, 16, 1, C(chalk), { shadow: 0 });
  drawText(t, 'FRIES   3', 6, 24, 1, C(chalk), { shadow: 0 });
  tRect(t, 46, 16, 12, 1, 0x6f8478);
  drawText(t, 'SODA', 4, 8, 1, C(dim), { shadow: 0 });
});

// --- red vinyl booth -----------------------------------------------------
TEX.vinyl = mkTex(32, 32, (t) => {
  // tufted booth vinyl: deep tomato with button dimples
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let hex = 0xa8402c;
    const dx = x % 16, dy = y % 16;
    const d = Math.hypot(dx - 8, dy - 8);
    if (d > 7.2) hex = 0x6d2418;
    else if (d < 1.2) hex = 0x5a1c12;
    else if (d < 2.4) hex = shadeHex(hex, 1.16);
    else if (d > 6.2) hex = shadeHex(hex, 0.88);
    const n = hash2(x, y, 41) * 0.05 - 0.02;
    tPix(t, x, y, shadeHex(hex, 1 + n));
  }
});

// --- neon sign face (drawn with the bitmap font, glows additively) -------
TEX.neon = mkTex(128, 32, (t) => {
  drawText(t, 'DINER', 10, 6, 3, C(0xff77a8), { shadow: 0 });
  drawText(t, 'OPEN 24H', 12, 25, 1, C(0xffc7dd), { shadow: 0 });
});

// --- soft radial glow (additive sprites: lamps, steam, coins) ------------
TEX.glow = mkTex(32, 32, (t) => {
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const dx = (x - 15.5) / 16, dy = (y - 15.5) / 16;
    const d = Math.sqrt(dx * dx + dy * dy);
    const a = clamp(1 - d, 0, 1);
    const alpha = Math.round(Math.pow(a, 2.1) * 255);
    t.d[y * 32 + x] = (alpha << 24) | 0x00EAD9C0;
  }
});
TEX.dot = mkTex(8, 8, (t) => {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const dx = x - 3.5, dy = y - 3.5;
    const d = Math.sqrt(dx * dx + dy * dy) / 4;
    const alpha = Math.round(clamp(1 - d, 0, 1) * 255);
    t.d[y * 8 + x] = (alpha << 24) | 0x00FFFFFF;
  }
});

// ---------------------------------------------------------------- icons ----
function mkIcon(w, h, draw) { return mkTex(w, h, draw); }

const ICON = {};
ICON.burger = mkIcon(16, 16, (t) => {
  const bun = PAL.bun, bunHi = 0xf0b56e, bunLo = PAL.bun2;
  for (let x = 2; x < 14; x++) {
    const d = Math.abs(x - 8) / 6;
    const top = 1 + Math.round(d * d * 3);
    tPix(t, x, top, bunHi); tPix(t, x, top + 1, bun); tPix(t, x, top + 2, bun);
    tPix(t, x, top + 3, bunLo);
  }
  for (let x = 2; x < 14; x++) tPix(t, x, 6, PAL.lettuce);
  for (let x = 2; x < 14; x++) tPix(t, x, 7, 0x5f8f38);
  for (let x = 2; x < 14; x++) tPix(t, x, 8, PAL.cheese);
  for (let x = 2; x < 14; x++) { tPix(t, x, 9, PAL.patty); tPix(t, x, 10, 0x532a18); }
  for (let x = 2; x < 14; x++) tPix(t, x, 11, bunLo);
  for (let x = 2; x < 14; x++) tPix(t, x, 12, bun);
  for (let x = 3; x < 13; x++) tPix(t, x, 13, bunLo);
  tPix(t, 5, 2, 0xffe6b8); tPix(t, 9, 2, 0xffe6b8); tPix(t, 7, 4, 0xffe6b8); tPix(t, 11, 4, 0xffe6b8);
});
ICON.fries = mkIcon(16, 16, (t) => {
  const stick = PAL.fries, stickLo = 0xd8a83f;
  for (let i = 0; i < 5; i++) {
    const x = 4 + i * 2;
    const top = 1 + (i % 2) * 2;
    for (let y = top; y < 9; y++) tPix(t, x, y, i % 2 ? stick : stickLo);
  }
  for (let y = 7; y < 15; y++) {
    const inset = Math.round((y - 7) / 7);
    for (let x = 3 + inset; x < 13 - inset; x++) tPix(t, x, y, y < 9 ? PAL.cup : shadeHex(PAL.cup, 0.82));
  }
  for (let y = 8; y < 13; y++) tPix(t, 7, y, 0xf2e3c8);
  tPix(t, 8, 8, 0xf2e3c8); tPix(t, 7, 13, 0xf2e3c8); tPix(t, 8, 14, 0xf2e3c8);
});
ICON.drink = mkIcon(16, 16, (t) => {
  tPix(t, 10, 0, 0xf2e3c8); tPix(t, 9, 1, 0xf2e3c8); tPix(t, 8, 2, 0xf2e3c8); tPix(t, 7, 3, 0xf2e3c8);
  for (let x = 3; x < 13; x++) tPix(t, x, 2, 0xe8ddc4);           // lid
  for (let x = 3; x < 13; x++) tPix(t, x, 3, 0xc8bc9f);
  for (let y = 4; y < 15; y++) {
    const inset = Math.round((y - 4) / 6);
    for (let x = 3 + inset; x < 13 - inset; x++) {
      tPix(t, x, y, y < 7 ? 0xf3efe4 : PAL.cup);
    }
  }
  for (let y = 10; y < 14; y++) tPix(t, 8, y, 0xf2e3c8);
});

ICON.heart = mkIcon(9, 8, (t) => {
  const rows = ['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000'];
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < 7; x++) if (rows[y][x] === '1') tPix(t, x + 1, y + 1, PAL.red);
  for (let x = 2; x < 5; x++) tPix(t, x, 1, 0xf27b6b);
});
ICON.coin = mkIcon(9, 9, (t) => {
  for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) {
    const dx = x - 4.5, dy = y - 4.5;
    if (dx * dx + dy * dy < 11) tPix(t, x, y, PAL.gold);
  }
  tPix(t, 3, 2, 0xffe9a8); tPix(t, 4, 2, 0xffe9a8); tPix(t, 2, 3, 0xffe9a8);
  tPix(t, 5, 5, 0xc48f22); tPix(t, 6, 6, 0xc48f22);
});
ICON.star = mkIcon(9, 9, (t) => {
  const rows = ['000010000', '000111000', '111111111', '011111110', '001111100', '011101110', '110000011'];
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < 9; x++) if (rows[y][x] === '1') tPix(t, x, y + 1, PAL.gold);
});

// ------------------------------------------------------------ characters ---
// Pixel people are generated from parameters so the whole cast shares one
// construction: same proportions, same light direction, same outline weight.
const PERSON_W = 32, PERSON_H = 64;

const CUSTOMERS = [
  { shirt: 0x8f6fb5, pants: 0x33384a, skin: PAL.skin1, hair: PAL.hair2, style: 0 },
  { shirt: 0x4d8f9a, pants: 0x4a3a2c, skin: PAL.skin3, hair: PAL.hair1, style: 1 },
  { shirt: 0xc4553f, pants: 0x2c3140, skin: PAL.skin2, hair: PAL.hair3, style: 2 },
  { shirt: 0x3f6f8f, pants: 0x5a4a3a, skin: PAL.skin4, hair: PAL.hair4, style: 3 },
  { shirt: 0xd8b24a, pants: 0x3d4152, skin: PAL.skin1, hair: PAL.hair5, style: 0 },
  { shirt: 0x6a8f5a, pants: 0x3a2f2a, skin: PAL.skin2, hair: PAL.hair1, style: 4 },
];

function makePerson(opts) {
  const { shirt, pants, skin, hair, style = 0, mood = 0, bob = 0, pose = 0 } = opts;
  const t = newBuf(PERSON_W, PERSON_H);         // 32 x 64 px == 1.74 m tall
  const PX = (x, y, hex) => bPix(t, x, y, C(hex));
  const RC = (x, y, w, h, hex) => bRect(t, x, y, w, h, C(hex));
  const EL = (cx2, cy2, rx, ry, hex) => bEllipse(t, cx2, cy2, rx, ry, C(hex));
  const cx = 16;
  const yo = bob ? 0 : 1;
  const skinLo = shadeHex(skin, 0.84);
  const skinHi = shadeHex(skin, 1.06);
  const shirtHi = shadeHex(shirt, 1.12);
  const shirtLo = shadeHex(shirt, 0.76);
  const pantsLo = shadeHex(pants, 0.78);

  // --- legs (y 38..60) + shoes; walking poses lift one foot at a time
  const liftL = pose === 1 ? 3 : 0;
  const liftR = pose === 2 ? 3 : 0;
  const yl = 58 + yo - liftL, yr = 58 + yo - liftR;
  for (let y = 38; y < yl; y++) for (let x = 12; x < 16; x++) PX(x, y, x < 14 ? pants : pantsLo);
  for (let y = 38; y < yr; y++) for (let x = 16; x < 20; x++) PX(x, y, x < 18 ? pants : pantsLo);
  RC(11, yl - 3, 5, 3, shadeHex(pants, 0.92));
  RC(16, yr - 3, 5, 3, shadeHex(pants, 0.82));
  RC(11, yl, 5, 4, 0x2b2420);
  RC(16, yr, 5, 4, 0x231d1a);
  PX(11, yl, 0x4a4038); PX(16, yr, 0x4a4038);

  // --- torso (y 16..39)
  for (let y = 16; y < 39; y++) {
    const widen = y > 22 ? 0 : 1;
    for (let x = 10 - widen; x < 23 + widen; x++) {
      let c = shirt;
      if (x < 13) c = shirtHi;
      else if (x > 19) c = shirtLo;
      PX(x, y, c);
    }
  }
  // collar + button placket + belt
  for (let x = 13; x < 20; x++) PX(x, 16, shadeHex(shirt, 1.18));
  for (let y = 17; y < 26; y++) PX(16, y, shirtLo);
  for (let x = 11; x < 22; x++) PX(x, 38, 0x2e2521);

  // --- arms hanging at the sides
  for (let y = 18; y < 36; y++) {
    RC(8, y, 2, 1, y < 26 ? shirt : skin);
    RC(23, y, 2, 1, y < 26 ? shirtLo : skinLo);
  }
  const armL = pose === 2 ? 3 : 0, armR = pose === 1 ? 3 : 0;
  RC(8, 35 - armL, 2, 3, skin);
  RC(23, 35 - armR, 2, 3, skinLo);

  // --- neck + head (y 6..15)
  RC(15, 13, 3, 4, skinLo);
  EL(cx, 9, 5, 6, skin);
  for (let y = 3; y < 16; y++) for (let x = 11; x < 22; x++) {
    const dx = (x - cx) / 5, dy = (y - 9) / 6;
    if (dx * dx + dy * dy <= 1 && dx > 0.4) PX(x, y, skinLo);
  }
  PX(10, 10, skinLo); PX(21, 10, skinLo);        // ears

  // --- hair styles
  if (style === 0) {                              // short crop
    EL(cx, 5, 5, 4, hair);
    for (let x = 11; x < 22; x++) if (hash2(x, 1, 77) > 0.35) PX(x, 7, hair);
  } else if (style === 1) {                       // bun
    EL(cx, 5, 5, 3, hair);
    EL(cx, 2, 2, 2, hair);
  } else if (style === 2) {                       // long
    EL(cx, 5, 6, 4, hair);
    for (let y = 5; y < 20; y++) { RC(9, y, 2, 1, hair); RC(21, y, 2, 1, hair); }
  } else if (style === 3) {                       // cap
    RC(10, 3, 12, 4, 0x3f6f8f);
    RC(10, 6, 14, 1, 0x2f5570);
    PX(12, 2, 0x5b8fb0); PX(17, 2, 0x5b8fb0);
  } else {                                        // afro
    EL(cx, 5, 7, 5, hair);
    EL(cx, 8, 6, 3, hair);
  }

  // --- face
  const eyeY = 9;
  PX(13, eyeY, PAL.ink); PX(18, eyeY, PAL.ink);
  PX(13, eyeY + 1, PAL.ink); PX(18, eyeY + 1, PAL.ink);
  if (mood === 2) { PX(12, eyeY - 2, PAL.ink); PX(19, eyeY - 2, PAL.ink); PX(13, eyeY - 1, PAL.ink); PX(18, eyeY - 1, PAL.ink); }
  if (mood === 0) RC(15, 12, 2, 1, 0x8a4a3a);
  else if (mood === 1) { RC(14, 12, 4, 1, 0x7a3a2e); PX(13, 11, 0x7a3a2e); PX(18, 11, 0x7a3a2e); }
  else { RC(15, 12, 2, 1, 0x7a3a2e); PX(14, 13, 0x7a3a2e); PX(17, 13, 0x7a3a2e); }
  if (mood === 1) { PX(12, 11, 0xd0836a); PX(19, 11, 0xd0836a); }
  // light from above: a warm rim on the shoulders and head
  for (let x = 10; x < 23; x++) if (hash2(x, 3, 12) > 0.55) PX(x, 16, shadeHex(shirt, 1.22));
  for (let x = 12; x < 21; x++) if (hash2(x, 4, 12) > 0.6) PX(x, 3, shadeHex(hair, 1.18));
  return t;
}

// Seated customer: torso, lap and shins packed low in the canvas so the sprite
// can be drawn from chair height and still read as someone at a table.
function makeSitter(opts) {
  const { shirt, pants, skin, hair, style = 0, bite = 0 } = opts;
  const t = newBuf(PERSON_W, PERSON_H);
  const PX = (x, y, hex) => bPix(t, x, y, C(hex));
  const RC = (x, y, w, h, hex) => bRect(t, x, y, w, h, C(hex));
  const EL = (cx2, cy2, rx, ry, hex) => bEllipse(t, cx2, cy2, rx, ry, C(hex));
  const cx = 16;
  const skinLo = shadeHex(skin, 0.84);
  const shirtHi = shadeHex(shirt, 1.12);
  const shirtLo = shadeHex(shirt, 0.76);
  const pantsLo = shadeHex(pants, 0.78);

  // shins + shoes on the floor
  for (let y = 53; y < 61; y++) {
    for (let x = 12; x < 16; x++) PX(x, y, x < 14 ? pants : pantsLo);
    for (let x = 16; x < 20; x++) PX(x, y, x < 18 ? pants : pantsLo);
  }
  RC(11, 60, 5, 3, 0x2b2420);
  RC(16, 60, 5, 3, 0x231d1a);
  // lap: thighs running forward
  RC(9, 46, 14, 8, pants);
  for (let x = 9; x < 23; x++) PX(x, 46, shadeHex(pants, 1.08));
  for (let x = 9; x < 23; x++) PX(x, 53, pantsLo);

  // torso
  for (let y = 24; y < 47; y++) {
    const widen = y > 30 ? 0 : 1;
    for (let x = 10 - widen; x < 23 + widen; x++) {
      let c = shirt;
      if (x < 13) c = shirtHi;
      else if (x > 19) c = shirtLo;
      PX(x, y, c);
    }
  }
  for (let x = 13; x < 20; x++) PX(x, 24, shadeHex(shirt, 1.18));
  for (let y = 25; y < 32; y++) PX(16, y, shirtLo);

  // left arm resting on the lap
  for (let y = 28; y < 44; y++) RC(8, y, 2, 1, y < 34 ? shirt : skin);
  RC(8, 44, 2, 3, skin);
  // right arm: elbow on the table, hand up to the mouth when biting
  if (bite) {
    for (let y = 28; y < 34; y++) RC(23, y, 2, 1, y < 32 ? shirt : skin);
    RC(21, 26, 3, 3, skin); PX(21, 25, skinLo);
  } else {
    for (let y = 28; y < 45; y++) RC(23, y, 2, 1, y < 35 ? shirtLo : skinLo);
    RC(23, 45, 2, 3, skinLo);
  }

  // neck + head
  RC(15, 21, 3, 3, skinLo);
  EL(cx, 15, 5, 6, skin);
  for (let y = 9; y < 22; y++) for (let x = 11; x < 22; x++) {
    const dx = (x - cx) / 5, dy = (y - 15) / 6;
    if (dx * dx + dy * dy <= 1 && dx > 0.4) PX(x, y, skinLo);
  }
  PX(10, 16, skinLo); PX(21, 16, skinLo);

  if (style === 0) { EL(cx, 11, 5, 4, hair); for (let x = 11; x < 22; x++) if (hash2(x, 1, 77) > 0.35) PX(x, 13, hair); }
  else if (style === 1) { EL(cx, 11, 5, 3, hair); EL(cx, 8, 2, 2, hair); }
  else if (style === 2) { EL(cx, 11, 6, 4, hair); for (let y = 11; y < 26; y++) { RC(9, y, 2, 1, hair); RC(21, y, 2, 1, hair); } }
  else if (style === 3) { RC(10, 9, 12, 4, 0x3f6f8f); RC(10, 12, 14, 1, 0x2f5570); }
  else { EL(cx, 11, 7, 5, hair); EL(cx, 14, 6, 3, hair); }

  // face: eyes, then chewing or smiling
  PX(13, 15, PAL.ink); PX(18, 15, PAL.ink);
  PX(13, 16, PAL.ink); PX(18, 16, PAL.ink);
  if (bite) RC(15, 19, 3, 2, 0x7a3a2e);
  else RC(15, 19, 2, 1, 0x8a4a3a);
  return t;
}

// Pre-render the cast: neutral idle (2 bob frames), happy, angry.
const PERSON_FRAMES = CUSTOMERS.map((c) => ({
  idle: [makePerson({ ...c, mood: 0, bob: 0 }), makePerson({ ...c, mood: 0, bob: 1 })],
  walk: [makePerson({ ...c, mood: 0, bob: 0, pose: 1 }), makePerson({ ...c, mood: 0, bob: 1, pose: 2 })],
  sit: [makeSitter({ ...c, bite: 0 }), makeSitter({ ...c, bite: 1 })],
  happy: makePerson({ ...c, mood: 1, bob: 1 }),
  angry: makePerson({ ...c, mood: 2, bob: 0 }),
}));

// ------------------------------------------------- dynamic sprite buffers --
// Sprite sampling uses power-of-two masks, so dynamic sprites live in a padded
// buffer and remember their real content size (cw/ch) for UV mapping.
function makeSpriteBuf(w, h) {
  const pw = 1 << Math.ceil(Math.log2(Math.max(1, w)));
  const ph = 1 << Math.ceil(Math.log2(Math.max(1, h)));
  const b = newBuf(pw, ph);
  b.cw = w; b.ch = h;
  return b;
}

// A word or number rendered as a billboard: crisp pixel text in world space.
function textBillboard(str, hex, scale = 2, pxSize = 0.012) {
  const cw = Math.max(3, textWidth(str, scale) + 2), ch = GLYPH_H * scale + 2;
  const b = makeSpriteBuf(cw, ch);
  drawText(b, str, 1, 1, scale, C(hex), { shadowColor: C(0x0a0806) });
  return { tex: b, w: cw * pxSize, h: ch * pxSize };
}
