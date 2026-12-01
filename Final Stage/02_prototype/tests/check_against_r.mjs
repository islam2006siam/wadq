// check_against_r.mjs — proves the browser engine and the R engine agree on real rainfall.
//
// It reads only what the R analysis already wrote (nothing is recomputed in R here):
//   analysis/data/processed/hourly_power.csv     NASA POWER hourly rainfall, six cities, 2001-2025
//   analysis/outputs/return_levels.csv           the 5-year thresholds
//   analysis/outputs/replay_summary.csv          R replay of the four documented Jeddah floods
//   analysis/outputs/replay_ledger_JED-*.csv     the ledgers R wrote, with their SHA-256 hashes
//   analysis/outputs/engine_backtest*.csv        R run over every hour of the record
//
// Run from Final Stage/02_prototype:   node tests/check_against_r.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import W from '../engine/wadq_engine.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AN = path.resolve(HERE, '..', '..', '..', 'analysis');
const read = (...p) => readFileSync(path.join(AN, ...p), 'utf8');
const table = (text) => { const r = W.parseCSV(text); const h = r[0]; return r.slice(1).map((x) => Object.fromEntries(h.map((k, j) => [k, x[j]]))); };

const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); if (!ok) console.log('  FAIL  ' + name + (detail ? '  — ' + detail : '')); };
const near = (a, b, tol = 0.005) => Math.abs(Number(a) - Number(b)) <= tol + 1e-9;

// ---------------------------------------------------------------- inputs
const CITIES = ['Jeddah', 'Makkah', 'Riyadh', 'Madinah', 'Dammam', 'Abha'];
const rl = table(read('outputs', 'return_levels.csv'));
const THR = Object.fromEntries(CITIES.map((c) => [c, Number(rl.find((r) => r.source === 'POWER-hourly' && r.index === '24h rolling' && r.city === c && r.T === '5').est)]));

const series = Object.fromEntries(CITIES.map((c) => [c, []]));
{
  const lines = read('data', 'processed', 'hourly_power.csv').split('\n');
  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i]; if (!ln) continue;
    const a = ln.indexOf(','), b = ln.indexOf(',', a + 1), c = ln.indexOf(',', b + 1);
    series[ln.slice(b + 1, c)].push({ t: Date.parse(ln.slice(0, a)), mm: Number(ln.slice(a + 1, b)) });
  }
}
const totalHours = CITIES.reduce((s, c) => s + series[c].length, 0);

// ---------------------------------------------------------------- 1. the four Jeddah floods, exactly as analysis/R/08_replay.R runs them
const EVENTS = [['JED-2009', '2009-11-25'], ['JED-2011', '2011-01-26'], ['JED-2022', '2022-11-24'], ['JED-2025', '2025-12-09']];
const POLICIES = ['DEMO-001', 'DEMO-002', 'DEMO-003'].map((id) => ({ policy_id: id, area: 'Jeddah', active_from: Date.UTC(2000, 0, 1), active_to: Date.UTC(2030, 11, 31) }));
const rs = table(read('outputs', 'replay_summary.csv'));
const DAY = 24 * W.HOUR;

function replay(date) {
  const d = Date.parse(date + 'T00:00:00Z');
  const s = series.Jeddah.filter((r) => r.t >= d - 3 * DAY && r.t < d + 3 * DAY);
  const m = W.monitor(s, THR.Jeddah, 'Jeddah');
  const al = W.alerts(m.events, POLICIES);
  let L = W.ledgerNew(), st = [];
  if (m.events.length) {
    const ev = m.events[0];
    L = W.ledgerAppend(L, 'trigger', { event_id: ev.event_id, index_mm: W.round2(ev.index_mm), threshold_mm: W.round2(ev.threshold_mm), window_h: ev.window_h }, ev.trigger_time);
    for (const a of al) L = W.ledgerAppend(L, 'alert', { policy_id: a.policy_id, event_id: a.event_id }, a.trigger_time);
    const claims = [['DEMO-001', 2, 2], ['DEMO-002', 30, 1], ['DEMO-003', 80, 1], ['DEMO-001', 3, 2]]          // scripted test inputs, as in 08_replay.R
      .map(([id, h, tier]) => ({ policy_id: id, event_id: ev.event_id, confirm_time: ev.trigger_time + h * W.HOUR, tier, plate_match: true, photo_in_area: true }));
    st = W.settle(claims, m.events, POLICIES);
    for (const x of st) L = W.ledgerAppend(L, x.decision === 'approved' ? 'payout' : 'rejection', { policy_id: x.policy_id, tier: x.tier, amount: x.payout }, x.confirm_time);
  }
  return { m, al, st, L };
}

