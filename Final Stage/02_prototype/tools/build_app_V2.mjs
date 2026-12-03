// build_app_V2.mjs — packs the V2 page into one file that opens without internet: dist/wadq_V2.html
// The same packing as build_app.mjs, from app/index_V2.html. It does not read or write dist/wadq.html.
//
// Run from Final Stage/02_prototype:   node tools/build_data_V2.mjs && node tools/build_app_V2.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PROTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(PROTO, 'app');
let html = readFileSync(path.join(APP, 'index_V2.html'), 'utf8');

function block(name, make) {
  const re = new RegExp(`<!-- build:${name} -->([\\s\\S]*?)<!-- endbuild -->`);
  const m = html.match(re); if (!m) throw new Error('missing build block: ' + name);
  html = html.replace(re, () => make(m[1]));
}
block('css', (inner) => {
  const files = [...inner.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  const css = files.map((f) => {
    const dir = path.dirname(path.join(APP, f));
    return readFileSync(path.join(APP, f), 'utf8').replace(/url\(([^)]+\.woff2)\)/g, (_, u) => `url(data:font/woff2;base64,${readFileSync(path.resolve(dir, u)).toString('base64')})`);
  }).join('\n');
  return `<style>\n${css}\n</style>`;
});
block('js', (inner) => {
  const files = [...inner.matchAll(/src="([^"]+)"/g)].map((x) => x[1]);
  const js = files.map((f) => `/* ---- ${path.basename(f)} ---- */\n` + readFileSync(path.join(APP, f), 'utf8')).join('\n').replace(/<\/script/gi, '<\\/script');
  return `<script>\n${js}\n</script>`;
});
mkdirSync(path.join(PROTO, 'dist'), { recursive: true });
writeFileSync(path.join(PROTO, 'dist', 'wadq_V2.html'), html, 'utf8');
console.log(`dist/wadq_V2.html written: ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB (limit for an uploaded file is 20 MB)`);
