// Build the single-file deliverable from src/ parts.
// Usage: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(root, 'src');
const files = fs.readdirSync(srcDir).filter(f => /\.(html|js)$/.test(f)).sort();

let head = '';
let js = '';
for (const f of files) {
  const text = fs.readFileSync(path.join(srcDir, f), 'utf8');
  if (f.endsWith('.html')) head += text;
  else js += `\n/* ===== ${f} ===== */\n` + text;
}

const html = head.replace('<!--JS-->', () => `<script>\n${js}\n</script>`);
// index.html is what the preview server serves; midnight-diner.html is the same
// bytes under a name that makes sense when the file is copied to a device.
fs.writeFileSync(path.join(root, 'index.html'), html);
fs.writeFileSync(path.join(root, 'midnight-diner.html'), html);
const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`built index.html + midnight-diner.html  ${kb} KB  (${files.length} parts)`);
