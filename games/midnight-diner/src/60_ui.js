// ---------------------------------------------------------------------------
// HUD, menus, input and audio (procedural Web Audio).
// ---------------------------------------------------------------------------

let TOUCH = isTouchDevice();

// ------------------------------------------------------------------ audio --
const AU = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  ready: false, noise: null, sizzle: null, started: false,
};
const MUSIC = { playing: false, next: 0, step: 0, beat: 0.62, bar: 0 };

function audioInit() {
  if (AU.ready || typeof window === 'undefined') return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    AU.ctx = new AC();
  } catch (e) { return; }
  const ctx = AU.ctx;
  AU.master = ctx.createGain();
  AU.master.gain.value = G.muted ? 0 : 1;
  AU.master.connect(ctx.destination);
  AU.musicGain = ctx.createGain();
  AU.musicGain.gain.value = G.settings.music * 0.5;
  AU.musicGain.connect(AU.master);
  AU.sfxGain = ctx.createGain();
  AU.sfxGain.gain.value = G.settings.sfx * 0.75;
  AU.sfxGain.connect(AU.master);
  // shared noise buffer
  const len = 2 * ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  AU.noise = buf;
  AU.ready = true;
  startAmbience();
  musicStart();
}
function audioResume() {
  if (!AU.ready) audioInit();
  if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
}

function envGain(t0, a, d, peak = 0.5) {
  const g = AU.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  return g;
}
function blip(freq, t0, dur, type = 'sine', peak = 0.3, bend = 0) {
  if (!AU.ready) return;
  const o = AU.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (bend) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * bend), t0 + dur);
  const g = envGain(t0, 0.008, dur, peak);
  o.connect(g).connect(AU.sfxGain);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noiseHit(t0, dur, freq, q, peak) {
  if (!AU.ready) return;
  const s = AU.ctx.createBufferSource();
  s.buffer = AU.noise;
  s.loop = true;
  const f = AU.ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
  const g = envGain(t0, 0.005, dur, peak);
  s.connect(f).connect(g).connect(AU.sfxGain);
  s.start(t0); s.stop(t0 + dur + 0.05);
}

const SFX = {
  now() { return AU.ctx ? AU.ctx.currentTime : 0; },
  gameStart() { if (!AU.ready) return; const t = this.now(); blip(392, t, 0.12, 'square', 0.18); blip(587, t + 0.1, 0.16, 'square', 0.16); blip(784, t + 0.22, 0.3, 'triangle', 0.16); },
  customerArrive() { if (!AU.ready) return; const t = this.now(); blip(880, t, 0.06, 'sine', 0.08); blip(1180, t + 0.07, 0.08, 'sine', 0.06); },
  deny() { if (!AU.ready) return; const t = this.now(); blip(180, t, 0.1, 'square', 0.14, 0.7); },
  success(perfect) {
    if (!AU.ready) return; const t = this.now();
    if (perfect) { blip(988, t, 0.1, 'triangle', 0.22); blip(1319, t + 0.07, 0.16, 'triangle', 0.18); }
    else { blip(740, t, 0.12, 'triangle', 0.16); }
    noiseHit(t, 0.12, 2600, 1.5, 0.05);
  },
  fail() { if (!AU.ready) return; const t = this.now(); blip(220, t, 0.22, 'sawtooth', 0.12, 0.5); noiseHit(t, 0.2, 700, 0.7, 0.09); },
  serve(perfects) {
    if (!AU.ready) return; const t = this.now();
    blip(523, t, 0.09, 'triangle', 0.2); blip(659, t + 0.07, 0.09, 'triangle', 0.2);
    blip(784, t + 0.14, 0.12, 'triangle', 0.2); blip(1047, t + 0.21, 0.25, 'sine', 0.16);
    for (let i = 0; i < 3 + perfects * 2; i++) noiseHit(t + 0.25 + i * 0.03, 0.06, 3200 + i * 300, 4, 0.05);
  },
  angry() { if (!AU.ready) return; const t = this.now(); blip(150, t, 0.3, 'sawtooth', 0.16, 0.6); noiseHit(t, 0.25, 320, 0.8, 0.1); },
  levelUp() { if (!AU.ready) return; const t = this.now(); [523, 659, 784, 1047].forEach((f, i) => blip(f, t + i * 0.09, 0.2, 'triangle', 0.16)); },
  gameOver() { if (!AU.ready) return; const t = this.now(); [392, 349, 294, 233].forEach((f, i) => blip(f, t + i * 0.18, 0.35, 'triangle', 0.16)); },
  ui() { if (!AU.ready) return; blip(660, this.now(), 0.05, 'square', 0.07); },
  uiBack() { if (!AU.ready) return; blip(440, this.now(), 0.06, 'square', 0.06); },
  startAction(id) {
    if (!AU.ready) return;
    this.stopAction();
    const ctx = AU.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = AU.noise; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = id === 'fountain' ? 'highpass' : 'bandpass';
    f.frequency.value = id === 'grill' ? 1700 : id === 'fryer' ? 2600 : 4200;
    f.Q.value = id === 'fountain' ? 0.8 : 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(id === 'grill' ? 0.13 : 0.09, t + 0.12);
    src.connect(f).connect(g).connect(AU.sfxGain);
    src.start();
    AU.sizzle = { src, g };
  },
  stopAction() {
    if (!AU.sizzle || !AU.ctx) return;
    const { src, g } = AU.sizzle;
    const t = AU.ctx.currentTime;
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value || 0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      src.stop(t + 0.16);
    } catch (e) {}
    AU.sizzle = null;
  },
};

