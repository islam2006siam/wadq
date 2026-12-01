// build_hosted.mjs — writes dist/wadq_hosted.html: the same app, shaped for a hosting page that supplies its own
// document skeleton (doctype, head, body) and blocks calls to other hosts.
// Differences from dist/wadq.html: no document wrapper of its own, the page direction is set by script, the sticky
// bar clears the phone's top inset, and the notes view explains that the vision-model reading is not available there.
//
// Run from Final Stage/02_prototype, after  node tools/build_app.mjs :   node tools/build_hosted.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PROTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let html = readFileSync(path.join(PROTO, 'dist', 'wadq.html'), 'utf8');

const title = (html.match(/<title>[^<]*<\/title>/) || [''])[0];
const style = (html.match(/<style>[\s\S]*?<\/style>/) || [''])[0];
const script = (html.match(/<script>[\s\S]*<\/script>/) || [''])[0];
if (!title || !style || !script) throw new Error('dist/wadq.html does not have the expected parts: build it first');

const css = style.replace('<style>', '<style>\n/* hosted copy: one light look, set explicitly */\n:root { color-scheme: light; }')
  .replace(/\.top \{([^}]*?)top: 0;/, '.top {$1top: env(safe-area-inset-top, 0px);');
const boot = '<script>\ndocument.documentElement.lang = "ar"; document.documentElement.dir = "rtl"; window.WADQ_HOSTED = true;\n</script>';
const out = [title, css, '<noscript>يحتاج هذا النموذج إلى تشغيل JavaScript في المتصفح.</noscript>', boot, script].join('\n') + '\n';
writeFileSync(path.join(PROTO, 'dist', 'wadq_hosted.html'), out, 'utf8');
console.log(`dist/wadq_hosted.html written: ${(Buffer.byteLength(out) / 1024).toFixed(0)} KB`);
