// ---------------------------------------------------------------------------
// The diner itself: room shell, counter, three stations, dining room, lights.
// Built once at load and baked (lighting/uvs) into static quads.
// ---------------------------------------------------------------------------

const ROOM = { x0: -6.2, x1: 6.2, z0: -8.1, z1: 6.4, h: 3.3 };
const COUNTER = { x0: -5.8, x1: 5.8, z0: -4.6, z1: -4.05, top: 1.06 };
const AISLE = { z0: -6.15, z1: -4.95, x0: -5.15, x1: 5.15 };

const STATIONS = [
  { id: 'grill', name: 'GRILL', item: 'burger', x: -3.0, z: -7.35, y: 0.95, label: 'HOLD TO COOK' },
  { id: 'fryer', name: 'FRYER', item: 'fries', x: 0.0, z: -7.4, y: 1.0, label: 'HOLD TO FRY' },
  { id: 'fountain', name: 'SODA', item: 'drink', x: 3.0, z: -7.45, y: 1.15, label: 'HOLD TO POUR' },
];
const SLOTS = [
  { x: -2.6, z: -3.42 },
  { x: 0.0, z: -3.42 },
  { x: 2.6, z: -3.42 },
];

// materials (uvScale = world metres per texture repeat)
const MAT = {
  floor: matTex(TEX.floor, 1 / 0.8),
  floorK: matTex(TEX.floorKitchen, 1 / 1.2),
  tile: matTex(TEX.tile, 3),
  wall: matTex(TEX.wall, 2.4),   // fine pinstripe, ~10 cm apart
  ceil: matTex(TEX.ceiling, 1 / 1.6),
  wood: matTex(TEX.wood, 1),
  steel: matTex(TEX.steel, 1.6),
  vinyl: matTex(TEX.vinyl, 1.25),
  night: matTex(TEX.night, 1.15, { e: true }),
  chrome: matFlat(PAL.chrome),
  chromeDark: matFlat(PAL.steel2),
  darkMetal: matFlat(PAL.steel3),
  red: matFlat(PAL.red),
  red2: matFlat(PAL.red2),
  red3: matFlat(PAL.red3),
  cream: matFlat(PAL.cream),
  cream2: matFlat(PAL.cream2),
  teal: matFlat(PAL.teal),
  teal2: matFlat(PAL.teal2),
  ink: matFlat(PAL.ink),
  woodDark: matFlat(PAL.wood3),
  wood2: matFlat(PAL.wood2),
  gold: matFlat(PAL.gold),
  white: matFlat(PAL.white),
  black: matFlat(0x1a1614),
  glowWarm: matFlat(0xffd9a0, { e: true }),
  glowCool: matFlat(0xd8ecff, { e: true }),
  glowPink: matFlat(0xff8fbb, { e: true }),
};

// Wallpaper/vinyl/tile UVs in world metres so the pattern continues across every
// quad on a wall, and matches the phase buildBox() uses for the walls behind
// them: u runs along the wall, v runs up the wall.
function wallUV(a0, a1, y0, y1) {
  return [a0, y0, a1, y0, a1, y1, a0, y1];
}

function boxAt(cx, cz, w, h, d, mats, y0 = 0) {
  buildBox(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, mats);
}

function floorGrid(x0, z0, x1, z1, mat, step = 2) {
  for (let x = x0; x < x1 - 0.001; x += step) {
    for (let z = z0; z < z1 - 0.001; z += step) {
      const xe = Math.min(x + step, x1), ze = Math.min(z + step, z1);
      buildQuad([[x, 0, z], [xe, 0, z], [xe, 0, ze], [x, 0, ze]], mat,
        { n: [0, 1, 0], uv: [x * mat.uvScale, z * mat.uvScale, xe * mat.uvScale, z * mat.uvScale, xe * mat.uvScale, ze * mat.uvScale, x * mat.uvScale, ze * mat.uvScale] });
    }
  }
}
function ceilGrid(x0, z0, x1, z1, mat, step = 2) {
  for (let x = x0; x < x1 - 0.001; x += step) {
    for (let z = z0; z < z1 - 0.001; z += step) {
      const xe = Math.min(x + step, x1), ze = Math.min(z + step, z1);
      buildQuad([[x, ROOM.h, ze], [xe, ROOM.h, ze], [xe, ROOM.h, z], [x, ROOM.h, z]], mat,
        { n: [0, -1, 0], uv: [x * mat.uvScale, -z * mat.uvScale, xe * mat.uvScale, -z * mat.uvScale, xe * mat.uvScale, -ze * mat.uvScale, x * mat.uvScale, -ze * mat.uvScale] });
    }
  }
}

// A lamp/sign light with its visible fitting.
function pendantLamp(x, z, y = 2.55) {
  addLight(x, y, z, 0xffc98a, 1.15, 7.5);
  boxAt(x, z, 0.05, ROOM.h - y - 0.22, 0.05, MAT.darkMetal, y + 0.22); // cord
  buildBox(x - 0.34, y - 0.02, z - 0.34, x + 0.34, y + 0.18, z + 0.34, { all: MAT.steel, top: MAT.darkMetal, bottom: MAT.glowWarm });
  addSprite(x, y - 0.02, z, 1.5, 1.5, TEX.glow, { add: true, tint: 0xffbe78, flat: true, alpha: 0.55 });
  addSprite(x, y - 0.5, z, 2.6, 2.6, TEX.glow, { add: true, tint: 0xffa860, flat: true, alpha: 0.18 });
}

const SKY = [];          // window/sky panes recoloured by the time of day
const SEATS = [];        // chair/booth positions customers sit at to eat

