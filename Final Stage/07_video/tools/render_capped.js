#!/usr/bin/env node
/* render_capped.js - renders the demo video like the lesson engine's own background renderer, with one difference:
   the video bit rate is capped, because the hackathon accepts files of 20 MB at most.
   The engine is not changed: this launcher opens the same lesson page, caps the recorder's bit rate before the page
   starts, and calls the page's own recordVideo().

   usage (the lesson server must be running):
     node tools/render_capped.js --url http://localhost:8791/07_video/wadq_demo.html --kbps 1100 --name Wadq_Prototype_Demo [--rate 1.05] */
const fs = require('fs'), path = require('path');
const ENGINE = process.env.LESSON_ENGINE;                              // the folder of the lesson engine on this machine
if (!ENGINE) { console.error('set LESSON_ENGINE to the folder of the lesson engine'); process.exit(1); }
const puppeteer = require(path.join(ENGINE, 'tools', 'node_modules', 'puppeteer-core'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url'), kbps = +arg('kbps', 1100), name = arg('name', 'Wadq_Prototype_Demo'), rate = +arg('rate', 1);
const dir = path.resolve(__dirname, '..'), vdir = path.join(dir, 'videos'), tmp = path.join(vdir, '.tmp_capped');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const OPTS = { start: 0, end: 999, voice: 'gv', gvVoice: 'Microsoft Hamed Online (Natural) - Arabic (Saudi Arabia)', rate, aspect: 'a169',
  narr: 'ar', slides: 'ar', subs: 'ar', hook: false, theme: 'light', background: true, noCrop: true };

(async () => {
  if (!url) throw new Error('give --url');
  if (!CHROME) throw new Error('Chrome or Edge not found');
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', defaultViewport: { width: 1920, height: 1080 },
    args: ['--autoplay-policy=no-user-gesture-required', '--auto-accept-this-tab-capture', '--window-size=1920,1080', '--hide-scrollbars', '--mute-audio', '--disable-audio-output'] });
  try {
    const p = await b.newPage();
    const cdp = await p.target().createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: tmp });
    await p.evaluateOnNewDocument((cap) => {
      const MR = window.MediaRecorder;                                      // the recorder asks for 10 Mbit/s; hold it to the cap
      window.MediaRecorder = class extends MR { constructor(stream, o) { super(stream, Object.assign({}, o, { videoBitsPerSecond: Math.min((o && o.videoBitsPerSecond) || 1e9, cap), audioBitsPerSecond: 96000 })); } };
      addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.toast{display:none!important}'; document.head.appendChild(st); });
    }, kbps * 1000);
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('window.__lesson', { timeout: 60000 });
    await p.evaluate((o) => { document.documentElement.setAttribute('data-theme', o.theme); o.end = Math.min(o.end, __lesson.CUES.length);
      window.__vres = null; __lesson.recordVideo(o).then((r) => window.__vres = r || { none: true }, (e) => window.__vres = { error: String(e && e.message || e) }); }, OPTS);
    let res = null, last = -1; const t0 = Date.now();
    while (!res) {
      await new Promise((r) => setTimeout(r, 1500));
      const st = await p.evaluate(() => ({ res: window.__vres, cur: __lesson.cur, step: __lesson.studioStep, n: __lesson.CUES.length }));
      res = st.res;
      if (!res && st.cur !== last) { last = st.cur; console.log(`${Math.round((Date.now() - t0) / 1000)} s  ${st.step}  sentence ${st.cur + 1} of ${st.n}`); }
      if (Date.now() - t0 > 12 * 60 * 1000) throw new Error('no result after 12 minutes');
    }
    if (res.error) throw new Error(res.error);
    let file = null; for (let k = 0; k < 60 && !file; k++) { await new Promise((r) => setTimeout(r, 500)); file = fs.readdirSync(tmp).find((f) => /\.(mp4|webm)$/.test(f)); }
    if (!file) throw new Error('the recorder produced no file');
    const out = path.join(vdir, name + path.extname(file)); fs.rmSync(out, { force: true }); fs.renameSync(path.join(tmp, file), out);
    const mb = fs.statSync(out).size / 1048576;
    console.log(`DONE ${path.basename(out)}  ${mb.toFixed(2)} MB  rendered in ${Math.round((Date.now() - t0) / 1000)} s  cap ${kbps} kbit/s  ${mb <= 20 ? 'within the 20 MB limit' : 'OVER the 20 MB limit'}`);
  } finally { await b.close().catch(() => {}); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.log('FAILED ' + (e.message || e)); process.exit(1); });