// --- room tone + lounge loop ------------------------------------------------
function startAmbience() {
  if (!AU.ready) return;
  const ctx = AU.ctx;
  const src = ctx.createBufferSource();
  src.buffer = AU.noise; src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 380;
  const g = ctx.createGain(); g.gain.value = 0.045;
  src.connect(f).connect(g).connect(AU.musicGain);
  src.start();
}

const PROG = [
  { bass: 38, chord: [62, 65, 69, 72] },   // Dm7
  { bass: 31, chord: [59, 62, 65, 67] },   // G7
  { bass: 36, chord: [60, 64, 67, 71] },   // Cmaj7
  { bass: 33, chord: [57, 60, 64, 67] },   // Am7
];
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

function musicStart() {
  if (!AU.ready || MUSIC.playing) return;
  MUSIC.playing = true;
  MUSIC.next = AU.ctx.currentTime + 0.15;
  MUSIC.step = 0;
}
function scheduleStep(n, t) {
  const ctx = AU.ctx, step = n % 8, bar = Math.floor(n / 8) % PROG.length;
  const ch = PROG[bar];
  const rout = (out, val) => { /* helper */ };
  const mk = (type, freq, tt, dur, peak, target) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tt);
    g.gain.exponentialRampToValueAtTime(peak, tt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + dur);
    o.connect(g).connect(target);
    o.start(tt); o.stop(tt + dur + 0.02);
  };
  // bass: half notes, walking
  if (step === 0) mk('triangle', mtof(ch.bass), t, 0.42, 0.16, AU.musicGain);
  if (step === 4) mk('triangle', mtof(ch.bass + 7), t, 0.36, 0.12, AU.musicGain);
  if (step === 6) mk('triangle', mtof(ch.bass + 12), t, 0.18, 0.08, AU.musicGain);
  // off-beat keys
  if (step === 2 || step === 6) {
    for (const nt of ch.chord) mk('triangle', mtof(nt + 12), t, 0.16, 0.045, AU.musicGain);
  }
  // brushed hat
  const s = ctx.createBufferSource(); s.buffer = AU.noise; s.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
  const hg = ctx.createGain();
  hg.gain.setValueAtTime(0.0001, t);
  hg.gain.exponentialRampToValueAtTime(step % 2 ? 0.022 : 0.035, t + 0.005);
  hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  s.connect(hp).connect(hg).connect(AU.musicGain);
  s.start(t); s.stop(t + 0.08);
  // sparse melody
  if (step === 5 && Math.random() < 0.35) {
    mk('sine', mtof(ch.chord[Math.floor(Math.random() * ch.chord.length)] + 12), t, 0.22, 0.05, AU.musicGain);
  }
}
function musicTick() {
  if (!AU.ready || !MUSIC.playing || AU.ctx.state !== 'running') return;
  const now = AU.ctx.currentTime;
  while (MUSIC.next < now + 0.2) {
    scheduleStep(MUSIC.step, MUSIC.next);
    MUSIC.step++;
    MUSIC.next += MUSIC.beat / 2;
  }
}