function buildWorld() {
  SKY.length = 0;
  G._dayQ = -1;                  // force the daylight pass to repaint the new quads
  REN.geo.length = 0;
  REN.dyn.length = 0;
  REN.sprites.length = 0;
  LIGHTS.length = 0;

  // ---------------------------------------------------------------- lights --
  addLight(-3.6, 2.5, -1.0, 0xffc281, 1.5, 6.4);
  addLight(3.6, 2.5, -1.0, 0xffc281, 1.5, 6.4);
  addLight(-3.6, 2.5, 2.2, 0xffc281, 1.5, 6.4);
  addLight(3.6, 2.5, 2.2, 0xffc281, 1.5, 6.4);
  addLight(-3.0, 2.95, -6.6, 0xdcecff, 1.35, 5.6);  // kitchen strip lights
  addLight(0.0, 2.95, -6.6, 0xdcecff, 1.3, 5.6);
  addLight(3.0, 2.95, -6.6, 0xdcecff, 1.35, 5.6);
  addLight(0.0, 2.6, -1.36, 0xff7fb0, 0.5, 6.0);      // neon spill
  addLight(0.0, 1.9, 6.0, 0x8fb6ff, 0.5, 9.0);        // street light through window
  addLight(-4.0, 1.2, 4.5, 0xffb87a, 0.4, 6.0);       // dining fill
  addLight(4.5, 1.2, 4.5, 0xffb87a, 0.4, 6.0);
  addLight(0.0, 1.4, -4.3, 0xffd2a0, 0.35, 4.0);      // hot lamp over the counter

  // ----------------------------------------------------------------- shell --
  floorGrid(ROOM.x0, ROOM.z0, ROOM.x1, -4.6, MAT.floorK, 2);
  floorGrid(ROOM.x0, -4.6, ROOM.x1, ROOM.z1, MAT.floor, 1.6);  // finer tiles: rounder light pools
  ceilGrid(ROOM.x0, ROOM.z0, ROOM.x1, ROOM.z1, MAT.ceil, 2);

  // back wall (kitchen) - tiled
  buildBox(ROOM.x0 - 0.3, 0, ROOM.z0 - 0.3, ROOM.x1 + 0.3, ROOM.h, ROOM.z0, { front: MAT.tile, all: MAT.ink });
  // side walls (kitchen half tiled, dining half wallpapered)
  buildBox(ROOM.x0 - 0.3, 0, ROOM.z0, ROOM.x0, ROOM.h, -4.6, { right: MAT.tile, all: MAT.ink });
  buildBox(ROOM.x0 - 0.3, 0, -4.6, ROOM.x0, ROOM.h, ROOM.z1, { right: MAT.wall, all: MAT.ink });
  buildBox(ROOM.x1, 0, ROOM.z0, ROOM.x1 + 0.3, ROOM.h, ROOM.z1, { left: MAT.wall, all: MAT.ink });

  // dining side of the left wall gets wallpaper above a vinyl wainscot
  buildQuad([[ROOM.x0 + 0.01, 1.15, -4.6], [ROOM.x0 + 0.01, 1.15, ROOM.z1], [ROOM.x0 + 0.01, 1.75, ROOM.z1], [ROOM.x0 + 0.01, 1.75, -4.6]],
    MAT.wall, { n: [1, 0, 0], uv: wallUV(-4.6, ROOM.z1, 1.15, 1.75) });
  buildQuad([[ROOM.x0 + 0.012, 1.75, -4.6], [ROOM.x0 + 0.012, 1.75, ROOM.z1], [ROOM.x0 + 0.012, 2.55, ROOM.z1], [ROOM.x0 + 0.012, 2.55, -4.6]],
    MAT.wall, { n: [1, 0, 0], uv: wallUV(-4.6, ROOM.z1, 1.75, 2.55) });
  buildQuad([[ROOM.x0 + 0.014, 0.0, -4.6], [ROOM.x0 + 0.014, 0.0, ROOM.z1], [ROOM.x0 + 0.014, 1.15, ROOM.z1], [ROOM.x0 + 0.014, 1.15, -4.6]],
    MAT.vinyl, { n: [1, 0, 0], uv: wallUV(-4.6, ROOM.z1, 0, 1.15) });
  buildBox(ROOM.x0 + 0.02, 1.12, -4.6, ROOM.x0 + 0.1, 1.2, ROOM.z1, { all: MAT.chrome });
  buildBox(ROOM.x0 + 0.02, 0.0, -4.6, ROOM.x0 + 0.1, 0.18, ROOM.z1, { all: MAT.woodDark });

  // right wall: wallpaper + a row of framed pictures
  buildQuad([[ROOM.x1 - 0.01, 0, -4.6], [ROOM.x1 - 0.01, 0, ROOM.z1], [ROOM.x1 - 0.01, 2.6, ROOM.z1], [ROOM.x1 - 0.01, 2.6, -4.6]],
    MAT.wall, { n: [-1, 0, 0], uv: wallUV(-4.6, ROOM.z1, 0, 2.6) });
  for (let i = 0; i < 3; i++) {
    const z = -2.2 + i * 2.3;
    buildBox(ROOM.x1 - 0.12, 1.55, z, ROOM.x1 - 0.02, 2.2, z + 1.0, { all: MAT.woodDark, left: MAT.wood });
    buildQuad([[ROOM.x1 - 0.125, 1.62, z + 0.08], [ROOM.x1 - 0.125, 1.62, z + 0.92], [ROOM.x1 - 0.125, 2.13, z + 0.92], [ROOM.x1 - 0.125, 2.13, z + 0.08]],
      i === 1 ? matFlat(0x4a7f8f, { e: true }) : matFlat(0xc9b48a),
      { n: [-1, 0, 0], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }

  // front wall with night windows + door
  const zf = ROOM.z1;
  buildBox(ROOM.x0, 0, zf, ROOM.x1, 0.85, zf + 0.3, { back: MAT.cream2, all: MAT.ink });
  buildBox(ROOM.x0, 2.55, zf, ROOM.x1, ROOM.h, zf + 0.3, { back: MAT.wall, all: MAT.ink });
  const mullions = [-6.2, -3.3, -0.5, 2.3, 3.45, 4.95, 6.2];
  for (const mx of mullions) buildBox(mx - 0.08, 0.85, zf, mx + 0.08, 2.55, zf + 0.3, { all: MAT.cream2, back: MAT.cream });
  for (let i = 0; i < 3; i++) {
    const x0 = mullions[i] + 0.08, x1 = mullions[i + 1] - 0.08;
    const uo = i * 0.42;
    buildQuad([[x0, 0.85, zf + 0.14], [x1, 0.85, zf + 0.14], [x1, 2.55, zf + 0.14], [x0, 2.55, zf + 0.14]],
      MAT.night, { n: [0, 0, -1], uv: [uo, 1, uo + 0.55, 1, uo + 0.55, 0, uo, 0] });
    // reflection streak on the glass
    buildQuad([[x0 + 0.08, 2.4, zf + 0.12], [x0 + 0.5, 0.9, zf + 0.12], [x0 + 0.62, 0.9, zf + 0.12], [x0 + 0.2, 2.4, zf + 0.12]],
      matFlat(0x9fc4e0, { e: true }), { n: [0, 0, -1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }
  // wall panel between the last window bay and the door
  buildBox(2.38, 0.85, zf, 3.45, 2.55, zf + 0.3, { back: MAT.wall, all: MAT.ink });
  buildBox(2.55, 1.25, zf + 0.02, 3.3, 2.05, zf + 0.06, { back: MAT.woodDark, all: MAT.ink });
  buildQuad([[2.6, 1.3, zf + 0.005], [3.25, 1.3, zf + 0.005], [3.25, 2.0, zf + 0.005], [2.6, 2.0, zf + 0.005]],
    matFlat(0x3f6f7a, { e: true }), { n: [0, 0, -1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  // door
  buildQuad([[3.53, 0.02, zf + 0.12], [4.87, 0.02, zf + 0.12], [4.87, 2.45, zf + 0.12], [3.53, 2.45, zf + 0.12]],
    MAT.night, { n: [0, 0, -1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  buildBox(3.45, 0, zf + 0.1, 3.53, 2.5, zf + 0.2, { all: MAT.chrome });
  buildBox(4.87, 0, zf + 0.1, 4.95, 2.5, zf + 0.2, { all: MAT.chrome });
  buildBox(3.45, 2.4, zf + 0.1, 4.95, 2.5, zf + 0.2, { all: MAT.chrome });
  buildBox(3.6, 0, zf + 0.1, 4.8, 0.25, zf + 0.25, { all: MAT.chromeDark });
  buildBox(4.55, 1.0, zf + 0.08, 4.62, 1.5, zf + 0.14, { all: MAT.gold });   // handle

  // ----------------------------------------------------------------- counter --
  const c = COUNTER;
  buildBox(c.x0, 0, c.z0, c.x1, c.top - 0.08, c.z1, { all: MAT.red2, back: MAT.red3, front: MAT.red });
  buildBox(c.x0 - 0.08, c.top - 0.08, c.z0 - 0.02, c.x1 + 0.08, c.top, c.z1 + 0.06, { all: MAT.wood, top: MAT.wood, front: MAT.chrome });
  buildBox(c.x0 - 0.09, c.top - 0.16, c.z1 + 0.03, c.x1 + 0.09, c.top - 0.11, c.z1 + 0.07, { all: MAT.chrome });
  buildBox(c.x0 - 0.06, 0.04, c.z1 + 0.02, c.x1 + 0.06, 0.14, c.z1 + 0.06, { all: MAT.chrome });
  // counter-top props (kept near the middle so they read from the aisle)
  // register: base, angled screen, key pad
  boxAt(-1.45, -4.3, 0.34, 0.06, 0.3, { all: MAT.chromeDark }, c.top);
  buildBox(-1.62, c.top + 0.06, -4.44, -1.28, c.top + 0.2, -4.2, { all: MAT.steel, front: MAT.chrome });
  buildBox(-1.6, c.top + 0.2, -4.42, -1.3, c.top + 0.34, -4.32, { all: MAT.darkMetal });
  buildQuad([[-1.57, c.top + 0.23, -4.31], [-1.33, c.top + 0.23, -4.31], [-1.33, c.top + 0.32, -4.31], [-1.57, c.top + 0.32, -4.31]],
    matFlat(0x2f6f52, { e: true }), { n: [0, 0, 1], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) boxAt(-1.54 + k * 0.09, -4.3, 0.04, 0.03, 0.04, { all: MAT.cream2 }, c.top + 0.07 + i * 0.035);
  // service bell
  buildBox(0.52, c.top, -4.34, 0.68, c.top + 0.02, -4.22, { all: MAT.wood3 });
  buildBox(0.55, c.top + 0.02, -4.32, 0.65, c.top + 0.09, -4.24, { all: MAT.gold, top: MAT.chrome });
  // napkin holder
  buildBox(-0.3, c.top, -4.38, -0.08, c.top + 0.14, -4.2, { all: MAT.chrome, top: MAT.cream2 });
  buildBox(-0.28, c.top + 0.13, -4.36, -0.1, c.top + 0.16, -4.22, { all: MAT.white });
  // condiment trio
  for (let i = 0; i < 3; i++) {
    boxAt(1.12 + i * 0.11, -4.3, 0.06, 0.16, 0.06, { all: i === 0 ? MAT.red : i === 1 ? MAT.white : MAT.darkMetal }, c.top);
    boxAt(1.12 + i * 0.11, -4.3, 0.03, 0.03, 0.03, { all: MAT.chrome }, c.top + 0.16);
  }
  // menu card stand + tip jar
  buildBox(2.0, c.top, -4.36, 2.16, c.top + 0.03, -4.24, { all: MAT.wood3 });
  buildQuad([[2.0, c.top + 0.03, -4.3], [2.16, c.top + 0.03, -4.3], [2.16, c.top + 0.16, -4.36], [2.0, c.top + 0.16, -4.36]],
    MAT.cream2, { n: [0, 0, 1], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  buildBox(-2.1, c.top, -4.34, -1.94, c.top + 0.12, -4.22, { all: MAT.wood3, top: MAT.chrome });
  // ticket rail under the counter lip
  buildBox(-2.6, c.top - 0.2, c.z1 + 0.01, 2.6, c.top - 0.17, c.z1 + 0.05, { all: MAT.chrome });

  // --------------------------------------------------------------- stations --
  buildStationGrill();
  buildStationFryer();
  buildStationFountain();

  // kitchen back wall dressing: menu board, shelf, hood, hanging utensils
  buildQuad([[-1.15, 2.02, ROOM.z0 + 0.056], [1.15, 2.02, ROOM.z0 + 0.056], [1.15, 2.58, ROOM.z0 + 0.056], [-1.15, 2.58, ROOM.z0 + 0.056]],
    matTex(TEX.menu, 1), { n: [0, 0, 1], uv: [1, 1, 0, 1, 0, 0, 1, 0] });   // sits proud of its frame
  buildBox(-1.21, 1.97, ROOM.z0, 1.21, 2.63, ROOM.z0 + 0.05, { all: MAT.woodDark });
  buildBox(2.0, 1.75, ROOM.z0 + 0.05, 5.0, 1.82, ROOM.z0 + 0.4, { all: MAT.steel, top: MAT.chrome });
  for (let i = 0; i < 6; i++) {
    boxAt(2.35 + i * 0.5, ROOM.z0 + 0.22, 0.3, 0.22, 0.26, { all: i % 2 ? MAT.white : MAT.steel }, 1.82);
  }
  buildBox(-5.9, 1.9, ROOM.z0 + 0.04, -4.7, 2.0, ROOM.z0 + 0.45, { all: MAT.steel });
  for (let i = 0; i < 4; i++) {
    boxAt(-5.75 + i * 0.32, ROOM.z0 + 0.25, 0.18, 0.3, 0.18, { all: MAT.chrome }, 1.9);
  }
  // hood over the grill
  buildBox(-4.3, 2.05, ROOM.z0 + 0.02, -1.7, 2.85, ROOM.z0 + 0.75, { all: MAT.steel, bottom: MAT.darkMetal, front: MAT.chrome });
  buildBox(-4.25, 1.98, ROOM.z0 + 0.02, -1.75, 2.05, ROOM.z0 + 0.7, { all: MAT.darkMetal });

  // ----------------------------------------------------------- dining room --
  SEATS.length = 0;
  const tables = [[-4.15, -1.0], [4.15, -1.0], [-4.15, 2.4], [4.15, 2.4], [-4.15, 5.1], [-0.7, 5.5]];
  for (const [tx, tz] of tables) buildTable(tx, tz);
  for (const [tx, tz] of tables) pendantLamp(tx, tz);

  // booth along the left wall
  for (let i = 0; i < 2; i++) {
    const bz = -2.4 + i * 2.6;
    buildBox(ROOM.x0 + 0.1, 0.45, bz, ROOM.x0 + 0.85, 0.55, bz + 1.8, { all: MAT.vinyl, top: MAT.vinyl });
    buildBox(ROOM.x0 + 0.1, 0.55, bz, ROOM.x0 + 0.35, 1.35, bz + 1.8, { all: MAT.vinyl });
    buildBox(ROOM.x0 + 0.1, 0, bz + 0.05, ROOM.x0 + 0.8, 0.45, bz + 1.75, { all: MAT.woodDark });
    boxAt(ROOM.x0 + 1.35, bz + 0.9, 0.9, 0.06, 0.9, { all: MAT.white }, 0.72);
    buildBox(ROOM.x0 + 1.15, 0, bz + 0.7, ROOM.x0 + 1.25, 0.72, bz + 0.8, { all: MAT.chrome });
    buildBox(ROOM.x0 + 1.45, 0, bz + 1.0, ROOM.x0 + 1.55, 0.72, bz + 1.1, { all: MAT.chrome });
    chair(ROOM.x0 + 1.95, bz + 0.9, -1);
    SEATS.push({ x: ROOM.x0 + 0.5, z: bz + 0.9, booth: 1 });
    SEATS.push({ x: ROOM.x0 + 1.95, z: bz + 0.9, booth: 0 });
  }

  // matching booth run down the right wall
  for (let i = 0; i < 2; i++) {
    const bz = -0.6 + i * 2.6;
    buildBox(ROOM.x1 - 0.85, 0.45, bz, ROOM.x1 - 0.1, 0.55, bz + 1.8, { all: MAT.vinyl, top: MAT.vinyl });
    buildBox(ROOM.x1 - 0.35, 0.55, bz, ROOM.x1 - 0.1, 1.35, bz + 1.8, { all: MAT.vinyl });
    buildBox(ROOM.x1 - 0.8, 0, bz + 0.05, ROOM.x1 - 0.1, 0.45, bz + 1.75, { all: MAT.woodDark });
    boxAt(ROOM.x1 - 1.35, bz + 0.9, 0.9, 0.06, 0.9, { all: MAT.white, top: matFlat(0xf7efdc) }, 0.72);
    buildBox(ROOM.x1 - 1.25, 0, bz + 0.7, ROOM.x1 - 1.15, 0.72, bz + 0.8, { all: MAT.chrome });
    buildBox(ROOM.x1 - 1.55, 0, bz + 1.0, ROOM.x1 - 1.45, 0.72, bz + 1.1, { all: MAT.chrome });
    chair(ROOM.x1 - 1.95, bz + 0.9, 1);
    SEATS.push({ x: ROOM.x1 - 0.5, z: bz + 0.9, booth: 1 });
    SEATS.push({ x: ROOM.x1 - 1.95, z: bz + 0.9, booth: 0 });
  }

  // jukebox in the far right corner
  buildBox(4.7, 0, 3.9, 5.6, 1.75, 4.72, { all: MAT.wood2, front: MAT.wood });
  buildQuad([[4.85, 0.35, 3.88], [5.45, 0.35, 3.88], [5.45, 1.55, 3.88], [4.85, 1.55, 3.88]],
    matFlat(0xffcf7a, { e: true }), { n: [0, 0, -1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  boxAt(5.15, 3.89, 0.34, 0.9, 0.06, { all: MAT.glowPink }, 0.5);
  addSprite(5.15, 1.0, 3.8, 1.6, 1.6, TEX.glow, { add: true, tint: 0xffb060, flat: true, alpha: 0.35 });

  // plants
  plant(-5.2, 5.4);
  plant(5.4, -2.0);

  // rug by the door
  buildQuad([[2.4, 0.02, 4.4], [5.9, 0.02, 4.4], [5.9, 0.02, 6.1], [2.4, 0.02, 6.1]],
    matFlat(0x7a3a3a), { n: [0, 1, 0], uv: [0, 0, 3, 0, 3, 2, 0, 2] });

  // coat rack, wall clock and a standing menu board near the door
  buildBox(3.2, 0, 5.0, 3.28, 1.75, 5.08, { all: MAT.wood2 });
  for (let i = 0; i < 3; i++) {
    const a = -0.6 + i * 0.6;
    buildBox(3.24 + Math.cos(a) * 0.16 - 0.02, 1.5, 5.04 + Math.sin(a) * 0.16 - 0.02,
      3.24 + Math.cos(a) * 0.16 + 0.02, 1.56, 5.04 + Math.sin(a) * 0.16 + 0.02, { all: MAT.gold });
  }
  buildBox(-0.55, 0, 4.95, 0.55, 0.06, 5.05, { all: MAT.wood2 });
  buildQuad([[-0.45, 0.5, 4.98], [0.45, 0.5, 4.98], [0.45, 1.35, 4.98], [-0.45, 1.35, 4.98]],
    matFlat(0x2a2018), { n: [0, 0, -1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  buildQuad([[-0.38, 0.58, 4.975], [0.38, 0.58, 4.975], [0.38, 1.28, 4.975], [-0.38, 1.28, 4.975]],
    matTex(TEX.menu, 1, { e: true }), { n: [0, 0, -1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });

  // warm lamps over the counter: they light the working stage
  for (const lx of [-2.6, 0, 2.6]) {
    addLight(lx, 2.4, -4.35, 0xffc98a, 1.15, 4.6);
    boxAt(lx, -4.35, 0.04, ROOM.h - 2.62, 0.04, { all: MAT.darkMetal }, 2.62);
    buildBox(lx - 0.26, 2.44, -4.61, lx + 0.26, 2.62, -4.09, { all: MAT.steel, top: MAT.darkMetal, bottom: MAT.glowWarm });
    addSprite(lx, 2.42, -4.35, 1.25, 1.25, TEX.glow, { add: true, tint: 0xffbe78, flat: true, alpha: 0.5 });
    addSprite(lx, 1.9, -4.35, 2.0, 2.0, TEX.glow, { add: true, tint: 0xffa860, flat: true, alpha: 0.16 });
  }

  // hanging neon sign over the counter (reads from the dining side, mirrors back)
  buildBox(-1.15, 2.62, -1.42, 1.15, 3.14, -1.3, { all: MAT.woodDark, back: MAT.black, front: MAT.black });
  buildQuad([[-1.04, 2.7, -1.29], [1.04, 2.7, -1.29], [1.04, 3.07, -1.29], [-1.04, 3.07, -1.29]],
    matTex(TEX.neon, 1, { e: true }), { n: [0, 0, 1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  buildQuad([[1.04, 2.7, -1.43], [-1.04, 2.7, -1.43], [-1.04, 3.07, -1.43], [1.04, 3.07, -1.43]],
    matTex(TEX.neon, 1, { e: true }), { n: [0, 0, -1], uv: [1, 1, 0, 1, 0, 0, 1, 0] });
  boxAt(-0.85, -1.36, 0.04, 0.55, 0.04, { all: MAT.darkMetal }, 3.14);
  boxAt(0.85, -1.36, 0.04, 0.55, 0.04, { all: MAT.darkMetal }, 3.14);
  addSprite(0, 2.88, -1.2, 3.0, 1.5, TEX.glow, { add: true, tint: 0xff5f9d, flat: true, alpha: 0.30 });

  // kitchen strip lights (visible fittings)
  for (const lx of [-3.0, 0, 3.0]) {
    buildBox(lx - 0.9, 3.12, -7.2, lx + 0.9, 3.2, -6.1, { all: MAT.steel, bottom: MAT.glowCool });
    addSprite(lx, 3.1, -6.65, 2.2, 1.2, TEX.glow, { add: true, tint: 0xdce9ff, flat: true, alpha: 0.22 });
  }

  // dark splash band along the base of the kitchen wall
  buildBox(ROOM.x0, 0, ROOM.z0 + 0.02, ROOM.x1, 0.22, ROOM.z0 + 0.06, { all: MAT.darkMetal });
  // warm strip light under the grill hood
  buildQuad([[-4.2, 2.06, ROOM.z0 + 0.06], [-1.8, 2.06, ROOM.z0 + 0.06], [-1.8, 2.06, ROOM.z0 + 0.6], [-4.2, 2.06, ROOM.z0 + 0.6]],
    matFlat(0xffd9a0, { e: true }), { n: [0, -1, 0], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  addSprite(-3.0, 2.0, ROOM.z0 + 0.45, 3.0, 1.2, TEX.glow, { add: true, tint: 0xffbb70, flat: true, alpha: 0.28 });
  // pot rack over the grill
  buildBox(-4.4, 2.9, ROOM.z0 + 0.05, -1.6, 2.96, ROOM.z0 + 0.1, { all: MAT.chromeDark });
  for (let i = 0; i < 4; i++) {
    const px2 = -4.15 + i * 0.68;
    buildBox(px2 - 0.02, 2.55, ROOM.z0 + 0.07, px2 + 0.02, 2.92, ROOM.z0 + 0.11, { all: MAT.chromeDark });
    boxAt(px2, ROOM.z0 + 0.24, 0.3, 0.08, 0.3, { all: i % 2 ? MAT.steel : MAT.darkMetal }, 2.45);
    buildBox(px2 + 0.14, 2.44, ROOM.z0 + 0.2, px2 + 0.26, 2.5, ROOM.z0 + 0.28, { all: MAT.wood3 });
  }
  // continuous stainless shelf along the kitchen wall with a working row of gear
  buildBox(-6.0, 1.62, ROOM.z0 + 0.03, 6.0, 1.67, ROOM.z0 + 0.34, { all: MAT.steel, top: MAT.chrome, front: MAT.chromeDark });
  buildBox(-6.0, 1.58, ROOM.z0 + 0.03, 6.0, 1.62, ROOM.z0 + 0.06, { all: MAT.chromeDark });
  {
    const shelfY = 1.67;
    // plate stacks
    for (const sx2 of [-5.4, -1.35, 1.55, 4.35]) {
      for (let i = 0; i < 5; i++) boxAt(sx2, ROOM.z0 + 0.18, 0.34, 0.022, 0.34, { all: i === 4 ? MAT.white : MAT.cream2 }, shelfY + i * 0.024);
    }
    // shakers, jars and squeeze bottles
    const bits = [[-4.8, 0.09, 0.1, MAT.white], [-4.62, 0.09, 0.14, MAT.red], [-4.44, 0.09, 0.1, MAT.white],
      [-3.4, 0.12, 0.2, MAT.cream2], [-3.1, 0.1, 0.16, MAT.teal], [-2.4, 0.11, 0.22, MAT.white],
      [-0.9, 0.1, 0.18, MAT.cream2], [-0.62, 0.1, 0.12, MAT.red], [0.6, 0.13, 0.24, MAT.steel],
      [1.05, 0.11, 0.3, MAT.white], [2.15, 0.1, 0.14, MAT.teal], [2.4, 0.1, 0.1, MAT.cream2],
      [3.55, 0.12, 0.2, MAT.red], [3.8, 0.12, 0.16, MAT.white], [5.0, 0.1, 0.22, MAT.cream2], [5.25, 0.1, 0.12, MAT.teal]];
    for (const [bx2, r2, h2, m2] of bits) boxAt(bx2, ROOM.z0 + 0.19, r2, h2, r2, { all: m2 }, shelfY);
    // a pan and a stack of paper cups for silhouette variety
    boxAt(-2.0, ROOM.z0 + 0.22, 0.34, 0.06, 0.34, { all: MAT.darkMetal }, shelfY + 0.02);
    boxAt(-2.0, ROOM.z0 + 0.22, 0.04, 0.26, 0.04, { all: MAT.chromeDark }, shelfY + 0.02);
    for (let i = 0; i < 6; i++) boxAt(2.85, ROOM.z0 + 0.2, 0.13, 0.05, 0.13, { all: MAT.white }, shelfY + i * 0.05);
  }
  // knife strip + towel rail above the grill (fills the wall at working height)
  buildBox(-4.15, 1.6, ROOM.z0 + 0.04, -2.95, 1.64, ROOM.z0 + 0.09, { all: MAT.darkMetal });
  for (let i = 0; i < 5; i++) {
    const kx = -4.05 + i * 0.23;
    buildBox(kx - 0.015, 1.35, ROOM.z0 + 0.05, kx + 0.015, 1.6, ROOM.z0 + 0.08, { all: MAT.chrome });
    buildBox(kx - 0.02, 1.26 + (i % 2) * 0.05, ROOM.z0 + 0.05, kx + 0.03, 1.36 + (i % 2) * 0.05, ROOM.z0 + 0.09, { all: MAT.wood3 });
  }
  buildBox(-2.55, 1.5, ROOM.z0 + 0.04, -1.95, 1.53, ROOM.z0 + 0.1, { all: MAT.chrome });
  buildQuad([[-2.45, 0.95, ROOM.z0 + 0.06], [-2.05, 0.95, ROOM.z0 + 0.06], [-2.05, 1.5, ROOM.z0 + 0.06], [-2.45, 1.5, ROOM.z0 + 0.06]],
    matFlat(0xe8e2d2), { n: [0, 0, 1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  // spice shelf tucked under the hood
  buildBox(-1.55, 1.72, ROOM.z0 + 0.04, -0.95, 1.76, ROOM.z0 + 0.22, { all: MAT.steel, top: MAT.chrome });
  for (let i = 0; i < 4; i++) boxAt(-1.48 + i * 0.14, ROOM.z0 + 0.13, 0.08, 0.12, 0.08, { all: i % 2 ? MAT.cream2 : MAT.white }, 1.76);
  // ticket rail with orders clipped on
  buildBox(1.45, 2.08, ROOM.z0 + 0.05, 2.85, 2.12, ROOM.z0 + 0.12, { all: MAT.chrome });
  for (let i = 0; i < 3; i++) {
    buildQuad([[1.55 + i * 0.42, 1.84, ROOM.z0 + 0.11], [1.89 + i * 0.42, 1.84, ROOM.z0 + 0.11],
      [1.89 + i * 0.42, 2.08, ROOM.z0 + 0.11], [1.55 + i * 0.42, 2.08, ROOM.z0 + 0.11]],
      MAT.white, { n: [0, 0, 1], ds: true, uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }
  // extinguisher + first-aid box (red accents)
  boxAt(-5.35, ROOM.z0 + 0.24, 0.2, 0.62, 0.2, { all: MAT.red }, 0.35);
  buildBox(-5.43, 1.02, ROOM.z0 + 0.15, -5.27, 1.1, ROOM.z0 + 0.33, { all: MAT.darkMetal });
  buildBox(4.9, 1.55, ROOM.z0 + 0.05, 5.7, 1.95, ROOM.z0 + 0.18, { all: MAT.white, front: MAT.red });
  // shelf with jars above the fountain
  buildBox(4.1, 2.05, ROOM.z0 + 0.05, 5.9, 2.1, ROOM.z0 + 0.4, { all: MAT.steel, top: MAT.chrome });
  for (let i = 0; i < 4; i++) boxAt(4.3 + i * 0.4, ROOM.z0 + 0.22, 0.16, 0.2, 0.16, { all: i % 2 ? MAT.cream2 : MAT.teal }, 2.1);
  // floor mat in front of the fryer
  buildQuad([[-1.1, 0.012, -6.9], [1.1, 0.012, -6.9], [1.1, 0.012, -6.05], [-1.1, 0.012, -6.05]],
    matFlat(0x2f2b28), { n: [0, 1, 0], uv: [0, 0, 4, 0, 4, 2, 0, 2] });

  // clock on the back wall above the pass
  buildBox(-0.35, 2.85, ROOM.z0, 0.35, 3.15, ROOM.z0 + 0.05, { all: MAT.chromeDark });
  buildQuad([[-0.28, 2.9, ROOM.z0 + 0.056], [0.28, 2.9, ROOM.z0 + 0.056], [0.28, 3.1, ROOM.z0 + 0.056], [-0.28, 3.1, ROOM.z0 + 0.056]],
    matFlat(0xf2e6c8), { n: [0, 0, 1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  buildBox(-0.012, 2.93, ROOM.z0 + 0.06, 0.012, 3.04, ROOM.z0 + 0.07, { all: MAT.ink });
  buildBox(-0.012, 3.0, ROOM.z0 + 0.06, 0.09, 3.02, ROOM.z0 + 0.07, { all: MAT.ink });

  buildKitchenDressing();
  buildCounterDressing();
  collectSky();
}

// ------------------------------------------------------- kitchen dressing --
function buildKitchenDressing() {
  const z0 = ROOM.z0;
  // reach-in fridge, left of the grill
  buildBox(-5.95, 0, z0 + 0.02, -4.95, 2.05, z0 + 0.72, { all: MAT.steel, front: MAT.chrome, top: MAT.steel2 });
  buildBox(-5.9, 0.06, z0 + 0.72, -5.72, 2.0, z0 + 0.76, { all: MAT.chrome });
  buildBox(-5.7, 0.5, z0 + 0.73, -5.05, 1.5, z0 + 0.75, { all: MAT.steel3 });
  buildBox(-5.55, 0.9, z0 + 0.74, -5.5, 1.55, z0 + 0.78, { all: MAT.chrome });
  buildBox(-5.55, 2.0, z0 + 0.02, -4.95, 2.12, z0 + 0.72, { all: MAT.darkMetal });

  // prep counter right of the fountain, with board, bowl and pans
  buildBox(4.25, 0, z0 + 0.02, 5.95, 0.06, z0 + 0.8, { all: MAT.steel3 });
  buildBox(4.3, 0.06, z0 + 0.04, 5.9, 0.9, z0 + 0.74, { all: MAT.steel, top: MAT.steel, front: MAT.chrome });
  boxAt(5.1, z0 + 0.42, 0.52, 0.03, 0.34, { all: matFlat(0xd8bd8a) }, 0.9);
  boxAt(4.58, z0 + 0.4, 0.26, 0.12, 0.26, { all: MAT.white, top: matFlat(0xf2e6c8) }, 0.9);
  for (let i = 0; i < 3; i++) boxAt(5.6, z0 + 0.34, 0.3, 0.05, 0.3, { all: MAT.steel2 }, 0.9 + i * 0.05);
  // pans hanging under the shelf
  for (let i = 0; i < 3; i++) {
    const px = 4.7 + i * 0.42;
    buildBox(px - 0.02, 1.5, z0 + 0.06, px + 0.02, 1.72, z0 + 0.1, { all: MAT.chrome });
    boxAt(px, z0 + 0.12, 0.24, 0.03, 0.24, { all: MAT.steel2, top: MAT.darkMetal }, 1.46);
  }

  // tool rail between the fridge and the grill
  buildBox(-4.85, 1.62, z0 + 0.06, -4.2, 1.68, z0 + 0.1, { all: MAT.chrome });
  for (let i = 0; i < 4; i++) {
    const tx = -4.78 + i * 0.16;
    buildBox(tx - 0.015, 1.24, z0 + 0.08, tx + 0.015, 1.62, z0 + 0.11, { all: MAT.steel2 });
    boxAt(tx, z0 + 0.095, 0.06, 0.1, 0.02, { all: MAT.chrome }, 1.14);
  }

  // pass ledge between the stations and the counter, with plates and a ticket rail
  buildBox(-2.1, 0.94, -4.78, 2.1, 1.0, -4.62, { all: MAT.steel, top: MAT.chrome });
  for (let i = 0; i < 4; i++) {
    boxAt(-1.6 + i * 0.9, -4.7, 0.3, 0.06, 0.3, { all: MAT.white, top: matFlat(0xfaf2e0) }, 1.0);
    boxAt(-1.6 + i * 0.9, -4.7, 0.24, 0.06, 0.24, { all: MAT.white, top: matFlat(0xfaf2e0) }, 1.06);
  }
  buildBox(-2.1, 2.02, -4.72, 2.1, 2.06, -4.66, { all: MAT.chromeDark });
  for (let i = 0; i < 3; i++) {
    const tx = -0.9 + i * 0.9;
    buildQuad([[tx - 0.16, 1.72, -4.69], [tx + 0.16, 1.72, -4.69], [tx + 0.16, 2.02, -4.69], [tx - 0.16, 2.02, -4.69]],
      matFlat(0xf7efdc), { n: [0, 0, 1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }

  // bin by the fountain
  boxAt(5.55, -6.35, 0.46, 0.82, 0.46, { all: MAT.darkMetal, top: MAT.steel3 });
  buildBox(5.33, 0.82, -6.57, 5.77, 0.86, -6.13, { all: MAT.gold });

  // stacked crates + a broom in the back corner
  for (let i = 0; i < 3; i++) {
    boxAt(-6.0, -6.6 - i * 0.05, 0.42, 0.26 + i * 0.02, 0.42, { all: i % 2 ? MAT.red3 : MAT.teal3 }, i * 0.27);
  }
  buildBox(5.86, 0, -7.05, 5.9, 1.5, -7.0, { all: MAT.wood2 });
  boxAt(5.88, -7.02, 0.18, 0.2, 0.1, { all: matFlat(0xc9a24a) }, 0.02);
}

// --------------------------------------------------------- counter top ------
function buildCounterDressing() {
  const y = COUNTER.top;
  // pie case at the right end of the counter
  buildBox(4.55, y, -4.42, 5.35, y + 0.06, -4.16, { all: MAT.chrome });
  buildBox(4.58, y + 0.06, -4.4, 5.32, y + 0.5, -4.18, { all: matFlat(0xd6e8e4), e: false });
  for (let i = 0; i < 3; i++) boxAt(4.72 + i * 0.24, -4.29, 0.2, 0.16, 0.2, { all: MAT.gold, top: matFlat(0xd8a14a) }, y + 0.08);
  buildBox(4.55, y + 0.5, -4.42, 5.35, y + 0.54, -4.16, { all: MAT.chrome });
  // napkin dispenser, ketchup and mustard at the left end
  boxAt(-5.35, -4.3, 0.24, 0.2, 0.24, { all: MAT.chrome }, y);
  boxAt(-5.05, -4.3, 0.09, 0.22, 0.09, { all: MAT.red2, top: MAT.red }, y);
  boxAt(-4.9, -4.3, 0.09, 0.2, 0.09, { all: MAT.gold }, y);
  // service bell + a compact register mid-counter
  boxAt(1.6, -4.3, 0.16, 0.1, 0.16, { all: MAT.chrome, top: MAT.gold }, y);
  buildBox(2.78, y, -4.4, 3.02, y + 0.2, -4.2, { all: MAT.darkMetal, top: MAT.steel2 });
  boxAt(2.9, -4.3, 0.2, 0.04, 0.16, { all: MAT.steel3 }, y + 0.2);
}
function buildTable(tx, tz) {
  boxAt(tx, tz, 1.15, 0.07, 1.15, { all: MAT.white, top: matFlat(0xf7efdc) }, 0.74);
  buildBox(tx - 0.31, 0.7, tz - 0.31, tx + 0.31, 0.74, tz + 0.31, { all: MAT.chrome });
  buildBox(tx - 0.09, 0, tz - 0.09, tx + 0.09, 0.7, tz + 0.09, { all: MAT.chromeDark });
  buildBox(tx - 0.42, 0, tz - 0.42, tx + 0.42, 0.05, tz + 0.42, { all: MAT.chrome });
  // two chairs facing each other, both usable seats
  chair(tx - 0.95, tz, 1);
  chair(tx + 0.95, tz, -1);
  SEATS.push({ x: tx - 0.95, z: tz, booth: 0 });
  SEATS.push({ x: tx + 0.95, z: tz, booth: 0 });
  // table dressing: condiment caddy, napkins, ketchup and mustard
  boxAt(tx - 0.26, tz + 0.06, 0.16, 0.15, 0.16, { all: MAT.chrome });
  boxAt(tx - 0.26, tz - 0.12, 0.07, 0.19, 0.07, { all: MAT.red2, top: MAT.red }, 0.81);
  boxAt(tx - 0.11, tz - 0.1, 0.07, 0.17, 0.07, { all: MAT.gold, top: MAT.gold }, 0.81);
  boxAt(tx + 0.2, tz - 0.06, 0.26, 0.05, 0.34, { all: MAT.white }, 0.81);
  boxAt(tx + 0.2, tz - 0.06, 0.2, 0.1, 0.2, { all: MAT.cream2 }, 0.86);
}
function chair(x, z, facing) {
  boxAt(x, z, 0.52, 0.06, 0.52, { all: MAT.vinyl, top: MAT.vinyl }, 0.46);
  buildBox(x - 0.26, 0.5, z - 0.26, x + 0.26, 0.98, z - 0.2, { all: MAT.wood2 });
  for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) {
    buildBox(x + dx - 0.03, 0, z + dz - 0.03, x + dx + 0.03, 0.46, z + dz + 0.03, { all: MAT.chromeDark });
  }
}
function plant(x, z) {
  buildBox(x - 0.28, 0, z - 0.28, x + 0.28, 0.5, z + 0.28, { all: MAT.red3, top: matFlat(0x3a2418) });
  buildBox(x - 0.32, 0.42, z - 0.32, x + 0.32, 0.52, z + 0.32, { all: MAT.cream2 });
  const leaf = matFlat(0x4f8f52);
  const leaf2 = matFlat(0x3d7042);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    const dx = Math.cos(a) * 0.34, dz = Math.sin(a) * 0.34;
    const h0 = 0.55 + (i % 3) * 0.22, h1 = h0 + 0.55;
    buildQuad([[x + dx * 0.3, h0, z + dz * 0.3], [x + dx, h0 + 0.12, z + dz], [x + dx * 0.8, h1, z + dz * 0.8], [x + dx * 0.25, h1 - 0.1, z + dz * 0.25]],
      i % 2 ? leaf : leaf2, { n: [0, 1, 0], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }
}

// ---------------------------------------------------------------- stations --
// Each station sits on a steel plinth so the working surface stays in view
// from the aisle, with its own silhouette: grill, fryer, soda fountain.
const PLINTH = 0.18;

function buildStationGrill() {
  const s = STATIONS[0], y0 = PLINTH;
  buildBox(s.x - 0.86, 0, ROOM.z0, s.x + 0.86, y0, s.z + 0.02, { all: MAT.darkMetal });
  buildBox(s.x - 0.8, y0, ROOM.z0, s.x + 0.8, y0 + 0.82, s.z, { all: MAT.steel, top: MAT.darkMetal, front: MAT.chrome });
  // control panel + knobs
  buildBox(s.x - 0.78, y0 + 0.42, s.z - 0.02, s.x + 0.78, y0 + 0.66, s.z + 0.01, { all: MAT.darkMetal });
  for (let i = 0; i < 3; i++) {
    boxAt(s.x - 0.46 + i * 0.46, s.z + 0.02, 0.11, 0.11, 0.05, { all: MAT.chrome, front: MAT.gold }, y0 + 0.48);
  }
  // grate + heat
  const gt = y0 + 0.86;
  buildQuad([[s.x - 0.74, gt, s.z - 0.1], [s.x + 0.74, gt, s.z - 0.1], [s.x + 0.74, gt, ROOM.z0 + 0.12], [s.x - 0.74, gt, ROOM.z0 + 0.12]],
    matFlat(0x8a2a10, { e: true }), { n: [0, 1, 0], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  for (let i = 0; i < 9; i++) {
    const gx = s.x - 0.66 + i * 0.165;
    buildBox(gx - 0.028, gt, s.z - 0.12, gx + 0.028, gt + 0.035, ROOM.z0 + 0.1, { all: MAT.darkMetal });
  }
  // patties on the grate
  for (let i = 0; i < 3; i++) {
    const px2 = s.x - 0.44 + i * 0.36, pz2 = s.z - 0.34;
    buildBox(px2 - 0.14, gt + 0.035, pz2 - 0.14, px2 + 0.14, gt + 0.075, pz2 + 0.14, {
      all: matFlat(PAL.patty), top: matFlat(0x7d4526), front: matFlat(0x542c18),
    });
  }
  // spatula + tongs resting on the rail
  buildBox(s.x + 0.5, gt + 0.035, s.z - 0.28, s.x + 0.56, gt + 0.05, s.z - 0.02, { all: MAT.chromeDark });
  buildBox(s.x + 0.47, gt + 0.05, s.z - 0.3, s.x + 0.59, gt + 0.06, s.z - 0.2, { all: MAT.chrome });
  // backsplash + hanging tools
  buildBox(s.x - 0.8, gt, ROOM.z0, s.x + 0.8, gt + 0.32, ROOM.z0 + 0.08, { all: MAT.steel, front: MAT.chrome });
  addSprite(s.x, gt + 0.06, s.z - 0.28, 1.5, 1.0, TEX.glow, { add: true, tint: 0xff6a20, flat: true, alpha: 0.2 });
  buildBox(s.x - 0.86, 0, s.z - 0.04, s.x + 0.86, y0 + 0.06, s.z, { all: MAT.darkMetal });
}

function stationFrontDetails(s, y0, h) {
  // vent slots + power light + kick plate: reads as a machine at working distance
  for (let i = 0; i < 3; i++) {
    buildBox(s.x - 0.5, y0 + 0.14 + i * 0.05, s.z - 0.03, s.x + 0.5, y0 + 0.17 + i * 0.05, s.z + 0.005,
      { all: MAT.black });
  }
  buildBox(s.x - 0.56, y0 + h - 0.16, s.z - 0.03, s.x + 0.56, y0 + h - 0.05, s.z + 0.004, { all: MAT.darkMetal });
  boxAt(s.x + 0.52, s.z - 0.02, 0.05, 0.05, 0.03, { all: MAT.red }, y0 + h - 0.11);
  buildBox(s.x - 0.72, 0, s.z - 0.02, s.x + 0.72, 0.06, s.z + 0.01, { all: MAT.black });
}

function buildStationFryer() {
  const s = STATIONS[1], y0 = PLINTH;
  buildBox(s.x - 0.8, 0, ROOM.z0, s.x + 0.8, y0, s.z + 0.02, { all: MAT.darkMetal });
  buildBox(s.x - 0.74, y0, ROOM.z0, s.x + 0.74, y0 + 0.92, s.z, { all: MAT.steel, top: MAT.chrome, front: MAT.chrome });
  buildBox(s.x - 0.72, y0 + 0.3, s.z - 0.02, s.x + 0.72, y0 + 0.52, s.z + 0.01, { all: MAT.darkMetal });
  for (let i = 0; i < 2; i++) boxAt(s.x + (i ? 0.36 : -0.36), s.z + 0.015, 0.12, 0.1, 0.04, { all: MAT.gold }, y0 + 0.36);
  // twin vats
  for (const ox of [-0.36, 0.36]) {
    buildBox(s.x + ox - 0.29, y0 + 0.92, ROOM.z0 + 0.1, s.x + ox + 0.29, y0 + 0.925, s.z - 0.12, { all: MAT.black });
    buildQuad([[s.x + ox - 0.27, y0 + 0.93, s.z - 0.14], [s.x + ox + 0.27, y0 + 0.93, s.z - 0.14], [s.x + ox + 0.27, y0 + 0.93, ROOM.z0 + 0.12], [s.x + ox - 0.27, y0 + 0.93, ROOM.z0 + 0.12]],
      matFlat(0x6b4416), { n: [0, 1, 0], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  }
  // basket + handle
  buildBox(s.x - 0.06, y0 + 0.95, s.z - 0.1, s.x + 0.06, y0 + 1.36, s.z - 0.04, { all: MAT.chromeDark });
  buildBox(s.x - 0.34, y0 + 1.32, s.z - 0.14, s.x + 0.34, y0 + 1.4, s.z - 0.02, { all: MAT.black, top: MAT.wood3 });
  stationFrontDetails(s, y0, 0.92);
  addSprite(s.x, y0 + 1.0, s.z - 0.3, 1.7, 1.7, TEX.glow, { add: true, tint: 0xffc070, flat: true, alpha: 0.16 });
  // basket resting in the left vat + a batch of fries in the right one
  for (let i = 0; i < 4; i++) {
    buildBox(s.x - 0.62 + i * 0.17, y0 + 1.02, ROOM.z0 + 0.16, s.x - 0.6 + i * 0.17, y0 + 1.05, s.z - 0.18, { all: MAT.chromeDark });
  }
  buildBox(s.x - 0.62, y0 + 1.0, s.z - 0.2, s.x - 0.02, y0 + 1.03, s.z - 0.16, { all: MAT.chromeDark });
  for (let i = 0; i < 7; i++) {
    const fx = s.x + 0.2 + (i % 4) * 0.07, fz = s.z - 0.34 + Math.floor(i / 4) * 0.09;
    buildBox(fx, y0 + 0.95, fz, fx + 0.05, y0 + 1.02, fz + 0.08, { all: matFlat(PAL.fries), top: matFlat(0xffe090) });
  }
  // fries warmer shelf + paper cones
  buildBox(s.x + 0.5, y0 + 1.05, ROOM.z0, s.x + 0.9, y0 + 1.12, ROOM.z0 + 0.4, { all: MAT.chrome });
  boxAt(s.x + 0.66, ROOM.z0 + 0.22, 0.1, 0.16, 0.1, { all: MAT.white }, y0 + 1.12);
  boxAt(s.x + 0.8, ROOM.z0 + 0.22, 0.1, 0.16, 0.1, { all: MAT.white }, y0 + 1.12);
}

function buildStationFountain() {
  const s = STATIONS[2], y0 = PLINTH;
  const cTop = y0 + 0.74;                      // counter height: the player looks over it
  buildBox(s.x - 0.62, 0, ROOM.z0, s.x + 0.62, y0, s.z + 0.02, { all: MAT.darkMetal });
  buildBox(s.x - 0.58, y0, ROOM.z0, s.x + 0.58, cTop, s.z, { all: MAT.steel, front: MAT.chrome });
  buildBox(s.x - 0.6, cTop, ROOM.z0, s.x + 0.6, cTop + 0.05, s.z + 0.02, { all: MAT.chrome, top: MAT.chrome });
  // red accent band on the cabinet front + lit strip on the tower
  buildBox(s.x - 0.58, y0 + 0.3, s.z - 0.02, s.x + 0.58, y0 + 0.42, s.z + 0.004, { all: MAT.red });
  // soda tower set back against the wall
  buildBox(s.x - 0.5, cTop + 0.05, ROOM.z0 + 0.06, s.x + 0.5, y0 + 1.42, ROOM.z0 + 0.5, { all: MAT.steel, front: MAT.red2 });
  for (let i = 0; i < 3; i++) {
    buildQuad([[s.x - 0.42 + i * 0.3, cTop + 0.2, ROOM.z0 + 0.51], [s.x - 0.2 + i * 0.3, cTop + 0.2, ROOM.z0 + 0.51],
      [s.x - 0.2 + i * 0.3, y0 + 1.16, ROOM.z0 + 0.51], [s.x - 0.42 + i * 0.3, y0 + 1.16, ROOM.z0 + 0.51]],
      i === 0 ? MAT.red : i === 1 ? MAT.teal : MAT.gold, { n: [0, 0, 1], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  }
  // spouts hanging over the tray
  buildBox(s.x - 0.46, y0 + 1.0, ROOM.z0 + 0.5, s.x + 0.46, y0 + 1.08, s.z - 0.1, { all: MAT.chrome });
  for (const ox of [-0.24, 0.24]) {
    buildBox(s.x + ox - 0.05, y0 + 0.92, s.z - 0.2, s.x + ox + 0.05, y0 + 1.0, s.z - 0.1, { all: MAT.chrome });
    buildBox(s.x + ox - 0.03, y0 + 0.9, s.z - 0.19, s.x + ox + 0.03, y0 + 0.94, s.z - 0.11, { all: MAT.glowPink, e: true });
    buildBox(s.x + ox - 0.06, y0 + 1.08, s.z - 0.16, s.x + ox + 0.06, y0 + 1.12, s.z - 0.06, { all: MAT.chromeDark });
  }
  // drip tray + cups waiting under the spouts
  buildBox(s.x - 0.46, cTop + 0.05, s.z - 0.14, s.x + 0.46, cTop + 0.1, s.z + 0.0, { all: MAT.chromeDark, top: MAT.chrome });
  boxAt(s.x - 0.2, s.z - 0.07, 0.09, 0.16, 0.09, { all: MAT.white, top: MAT.red }, cTop + 0.1);
  boxAt(s.x + 0.22, s.z - 0.05, 0.09, 0.16, 0.09, { all: MAT.white, top: MAT.red }, cTop + 0.1);
  // cup stack + syrup boxes on the wall shelf behind
  buildBox(s.x + 0.42, y0 + 1.42, ROOM.z0, s.x + 0.56, y0 + 1.86, ROOM.z0 + 0.16, { all: MAT.white });
  addSprite(s.x, y0 + 1.3, s.z - 0.2, 1.2, 1.2, TEX.glow, { add: true, tint: 0xff9a80, flat: true, alpha: 0.12 });
}

// ------------------------------------------------- simple box scene props --
function collectSky() {
  SKY.length = 0;
  for (const q of REN.geo) {
    if (q.t === TEX.night) { q.skyGlass = 0; SKY.push(q); }
    else if (q.e && q.cz > 6 && q.cy > 0.8) { q.skyGlass = 1; SKY.push(q); }   // glass streaks on the front windows
  }
}

function makeStaticScene() {
  buildWorld();
  buildKitchenDressing();
  buildCounterDressing();
  collectSky();
}

// ------------------------------------------------------- kitchen dressing --
function buildKitchenDressing() {
  const z0 = ROOM.z0;
  // reach-in fridge, left of the grill
  buildBox(-5.95, 0, z0 + 0.02, -4.95, 2.05, z0 + 0.72, { all: MAT.steel, front: MAT.chrome, top: MAT.steel2 });
  buildBox(-5.9, 0.06, z0 + 0.72, -5.72, 2.0, z0 + 0.76, { all: MAT.chrome });
  buildBox(-5.7, 0.5, z0 + 0.73, -5.05, 1.5, z0 + 0.75, { all: MAT.steel3 });
  buildBox(-5.55, 0.9, z0 + 0.74, -5.5, 1.55, z0 + 0.78, { all: MAT.chrome });
  buildBox(-5.55, 2.0, z0 + 0.02, -4.95, 2.12, z0 + 0.72, { all: MAT.darkMetal });

  // prep counter right of the fountain, with board, bowl and pans
  buildBox(4.25, 0, z0 + 0.02, 5.95, 0.06, z0 + 0.8, { all: MAT.steel3 });
  buildBox(4.3, 0.06, z0 + 0.04, 5.9, 0.9, z0 + 0.74, { all: MAT.steel, top: MAT.steel, front: MAT.chrome });
  boxAt(5.1, z0 + 0.42, 0.52, 0.03, 0.34, { all: matFlat(0xd8bd8a) }, 0.9);
  boxAt(4.58, z0 + 0.4, 0.26, 0.12, 0.26, { all: MAT.white, top: matFlat(0xf2e6c8) }, 0.9);
  for (let i = 0; i < 3; i++) boxAt(5.6, z0 + 0.34, 0.3, 0.05, 0.3, { all: MAT.steel2 }, 0.9 + i * 0.05);
  // pans hanging under the shelf
  for (let i = 0; i < 3; i++) {
    const px = 4.7 + i * 0.42;
    buildBox(px - 0.02, 1.5, z0 + 0.06, px + 0.02, 1.72, z0 + 0.1, { all: MAT.chrome });
    boxAt(px, z0 + 0.12, 0.24, 0.03, 0.24, { all: MAT.steel2, top: MAT.darkMetal }, 1.46);
  }

  // tool rail between the fridge and the grill
  buildBox(-4.85, 1.62, z0 + 0.06, -4.2, 1.68, z0 + 0.1, { all: MAT.chrome });
  for (let i = 0; i < 4; i++) {
    const tx = -4.78 + i * 0.16;
    buildBox(tx - 0.015, 1.24, z0 + 0.08, tx + 0.015, 1.62, z0 + 0.11, { all: MAT.steel2 });
    boxAt(tx, z0 + 0.095, 0.06, 0.1, 0.02, { all: MAT.chrome }, 1.14);
  }

  // pass ledge between the stations and the counter, with plates and a ticket rail
  buildBox(-2.1, 0.94, -4.78, 2.1, 1.0, -4.62, { all: MAT.steel, top: MAT.chrome });
  for (let i = 0; i < 4; i++) {
    boxAt(-1.6 + i * 0.9, -4.7, 0.3, 0.06, 0.3, { all: MAT.white, top: matFlat(0xfaf2e0) }, 1.0);
    boxAt(-1.6 + i * 0.9, -4.7, 0.24, 0.06, 0.24, { all: MAT.white, top: matFlat(0xfaf2e0) }, 1.06);
  }
  buildBox(-2.1, 2.02, -4.72, 2.1, 2.06, -4.66, { all: MAT.chromeDark });
  for (let i = 0; i < 3; i++) {
    const tx = -0.9 + i * 0.9;
    buildQuad([[tx - 0.16, 1.72, -4.69], [tx + 0.16, 1.72, -4.69], [tx + 0.16, 2.02, -4.69], [tx - 0.16, 2.02, -4.69]],
      matFlat(0xf7efdc), { n: [0, 0, 1], uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }

  // bin by the fountain
  boxAt(5.55, -6.35, 0.46, 0.82, 0.46, { all: MAT.darkMetal, top: MAT.steel3 });
  buildBox(5.33, 0.82, -6.57, 5.77, 0.86, -6.13, { all: MAT.gold });

  // stacked crates + a broom in the back corner
  for (let i = 0; i < 3; i++) {
    boxAt(-6.0, -6.6 - i * 0.05, 0.42, 0.26 + i * 0.02, 0.42, { all: i % 2 ? MAT.red3 : MAT.teal3 }, i * 0.27);
  }
  buildBox(5.86, 0, -7.05, 5.9, 1.5, -7.0, { all: MAT.wood2 });
  boxAt(5.88, -7.02, 0.18, 0.2, 0.1, { all: matFlat(0xc9a24a) }, 0.02);
}

// --------------------------------------------------------- counter top ------
function buildCounterDressing() {
  const y = COUNTER.top;
  // pie case at the right end of the counter
  buildBox(4.55, y, -4.42, 5.35, y + 0.06, -4.16, { all: MAT.chrome });
  buildBox(4.58, y + 0.06, -4.4, 5.32, y + 0.5, -4.18, { all: matFlat(0xd6e8e4), e: false });
  for (let i = 0; i < 3; i++) boxAt(4.72 + i * 0.24, -4.29, 0.2, 0.16, 0.2, { all: MAT.gold, top: matFlat(0xd8a14a) }, y + 0.08);
  buildBox(4.55, y + 0.5, -4.42, 5.35, y + 0.54, -4.16, { all: MAT.chrome });
  // napkin dispenser, ketchup and mustard at the left end
  boxAt(-5.35, -4.3, 0.24, 0.2, 0.24, { all: MAT.chrome }, y);
  boxAt(-5.05, -4.3, 0.09, 0.22, 0.09, { all: MAT.red2, top: MAT.red }, y);
  boxAt(-4.9, -4.3, 0.09, 0.2, 0.09, { all: MAT.gold }, y);
  // service bell + a compact register mid-counter
  boxAt(1.6, -4.3, 0.16, 0.1, 0.16, { all: MAT.chrome, top: MAT.gold }, y);
  buildBox(2.78, y, -4.4, 3.02, y + 0.2, -4.2, { all: MAT.darkMetal, top: MAT.steel2 });
  boxAt(2.9, -4.3, 0.2, 0.04, 0.16, { all: MAT.steel3 }, y + 0.2);
}

if (typeof globalThis !== 'undefined') globalThis.__MD_SCENE = { buildWorld, STATIONS, SLOTS, ROOM, COUNTER };
