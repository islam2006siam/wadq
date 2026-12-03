/* chart.js — the rainfall chart: hourly rain, the rolling 24-hour total, the threshold and the trigger moment.
 * Drawn once per event; update(i) only moves a clip and the playhead, so playback stays smooth. */
window.WadqChart = (function () {
  'use strict';
  var U = window.WadqUI, svg = U.svg;
  var C = { ink: '#0b1f3a', muted: '#66768a', line: '#e2e8f0', blue: '#2a78d6', green: '#1baf7a', pink: '#d6336c', pinkSoft: '#fceef3' };
  var uid = 0;

  function niceStep(max) { var s = [5, 10, 20, 25, 50, 100]; for (var i = 0; i < s.length; i++) if (max / s[i] <= 6) return s[i]; return 200; }

  /** rain(container, replay, { from: first hour index shown, compact: a lower chart }) -> { update(i) } */
  function rain(container, rp, opts) {
    var from = (opts && opts.from) || 0, to = rp.n - 1, id = 'wc' + (++uid);
    var narrow = window.innerWidth < 700;
    var Wd = narrow ? 520 : 900, Hd = narrow ? 300 : (opts && opts.compact) ? 210 : 290, m = { l: 14, r: 40, t: 26, b: 32 }, pw = Wd - m.l - m.r, ph = Hd - m.t - m.b;
    var ymax = Math.max(rp.threshold * 1.35, rp.peak * 1.12), step = niceStep(ymax);
    var x = function (i) { return m.l + pw - ((i - from) / (to - from)) * pw; };          // time runs right to left, as the page reads
    var y = function (v) { return m.t + ph - (v / ymax) * ph; };
    var bw = Math.max(1.5, pw / (to - from) * 0.72);
    var root = svg('svg', { viewBox: '0 0 ' + Wd + ' ' + Hd, role: 'img', 'aria-label': 'المطر بالساعة ومجموع 24 ساعة والعتبة', 'font-family': 'inherit' });

    // grid and axes
    for (var v = 0; v <= ymax; v += step) {
      root.appendChild(svg('line', { x1: m.l, x2: Wd - m.r, y1: y(v), y2: y(v), stroke: C.line, 'stroke-width': 1 }));
      root.appendChild(svg('text', { x: Wd - m.r + 8, y: y(v) + 4, 'text-anchor': 'start', 'font-size': 12, fill: C.muted }, [v]));
    }
    root.appendChild(svg('text', { x: Wd - m.r + 8, y: m.t - 10, 'text-anchor': 'start', 'font-size': 12, fill: C.muted }, ['ملم']));
    for (var i = from; i <= to; i++) {
      var d = new Date(rp.t0 + i * 3600e3);
      if (d.getUTCHours() !== 0) continue;
      root.appendChild(svg('line', { x1: x(i), x2: x(i), y1: m.t, y2: m.t + ph, stroke: C.line, 'stroke-width': 1, 'stroke-dasharray': '2 4' }));
      root.appendChild(svg('text', { x: x(i) - 4, y: Hd - 12, 'text-anchor': 'end', 'font-size': 12, fill: C.muted }, [('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2)]));
    }
    // the zone above the threshold, and the threshold itself
    root.appendChild(svg('rect', { x: m.l, y: m.t, width: pw, height: Math.max(0, y(rp.threshold) - m.t), fill: C.pinkSoft, opacity: .55 }));
    root.appendChild(svg('line', { x1: m.l, x2: Wd - m.r, y1: y(rp.threshold), y2: y(rp.threshold), stroke: C.pink, 'stroke-width': 1.6, 'stroke-dasharray': '7 5' }));
    root.appendChild(svg('text', { x: m.l + 6, y: y(rp.threshold) - 7, 'text-anchor': 'start', 'font-size': 13, 'font-weight': 600, fill: C.pink }, ['العتبة ' + U.mm(rp.threshold) + ' ملم']));

    // data, revealed by a clip that grows with the playhead
    var clip = svg('rect', { x: m.l + pw, y: 0, width: 0, height: Hd });
    root.appendChild(svg('defs', {}, [svg('clipPath', { id: id }, [clip])]));
    var g = svg('g', { 'clip-path': 'url(#' + id + ')' });
    var path = '';
    for (i = from; i <= to; i++) {
      if (rp.mm[i] > 0) g.appendChild(svg('rect', { x: x(i) - bw / 2, y: y(rp.mm[i]), width: bw, height: y(0) - y(rp.mm[i]), fill: C.green, rx: 1 }));
      path += (i === from ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(rp.roll[i]).toFixed(1);
    }
    g.appendChild(svg('path', { d: path, fill: 'none', stroke: C.blue, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    root.appendChild(g);

    // the trigger moment
    var mark = svg('g', { opacity: 0 });
    if (rp.trigIndex !== null) {
      var tx = x(rp.trigIndex), right = (m.l + pw - tx) > 150;                      // the label sits on the side of the hours before the trigger, if it fits
      mark.appendChild(svg('line', { x1: tx, x2: tx, y1: m.t, y2: m.t + ph, stroke: C.ink, 'stroke-width': 1.6 }));
      mark.appendChild(svg('circle', { cx: tx, cy: y(rp.roll[rp.trigIndex]), r: 6, fill: C.pink, stroke: '#fff', 'stroke-width': 2 }));
      mark.appendChild(svg('text', { x: tx + (right ? 8 : -8), y: m.t + 14, 'text-anchor': right ? 'start' : 'end', 'font-size': 13.5, 'font-weight': 700, fill: C.ink },
        ['تحقق المحفّز ' + U.clockAr(rp.t0 + rp.trigIndex * 3600e3)]));
    }
    root.appendChild(mark);
    var head = svg('line', { x1: m.l + pw, x2: m.l + pw, y1: m.t, y2: m.t + ph, stroke: C.muted, 'stroke-width': 1, opacity: .6 });
    root.appendChild(head);
    var miss = svg('text', { x: m.l + pw / 2, y: m.t + ph * 0.42, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 600, fill: C.pink, opacity: 0 },
      ['لم يتحقق المحفّز: أعلى مجموع ' + U.mm(rp.peak) + ' ملم من عتبة ' + U.mm(rp.threshold) + ' ملم']);
    root.appendChild(miss);

    U.clear(container).appendChild(root);
    function update(i) {
      var px = x(Math.max(from, Math.min(to, i)));
      clip.setAttribute('x', px - bw); clip.setAttribute('width', Math.max(0, m.l + pw - px + bw));
      head.setAttribute('x1', px); head.setAttribute('x2', px);
      mark.setAttribute('opacity', rp.trigIndex !== null && i >= rp.trigIndex ? 1 : 0);
      miss.setAttribute('opacity', rp.trigIndex === null && i >= to ? 1 : 0);
    }
    return { update: update, from: from, to: to };
  }
  return { rain: rain };
})();