let ledgerRows = 0;
for (const [id, date] of EVENTS) {
  const r = replay(date), ref = rs.find((x) => x.event_id === id);
  const maxRoll = r.m.readings.roll[24].reduce((a, v) => (v > a ? v : a), -Infinity);
  check(`${id}: trigger decision`, (r.m.events.length > 0) === (ref.triggered_24h === 'TRUE'));
  check(`${id}: highest 24 h total`, near(maxRoll, ref.max_roll24), `${maxRoll} vs ${ref.max_roll24}`);
  check(`${id}: trigger time`, (r.m.events.length ? W.fmtMinute(r.m.events[0].trigger_time) : '') === ref.trigger_time, `${r.m.events.length ? W.fmtMinute(r.m.events[0].trigger_time) : '(none)'} vs ${ref.trigger_time || '(none)'}`);
  check(`${id}: approved claims`, r.st.filter((x) => x.decision === 'approved').length === Number(ref.approved));
  check(`${id}: amount paid`, r.st.reduce((a, x) => a + x.payout, 0) === Number(ref.paid));
  const refL = W.ledgerFromCSV(read('outputs', `replay_ledger_${id}.csv`));
  check(`${id}: R ledger passes the browser hash check`, W.ledgerVerify(refL));
  check(`${id}: ledger length`, r.L.length === refL.length, `${r.L.length} vs ${refL.length}`);
  const same = r.L.length === refL.length && r.L.every((x, i) => ['seq', 'time', 'type', 'payload', 'prev_hash', 'hash'].every((k) => String(x[k]) === String(refL[i][k])));
  check(`${id}: every ledger record and hash identical to R`, same);
  ledgerRows += refL.length;
  // the customer messages R printed in its log
  const log = read('outputs', `replay_log_${id}.txt`);
  check(`${id}: customer messages identical to R`, r.st.every((x) => log.includes(x.message)) && r.al.every((a) => log.includes(a.message)));
}

// ---------------------------------------------------------------- 2. every hour of the record, six cities
const bt = table(read('outputs', 'engine_backtest.csv')), btEv = table(read('outputs', 'engine_backtest_events.csv'));
let allEvents = 0;
for (const c of CITIES) {
  const m = W.monitor(series[c], THR[c], c), ref = bt.find((x) => x.city === c), refEv = btEv.filter((x) => x.city === c);
  allEvents += m.events.length;
  const years = new Set(m.events.map((e) => new Date(e.trigger_time).getUTCFullYear())).size;
  const hoursAbove = m.readings.above.reduce((a, v) => a + v, 0);
  const maxIndex = m.readings.roll[24].reduce((a, v) => (v > a ? v : a), -Infinity);
  check(`${c}: hours read`, series[c].length === Number(ref.hours));
  check(`${c}: number of events`, m.events.length === Number(ref.events), `${m.events.length} vs ${ref.events}`);
  check(`${c}: years with a trigger`, years === Number(ref.trigger_years));
  check(`${c}: hours above the threshold`, hoursAbove === Number(ref.hours_above), `${hoursAbove} vs ${ref.hours_above}`);
  check(`${c}: highest index`, near(maxIndex, ref.max_index_mm));
  const sameEv = m.events.length === refEv.length && m.events.every((e, i) => W.fmtMinute(e.trigger_time) === refEv[i].trigger_time && near(e.index_mm, refEv[i].index_mm) && near(e.peak_mm, refEv[i].peak_mm));
  check(`${c}: every event time, index and peak identical to R`, sameEv);
}
check('all cities: 46 events in 1,314,864 hours', allEvents === 46 && totalHours === 1314864, `${allEvents} events, ${totalHours} hours`);

// ---------------------------------------------------------------- report
const failed = checks.filter((c) => !c.ok);
const report = { run: new Date().toISOString(), engine: W.VERSION, hours: totalHours, events: allEvents, ledger_records_compared: ledgerRows, checks: checks.length, failed: failed.length, detail: checks };
writeFileSync(path.join(HERE, 'parity_report.json'), JSON.stringify(report, null, 1), 'utf8');
console.log(`Browser engine against the R engine: ${checks.length - failed.length} of ${checks.length} checks passed`);
console.log(`  ${totalHours.toLocaleString('en')} hours, ${allEvents} trigger events, ${ledgerRows} ledger records compared hash by hash`);
process.exit(failed.length ? 1 : 0);