// -------------------------------------------------------------------- UI ---
const UI = {
  buttons: [],
  pointer: { x: -99, y: -99, down: false },
  pressId: null, hoverId: null, clickedId: null,
  focusIdx: 0, usingKeyboard: false,
  rect: null,      // canvas bounding rect, refreshed on demand
  stick: { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 },
  lookDrag: { active: false, id: -1, x: 0, y: 0 },
  holdPtr: -1,
};

function toLogical(clientX, clientY) {
  const cv = APP.canvas;
  const r = cv && cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0, width: REN.W, height: REN.H };
  return {
    x: (clientX - r.left) / Math.max(1, r.width) * REN.W,
    y: (clientY - r.top) / Math.max(1, r.height) * REN.H,
  };
}

function panel(x, y, w, h, opts = {}) {
  const fill = opts.fill === undefined ? 0x121722 : opts.fill;
  const edge = opts.edge === undefined ? 0x3a4356 : opts.edge;
  const a = opts.alpha === undefined ? 0.85 : opts.alpha;
  hRect(x + 1, y + 1, w - 1, h - 1, 0x05070c, a * 0.5);
  hRect(x, y, w, h, fill, a);
  hFrame(x, y, w, h, edge);
  if (opts.light) hRect(x + 1, y + 1, w - 2, 1, 0x5b6a86, 0.6);
}

function button(id, x, y, w, h, label, opts = {}) {
  const b = { id, x, y, w, h };
  UI.buttons.push(b);
  const hov = UI.hoverId === id;
  const act = UI.pressId === id;
  const foc = UI.focusIdx >= 0 && UI.buttons[UI.focusIdx] && UI.buttons[UI.focusIdx].id === id;
  const base = opts.tone === 'mark' ? 0x3a2230 : opts.tone === 'alt' ? 0x1a2230 : 0x1c2634;
  const hi = opts.tone === 'mark' ? 0x5f3149 : opts.tone === 'alt' ? 0x26344a : 0x2a3850;
  panel(x, y, w, h, { fill: act ? 0x0d1118 : hov || foc ? hi : base, edge: hov || foc ? 0xf2c14e : 0x4a566e, alpha: 1, light: true });
  if (act) hRect(x + 1, y + 1, w - 2, h - 2, 0x000000, 0.18);
  let sc = 2;
  while (sc > 1 && textWidth(label, sc) > w - 10) sc--;
  const ty = y + Math.round((h - 7 * sc) / 2) - 1;
  hTextC(label, x + w / 2, ty, sc, act ? 0xf7d98a : 0xf1e0bd);
  return UI.clickedId === id;
}

function traySlots(x, y) {
  const slot = 20, gap = 3;
  for (let i = 0; i < TRAY_MAX; i++) {
    const sx = x + i * (slot + gap);
    const item = G.tray[i];
    hRect(sx, y, slot, slot, item ? 0x222b3a : 0x141a24, 0.82);
    hFrame(sx, y, slot, slot, item ? (item.q === 2 ? 0xf2c14e : 0x54607a) : 0x323c4e);
    if (item) {
      const ic = ITEMS[item.item].icon();
      hSprite(ic, sx + 2, y + 2, 1, 1);
      if (item.q === 2) { hRect(sx + slot - 4, y + slot - 4, 3, 3, 0xf2c14e); }
    }
  }
}

