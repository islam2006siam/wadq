/* districts_V2.js — the regulator's district view, V2: Jeddah drawn as the squares of the rainfall grid.
 *
 * It takes the place of districts.js in the V2 page and answers to the same call, so main.js is the same file in both.
 * The squares are the CHIRPS cells of the analysis (0.05 degree, about 5 km), as in its figure of the cell thresholds.
 * Each land square carries its own five-year threshold; each district takes the threshold of its square.
 * The reading is the city's: the free index gives one reading for the whole city, so every square is measured
 * against the same number until the radar is connected. A square turns red while that reading is at or above its threshold.
 *
 * What each mark says:
 *   fill of the square   its threshold, light blue (low) to blue (high); red while the city's reading is at or above it;
 *   number in the square its threshold, in millimetres in 24 hours, as the list beside the map gives it;
 *   dot                  the centre of a district (approximate); a dark dot is a district flooded in 2009 or 2011.
 * The line above the map says when the city's reading reached the city threshold and what its peak was.
 */
window.WadqDistricts = (function () {
  'use strict';
  var U = window.WadqUI, el = U.el, svg = U.svg, GRID = window.WADQ_GRID;
  var BAND = { low: { ar: 'منخفضة', color: '#7fb2ec' }, medium: { ar: 'متوسطة', color: '#2a78d6' }, high: { ar: 'مرتفعة', color: '#123f7a' } };
  var C = { ink: '#0b1f3a', ink2: '#33455d', muted: '#66768a', surface: '#f7f9fc', edge: '#cdd8e6', pink: '#d6336c', sea: '#5b7fae' };
  var LOW = [232, 241, 253], HIGH = [42, 120, 214];                       // the two ends of the figure's scale
  var CELL_W = 62, R_DOT = 4.6;

  function floodYear(d) { return d.flood09 ? '2009' : d.flood11 ? '2011' : null; }
  function mix(t) { return LOW.map(function (v, k) { return Math.round(v + (HIGH[k] - v) * t); }); }
  function rgb(c) { return 'rgb(' + c.join(',') + ')'; }
  function isDark(c) {
    var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] < 0.24;
  }

  /** build(districts, cityThreshold) -> { node, update(roll or null, cityAr) }.  roll is null when the storm on screen is not in Jeddah. */
  function build(list, cityThreshold) {
    var step = GRID.step, lats = GRID.lats, lons = GRID.lons, land = GRID.cells.filter(function (c) { return c.land; });
    var cThr = land.map(function (c) { return c.threshold; }), cMin = Math.min.apply(null, cThr), cMax = Math.max.apply(null, cThr);
    var dThr = list.map(function (d) { return d.threshold; }), dMin = Math.min.apply(null, dThr), dMax = Math.max.apply(null, dThr);
    var mid = (lats[0] + lats[lats.length - 1]) / 2, CELL_H = CELL_W / Math.cos(mid * Math.PI / 180);       // one scale for both directions
    var pad = { l: 44, r: 12, t: 14, b: 30 }, lo0 = lons[0] - step / 2, la1 = lats[lats.length - 1] + step / 2;
    var PW = lons.length * CELL_W, PH = lats.length * CELL_H, Wd = pad.l + PW + pad.r, Hd = Math.round(pad.t + PH + pad.b);
    function x(lon) { return pad.l + (lon - lo0) / step * CELL_W; }
    function y(lat) { return pad.t + (la1 - lat) / step * CELL_H; }

    var root = svg('svg', { viewBox: '0 0 ' + Wd + ' ' + Hd, role: 'img', 'aria-label': 'جدة مربعات من شبكة المطر: عتبة كل مربع، ومراكز الأحياء، وقراءة المدينة', 'font-family': 'inherit' });
    root.appendChild(svg('rect', { x: 0, y: 0, width: Wd, height: Hd, rx: 12, fill: C.surface }));

    // the sea: cells with no threshold, drawn as empty outlines
    var sea = GRID.cells.filter(function (c) { return !c.land; });
    sea.forEach(function (c) {
      root.appendChild(svg('rect', { x: x(c.lon - step / 2) + 1, y: y(c.lat + step / 2) + 1, width: CELL_W - 2, height: CELL_H - 2, fill: 'none', stroke: C.edge, 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
    });
    if (sea.length) {
      var sx = sea.reduce(function (s, c) { return s + c.lon; }, 0) / sea.length, sy = sea.reduce(function (s, c) { return s + c.lat; }, 0) / sea.length;
      root.appendChild(svg('text', { x: x(sx), y: y(sy) + 4, 'text-anchor': 'middle', direction: 'rtl', 'font-size': 11.5, 'font-weight': 500, fill: C.sea }, ['البحر الأحمر']));
    }
    // latitude and longitude at the edges of the squares, every tenth of a degree
    var v;
    for (v = Math.ceil((lats[0] - step / 2) * 10 - 1e-9) / 10; v <= la1 + 1e-9; v = Math.round((v + 0.1) * 10) / 10) {
      root.appendChild(svg('text', { x: pad.l - 6, y: y(v) + 3.5, 'text-anchor': 'end', 'font-size': 10, fill: C.muted }, [v.toFixed(1) + '°']));
    }
    for (v = Math.ceil(lo0 * 10 - 1e-9) / 10; v <= lons[lons.length - 1] + step / 2 + 1e-9; v = Math.round((v + 0.1) * 10) / 10) {
      root.appendChild(svg('text', { x: x(v), y: Hd - 11, 'text-anchor': 'middle', 'font-size': 10, fill: C.muted }, [v.toFixed(1) + '°']));
    }

    // the squares; the number sits at the foot of its square, or moves where a district's dot would cover it
    var dots = list.map(function (d) { return [x(d.lon), y(d.lat)]; });
    function clear(tx, ty) { return !dots.some(function (p) { return Math.abs(p[0] - tx) < 23 && p[1] > ty - 17 && p[1] < ty + 8; }); }
    var squares = land.map(function (c) {
      var x0 = x(c.lon - step / 2), y0 = y(c.lat + step / 2), cx = x0 + CELL_W / 2, shade = mix(cMax > cMin ? (c.threshold - cMin) / (cMax - cMin) : 0);
      var spots = [y0 + CELL_H - 9, y0 + 18, y0 + CELL_H / 2 + 4.5], ty = spots[0], k;
      for (k = 0; k < spots.length; k++) if (clear(cx, spots[k])) { ty = spots[k]; break; }
      var g = svg('g', { 'data-cell': c.key, 'data-threshold': U.mm(c.threshold), 'data-over': '0' });
      var rect = svg('rect', { 'class': 'cell', x: x0, y: y0, width: CELL_W, height: CELL_H, fill: rgb(shade), stroke: '#fff', 'stroke-width': 2 });
      var text = svg('text', { x: cx, y: ty, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 600, fill: isDark(shade) ? '#fff' : C.ink, style: 'pointer-events:none' }, [U.mm(c.threshold)]);
      g.appendChild(rect); g.appendChild(text); root.appendChild(g);
      return { c: c, g: g, rect: rect, text: text, fill: rgb(shade), ink: isDark(shade) ? '#fff' : C.ink, x0: x0, y0: y0, cx: cx, ty: ty, hit: false, districts: [] };
    });
    var squareOf = {}; squares.forEach(function (s) { squareOf[s.c.key] = s; });
    list.forEach(function (d, k) { squareOf[GRID.home[d.id]].districts.push(k); });
    var frame = svg('rect', { width: CELL_W, height: CELL_H, fill: 'none', stroke: C.ink, 'stroke-width': 2.6, visibility: 'hidden', style: 'pointer-events:none' });
    root.appendChild(frame);

    // names: one beside every dot that has room for it, tried on four sides; the rest show on hover and in the list
    var measure = document.createElement('canvas').getContext('2d'); measure.font = '600 10.5px "IBM Plex Sans Arabic", "Segoe UI", sans-serif';
    var taken = dots.map(function (p) { return [p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7]; })
      .concat(squares.map(function (s) { return [s.cx - 17, s.ty - 12, s.cx + 17, s.ty + 3]; }));
    function free(b) {
      if (b[0] < pad.l + 2 || b[2] > pad.l + PW - 2 || b[1] < pad.t + 2 || b[3] > pad.t + PH - 2) return false;
      return !taken.some(function (t) { return b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]; });
    }
    var places = list.map(function (d, k) {
      var cx = dots[k][0], cy = dots[k][1], w = measure.measureText(d.ar).width * 1.1 + 4, h = 13, east = cx > pad.l + PW / 2;
      var sides = { right: { box: [cx + 8, cy - h / 2, cx + 8 + w, cy + h / 2], x: cx + 8, y: cy + 3.8, anchor: 'end' },        // in a right-to-left text, 'end' is the left edge
                    left: { box: [cx - 8 - w, cy - h / 2, cx - 8, cy + h / 2], x: cx - 8, y: cy + 3.8, anchor: 'start' },
                    below: { box: [cx - w / 2, cy + 7, cx + w / 2, cy + 7 + h], x: cx, y: cy + 17.5, anchor: 'middle' },
                    above: { box: [cx - w / 2, cy - 7 - h, cx + w / 2, cy - 7], x: cx, y: cy - 9.5, anchor: 'middle' } };
      var order = east ? ['right', 'left', 'below', 'above'] : ['left', 'right', 'below', 'above'], j;
      for (j = 0; j < order.length; j++) if (free(sides[order[j]].box)) { taken.push(sides[order[j]].box); return sides[order[j]]; }
      return null;
    });
    var marks = list.map(function (d, k) {
      var cx = dots[k][0], cy = dots[k][1], year = floodYear(d), p = places[k], text = null;
      var g = svg('g', { tabindex: 0, role: 'img', 'data-district': d.id, 'data-cell': GRID.home[d.id], 'aria-label': d.ar + '، عتبة مربعه ' + U.mm(d.threshold) + ' ملم', style: 'cursor:pointer;outline:none' });
      if (p) {
        text = svg('text', { x: p.x, y: p.y, 'text-anchor': p.anchor, direction: 'rtl', 'font-size': 10.5, 'font-weight': 600, fill: C.ink, 'paint-order': 'stroke', stroke: '#fff', 'stroke-opacity': .88, 'stroke-width': 3, 'stroke-linejoin': 'round' }, [d.ar]);
        g.appendChild(text);
      }
      var dot = svg('circle', { cx: cx, cy: cy, r: R_DOT, fill: year ? C.ink : '#fff', stroke: year ? '#fff' : C.ink, 'stroke-width': 1.8 });
      g.appendChild(dot);
      g.appendChild(svg('circle', { cx: cx, cy: cy, r: 9, fill: 'transparent' }));                       // the hit area is larger than the dot
      root.appendChild(g);
      return { d: d, g: g, dot: dot, text: text, cx: cx, cy: cy, square: squareOf[GRID.home[d.id]] };
    });

    // the list of meters: one row per district, with the colour and the threshold of its square
    var rows = list.map(function (d) {
      var fill = el('i'), pct = el('span.num'), passed = el('span.chip.pink.hidden', null, 'تجاوز'), sw = el('span.sq');
      var tr = el('tr', { tabindex: 0, 'data-district': d.id, 'data-cell': GRID.home[d.id] },
        el('td', null, el('b', null, d.ar)),
        el('td', null, el('div.dmeter', null, el('div.gauge', null, fill), pct, passed)),
        el('td.thr', null, sw, U.n(d.threshold, 1)),
        el('td', null, el('span.band', { style: 'background:' + BAND[d.band].color }), BAND[d.band].ar),
        el('td', null, d.price),
        el('td', null, floodYear(d) || '—'));
      return { tr: tr, fill: fill, pct: pct, passed: passed, sw: sw };
    });

    // the tooltip: values lead, labels follow
    var tip = el('div.maptip.hidden', { role: 'status' }), state = { roll: null, city: '', on: null, wait: false };
    function tipRow(k, v) { return el('div', null, el('b', null, v), el('span', null, k)); }
    function reading(thr) { return U.mm(state.roll) + ' ملم · ' + Math.round(100 * state.roll / thr) + '%'; }
    function place(ax, ay, below) {
      var box = root.getBoundingClientRect(), s = box.width / Wd, left = ax * s - tip.offsetWidth / 2, top = ay * s - tip.offsetHeight - 10;
      tip.style.left = Math.max(4, Math.min(box.width - tip.offsetWidth - 4, left)) + 'px';
      tip.style.top = (top < 4 ? below * s + 10 : top) + 'px';
    }
    function showTip(on) {
      U.clear(tip);
      if (on.kind === 'district') {
        var m = marks[on.k], d = m.d;
        tip.appendChild(el('h5', null, d.ar));
        tip.appendChild(tipRow('عتبة مربعه في 24 ساعة', U.mm(d.threshold) + ' ملم'));
        if (state.roll !== null) tip.appendChild(tipRow('قراءة المدينة الآن', reading(d.threshold)));
        tip.appendChild(tipRow('فئة السعر ' + BAND[d.band].ar, d.price + ' ريالاً'));
        tip.appendChild(tipRow('سيل موثق', floodYear(d) || 'لا'));
        tip.classList.remove('hidden'); place(m.cx, m.cy - 6, m.cy + 6);
      } else {
        var s = on.s;
        tip.appendChild(el('h5', null, 'مربع عتبته ' + U.mm(s.c.threshold) + ' ملم'));
        if (state.roll !== null) tip.appendChild(tipRow('قراءة المدينة الآن', reading(s.c.threshold)));
        tip.appendChild(tipRow('مراكز الأحياء فيه', s.districts.length ? s.districts.map(function (k) { return list[k].ar; }).join('، ') : 'لا يوجد'));
        tip.classList.remove('hidden'); place(s.cx, s.y0, s.y0 + CELL_H);
      }
    }
    /** One thing is in hand at a time: a district (its dot, its row and its square) or a square (and the rows of its districts). */
    function focusOn(on, withTip) {
      var old = state.on;
      if (old) {
        if (old.kind === 'district') { marks[old.k].dot.setAttribute('r', R_DOT); rows[old.k].tr.classList.remove('focus'); }
        else old.s.districts.forEach(function (k) { rows[k].tr.classList.remove('focus'); });
        frame.setAttribute('visibility', 'hidden');
      }
      state.on = on;
      if (!on) { tip.classList.add('hidden'); return; }
      var s = on.kind === 'district' ? marks[on.k].square : on.s;
      frame.setAttribute('x', s.x0); frame.setAttribute('y', s.y0); frame.setAttribute('visibility', 'visible');
      if (on.kind === 'district') {
        marks[on.k].dot.setAttribute('r', R_DOT + 1.8); rows[on.k].tr.classList.add('focus');
        marks[on.k].g.parentNode.appendChild(marks[on.k].g);                                              // the district in hand is drawn last, above its neighbours
      } else s.districts.forEach(function (k) { rows[k].tr.classList.add('focus'); });
      if (withTip) showTip(on); else tip.classList.add('hidden');
    }
    var scroller = el('div.scroll');
    function off() { focusOn(null); }
    squares.forEach(function (s) {
      s.g.addEventListener('pointerenter', function () { focusOn({ kind: 'square', s: s }, true); }); s.g.addEventListener('pointerleave', off);
    });
    marks.forEach(function (m, k) {
      function on() { focusOn({ kind: 'district', k: k }, true); var tr = rows[k].tr; scroller.scrollTop = Math.max(0, tr.offsetTop - scroller.clientHeight / 2); }
      m.g.addEventListener('pointerenter', on); m.g.addEventListener('focus', on); m.g.addEventListener('pointerleave', off); m.g.addEventListener('blur', off);
    });
    rows.forEach(function (r, k) {
      function on() { focusOn({ kind: 'district', k: k }, true); }
      r.tr.addEventListener('pointerenter', on); r.tr.addEventListener('focus', on); r.tr.addEventListener('pointerleave', off); r.tr.addEventListener('blur', off);
    });

    // three figures above the map and the list
    var kRead = el('div.v'), kReadSub = el('div.s'), kOver = el('div.v'), overFill = el('i'), kOverSub = el('div.s');
    var stats = el('div.grid.g3.dstats', null,
      el('div.tile.flat', null, el('div.k', null, 'قراءة المدينة الآن'), kRead, kReadSub),
      el('div.tile.flat', null, el('div.k', null, 'مربعات تجاوزت القراءة عتبتها'), kOver, el('div.gauge', null, overFill), kOverSub),
      el('div.tile.flat', null, el('div.k', null, 'عتبات المربعات'), el('div.v', null, U.n(cMin, 1), ' – ', U.n(cMax, 1), el('small', null, 'ملم')),
        el('div.s', null, 'عتبة المدينة ' + U.mm(cityThreshold) + ' ملم · عتبات الأحياء من ' + U.mm(dMin) + ' إلى ' + U.mm(dMax) + ' ملم')));

    // the line of the storm: when the city's reading reached the city threshold, and its peak
    var msg = el('div.v2msg');
    function item(role, colour, head, text) {
      msg.appendChild(el('span.item', { 'data-role': role }, head ? el('span.chip' + (colour ? '.' + colour : ''), null, head) : null, el('span', null, text)));
    }
    function story() {
      var app = window.WadqApp;
      if (!app) {                                                          // the page is still being built: say it once the replay can be asked
        if (!state.wait) { state.wait = true; setTimeout(function () { state.wait = false; if (window.WadqApp) story(); }, 0); }
        return;
      }
      var rp = app.replay(), i = app.state.i, limit = U.mm(rp.threshold) + ' ملم';
      U.clear(msg);
      if (state.roll === null) { item('place', '', '', 'العاصفة المعروضة في ' + state.city + '. قراءة المربعات في النموذج لجدة فقط.'); return; }
      if (rp.trigIndex !== null && i >= rp.trigIndex) {
        item('trigger', 'pink', 'تحقق المحفّز', 'بلغت قراءة المدينة عتبتها في ' + U.stampAr(rp.timeAt(rp.trigIndex)) + ': ' + U.mm(rp.roll[rp.trigIndex]) + ' ملم، والعتبة ' + limit);
      } else if (rp.trigIndex === null && i > rp.peakAt) item('trigger', '', 'المحفّز', 'لم يتحقق في هذه العاصفة: بقيت قراءة المدينة دون عتبتها، ' + limit);
      else item('trigger', '', 'المحفّز', 'قراءة المدينة دون عتبتها، ' + limit);
      if (i >= rp.peakAt && rp.peak > 0) item('peak', 'blue', 'الذروة', U.mm(rp.peak) + ' ملم في ' + U.stampAr(rp.timeAt(rp.peakAt)));
    }

    var legend = el('div.legend', null,
      el('span', null, el('span.ramp'), 'لون المربع عتبته: من ' + U.mm(cMin) + ' إلى ' + U.mm(cMax) + ' ملم'),
      el('span', null, el('span.sq', { style: 'background:' + C.pink }), 'بلغت قراءة المدينة عتبة المربع'),
      el('span', null, el('span.pt'), 'مركز حي (تقريبي)'),
      el('span', null, el('span.pt.flood'), 'حي غمره سيل 2009 أو 2011'),
      el('span', null, 'المربع خلية من شبكة CHIRPS، ضلعها نحو 5 كم'));

    var node = el('div.stack', null, stats, msg,
      el('div.districts.v2', null,
        el('div.map', null, root, tip),
        el('div', null, scroller, legend)));
    scroller.appendChild(el('table.t', null,
      el('thead', null, el('tr', null, ['الحي', 'قراءة المدينة من عتبته', 'عتبة مربعه (ملم في 24 ساعة)', 'فئة السعر', 'السعر (ريال)', 'سيل موثق'].map(function (h) { return el('th', null, h); }))),
      el('tbody', null, rows.map(function (r) { return r.tr; }))));

    function paint(s) {
      s.rect.setAttribute('fill', s.hit ? C.pink : s.fill); s.text.setAttribute('fill', s.hit ? '#fff' : s.ink); s.g.setAttribute('data-over', s.hit ? '1' : '0');
    }
    function update(roll, cityAr) {
      var overD = 0, overC = 0; state.roll = roll; state.city = cityAr;
      squares.forEach(function (s) {
        var hit = roll !== null && roll >= s.c.threshold;
        if (hit) overC++;
        if (hit !== s.hit) { s.hit = hit; paint(s); }
      });
      list.forEach(function (d, k) {
        var ratio = roll === null ? 0 : roll / d.threshold, hit = ratio >= 1, r = rows[k], s = marks[k].square;
        if (hit) overD++;
        r.tr.classList.toggle('hit', hit); r.fill.style.width = Math.min(100, 100 * ratio) + '%'; r.fill.parentNode.className = 'gauge' + (hit ? ' hit' : '');
        r.pct.textContent = roll === null ? '—' : Math.round(100 * ratio) + '%'; r.passed.classList.toggle('hidden', !hit);
        r.sw.style.background = s.hit ? C.pink : s.fill;
      });
      kRead.innerHTML = '';
      if (roll === null) { kRead.appendChild(document.createTextNode('—')); kReadSub.textContent = 'العاصفة المعروضة في ' + cityAr + '. قراءة المربعات في النموذج لجدة فقط.'; }
      else { kRead.appendChild(U.n(roll, 1)); kRead.appendChild(el('small', null, 'ملم')); kReadSub.textContent = 'قراءة واحدة للمدينة كلها، تُقاس على عتبة كل مربع'; }
      kOver.innerHTML = ''; kOver.appendChild(U.n(overC, 0)); kOver.appendChild(el('small', null, 'من ' + squares.length + ' مربعاً'));
      overFill.style.width = (100 * overC / squares.length) + '%'; overFill.parentNode.className = 'gauge' + (overC ? ' hit' : '');
      kOverSub.textContent = roll === null ? 'لا قراءة لجدة في هذه العاصفة' : overC ? overD + ' من ' + list.length + ' حياً تجاوزت القراءة عتبتها' : 'لم تبلغ القراءة عتبة أي مربع بعد';
      node.setAttribute('data-over', overD); node.setAttribute('data-squares-over', overC);
      story();
      if (state.on && !tip.classList.contains('hidden')) showTip(state.on);
    }
    return { node: node, update: update };
  }
  return { build: build, BAND: BAND };
})();
