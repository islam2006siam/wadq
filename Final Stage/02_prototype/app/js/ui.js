/* ui.js — small helpers shared by every screen. No dependency. */
window.WadqUI = (function () {
  'use strict';
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var SVGNS = 'http://www.w3.org/2000/svg';

  /** el('div.card', { onclick: fn, 'data-x': 1 }, child, 'text', [more]) */
  function el(spec, attrs) {
    var m = spec.split('.'), node = document.createElement(m[0] || 'div');
    if (m.length > 1) node.className = m.slice(1).join(' ');
    var kids = Array.prototype.slice.call(arguments, 1);
    if (attrs && typeof attrs === 'object' && !attrs.nodeType && !Array.isArray(attrs)) {
      kids.shift();
      Object.keys(attrs).forEach(function (k) {
        if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) node.setAttribute(k, attrs[k]);
      });
    }
    (function add(list) {
      for (var i = 0; i < list.length; i++) {                       // i is local to each call: nested lists must not move the outer position
        var c = list[i];
        if (c === null || c === undefined || c === false) continue;
        if (Array.isArray(c)) add(c);
        else node.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      }
    })(kids);
    return node;
  }
  function svg(tag, attrs, kids) {
    var node = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { node.appendChild(c.nodeType ? c : document.createTextNode(String(c))); });
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  // numbers and times; Western digits throughout, as in the project file
  function num(x, d) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function mm(x) { return num(x, 1); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dateAr(ms) { var d = new Date(ms); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function clockAr(ms) { var d = new Date(ms); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
  function stampAr(ms) { return dateAr(ms) + ' · ' + clockAr(ms); }
  function shortStamp(ms) { var d = new Date(ms); return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + ' ' + clockAr(ms); }
  function n(x, d) { return el('span.num', null, num(x, d)); }

  // line icons, 24 x 24, drawn for this app
  var ICONS = {
    rain: '<path d="M7 15a4 4 0 0 1 .6-7.96A5.5 5.5 0 0 1 18.2 9 3.5 3.5 0 0 1 17.5 15z"/><path d="M8.5 18.5l-.8 2M12.5 18.5l-.8 2M16.5 18.5l-.8 2"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
    camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.3"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    chain: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>',
    pause: '<path d="M8 5.5v13M16 5.5v13"/>',
    back: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 5v4h4"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    car: '<path d="M4 16v-3.5l2-5h12l2 5V16"/><path d="M3 16h18v2.5H3z"/><circle cx="7.5" cy="14" r="1"/><circle cx="16.5" cy="14" r="1"/>'
  };
  function icon(name) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  }
  /** The Wadq mark: a drop that carries a tick. */
  function logo() {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<path d="M20 3.5c5.2 6.4 11 12.3 11 19.3A11 11 0 0 1 20 34 11 11 0 0 1 9 22.8c0-7 5.8-12.9 11-19.3z" fill="#2a78d6"/>' +
                  '<path d="M14.8 22.6l3.7 3.7 7-7.4" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
                  '<circle cx="31.5" cy="8.5" r="3.2" fill="#d6336c"/>';
    return s;
  }
  return { el: el, svg: svg, clear: clear, num: num, mm: mm, n: n, dateAr: dateAr, clockAr: clockAr, stampAr: stampAr, shortStamp: shortStamp, icon: icon, logo: logo, MONTHS: MONTHS };
})();