function drawHUD() {
  const W = REN.W, H = REN.H;
  // top strip
  hRect(0, 0, W, 22, 0x0a0d14, 0.55);
  hSprite(ICON.coin, 5, 6, 1, 1);
  hText('$' + G.score, 16, 8, 2, 0xffe6a8);
  hText('BEST $' + Math.max(G.best, G.score), 6, 25, 1, 0x8d97ab);

  // hearts
  for (let i = 0; i < 3; i++) {
    const filled = i < G.hearts;
    hSprite(ICON.heart, W - 12 - (i + 1) * 12, 2, 1, filled ? 1 : 0.22);
  }
  // level + streak
  hTextR('LV ' + G.level, W - 6, 25, 1, 0x8d97ab);
  if (G.streak > 1) {
    hTextC('x' + G.streak + ' STREAK', W / 2, 2, 1, 0xf2c14e);
  }
  // shift clock: 7:00 AM opening to 11:00 PM closing
  const clock = typeof clockText === 'function' ? clockText() : '';
  if (clock) {
    const cw = textWidth(clock, 1) + 10;
    const cx0 = Math.round(W / 2 - cw / 2);
    hRect(cx0, 11, cw, 10, 0x080b11, 0.94);
    hRect(cx0, 11, cw, 1, G.dayT > 0.76 ? 0x3b4a72 : 0x6b5322, 1);
    hTextC(clock, W / 2, 13, 1, G.dayT > 0.76 ? 0xb9c6e8 : 0xffe6b0);
  }
  // thin remainder bar under the top strip
  hRect(0, 22, W, 1, 0x1a2130, 0.9);
  hRect(0, 22, Math.round(W * (1 - G.dayT)), 1, G.dayT > 0.76 ? 0x6a7bb8 : 0xf2c14e, 0.9);

  // tray bottom-left
  panel(6, H - 30, TRAY_MAX * 23 + 6, 24, { alpha: 0.72 });
  traySlots(9, H - 27);

  // station meter: lives in the HUD while an action is running
  if (G.action) {
    const a = G.action;
    const mw = 108, mh = 20;
    const mx = Math.round((W - mw) / 2), my = H - 52;
    panel(mx, my, mw, mh, { alpha: 0.92, fill: 0x141a26 });
    hText(a.station.name === 'SODA' ? 'POUR' : a.station.name === 'GRILL' ? 'COOK' : 'FRY', mx + 5, my + 3, 1, 0xf1e0bd);
    const tx = mx + 5, tw2 = mw - 10, ty = my + 11, th = 6;
    hRect(tx, ty, tw2, th, 0x2b3242);
    const zx = Math.round(tx + (a.c - a.w) * tw2), zw = Math.max(2, Math.round(a.w * 2 * tw2));
    hRect(zx, ty, zw, th, 0x2f6f52);
    hRect(Math.round(tx + (a.c - a.w * 0.36) * tw2), ty, Math.max(2, Math.round(a.w * 0.72 * tw2)), th, 0x5cba88);
    const nx = Math.round(tx + clamp(a.t / a.dur, 0, 1) * tw2);
    hRect(nx - 1, ty - 2, 3, th + 4, 0xffe9b8);
    hFrame(tx - 1, ty - 1, tw2 + 2, th + 2, 0x6a5f50);
  }

  // prompt / hint
  let hint = '';
  if (G.action) hint = '';
  else if (G.focus && G.focus.type === 'station') hint = TOUCH ? 'HOLD THE BUTTON' : 'HOLD SPACE TO ' + G.focus.ref.label.replace('HOLD TO ', '');
  else if (G.focus && G.focus.type === 'customer') {
    const c = G.focus.ref;
    const need = c.order.filter((it) => !G.tray.some((t) => t.item === it));
    hint = need.length ? 'NEED ' + need.map((n) => ITEMS[n].name).join(' + ') : TOUCH ? 'SERVE' : 'PRESS SPACE TO SERVE';
  }
  if (hint) {
    const tw = textWidth(hint, 1) + 10;
    hRect((W - tw) / 2, H - 46, tw, 13, 0x0a0d14, 0.6);
    hTextC(hint, W / 2, H - 43, 1, 0xffd9a0);
  }

  // ticket stack on the right edge: one ticket per counter spot, ordered the
  // same way as the counter (left spot at the top)
  const tw3 = 26, th3 = 17;
  const railX = W - tw3 - 4;
  hTextR('COUNTER', W - 5, 37, 1, 0x6d7a92);
  for (let i = 0; i < 3; i++) {
    const ty = 46 + i * (th3 + 3);
    const c = G.customers.find((cc) => cc.slot === i && (cc.state === 'wait' || cc.state === 'walk'));
    const lit = !!(c && G.focus && G.focus.type === 'customer' && G.focus.ref === c);
    hRect(railX, ty, tw3, th3, lit ? 0x2b3448 : c ? 0x1a2130 : 0x11151d, c ? 0.92 : 0.45);
    hFrame(railX, ty, tw3, th3, lit ? 0xf2c14e : c ? 0x6d7a92 : 0x2a3242);
    if (lit) hRect(railX - 3, ty, 2, th3, 0xf2c14e);
    if (c) {
      for (let k = 0; k < c.order.length; k++) {
        const col = c.order[k] === 'burger' ? 0xf0b56e : c.order[k] === 'fries' ? 0xf3c860 : 0xd94f43;
        hRect(railX + 3 + k * 7, ty + 3, 5, 4, col);
      }
      const frac = clamp(c.patience / c.maxPatience, 0, 1);
      const col = frac > 0.55 ? 0x66d68f : frac > 0.28 ? 0xf2c14e : 0xe0574a;
      hRect(railX + 3, ty + th3 - 6, tw3 - 6, 3, 0x2a2030);
      hRect(railX + 3, ty + th3 - 6, Math.max(1, Math.round((tw3 - 6) * frac)), 3, col);
    }
  }

  // announcement
  if (G.announcement) {
    const s = 2;
    const tw = textWidth(G.announcement.text, s);
    hTextC(G.announcement.text, W / 2, 58, s, G.announcement.hex);
    hRect(W / 2 - tw / 2 - 10, 57, tw + 20, 1, G.announcement.hex, 0.5);
  }

  // touch controls
  if (TOUCH) {
    const bx = W - 62, by = H - 62;
    const held = IN.hold;
    hRect(bx, by, 54, 54, held ? 0x3a2a18 : 0x141a24, held ? 0.95 : 0.7);
    hFrame(bx, by, 54, 54, held ? 0xf2c14e : 0x54607a);
    hFrame(bx + 2, by + 2, 50, 50, held ? 0x8a6a30 : 0x252d3d);
    hTextC('HOLD', bx + 27, by + 20, 2, held ? 0xffe6a8 : 0xd6cbb4);
    if (UI.stick.active) {
      hRect(UI.stick.ox - 26, UI.stick.oy - 26, 52, 52, 0x0a0d14, 0.25);
      hFrame(UI.stick.ox - 26, UI.stick.oy - 26, 52, 52, 0x54607a);
      hRect(UI.stick.ox + UI.stick.x * 18 - 5, UI.stick.oy + UI.stick.y * 18 - 5, 10, 10, 0xf1e0bd, 0.8);
    }
  }

  if (G.dev) {
    hText(Math.round(APP.fpsSmooth) + ' FPS  Q:' + REN.geo.length + '  S:' + (REN.sprites.length - REN.staticSprites), 6, H - 42, 1, 0x7fffb0);
  }
}

