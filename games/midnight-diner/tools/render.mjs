// Headless render harness: runs the game's own renderer in Node (no browser)
// and writes PNG frames so the 3D view can be inspected during development.
// Usage: node tools/render.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const outDir = process.argv[2] || path.join(root, '.shots');

export function loadGame(file = path.join(root, 'index.html')) {
  const html = fs.readFileSync(file, 'utf8');
  const m = html.match(/<script>([\s\S]*)<\/script>/);
  if (!m) throw new Error('no <script> found in ' + file);
  const code = m[1];

  const listeners = [];
  const makeCtx = (w, h) => ({
    canvas: { width: w, height: h },
    imageSmoothingEnabled: false,
    createImageData: (iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
    putImageData() {}, fillRect() {}, clearRect() {}, drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {},
  });
  const canvasEl = {
    width: 320, height: 180, style: {},
    getContext: () => makeCtx(320, 180),
    addEventListener() {}, removeEventListener() {},
  };
  const sandbox = {
    __HEADLESS: true,
    console,
    Math, Date, JSON, performance: { now: () => 0 },
    Uint32Array, Uint8ClampedArray, Float32Array, Float64Array, Int32Array, Uint8Array, Array, Object, String, Number, Boolean, Map, Set, Symbol, Error, isNaN, parseInt, parseFloat,
    document: {
      getElementById: () => canvasEl,
      createElement: () => canvasEl,
      addEventListener() {}, removeEventListener() {},
      body: { style: {}, appendChild() {} },
      documentElement: { style: {} },
      hidden: false,
    },
    window: {
      innerWidth: 1440, innerHeight: 810, devicePixelRatio: 1,
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      requestAnimationFrame() {},
      localStorage: { getItem: () => null, setItem() {} },
      location: { search: '' },
    },
    requestAnimationFrame: () => 0,
    localStorage: { getItem: () => null, setItem() {} },
    navigator: { maxTouchPoints: 0, userAgent: 'node' },
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: file });
  if (!sandbox.__MD) throw new Error('game did not expose __MD');
  return sandbox;
}

// --- minimal PNG writer ----------------------------------------------------
const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
export function writePNG(file, w, h, rgba, scale = 1) {
  const W = w * scale, H = h * scale;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  let o = 0;
  for (let y = 0; y < H; y++) {
    raw[o++] = 0;
    const sy = (y / scale) | 0;
    for (let x = 0; x < W; x++) {
      const sx = (x / scale) | 0;
      const i = (sy * w + sx) * 4;
      raw[o++] = rgba[i]; raw[o++] = rgba[i + 1]; raw[o++] = rgba[i + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(file, png);
  return png.length;
}

export function shot(game, name, cam, opts = {}) {
  const { REN } = game.__MD;
  fs.mkdirSync(outDir, { recursive: true });
  if (game.__MD.setCam) game.__MD.setCam(cam.x, cam.y, cam.z, cam.yaw, cam.pitch || 0);
  if (game.__MD.prepareShot) game.__MD.prepareShot(opts);
  game.__MD.renderFrame();
  const file = path.join(outDir, name + '.png');
  const bytes = writePNG(file, REN.RW, REN.RH, new Uint8Array(REN.fb.buffer), opts.scale || 3);
  console.log(`  ${name}.png  ${REN.W}x${REN.H}  ${(bytes / 1024).toFixed(0)} KB`);
  return file;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const game = loadGame();
  const { REN, buildWorld } = game.__MD;
  buildWorld();
  shot(game, 'checking', { x: 0, y: 1.62, z: -6.0, yaw: 0, pitch: 0 });
  shot(game, 'stations', { x: 0, y: 1.62, z: -5.2, yaw: Math.PI, pitch: 0.02 });
  shot(game, 'overview', { x: 0, y: 3.0, z: -5.0, yaw: 0, pitch: -0.5 });
  shot(game, 'from-dining', { x: 0, y: 1.6, z: 1.5, yaw: Math.PI, pitch: 0.05 });
  console.log('framebuffer', REN.W + 'x' + REN.H);
}
