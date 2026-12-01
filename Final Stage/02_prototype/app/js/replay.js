/* replay.js — runs the trigger engine on one real rainfall window and exposes its state hour by hour.
 *
 * The rainfall is real (NASA POWER hourly). The policies are test policies with no personal data:
 *   DEMO-001  the driver of the phone on screen: buys the add-on and confirms damage through the app;
 *   DEMO-002  confirms tier 1 thirty hours after the trigger;
 *   DEMO-003  confirms eighty hours after the trigger, past the 72-hour deadline.
 * Every purchase, trigger, alert and decision is written to one ledger, in the order it happens.
 */
window.WadqReplay = (function () {
  'use strict';
  var W = window.Wadq, D = window.WADQ_DATA, HOUR = W.HOUR;
  var DRIVER = 'DEMO-001';
  var OTHERS = [['DEMO-002', 30, 1], ['DEMO-003', 80, 1]];           // policy, hours after the trigger, tier
  var FAR = Date.UTC(2035, 0, 1), EARLY = Date.UTC(2000, 0, 1);
  var ORDER = { policy: 0, trigger: 1, alert: 2, claim: 3 };

  function cityOf(id) { return D.cities.filter(function (c) { return c.id === id; })[0]; }
  function eventOf(id) { return D.events.filter(function (e) { return e.id === id; })[0]; }

  /** driver: { active_from: ms or null, claims: [{ at, tier, plate_match, photo_in_area, photo }] } */
  function create(eventId, driver) {
    driver = driver || { active_from: null, claims: [] };
    var ev = eventOf(eventId), city = cityOf(ev.city), thr = city.threshold;
    var series = ev.mm.map(function (v, i) { return { t: ev.t0 + i * HOUR, mm: v }; });
    var m = W.monitor(series, thr, ev.city);
    var trig = m.events.length ? m.events[0] : null;
    var policies = OTHERS.map(function (o) { return { policy_id: o[0], area: ev.city, active_from: EARLY, active_to: FAR }; });
    if (driver.active_from !== null) policies.unshift({ policy_id: DRIVER, area: ev.city, active_from: driver.active_from, active_to: FAR });

    // everything that happens, with the time it happens
    var raw = [];
    if (driver.active_from !== null) raw.push({ at: driver.active_from, kind: 'policy', type: 'policy', payload: { policy_id: DRIVER, area: ev.city, price: D.numbers.price } });
    if (trig) {
      raw.push({ at: trig.trigger_time, kind: 'trigger', type: 'trigger', event: trig,
                 payload: { event_id: trig.event_id, index_mm: W.round2(trig.index_mm), threshold_mm: W.round2(trig.threshold_mm), window_h: trig.window_h } });
      W.alerts([trig], policies).forEach(function (a) { raw.push({ at: a.trigger_time, kind: 'alert', type: 'alert', alert: a, payload: { policy_id: a.policy_id, event_id: a.event_id } }); });
      var claims = OTHERS.map(function (o) { return { policy_id: o[0], event_id: trig.event_id, confirm_time: trig.trigger_time + o[1] * HOUR, tier: o[2], plate_match: true, photo_in_area: true }; });
      (driver.claims || []).forEach(function (c) {
        claims.push({ policy_id: DRIVER, event_id: trig.event_id, confirm_time: c.at, tier: c.tier, plate_match: c.plate_match, photo_in_area: c.photo_in_area, photo: c.photo || null });
      });
      claims.sort(function (a, b) { return a.confirm_time - b.confirm_time; });
      W.settle(claims, [trig], policies).forEach(function (x, k) {
        var payload = { policy_id: x.policy_id, tier: x.tier, amount: x.payout };
        if (claims[k].photo) payload.photo = claims[k].photo;                       // the photo's fingerprint travels with the decision
        raw.push({ at: x.confirm_time, kind: x.decision === 'approved' ? 'payout' : 'rejection', type: x.decision === 'approved' ? 'payout' : 'rejection', result: x, payload: payload });
      });
    }
    raw.forEach(function (s, k) { s.k = k; });
    raw.sort(function (a, b) { return a.at - b.at || (ORDER[a.kind] !== undefined ? ORDER[a.kind] : ORDER.claim) - (ORDER[b.kind] !== undefined ? ORDER[b.kind] : ORDER.claim) || a.k - b.k; });
    var steps = raw, ledgers = [W.ledgerNew()];
    steps.forEach(function (s) { ledgers.push(W.ledgerAppend(ledgers[ledgers.length - 1], s.type, s.payload, s.at)); });

    var roll = m.readings.roll[24], n = m.readings.n, peak = 0, peakAt = 0;
    for (var i = 0; i < n; i++) if (roll[i] > peak) { peak = roll[i]; peakAt = i; }
    var trigIndex = trig ? Math.round((trig.trigger_time - ev.t0) / HOUR) : null;
    var driverAlerted = !!trig && steps.some(function (s) { return s.kind === 'alert' && s.alert.policy_id === DRIVER; });

    /** Everything the screens need at hour index i of the window. */
    function at(i) {
      i = Math.max(0, Math.min(n - 1, i));
      var now = ev.t0 + i * HOUR, done = steps.filter(function (s) { return s.at <= now; });
      var mine = done.filter(function (s) { return (s.kind === 'payout' || s.kind === 'rejection') && s.result.policy_id === DRIVER; });
      return { i: i, time: now, mm: m.readings.mm[i], roll: roll[i], ratio: roll[i] / thr, triggered: trigIndex !== null && i >= trigIndex,
               steps: done, ledger: ledgers[done.length],
               paid: done.reduce(function (s, x) { return s + (x.kind === 'payout' ? x.result.payout : 0); }, 0),
               deadline: trig ? trig.trigger_time + W.CONFIRM_HOURS * HOUR : null,
               driver: { bought: driver.active_from !== null && driver.active_from <= now, alerted: driverAlerted && trigIndex !== null && i >= trigIndex,
                         result: mine.length ? mine[mine.length - 1].result : null,
                         paid: mine.some(function (s) { return s.kind === 'payout'; }) } };
    }
    return { event: ev, city: city, threshold: thr, n: n, t0: ev.t0, mm: m.readings.mm, roll: roll, trigger: trig, trigIndex: trigIndex, peak: peak, peakAt: peakAt,
             steps: steps, policies: policies, at: at, startIndex: (D.before_days - 1) * 24, driverAlerted: driverAlerted, timeAt: function (i) { return ev.t0 + i * HOUR; } };
  }

  /** The hypothetical portfolio of the pricing, seen from one storm: how many policies sit in the triggered city and what the assumptions imply.
   *  Confirmations are spread evenly over the 72-hour deadline (an assumption, to show the desk filling). */
  function desk(rp, i) {
    var N = D.numbers, policies = Math.round(N.portfolio.policies * rp.city.weight);
    var hours = rp.trigIndex === null ? -1 : i - rp.trigIndex, on = hours >= 0;
    var expected = Math.round(policies * N.damage_share / 100), arrived = Math.round(expected * (on ? Math.min(1, hours / W.CONFIRM_HOURS) : 0));
    var c1 = Math.round(arrived * N.tier_mix[0] / 100), c2 = Math.round(arrived * N.tier_mix[1] / 100), counts = [c1, c2, arrived - c1 - c2], paid = 0;
    var tiers = W.TIERS.map(function (t, k) { paid += counts[k] * t.payout; return { tier: t.tier, label_ar: t.label_ar, count: counts[k], amount: counts[k] * t.payout }; });
    return { policies: policies, alerts: on ? policies : 0, expected: expected, arrived: arrived, tiers: tiers, paid: paid,
             share_of_premium: paid / (N.portfolio.premium_m * 1e6), on: on };
  }
  return { create: create, desk: desk, cityOf: cityOf, eventOf: eventOf, DRIVER: DRIVER };
})();
