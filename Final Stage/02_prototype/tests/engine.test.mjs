// engine.test.mjs — the unit tests of analysis/tests/test_engine.R, one for one, on the browser engine.
// Run from Final Stage/02_prototype:   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import W from '../engine/wadq_engine.js';

const T0 = Date.UTC(2022, 10, 24, 0, 0);
const mk = (mm, start = T0) => mm.map((v, i) => ({ t: start + i * W.HOUR, mm: v }));
const rep = (v, n) => Array(n).fill(v);
const pol = [
  { policy_id: 'T-1', area: 'A', active_from: Date.UTC(2022, 0, 1), active_to: Date.UTC(2022, 11, 31) },
  { policy_id: 'T-2', area: 'A', active_from: Date.UTC(2022, 0, 1), active_to: Date.UTC(2022, 11, 31) },
  { policy_id: 'T-3', area: 'B', active_from: Date.UTC(2022, 0, 1), active_to: Date.UTC(2022, 11, 31) },
];
const max = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity);

test('SHA-256 matches the platform implementation', () => {
  for (const s of ['', 'abc', 'تحقق المحفّز في حيّك', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'ودق|1|2022-11-24T11:00:00|trigger|{"a":1}'.repeat(40)])
    assert.equal(W.sha256(s), createHash('sha256').update(s, 'utf8').digest('hex'));
});

test('no trigger below the threshold', () => {
  const m = W.monitor(mk(rep(1, 48)), 30, 'A');
  assert.equal(m.events.length, 0);
  assert.equal(max(m.readings.roll[24]), 24);
});

test('trigger fires at the first hour the 24 h total reaches the threshold', () => {
  const m = W.monitor(mk([...rep(0, 10), ...rep(5, 10), ...rep(0, 20)]), 30, 'A');      // 6 x 5 mm = 30 mm reached at hour index 15
  assert.equal(m.events.length, 1);
  assert.equal(m.events[0].trigger_time, Date.UTC(2022, 10, 24, 15, 0));
  assert.equal(m.events[0].index_mm, 30);
});

test('6 h window can trigger on its own when configured', () => {
  const mm = [...rep(0, 5), ...rep(6, 4), ...rep(0, 30)];
  const m1 = W.monitor(mk(mm), 30, 'A');
  const m2 = W.monitor(mk(mm), [{ window_h: 24, mm: 30 }, { window_h: 6, mm: 20 }], 'A');
  assert.equal(m1.events.length, 0); assert.equal(m2.events.length, 1); assert.equal(m2.events[0].window_h, 6);
});

test('crossings within 72 h form one event; after a 72 h gap a new event starts', () => {
  const m = W.monitor(mk([...rep(10, 4), ...rep(0, 40), ...rep(10, 4), ...rep(0, 100), ...rep(10, 4)]), 30, 'A');
  assert.equal(m.events.length, 2);
});

test('bad input is rejected', () => {
  assert.throws(() => W.monitor(mk([1, NaN, 1]), 10, 'A'));
  const s = mk([1, 2, 3, 4, 5]); s.splice(2, 1);
  assert.throws(() => W.monitor(s, 10, 'A'));
});

const ev = W.monitor(mk([...rep(10, 4), ...rep(0, 30)]), 30, 'A').events;
const t0 = ev[0].trigger_time;

test('alerts go only to active policies in the triggered area', () => {
  const a = W.alerts(ev, pol);
  assert.deepEqual(a.map((x) => x.policy_id).sort(), ['T-1', 'T-2']);
  assert.ok(a.every((x) => x.message.includes('تحقق المحفّز في حيّك')));
});

test('tiers pay the main-file amounts and the message states the amount', () => {
  const cl = [2, 3].map((tier, i) => ({ policy_id: ['T-1', 'T-2'][i], event_id: ev[0].event_id, confirm_time: t0 + W.HOUR, tier, plate_match: true, photo_in_area: true }));
  const s = W.settle(cl, ev, pol);
  assert.deepEqual(s.map((x) => x.payout), [5000, 10000]);
  assert.ok(s[0].message.includes('5,000 ريال'));
});

test('late, duplicate, out-of-area and unverified claims are not paid', () => {
  const ids = ['T-1', 'T-1', 'T-2', 'T-3', 'T-2'], hrs = [1, 2, 80, 1, 1], tiers = [1, 1, 1, 1, 2], plate = [true, true, true, true, false];
  const cl = ids.map((id, i) => ({ policy_id: id, event_id: ev[0].event_id, confirm_time: t0 + W.HOUR * hrs[i], tier: tiers[i], plate_match: plate[i], photo_in_area: true }));
  const s = W.settle(cl, ev, pol);
  assert.deepEqual(s.map((x) => x.decision), ['approved', 'rejected', 'rejected', 'rejected', 'rejected']);
  assert.equal(s.reduce((a, x) => a + x.payout, 0), 1500);
});

test('ledger hash chain verifies and detects tampering', () => {
  let L = W.ledgerNew();
  L = W.ledgerAppend(L, 'trigger', { event: 'x', mm: 31.2 }, t0);
  L = W.ledgerAppend(L, 'payout', { policy: 'T-1', amount: 5000 }, t0 + 60e3);
  assert.equal(W.ledgerVerify(L), true);
  const L2 = L.map((r) => ({ ...r })); L2[0].payload = L2[0].payload.replace('31.2', '29.0');
  assert.equal(W.ledgerVerify(L2), false);
  assert.equal(W.ledgerFirstBreak(L2), 0);
});

test('a saved ledger still verifies after it is read back', () => {
  let L = W.ledgerNew();
  L = W.ledgerAppend(L, 'trigger', { event: 'x', mm: 31.2 }, t0);
  L = W.ledgerAppend(L, 'payout', { policy: 'T-1', amount: 5000 }, t0 + 60e3);
  const R = W.ledgerFromCSV(W.ledgerToCSV(L));
  assert.deepEqual(R.map((r) => r.payload), L.map((r) => r.payload));
  assert.deepEqual(R.map((r) => r.hash), L.map((r) => r.hash));
  assert.equal(W.ledgerVerify(R), true);
  const empty = W.ledgerFromCSV(W.ledgerToCSV(W.ledgerNew()));           // an empty ledger (no trigger) also survives the round trip
  assert.equal(empty.length, 0);
  assert.equal(W.ledgerVerify(empty), true);
});