function drawTitle() {
  const W = REN.W, H = REN.H;
  const portrait = !!(APP.portrait && TOUCH);
  // dark curtain top/bottom for legibility
  hRect(0, 0, W, portrait ? 74 : 92, 0x080a10, 0.62);
  hRect(0, H - 40, W, 40, 0x080a10, 0.6);
  const title = 'MIDNIGHT DINER';
  const sc = portrait ? 2 : (W < 300 ? 2 : 3);
  const ty = portrait ? 12 : 26;
  hTextC(title, W / 2 + 1, ty + 1, sc, 0x3a1a12);
  hTextC(title, W / 2, ty, sc, 0xffd9a0);
  hTextC('BURGERS - FRIES - SODA', W / 2, ty + 26, 1, 0x8fe0c8);
  if (!portrait) hTextC('A LATE SHIFT BEHIND THE COUNTER', W / 2, ty + 36, 1, 0x9aa6bd);

  const bw = Math.min(portrait ? 178 : 160, W - 40);
  const bx = Math.round((W - bw) / 2);
  const by0 = portrait ? 60 : 84;
  if (button('play', bx, by0, bw, 22, 'START SHIFT', { tone: 'mark' })) startFromMenu();
  if (button('howto', bx, by0 + 28, bw, 20, 'HOW TO PLAY', { tone: 'alt' })) { G.returnTo = 'title'; G.mode = 'howto'; SFX.ui(); }
  if (button('sound', bx, by0 + 52, bw, 18, G.muted ? 'SOUND OFF' : 'SOUND ON')) { toggleMute(); }

  if (portrait) hTextC('BEST IN LANDSCAPE', W / 2, H - 34, 1, 0xffb08a);
  hTextC('BEST $' + G.best, W / 2, H - 22, 1, 0xf2c14e);
  hTextR('BUILD ' + BUILD, W - 4, H - 10, 1, 0x5a6478, false);
}

