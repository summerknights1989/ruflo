// Renders the screenshot gallery into .shots/ using the game's own renderer.
//   node tools/shots.mjs
import { loadGame, writePNG } from './render.mjs';

const g = loadGame();
const MD = g.__MD, G = MD.G, REN = MD.REN;

function fresh() {
  MD.buildWorld();
  REN.staticSprites = REN.sprites.length;
  MD.startGame();
  G.spawnT = 1e9;
  G.customers.length = 0;
  G.announcement = null; G.floaters.length = 0;
  return MD;
}

function guest(slot, order, patience, variant) {
  const s = MD.SLOTS[slot];
  return {
    slot, variant, order, patience, maxPatience: 26, state: 'wait', st: 0,
    x: s.x, z: s.z, path: [[s.x, s.z]], wp: 0, animT: 0, mood: 0, flash: 0,
  };
}

function live(name, scale = 3) {
  MD.renderFrame();
  writePNG(`.shots/${name}.png`, REN.RW, REN.RH, new Uint8Array(REN.fb.buffer), REN.S > 1 ? Math.max(1, Math.round(scale / REN.S * 2)) : scale);
  console.log('  ' + name);
}

// ---------------------------------------------------------------- screens ---
MD.startGame();
for (const [name, mode] of [['ui-title', 'title'], ['ui-howto', 'howto'], ['ui-pause', 'pause'], ['ui-over', 'over']]) {
  if (mode === 'howto') G.returnTo = 'title';
  if (mode === 'over') { G.score = 1480; G.best = 1240; G.stats = { served: 11, perfect: 6, angry: 3 }; G.bestStreak = 5; }
  G.mode = mode;
  MD.update(0.016);
  live(name);
}

// ------------------------------------------------------------ world views ---
fresh();
MD.P.x = 0; MD.P.z = -6.25; MD.P.yaw = 0; MD.P.pitch = 0.03;
MD.update(0.016); live('overview');

fresh();
MD.P.x = 0.9; MD.P.z = -2.2; MD.P.yaw = Math.PI; MD.P.pitch = 0.02;
MD.update(0.016); live('from-dining');

// -------------------------------------------------------------- gameplay ----
fresh();
G.customers.push(guest(0, ['burger', 'drink'], 20, 0));
G.customers.push(guest(1, ['fries'], 15, 2));
G.customers.push(guest(2, ['drink', 'fries'], 8, 4));
G.tray = [{ item: 'burger', q: 2 }, { item: 'fries', q: 1 }, { item: 'drink', q: 2 }];
G.score = 725; G.streak = 3; G.level = 3;
MD.P.x = 0; MD.P.z = -5.05; MD.P.yaw = 0; MD.P.pitch = -0.02;
MD.update(0.016); live('play-wide');
MD.P.x = -0.1; MD.P.z = -5.0; MD.P.yaw = -0.05;
MD.update(0.016); live('play-serve');

MD.P.x = 0; MD.P.z = -5.9; MD.P.yaw = Math.PI; MD.P.pitch = 0;
MD.update(0.016);
MD.IN.hold = true; MD.update(0.016); MD.update(0.55);
live('play-cooking');
MD.IN.hold = false; MD.update(0.016);

for (const [name, sx] of [['play-kitchen', 0], ['play-grill', -3], ['play-fountain', 3]]) {
  MD.P.x = sx; MD.P.z = -5.9; MD.P.yaw = Math.PI; MD.P.pitch = 0;
  MD.update(0.3); live(name);
}

// ------------------------------------------------------------------ touch ---
g.window.innerWidth = 844; g.window.innerHeight = 390; MD.layout();
MD.setTouch(true);
fresh();
G.customers.push(guest(0, ['burger', 'drink'], 20, 0));
G.tray = [{ item: 'burger', q: 2 }, { item: 'fries', q: 1 }];
MD.P.x = 0; MD.P.z = -5.05; MD.P.yaw = 0; MD.P.pitch = -0.02;
MD.update(0.016); live('ui-touch', 2);

g.window.innerWidth = 390; g.window.innerHeight = 844; MD.layout();
G.mode = 'title'; MD.update(0.016);
live('ui-portrait', 2);

console.log('done -> games/midnight-diner/.shots');
