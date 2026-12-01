/* wadq_engine.js — the Wadq trigger engine for the browser and Node.
 *
 * A line-by-line port of analysis/R/wadq_engine.R, which stays the reference:
 *   rainfall series + thresholds -> trigger events -> customer alert
 *   exposure confirmation (tier from the photo check) -> payout -> customer message
 *   every decision -> append-only ledger chained with SHA-256
 *
 * Product rules (unchanged from the R engine):
 *   - index: rainfall over a rolling window (24 h) in the policyholder's area;
 *     trigger when it reaches the area threshold, set at the 5-year return level;
 *   - double trigger: payment needs an exposure confirmation (two photos) within
 *     72 hours of the trigger; the photo check returns the damage tier;
 *   - fixed tiers: 1 = SAR 1,500, 2 = SAR 5,000, 3 = SAR 10,000.
 * Engineering choices (not product rules): a new event in the same area needs
 * 72 h without a threshold crossing; one payout per policy per event.
 *
 * tests/check_against_r.mjs proves that this file gives the same events, the same
 * decisions and the same ledger hashes as the R engine on real rainfall.
 * Times are milliseconds since 1970 (UTC) everywhere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wadq = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOUR = 3600e3;
  var TIERS = [
    { tier: 1, payout: 1500, label_ar: 'خط الماء فوق عتبة الباب' },
    { tier: 2, payout: 5000, label_ar: 'خط الماء فوق مستوى مدخل الهواء' },
    { tier: 3, payout: 10000, label_ar: 'غمر كامل أو انجراف' }
  ];
  var CONFIRM_HOURS = 72;
  var EVENT_GAP_HOURS = 72;
  var ALERT_MESSAGE = 'تحقق المحفّز في حيّك. هل تضررت مركبتك؟ صوّر مركبتك صورتين من داخل التطبيق خلال 72 ساعة.';
  var ZERO_HASH = new Array(65).join('0');

  // ---------------------------------------------------------------- small helpers
  function sar(x) { return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' ريال'; }
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function parts(ms) {
    var d = new Date(ms);
    return { Y: d.getUTCFullYear(), m: pad(d.getUTCMonth() + 1, 2), d: pad(d.getUTCDate(), 2), H: pad(d.getUTCHours(), 2), M: pad(d.getUTCMinutes(), 2), S: pad(d.getUTCSeconds(), 2) };
  }
  function fmtISO(ms) { var p = parts(ms); return p.Y + '-' + p.m + '-' + p.d + 'T' + p.H + ':' + p.M + ':' + p.S; }   // "%Y-%m-%dT%H:%M:%S"
  function fmtMinute(ms) { var p = parts(ms); return p.Y + '-' + p.m + '-' + p.d + ' ' + p.H + ':' + p.M; }            // "%Y-%m-%d %H:%M"
  function fmtEventStamp(ms) { var p = parts(ms); return '' + p.Y + p.m + p.d + p.H; }                                 // "%Y%m%d%H"
  function round6(x) { return Math.round(x * 1e6) / 1e6; }
  function round2(x) { return Math.round(x * 100) / 100; }

  // ---------------------------------------------------------------- SHA-256 (synchronous, no dependency)
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256(str) {
    var bytes = new TextEncoder().encode(String(str));
    var l = bytes.length, padLen = ((l + 9 + 63) >> 6) << 6;
    var m = new Uint8Array(padLen); m.set(bytes); m[l] = 0x80;
    var dv = new DataView(m.buffer);
    dv.setUint32(padLen - 8, Math.floor((l * 8) / 4294967296)); dv.setUint32(padLen - 4, (l * 8) >>> 0);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Int32Array(64);
    for (var off = 0; off < padLen; off += 64) {
      var i;
      for (i = 0; i < 16; i++) w[i] = dv.getInt32(off + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0, (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + h) | 0];
    }
    return H.map(function (x) { return pad((x >>> 0).toString(16), 8); }).join('');
  }

  // ---------------------------------------------------------------- monitor
  // thresholds: a number (24 h window), or [{ window_h: 24, mm: 31.02 }, ...] in priority order.
  function normThresholds(th) {
    if (typeof th === 'number') return [{ window_h: 24, mm: th }];
    if (Array.isArray(th) && th.length) return th.map(function (x) { return { window_h: Math.trunc(x.window_h), mm: +x.mm }; });
    throw new Error('thresholds must be a number or a non-empty list of { window_h, mm }');
  }

  /** Rolling totals and threshold status for one area.
   *  series: [{ t: ms, mm: number }], hourly and gap-free. */
  function monitor(series, thresholds, area) {
    var thr = normThresholds(thresholds);
    if (!Array.isArray(series)) throw new Error('series must be a list of { t, mm }');
    var s = series.map(function (r) { return { t: +r.t, mm: r.mm }; }).sort(function (x, y) { return x.t - y.t; });
    var n = s.length, i, k;
    for (i = 0; i < n; i++) {
      if (i && s[i].t - s[i - 1].t !== HOUR) throw new Error('series must be hourly and gap-free');
      if (typeof s[i].mm !== 'number' || isNaN(s[i].mm) || s[i].mm < 0) throw new Error('series has missing or negative values');
    }
    // cumulative sum with compensation (R accumulates in extended precision)
    var cs = new Float64Array(n), sum = 0, comp = 0;
    for (i = 0; i < n; i++) { var y = s[i].mm - comp, tt = sum + y; comp = (tt - sum) - y; sum = tt; cs[i] = sum; }
    var t = new Float64Array(n), mm = new Float64Array(n), roll = {}, maxRatio = new Float64Array(n), above = new Uint8Array(n);
    for (i = 0; i < n; i++) { t[i] = s[i].t; mm[i] = s[i].mm; }
    for (k = 0; k < thr.length; k++) {
      var h = thr[k].window_h, r = new Float64Array(n);
      for (i = 0; i < n; i++) r[i] = round6(cs[i] - (i >= h ? cs[i - h] : 0));      // partial windows at the start of the series
      roll[h] = r;
    }
    for (i = 0; i < n; i++) {
      var best = 0;
      for (k = 0; k < thr.length; k++) { var q = roll[thr[k].window_h][i] / thr[k].mm; if (q > best) best = q; }
      maxRatio[i] = best; above[i] = best >= 1 ? 1 : 0;
    }
    // events: the first crossing starts an event; a new one needs a 72 h quiet gap
    var events = [], last = null;
    for (i = 0; i < n; i++) {
      if (!above[i]) continue;
      if (last === null || (t[i] - last) / HOUR > EVENT_GAP_HOURS) {
        var win = 0, top = -Infinity;
        for (k = 0; k < thr.length; k++) { var q2 = roll[thr[k].window_h][i] / thr[k].mm; if (q2 > top) { top = q2; win = k; } }
        events.push({ event_id: area + '-' + fmtEventStamp(t[i]), area: area, trigger_time: t[i], window_h: thr[win].window_h,
                      index_mm: roll[thr[win].window_h][i], threshold_mm: thr[win].mm, index_at: i });
      }
      last = t[i];
    }
    if (events.length) {                                                             // event peak within 72 h after the trigger
      var pr = roll[events[0].window_h];
      events.forEach(function (ev) {
        var peak = -Infinity;
        for (var j = ev.index_at; j < n && t[j] <= ev.trigger_time + EVENT_GAP_HOURS * HOUR; j++) if (pr[j] > peak) peak = pr[j];
        ev.peak_mm = peak; delete ev.index_at;
      });
    }
    return { readings: { n: n, t: t, mm: mm, roll: roll, maxRatio: maxRatio, above: above }, events: events, thresholds: thr, area: area };
  }

  // ---------------------------------------------------------------- alerts
  /** Alert every active policy in a triggered area.
   *  policies: [{ policy_id, area, active_from: ms, active_to: ms }] */
  function alerts(events, policies) {
    var out = [];
    events.forEach(function (e) {
      policies.forEach(function (p) {
        if (p.area !== e.area) return;
        if (!(p.active_from <= e.trigger_time && p.active_to >= e.trigger_time)) return;
        out.push({ event_id: e.event_id, policy_id: p.policy_id, area: e.area, trigger_time: e.trigger_time,
                   deadline: e.trigger_time + CONFIRM_HOURS * HOUR, message: ALERT_MESSAGE });
      });
    });
    return out;
  }

  // ---------------------------------------------------------------- settlement
  /** Settle exposure confirmations.
   *  claims: [{ policy_id, event_id, confirm_time: ms, tier, plate_match, photo_in_area }]; tier comes from the photo check (1-3). */
  function settle(claims, events, policies) {
    var paid = {}, out = [];
    claims.forEach(function (c) {
      var e = events.filter(function (x) { return x.event_id === c.event_id; })[0];
      var p = policies.filter(function (x) { return x.policy_id === c.policy_id; })[0];
      var tier = TIERS.filter(function (x) { return x.tier === c.tier; })[0];
      var reason = null;
      if (!e) reason = 'لا يوجد حدث محفّز بهذا المرجع.';
      else if (!p) reason = 'الوثيقة غير موجودة.';
      else if (p.area !== e.area) reason = 'الوثيقة خارج المنطقة التي تحقق فيها المحفّز.';
      else if (!(p.active_from <= e.trigger_time && p.active_to >= e.trigger_time)) reason = 'الملحق لم يكن سارياً وقت الحدث.';
      else if (c.confirm_time < e.trigger_time) reason = 'التأكيد سابق لوقت تحقق المحفّز.';
      else if ((c.confirm_time - e.trigger_time) / HOUR > CONFIRM_HOURS) reason = 'انتهت مهلة تأكيد التعرّض (72 ساعة).';
      else if (c.plate_match !== true) reason = 'لم تتطابق اللوحة في الصورة مع الوثيقة؛ أُحيل الطلب إلى مراجعة بشرية.';
      else if (c.photo_in_area !== true) reason = 'موقع الصورة أو وقتها خارج نطاق الحدث؛ أُحيل الطلب إلى مراجعة بشرية.';
      else if (!tier) reason = 'تعذّر تحديد شريحة الضرر؛ أُحيل الطلب إلى مراجعة بشرية.';
      else if (paid[c.policy_id + ' ' + c.event_id]) reason = 'صُرف تعويض لهذه الوثيقة عن الحدث نفسه من قبل.';
      if (reason === null) {
        paid[c.policy_id + ' ' + c.event_id] = true;
        out.push({ policy_id: c.policy_id, event_id: c.event_id, confirm_time: c.confirm_time, decision: 'approved', tier: tier.tier, payout: tier.payout,
                   message: 'تم تحويل ' + sar(tier.payout) + ' إلى حسابك المسجّل. الشريحة ' + tier.tier + ': ' + tier.label_ar + '.' });
      } else {
        out.push({ policy_id: c.policy_id, event_id: c.event_id, confirm_time: c.confirm_time, decision: 'rejected', tier: null, payout: 0, message: reason });
      }
    });
    return out;
  }

  // ---------------------------------------------------------------- ledger
  /** The payload text exactly as the R engine writes it (jsonlite, auto_unbox): a missing value is the string "NA". */
  function payloadJSON(payload) {
    return JSON.stringify(payload, function (key, v) { return (v === null || v === undefined || (typeof v === 'number' && isNaN(v))) ? 'NA' : v; });
  }
  function ledgerNew() { return []; }
  /** Append-only: each record carries the SHA-256 of (previous hash + record). Returns a new ledger. */
  function ledgerAppend(ledger, type, payload, time) {
    var prev = ledger.length ? ledger[ledger.length - 1].hash : ZERO_HASH;
    var js = payloadJSON(payload), tt = fmtISO(time), seq = ledger.length + 1;
    var hash = sha256([prev, seq, tt, type, js].join('|'));
    return ledger.concat([{ seq: seq, time: tt, type: type, payload: js, prev_hash: prev, hash: hash }]);
  }
  function ledgerVerify(ledger) {
    var prev = ZERO_HASH;
    for (var i = 0; i < ledger.length; i++) {
      var r = ledger[i];
      var h = sha256([prev, r.seq, r.time, r.type, r.payload].join('|'));
      if (r.prev_hash !== prev || r.hash !== h) return false;
      prev = r.hash;
    }
    return true;
  }
  /** Index of the first record that breaks the chain, or -1 if the ledger is sound. */
  function ledgerFirstBreak(ledger) {
    var prev = ZERO_HASH;
    for (var i = 0; i < ledger.length; i++) {
      var r = ledger[i];
      if (r.prev_hash !== prev || r.hash !== sha256([prev, r.seq, r.time, r.type, r.payload].join('|'))) return i;
      prev = r.hash;
    }
    return -1;
  }
  // The same file layout as R's write.csv, so either engine can check the other's ledger.
  var LEDGER_COLS = ['seq', 'time', 'type', 'payload', 'prev_hash', 'hash'];
  function ledgerToCSV(ledger) {
    var q = function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; };
    var lines = [LEDGER_COLS.map(q).join(',')];
    ledger.forEach(function (r) { lines.push([r.seq, q(r.time), q(r.type), q(r.payload), q(r.prev_hash), q(r.hash)].join(',')); });
    return lines.join('\n') + '\n';
  }
  function parseCSV(text) {
    var rows = [], row = [], cell = '', inQ = false, i = 0, c;
    text = String(text).replace(/^﻿/, '');
    while (i < text.length) {
      c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
        else cell += c;
      } else if (c === '"') inQ = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = [];
      } else cell += c;
      i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function ledgerFromCSV(text) {
    var rows = parseCSV(text); if (!rows.length) return [];
    var head = rows[0];
    return rows.slice(1).map(function (r) {
      var o = {}; head.forEach(function (name, j) { o[name] = r[j]; }); o.seq = parseInt(o.seq, 10); return o;
    });
  }

  return {
    VERSION: '1.0.0 (port of wadq_engine.R)',
    HOUR: HOUR, TIERS: TIERS, CONFIRM_HOURS: CONFIRM_HOURS, EVENT_GAP_HOURS: EVENT_GAP_HOURS, ALERT_MESSAGE: ALERT_MESSAGE, ZERO_HASH: ZERO_HASH,
    sar: sar, sha256: sha256, round2: round2, fmtISO: fmtISO, fmtMinute: fmtMinute,
    monitor: monitor, alerts: alerts, settle: settle,
    payloadJSON: payloadJSON, ledgerNew: ledgerNew, ledgerAppend: ledgerAppend, ledgerVerify: ledgerVerify, ledgerFirstBreak: ledgerFirstBreak,
    ledgerToCSV: ledgerToCSV, ledgerFromCSV: ledgerFromCSV, parseCSV: parseCSV
  };
});