function drawHowTo() {
  const W = REN.W, H = REN.H;
  hRect(0, 0, W, H, 0x05070c, 0.84);
  const pw = Math.min(W - 12, 280), px = Math.round((W - pw) / 2);
  const py = 6, ph = H - 14;
  panel(px, py, pw, ph, { fill: 0x11161f, edge: 0x4a566e, alpha: 0.97, light: true });
  hTextC('HOW TO PLAY', W / 2, py + 7, 2, 0xffd9a0);
  hRect(px + 8, py + 24, pw - 16, 1, 0x3a4356);

  const controls = TOUCH
    ? ['LEFT DRAG - WALK', 'RIGHT DRAG - LOOK', 'HOLD BUTTON - COOK / SERVE']
    : ['W A S D - WALK', 'MOUSE DRAG / ARROWS - LOOK', 'HOLD SPACE - COOK / SERVE'];
  let y = py + 30;
  for (const line of controls) { hText(line, px + 9, y, 1, 0x8fe0c8); y += 9; }
  y += 5;
  // the three things you can make
  const icx = px + 9;
  hSprite(ICON.burger, icx, y - 3, 1, 1);
  hSprite(ICON.fries, icx + 22, y - 3, 1, 1);
  hSprite(ICON.drink, icx + 44, y - 3, 1, 1);
  hText('BURGER - FRIES - SODA', icx + 66, y + 2, 1, 0xd9d2c0);
  y += 18;

  const lines = [
    'GUESTS ORDER AT THE COUNTER.',
    'HOLD A STATION, THEN RELEASE',
    'WHEN THE NEEDLE IS IN THE GREEN',
    'BAND. PERFECT TIMING PAYS MORE.',
    'CARRY 4 ITEMS. SERVE THE WHOLE',
    'ORDER BEFORE THE BAR EMPTIES.',
    'THREE ANGRY GUESTS END THE SHIFT.',
  ];
  for (const line of lines) { hText(line, px + 9, y, 1, 0xd9d2c0); y += 9; }

  const by = Math.min(py + ph - 24, y + 4);
  if (button('back', W / 2 - 60, by, 120, 20, 'BACK')) {
    const back = G.returnTo || 'title';
    G.returnTo = null;
    G.mode = back;
    SFX.uiBack();
  }
}

