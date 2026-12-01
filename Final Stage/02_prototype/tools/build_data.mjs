// build_data.mjs — writes app/js/data.js, the only data the app carries.
//
// Everything is copied from files the analysis already wrote; nothing is typed by hand
// except the Arabic month names and the published rainfall figures of the four Jeddah floods
// (the same figures as EVENTS in analysis/R/00_config.R).
//
// Run from Final Stage/02_prototype:   node tools/build_data.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import W from '../engine/wadq_engine.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROTO = path.resolve(HERE, '..');
const V2 = path.resolve(PROTO, '..', '..');
const AN = path.join(V2, 'analysis');
const read = (...p) => readFileSync(path.join(AN, ...p), 'utf8');
const table = (text) => { const r = W.parseCSV(text); const h = r[0]; return r.slice(1).map((x) => Object.fromEntries(h.map((k, j) => [k, x[j]]))); };
const DAY = 24 * W.HOUR, BEFORE_DAYS = 3, AFTER_DAYS = 5;                       // R replays use 3 days before; the app shows 5 days after, to reach the 72-hour deadline
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const dateAr = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

// ---- cities and thresholds
const CITY = [['Jeddah', 'جدة', 3712917], ['Makkah', 'مكة المكرمة', 2385509], ['Riyadh', 'الرياض', 6924566], ['Madinah', 'المدينة المنورة', 1411599], ['Dammam', 'الدمام', 1386166], ['Abha', 'أبها', 334290]];
const popAll = CITY.reduce((s, c) => s + c[2], 0);
const rl = table(read('outputs', 'return_levels.csv'));
const cities = CITY.map(([id, ar, pop]) => ({
  id, ar, pop, weight: pop / popAll,
  threshold: Number(rl.find((r) => r.source === 'POWER-hourly' && r.index === '24h rolling' && r.city === id && r.T === '5').est),
}));
const thr = Object.fromEntries(cities.map((c) => [c.id, c.threshold]));

// ---- hourly rainfall, kept in memory by city
const series = Object.fromEntries(cities.map((c) => [c.id, new Map()]));
{
  const lines = read('data', 'processed', 'hourly_power.csv').split('\n');
  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i]; if (!ln) continue;
    const a = ln.indexOf(','), b = ln.indexOf(',', a + 1), c = ln.indexOf(',', b + 1);
    series[ln.slice(b + 1, c)].set(Date.parse(ln.slice(0, a)), Number(ln.slice(a + 1, b)));
  }
}
function windowOf(city, isoDate) {
  const d = Date.parse(isoDate + 'T00:00:00Z'), t0 = d - BEFORE_DAYS * DAY, n = (BEFORE_DAYS + AFTER_DAYS) * 24, mm = [];
  for (let i = 0; i < n; i++) { const v = series[city].get(t0 + i * W.HOUR); if (v === undefined) break; mm.push(v); }   // the record ends on 31 Dec 2025
  return { t0, mm };
}

