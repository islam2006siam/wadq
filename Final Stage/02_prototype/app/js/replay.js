/* replay.js — runs the trigger engine on one real rainfall window and exposes its state hour by hour.
 *
 * The rainfall is real (NASA POWER hourly). The three policies and their confirmations are test
 * inputs with no personal data, the same ones analysis/R/08_replay.R uses: a tier-2 claim after
 * 2 hours, a repeat of it after 3 hours, a tier-1 claim after 30 hours and a claim after 80 hours.
 * Here they are processed in the order they arrive, as a live system would.
 */
window.WadqReplay = (function () {
  'use strict';
  var W = window.Wadq, D = window.WADQ_DATA, HOUR = W.HOUR;
  var SCRIPT = [['DEMO-001', 2, 2], ['DEMO-001', 3, 2], ['DEMO-002', 30, 1], ['DEMO-003', 80, 1]];      // policy, hours after the trigger, tier

  function cityOf(id) { return D.cities.filter(function (c) { return c.id === id; })[0]; }
  function eventOf(id) { return D.events.filter(function (e) { return e.id === id; })[0]; }

  function create(eventId) {
    var ev = eventOf(eventId), city = cityOf(ev.city), thr = city.threshold;
    var series = ev.mm.map(function (v, i) { return { t: ev.t0 + i * HOUR, mm: v }; });
    var m = W.monitor(series, thr, ev.city);
    var trig = m.events.length ? m.events[0] : null;
    var policies = ['DEMO-001', 'DEMO-002', 'DEMO-003'].map(function (id) { return { policy_id: id, area: ev.city, active_from: Date.UTC(2000, 0, 1), active_to: Date.UTC(2030, 11, 31) }; });
    var steps = [], ledgers = [W.ledgerNew()];
    function push(step, type, payload) {
      steps.push(step);
      ledgers.push(W.ledgerAppend(ledgers[ledgers.length - 1], type, payload, step.at));
    }
    if (trig) {
      push({ at: trig.trigger_time, kind: 'trigger', event: trig }, 'trigger',
           { event_id: trig.event_id, index_mm: W.round2(trig.index_mm), threshold_mm: W.round2(trig.threshold_mm), window_h: trig.window_h });
      W.alerts([trig], policies).forEach(function (a) { push({ at: a.trigger_time, kind: 'alert', alert: a }, 'alert', { policy_id: a.policy_id, event_id: a.event_id }); });
      var claims = SCRIPT.map(function (s) { return { policy_id: s[0], event_id: trig.event_id, confirm_time: trig.trigger_time + s[1] * HOUR, tier: s[2], plate_match: true, photo_in_area: true }; });
      W.settle(claims, [trig], policies).forEach(function (x) {
        push({ at: x.confirm_time, kind: x.decision === 'approved' ? 'payout' : 'rejection', result: x }, x.decision === 'approved' ? 'payout' : 'rejection',
             { policy_id: x.policy_id, tier: x.tier, amount: x.payout });
      });
    }
    var roll = m.readings.roll[24], n = m.readings.n, peak = 0, peakAt = 0;
    for (var i = 0; i < n; i++) if (roll[i] > peak) { peak = roll[i]; peakAt = i; }
    var trigIndex = trig ? Math.round((trig.trigger_time - ev.t0) / HOUR) : null;

    /** Everything the screens need at hour index i of the window. */
    function at(i) {
      i = Math.max(0, Math.min(n - 1, i));
      var now = ev.t0 + i * HOUR, done = steps.filter(function (s) { return s.at <= now; });
      return { i: i, time: now, mm: m.readings.mm[i], roll: roll[i], ratio: roll[i] / thr, triggered: trigIndex !== null && i >= trigIndex,
               steps: done, ledger: ledgers[done.length],
               paid: done.reduce(function (s, x) { return s + (x.kind === 'payout' ? x.result.payout : 0); }, 0),
               deadline: trig ? trig.trigger_time + W.CONFIRM_HOURS * HOUR : null };
    }
    return { event: ev, city: city, threshold: thr, n: n, t0: ev.t0, mm: m.readings.mm, roll: roll, trigger: trig, trigIndex: trigIndex, peak: peak, peakAt: peakAt,
             steps: steps, policies: policies, at: at, startIndex: (D.before_days - 1) * 24 };
  }
  return { create: create, cityOf: cityOf, eventOf: eventOf };
})();