function drawPause() {
  const W = REN.W, H = REN.H;
  hRect(0, 0, W, H, 0x05070c, 0.74);
  const pw = Math.min(212, W - 24), px = Math.round((W - pw) / 2);
  const py = 8, ph = 164;
  panel(px, py, pw, ph, { fill: 0x11161f, edge: 0x4a566e, alpha: 0.97, light: true });
  hTextC('PAUSED', W / 2, py + 5, 2, 0xffd9a0);
  hTextC('$' + G.score + '  -  LV ' + G.level, W / 2, py + 22, 1, 0x9aa6bd);

  const bw = pw - 16, bx = px + 8;
  if (button('resume', bx, py + 34, bw, 18, 'RESUME')) { G.mode = 'play'; SFX.ui(); }
  if (button('howto2', bx, py + 54, bw, 18, 'HOW TO PLAY')) { G.returnTo = 'pause'; G.mode = 'howto'; SFX.ui(); }
  if (button('sound2', bx, py + 74, bw, 18, G.muted ? 'SOUND OFF' : 'SOUND ON')) toggleMute();
  const fsOn = !!(typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement));
  if (button('full', bx, py + 94, bw, 18, fsOn ? 'FULLSCREEN ON' : 'FULLSCREEN OFF')) toggleFull();
  const sharpName = G.settings.sharp === 0 ? 'AUTO' : G.settings.sharp + 'X';
  if (button('sharp', bx, py + 114, bw, 18, 'PIXELS ' + sharpName)) {
    G.settings.sharp = G.settings.sharp === 0 ? 1 : G.settings.sharp === 1 ? 2 : 0;
    layout(); saveSettings(); SFX.ui();
  }
  if (button('quit', bx, py + 134, bw, 17, 'QUIT TO TITLE')) {
    G.mode = 'title'; resetShift(); SFX.uiBack();
  }
  hTextC('ESC RESUME   M MUTE', W / 2, py + ph - 9, 1, 0x5d6a80, false);
}

function drawOver() {
  const W = REN.W, H = REN.H;
  hRect(0, 0, W, H, 0x05070c, 0.78);
  const pw = Math.min(200, W - 30), px = Math.round((W - pw) / 2);
  panel(px, 20, pw, 138, { fill: 0x141019, edge: 0x6a4a56, alpha: 0.96, light: true });
  hTextC(G.endReason === 'time' ? 'CLOSING TIME' : 'SHIFT OVER', W / 2, 28, 2, G.endReason === 'time' ? 0x9fe8ff : 0xff9a8a);
  hTextC('$' + G.score, W / 2, 46, 3, 0xffe6a8);
  hTextC('BEST $' + G.best, W / 2, 72, 1, 0xf2c14e);
  hTextC('SERVED ' + G.stats.served + '   PERFECT ' + G.stats.perfect, W / 2, 82, 1, 0x9aa6bd);
  hTextC('ANGRY ' + G.stats.angry + '   BEST STREAK ' + G.bestStreak, W / 2, 92, 1, 0x9aa6bd);
  const bw = pw - 24, bx = px + 12;
  if (button('retry', bx, 106, bw, 20, 'ONE MORE SHIFT', { tone: 'mark' })) startFromMenu();
  if (button('title', bx, 130, bw, 18, 'BACK TO TITLE', { tone: 'alt' })) { G.mode = 'title'; resetShift(); SFX.uiBack(); }
}

function startFromMenu() {
  audioResume();
  startGame();
}

function toggleMute() {
  G.muted = !G.muted;
  if (AU.master) AU.master.gain.value = G.muted ? 0 : 1;
  SFX.ui();
}

function drawUI() {
  UI.buttons.length = 0;
  if (G.mode === 'play' || G.mode === 'pause') drawHUD();
  if (G.mode === 'title') drawTitle();
  else if (G.mode === 'howto') drawHowTo();
  else if (G.mode === 'pause') drawPause();
  else if (G.mode === 'over') drawOver();

  // hover from the live pointer position
  UI.hoverId = null;
  for (const b of UI.buttons) {
    if (UI.pointer.x >= b.x && UI.pointer.x <= b.x + b.w && UI.pointer.y >= b.y && UI.pointer.y <= b.y + b.h) {
      UI.hoverId = b.id;
    }
  }
  // keyboard focus fallback
  if (UI.usingKeyboard && UI.buttons.length) {
    if (UI.focusIdx >= UI.buttons.length) UI.focusIdx = 0;
    hFrame(UI.buttons[UI.focusIdx].x - 1, UI.buttons[UI.focusIdx].y - 1, UI.buttons[UI.focusIdx].w + 2, UI.buttons[UI.focusIdx].h + 2, 0xf2c14e);
  }
  UI.clickedId = null;
  musicTick();
}