// ---- events: every trigger in the record, plus the documented Jeddah flood the index missed
const FLOODS = {                                                                  // published figures, as in analysis/R/00_config.R
  'Jeddah|2009-11-25': { id: 'JED-2009', published_mm: 70, published_ar: 'أكثر من 70 ملم في نحو أربع ساعات' },
  'Jeddah|2011-01-26': { id: 'JED-2011', published_mm: null, published_ar: 'أشد مطر منذ 17 سنة بحسب السكان' },
  'Jeddah|2022-11-24': { id: 'JED-2022', published_mm: 179, published_ar: '179 ملم في ست ساعات، الأعلى في تاريخ جدة' },
  'Jeddah|2025-12-09': { id: 'JED-2025', published_mm: 135, published_ar: '135 ملم' },
};
const btEv = table(read('outputs', 'engine_backtest_events.csv'));
const list = btEv.map((e) => ({ city: e.city, date: e.trigger_time.slice(0, 10), r_trigger_time: e.trigger_time, r_index_mm: Number(e.index_mm), r_peak_mm: Number(e.peak_mm) }));
list.push({ city: 'Jeddah', date: '2011-01-26', r_trigger_time: null, r_index_mm: null, r_peak_mm: null });
const events = list.map((e) => {
  const f = FLOODS[e.city + '|' + e.date] || null, w = windowOf(e.city, e.date);
  // run the browser engine on the exported window and keep only events that still match R
  const m = W.monitor(w.mm.map((v, i) => ({ t: w.t0 + i * W.HOUR, mm: v })), thr[e.city], e.city);
  const first = m.events.find((x) => W.fmtMinute(x.trigger_time) === e.r_trigger_time) || null;
  if (e.r_trigger_time && !first) throw new Error(`window for ${e.city} ${e.date} does not reproduce the R trigger`);
  if (!e.r_trigger_time && m.events.length) throw new Error(`unexpected trigger for ${e.city} ${e.date}`);
  return { id: f ? f.id : `${e.city.slice(0, 3).toUpperCase()}-${e.date}`, city: e.city, date: e.date, label_ar: dateAr(e.date), documented: !!f,
           published_mm: f ? f.published_mm : null, published_ar: f ? f.published_ar : null, t0: w.t0, mm: w.mm,
           triggered: !!e.r_trigger_time, r_trigger_time: e.r_trigger_time, r_index_mm: e.r_index_mm, r_peak_mm: e.r_peak_mm };
}).sort((a, b) => (a.city === b.city ? a.date.localeCompare(b.date) : cities.findIndex((c) => c.id === a.city) - cities.findIndex((c) => c.id === b.city)));

// ---- Jeddah districts (assumptions of the analysis, shown as such in the app)
const dthr = Object.fromEntries(table(read('outputs', 'district_thresholds.csv')).map((r) => [r.district, Number(r.thr_settle)]));
const districts = table(read('outputs', 'district_relativities.csv')).map((r) => ({
  id: r.district, ar: r.district_ar, lat: Number(r.lat), lon: Number(r.lon), elev_m: Number(r.elev_m),
  flood09: r.flood09 === 'TRUE', flood11: r.flood11 === 'TRUE', rel: Number(r.rel), price: Number(r.price_district), band: r.band, threshold: dthr[r.district],
}));

// ---- historical burn for 250,000 policies, by year
const burn = table(read('outputs', 'burn_by_year_250k.csv')).map((r) => ({ year: Number(r.year), cities: Number(r.cities_triggered), payout: Number(r.payout), which: r.which, loss_ratio: Number(r.loss_ratio_at_price) }));

// ---- the fact sheet and the parity report
const factFile = JSON.parse(readFileSync(path.join(PROTO, '..', '00_facts', 'facts.json'), 'utf8'));
const facts = Object.fromEntries(factFile.facts.map((f) => [f.id, f])), numbers = factFile.numbers;
const parityFile = path.join(PROTO, 'tests', 'parity_report.json');
const pr = existsSync(parityFile) ? JSON.parse(readFileSync(parityFile, 'utf8')) : null;
const parity = pr ? { run: pr.run, checks: pr.checks, failed: pr.failed, hours: pr.hours, events: pr.events, ledger_records: pr.ledger_records_compared } : null;

const data = { built: new Date().toISOString().slice(0, 10), source_ar: 'NASA POWER بالساعة (MERRA-2)، 2001–2025، بيانات نموذجية', before_days: BEFORE_DAYS, after_days: AFTER_DAYS,
               cities, events, districts, burn, numbers, facts, parity };
const out = '/* data.js — written by tools/build_data.mjs from the analysis outputs. Do not edit by hand. */\nwindow.WADQ_DATA = ' + JSON.stringify(data) + ';\n';
writeFileSync(path.join(PROTO, 'app', 'js', 'data.js'), out, 'utf8');
console.log(`data.js: ${cities.length} cities, ${events.length} events (${events.filter((e) => e.documented).length} documented Jeddah floods), ${districts.length} districts, ${burn.length} years, ${Object.keys(facts).length} facts; ${(out.length / 1024).toFixed(0)} KB`);
