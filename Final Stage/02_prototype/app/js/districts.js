/* districts.js — the regulator's district view: a map of Jeddah's districts beside a list of meters.
 *
 * Each district has its own proposed threshold and price band. The reading is the city's: the free index gives
 * one reading for the whole city, so every district is measured against the same number until the radar is connected.
 * Positions are longitude and latitude drawn to scale (a degree of longitude is shortened by the cosine of the
 * latitude). It is a plot of positions, not a survey map: no coastline or boundary is drawn.
 *
 * What each mark says:
 *   fill of the dot      price band, three steps of one blue (light to dark);
 *   dark outline         the district was flooded in 2009 or 2011;
 *   ring around the dot  the city's reading as a share of the district's threshold; it turns pink at 100%.
 */
window.WadqDistricts = (function () {
  'use strict';
  var U = window.WadqUI, el = U.el, svg = U.svg;
  var BAND = { low: { ar: 'منخفضة', color: '#7fb2ec' }, medium: { ar: 'متوسطة', color: '#2a78d6' }, high: { ar: 'مرتفعة', color: '#123f7a' } };
  var C = { ink: '#0b1f3a', ink2: '#33455d', muted: '#66768a', grid: '#e2e8f0', surface: '#f7f9fc', blue: '#2a78d6', track: '#d8e7fa', pink: '#d6336c', sea: '#d8e7fa' };
  var KM_PER_DEG = 111.19, R_DOT = 7.5, R_RING = 12, RING = 2 * Math.PI * R_RING;

  function floodYear(d) { return d.flood09 ? '2009' : d.flood11 ? '2011' : null; }

  /** card(districts, cityThreshold) -> { node, update(roll or null, cityAr) }.  roll is null when the storm on screen is not in Jeddah. */
  function build(list, cityThreshold) {
    var lats = list.map(function (d) { return d.lat; }), lons = list.map(function (d) { return d.lon; });
    var la0 = Math.min.apply(null, lats), la1 = Math.max.apply(null, lats), lo0 = Math.min.apply(null, lons), lo1 = Math.max.apply(null, lons);
    var thr = list.map(function (d) { return d.threshold; }), thrMin = Math.min.apply(null, thr), thrMax = Math.max.apply(null, thr);
    var flooded = list.filter(floodYear).length;
    var pad = { l: 66, r: 66, t: 52, b: 46 }, PH = 552, K = PH / (la1 - la0), shrink = Math.cos((la0 + la1) / 2 * Math.PI / 180);
    var PW = (lo1 - lo0) * shrink * K, Wd = Math.round(PW + pad.l + pad.r), Hd = PH + pad.t + pad.b;
    function x(lon) { return pad.l + (lon - lo0) * shrink * K; }
    function y(lat) { return pad.t + (la1 - lat) * K; }

    var root = svg('svg', { viewBox: '0 0 ' + Wd + ' ' + Hd, role: 'img', 'aria-label': 'أحياء جدة: العتبة المقترحة وفئة السعر وقراءة المطر', 'font-family': 'inherit' });
    root.appendChild(svg('defs', {}, [svg('linearGradient', { id: 'wd-sea', x1: 0, x2: 1, y1: 0, y2: 0 },
      [svg('stop', { offset: 0, 'stop-color': C.sea, 'stop-opacity': .9 }), svg('stop', { offset: 1, 'stop-color': C.sea, 'stop-opacity': 0 })])]));
    root.appendChild(svg('rect', { x: 0, y: 0, width: Wd, height: Hd, rx: 12, fill: C.surface }));
    root.appendChild(svg('rect', { x: 0, y: 0, width: 54, height: Hd, rx: 12, fill: 'url(#wd-sea)' }));
    root.appendChild(svg('text', { x: 15, y: pad.t + PH / 2, transform: 'rotate(-90 15 ' + (pad.t + PH / 2) + ')', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 500, fill: '#5b7fae' }, ['البحر الأحمر غرباً']));

    // lines of latitude and longitude, every tenth of a degree
    var v;
    for (v = Math.ceil(la0 * 10) / 10; v <= la1 + 1e-9; v = Math.round((v + 0.1) * 10) / 10) {
      root.appendChild(svg('line', { x1: pad.l - 30, x2: Wd - 14, y1: y(v), y2: y(v), stroke: C.grid, 'stroke-width': 1 }));
      root.appendChild(svg('text', { x: Wd - 14, y: y(v) - 4, 'text-anchor': 'end', 'font-size': 10, fill: C.muted }, [v.toFixed(1) + '°']));
    }
    for (v = Math.ceil(lo0 * 10) / 10; v <= lo1 + 1e-9; v = Math.round((v + 0.1) * 10) / 10) {
      root.appendChild(svg('line', { x1: x(v), x2: x(v), y1: 10, y2: Hd - 28, stroke: C.grid, 'stroke-width': 1 }));
      root.appendChild(svg('text', { x: x(v) + 4, y: 20, 'text-anchor': 'start', 'font-size': 10, fill: C.muted }, [v.toFixed(1) + '°']));
    }
    // north, and a scale bar of five kilometres
    root.appendChild(svg('path', { d: 'M' + (Wd - 26) + ' 30 l5 -14 l5 14 l-5 -4z', fill: C.ink2 }));
    root.appendChild(svg('text', { x: Wd - 21, y: 43, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 600, fill: C.ink2 }, ['شمال']));
    var bar = 5 / KM_PER_DEG * K, bx = pad.l - 30, by = Hd - 14;
    root.appendChild(svg('path', { d: 'M' + bx + ' ' + (by - 5) + 'v5h' + bar.toFixed(1) + 'v-5', fill: 'none', stroke: C.ink2, 'stroke-width': 1.2 }));
    root.appendChild(svg('text', { x: bx + bar + 6, y: by, 'text-anchor': 'end', direction: 'rtl', 'font-size': 10.5, fill: C.ink2 }, ['5 كم']));

    // labels: a name beside every dot that has room for it, tried on four sides; the rest show on hover and in the list
    var measure = document.createElement('canvas').getContext('2d'); measure.font = '500 11.5px "IBM Plex Sans Arabic", "Segoe UI", sans-serif';
    var taken = list.map(function (d) { return [x(d.lon) - 14, y(d.lat) - 14, x(d.lon) + 14, y(d.lat) + 14]; });
    function free(b) {
      if (b[0] < 22 || b[2] > Wd - 6 || b[1] < 26 || b[3] > Hd - 24) return false;
      return !taken.some(function (t) { return b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]; });
    }
    var places = list.map(function (d) {
      var cx = x(d.lon), cy = y(d.lat), w = measure.measureText(d.ar).width * 1.12 + 4, h = 15, east = cx > pad.l + PW / 2;
      var sides = { right: { box: [cx + 16, cy - h / 2, cx + 16 + w, cy + h / 2], x: cx + 16, y: cy + 4, anchor: 'end' },      // in a right-to-left text, 'end' is the left edge
                    left: { box: [cx - 16 - w, cy - h / 2, cx - 16, cy + h / 2], x: cx - 16, y: cy + 4, anchor: 'start' },
                    below: { box: [cx - w / 2, cy + 15, cx + w / 2, cy + 15 + h], x: cx, y: cy + 27, anchor: 'middle' },
                    above: { box: [cx - w / 2, cy - 15 - h, cx + w / 2, cy - 15], x: cx, y: cy - 18, anchor: 'middle' } };
      var order = east ? ['right', 'left', 'below', 'above'] : ['left', 'right', 'below', 'above'], k;
      for (k = 0; k < order.length; k++) if (free(sides[order[k]].box)) { taken.push(sides[order[k]].box); return sides[order[k]]; }
      return null;
    });

    var marks = list.map(function (d, k) {
      var cx = x(d.lon), cy = y(d.lat), year = floodYear(d);
      var g = svg('g', { tabindex: 0, role: 'img', 'data-district': d.id, 'aria-label': d.ar, style: 'cursor:pointer;outline:none' });
      var halo = svg('circle', { cx: cx, cy: cy, r: 18, fill: C.pink, opacity: 0 });
      var arc = svg('circle', { cx: cx, cy: cy, r: R_RING, fill: 'none', stroke: C.blue, 'stroke-width': 3.2, 'stroke-dasharray': '0 ' + RING, transform: 'rotate(-90 ' + cx + ' ' + cy + ')' });
      var dot = svg('circle', { cx: cx, cy: cy, r: R_DOT, fill: BAND[d.band].color, stroke: year ? C.ink : '#fff', 'stroke-width': 2 });
      g.appendChild(halo);
      g.appendChild(svg('circle', { cx: cx, cy: cy, r: R_RING, fill: 'none', stroke: C.track, 'stroke-width': 3.2 }));
      g.appendChild(arc); g.appendChild(dot);
      var p = places[k], text = null;
      if (p) {
        text = svg('text', { x: p.x, y: p.y, 'text-anchor': p.anchor, direction: 'rtl', 'font-size': 11.5, 'font-weight': 500, fill: C.ink2, 'paint-order': 'stroke', stroke: C.surface, 'stroke-width': 3, 'stroke-linejoin': 'round' }, [d.ar]);
        g.appendChild(text);
      }
      g.appendChild(svg('circle', { cx: cx, cy: cy, r: 15, fill: 'transparent' }));                    // the hit area is larger than the dot
      root.appendChild(g);
      return { d: d, g: g, halo: halo, arc: arc, dot: dot, text: text, cx: cx, cy: cy };
    });

    // the list of meters: one row per district
    var rows = list.map(function (d) {
      var fill = el('i'), pct = el('span.num'), passed = el('span.chip.pink.hidden', null, 'تجاوز');
      var tr = el('tr', { tabindex: 0, 'data-district': d.id },
        el('td', null, el('b', null, d.ar)),
        el('td', null, el('div.dmeter', null, el('div.gauge', null, fill), pct, passed)),
        el('td', null, U.n(d.threshold, 1)),
        el('td', null, el('span.band', { style: 'background:' + BAND[d.band].color }), BAND[d.band].ar),
        el('td', null, d.price),
        el('td', null, floodYear(d) || '—'));
      return { tr: tr, fill: fill, pct: pct, passed: passed };
    });

    // the tooltip: values lead, labels follow
    var tip = el('div.maptip.hidden', { role: 'status' }), state = { roll: null, on: -1 };
    function tipRow(k, v) { return el('div', null, el('b', null, v), el('span', null, k)); }
    function showTip(k) {
      var m = marks[k], d = m.d, box = root.getBoundingClientRect(), s = box.width / Wd;
      U.clear(tip);
      tip.appendChild(el('h5', null, d.ar));
      tip.appendChild(tipRow('العتبة المقترحة في 24 ساعة', U.mm(d.threshold) + ' ملم'));
      if (state.roll !== null) tip.appendChild(tipRow('قراءة المدينة الآن', U.mm(state.roll) + ' ملم · ' + Math.round(100 * state.roll / d.threshold) + '%'));
      tip.appendChild(tipRow('فئة السعر ' + BAND[d.band].ar, d.price + ' ريالاً'));
      tip.appendChild(tipRow('سيل موثق', floodYear(d) || 'لا'));
      tip.classList.remove('hidden');
      var left = m.cx * s - tip.offsetWidth / 2, top = m.cy * s - tip.offsetHeight - 20;
      tip.style.left = Math.max(4, Math.min(box.width - tip.offsetWidth - 4, left)) + 'px';
      tip.style.top = (top < 4 ? m.cy * s + 22 : top) + 'px';
    }
    function focusOn(k, withTip) {
      if (state.on > -1) { marks[state.on].dot.setAttribute('r', R_DOT); rows[state.on].tr.classList.remove('focus'); if (marks[state.on].text) marks[state.on].text.setAttribute('font-weight', 500); }
      state.on = k;
      if (k < 0) { tip.classList.add('hidden'); return; }
      marks[k].dot.setAttribute('r', R_DOT + 2); rows[k].tr.classList.add('focus'); if (marks[k].text) marks[k].text.setAttribute('font-weight', 700);
      marks[k].g.parentNode.appendChild(marks[k].g);                                                    // the district in hand is drawn last, above its neighbours
      if (withTip) showTip(k); else tip.classList.add('hidden');
    }
    var scroller = el('div.scroll');
    marks.forEach(function (m, k) {
      function on() { focusOn(k, true); var tr = rows[k].tr; scroller.scrollTop = Math.max(0, tr.offsetTop - scroller.clientHeight / 2); }
      m.g.addEventListener('pointerenter', on); m.g.addEventListener('focus', on);
      m.g.addEventListener('pointerleave', function () { focusOn(-1); }); m.g.addEventListener('blur', function () { focusOn(-1); });
    });
    rows.forEach(function (r, k) {
      r.tr.addEventListener('pointerenter', function () { focusOn(k, true); }); r.tr.addEventListener('focus', function () { focusOn(k, true); });
      r.tr.addEventListener('pointerleave', function () { focusOn(-1); }); r.tr.addEventListener('blur', function () { focusOn(-1); });
    });

    // three figures above the map and the list
    var kRead = el('div.v'), kReadSub = el('div.s'), kOver = el('div.v'), overFill = el('i'), kOverSub = el('div.s');
    var stats = el('div.grid.g3.dstats', null,
      el('div.tile.flat', null, el('div.k', null, 'قراءة المدينة الآن'), kRead, kReadSub),
      el('div.tile.flat', null, el('div.k', null, 'أحياء تجاوزت عتبتها المقترحة'), kOver, el('div.gauge', null, overFill), kOverSub),
      el('div.tile.flat', null, el('div.k', null, 'عتبات الأحياء المقترحة'), el('div.v', null, U.n(thrMin, 1), ' – ', U.n(thrMax, 1), el('small', null, 'ملم')),
        el('div.s', null, 'عتبة المدينة ' + U.mm(cityThreshold) + ' ملم · ' + flooded + ' حياً غمرها سيل 2009 أو 2011')));

    var legend = el('div.legend', null,
      ['low', 'medium', 'high'].map(function (b) { return el('span', null, el('span.band', { style: 'background:' + BAND[b].color }), 'فئة سعر ' + BAND[b].ar); }),
      el('span', null, el('span.band.ring'), 'حد داكن: حي غمره سيل 2009 أو 2011'),
      el('span', null, el('span.band.arc'), 'الحلقة: قراءة المدينة من عتبة الحي'),
      el('span', null, el('span.band', { style: 'background:' + C.pink }), 'تجاوزت القراءة عتبته'));

    var node = el('div.stack', null, stats,
      el('div.districts', null,
        el('div.map', null, root, tip),
        el('div', null, scroller, legend)));
    scroller.appendChild(el('table.t', null,
      el('thead', null, el('tr', null, ['الحي', 'قراءة المدينة من عتبته', 'العتبة (ملم في 24 ساعة)', 'فئة السعر', 'السعر (ريال)', 'سيل موثق'].map(function (h) { return el('th', null, h); }))),
      el('tbody', null, rows.map(function (r) { return r.tr; }))));

    function update(roll, cityAr) {
      var over = 0; state.roll = roll;
      list.forEach(function (d, k) {
        var ratio = roll === null ? 0 : roll / d.threshold, hit = ratio >= 1, m = marks[k], r = rows[k];
        if (hit) over++;
        m.arc.setAttribute('stroke-dasharray', (Math.min(1, ratio) * RING).toFixed(2) + ' ' + RING); m.arc.setAttribute('stroke', hit ? C.pink : C.blue);
        m.halo.setAttribute('opacity', hit ? .18 : 0);
        r.tr.classList.toggle('hit', hit); r.fill.style.width = Math.min(100, 100 * ratio) + '%'; r.fill.parentNode.className = 'gauge' + (hit ? ' hit' : '');
        r.pct.textContent = roll === null ? '—' : Math.round(100 * ratio) + '%'; r.passed.classList.toggle('hidden', !hit);
      });
      kRead.innerHTML = '';
      if (roll === null) { kRead.appendChild(document.createTextNode('—')); kReadSub.textContent = 'العاصفة المعروضة في ' + cityAr + '. قراءة الأحياء في النموذج لجدة فقط.'; }
      else { kRead.appendChild(U.n(roll, 1)); kRead.appendChild(el('small', null, 'ملم')); kReadSub.textContent = 'قراءة واحدة للمدينة كلها، تُقاس على عتبة كل حي'; }
      kOver.innerHTML = ''; kOver.appendChild(U.n(over, 0)); kOver.appendChild(el('small', null, 'من ' + list.length + ' حياً'));
      overFill.style.width = (100 * over / list.length) + '%'; overFill.parentNode.className = 'gauge' + (over ? ' hit' : '');
      kOverSub.textContent = over ? 'تتجاوز أولاً الأحياء ذات العتبة الأدنى' : 'لم يتجاوز أي حي عتبته بعد';
      node.setAttribute('data-over', over);
      if (state.on > -1 && !tip.classList.contains('hidden')) showTip(state.on);
    }
    return { node: node, update: update };
  }
  return { build: build, BAND: BAND };
})();
