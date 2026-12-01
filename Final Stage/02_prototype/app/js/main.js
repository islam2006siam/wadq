/* main.js — builds the page: the live view (phone beside the event desk) and the views for the
 * driver, the insurer, the regulator, the partner and the notes about the prototype.
 * One storm is replayed at a time; every view follows the same hour of it. */
(function () {
  'use strict';
  var U = window.WadqUI, el = U.el, W = window.Wadq, D = window.WADQ_DATA, N = D.numbers, RP = window.WadqReplay, SC = window.WadqScreens, P = window.WadqPhoto;
  var VIEWS = [['stage', 'العرض الحي'], ['driver', 'السائق'], ['insurer', 'شركة التأمين'], ['regulator', 'الهيئة'], ['partner', 'الشريك'], ['about', 'عن النموذج']];
  var TYPE_AR = { policy: 'إصدار', trigger: 'تحقق المحفّز', alert: 'تنبيه', payout: 'صرف', rejection: 'رفض' };
  var BAND_AR = { low: 'منخفضة', medium: 'متوسطة', high: 'مرتفعة' }, BAND_COLOR = { low: '#7fb2ec', medium: '#e0a030', high: '#d6336c' };
  var S = { view: 'stage', eventId: 'JED-2022', i: 0, playing: false, speed: 1, tampered: null, verdict: null, drivers: {}, flow: newFlow() };
  var rp = null, chart = null, timer = null, refreshers = [];

  function million(x, d) { return U.num(x, d === undefined ? 1 : d) + ' مليون ريال'; }
  function tile(k, v, s, cls) { return el('div.tile' + (cls ? '.' + cls : ''), null, el('div.k', null, k), el('div.v', null, v), s ? el('div.s', null, s) : null); }
  function card(title, small, body, tools) {
    return el('div.card', null, el('div.card-head', null, el('h3', null, title, small ? el('small', null, small) : null), tools || null), body);
  }
  function viewHead(title, sub) { return el('div.view-head', null, el('h1', null, title), el('p', null, sub)); }
  function th(list) { return el('thead', null, el('tr', null, list.map(function (h) { return el('th', null, h); }))); }

  // ------------------------------------------------------------------ the driver's flow
  function newFlow() { return { rev: 0, toggled: false, sub: null, caseId: null, photos: [null, null], blur: false, checking: false, result: null, error: null, plate: true, place: true }; }
  function driver() { return S.drivers[S.eventId] || (S.drivers[S.eventId] = { active_from: null, claims: [] }); }
  function rebuild() { rp = RP.create(S.eventId, driver()); }
  function bump() { S.flow.rev++; refresh(); }
  /** Fingerprints of photos that already earned a payout, in any storm of this session. */
  function usedPrints() {
    var out = [];
    Object.keys(S.drivers).forEach(function (k) { S.drivers[k].claims.forEach(function (c) { if (c.approved) out = out.concat(c.prints); }); });
    return out;
  }
  var act = {
    toggle: function () { S.flow.toggled = !S.flow.toggled; bump(); },
    buy: function () {
      var d = driver(); if (d.active_from !== null || !S.flow.toggled) return;
      d.active_from = rp.timeAt(S.i); rebuild(); bump();
    },
    toPhotos: function () { S.flow.sub = 'photo'; bump(); },
    back: function () { S.flow.sub = null; bump(); },
    retake: function () { var f = S.flow; f.sub = 'photo'; f.result = null; f.error = null; f.checking = false; f.blur = false; bump(); },
    pickCase: function (id) {
      var p = P.PHOTOS.filter(function (x) { return x.id === id; })[0]; if (!p) return;
      S.flow.caseId = id; S.flow.photos = [p.wide, p.close]; bump();
    },
    pickFile: function (slot, file) {
      return P.fileToDataURL(file).then(P.reduced).then(function (src) { S.flow.photos[slot] = src; S.flow.caseId = null; bump(); });
    },
    toggleBlur: function () { S.flow.blur = !S.flow.blur; bump(); },
    setSwitch: function (name) { S.flow[name] = !S.flow[name]; bump(); },
    runCheck: function () {
      var f = S.flow, pair = f.photos.slice(); if (!(pair[0] && pair[1])) return Promise.resolve();
      f.sub = 'check'; f.checking = true; f.result = null; f.error = null; bump();
      var ready = f.blur ? P.blurred(pair[1], 6).then(function (b) { return [pair[0], b]; }) : Promise.resolve(pair);
      return ready.then(function (two) {
        return Promise.all(two.map(function (src) { return P.check(src); })).then(function (c) {
          var used = usedPrints(), R = { a: c[0], b: c[1], quality_ok: c[0].quality_ok && c[1].quality_ok, same: c[0].fingerprint === c[1].fingerprint,
                    usedBefore: used.indexOf(c[0].fingerprint) > -1 || used.indexOf(c[1].fingerprint) > -1, reasons: [] };
          c[0].reasons.concat(c[1].reasons).forEach(function (x) { if (R.reasons.indexOf(x) < 0) R.reasons.push(x); });
          function fallback() {
            if (c[1].photo) { R.reading = 'prepared'; R.tier = c[1].photo.expected_tier; } else { R.reading = 'none'; R.tier = undefined; }
            return R;
          }
          if (!R.quality_ok || R.same || R.usedBefore || !P.canRead()) return fallback();
          return P.readWaterLine(two[1]).then(function (m) { R.reading = 'model'; R.tier = m.tier; R.reason = m.reason; R.model = m.model; return R; },
                                              function (err) { R.modelError = err.message; return fallback(); });
        });
      }).then(function (R) { if (S.flow !== f) return; f.result = R; f.checking = false; bump(); },
              function (err) { if (S.flow !== f) return; f.error = err.message; f.checking = false; bump(); });
    },
    submit: function () {
      var f = S.flow, R = f.result; if (!R || !R.quality_ok || R.same || R.usedBefore) return;
      var claim = { at: rp.timeAt(S.i), tier: R.tier === undefined ? null : R.tier, plate_match: f.plate, photo_in_area: f.place, photo: R.b.fingerprint, prints: [R.a.fingerprint, R.b.fingerprint] };
      driver().claims.push(claim); rebuild();
      var res = rp.at(S.i).driver.result; claim.approved = !!(res && res.decision === 'approved' && res.confirm_time === claim.at);
      f.sub = null; f.photos = [null, null]; f.caseId = null; f.result = null; f.blur = false; S.tampered = null; S.verdict = null; bump();
    },
    openLedger: function () { show('regulator'); },
    reset: function () { play(false); delete S.drivers[S.eventId]; S.flow = newFlow(); S.tampered = null; S.verdict = null; rebuild(); refresh(); }
  };
  function screenOf(st) {
    var f = S.flow, d = st.driver;
    if (!d.bought) return 'add';
    if (d.paid) return 'paid';
    if (f.sub && d.alerted) return f.sub;
    if (d.result) return 'rejected';
    return d.alerted ? 'alert' : 'home';
  }
  function current() {
    var s = rp.at(S.i), d = driver();
    s.cityAr = rp.city.ar; s.threshold = rp.threshold; s.trigger = rp.trigger; s.peak = rp.peak; s.missed = !rp.trigger && S.i > rp.peakAt;
    s.pending = d.active_from !== null && !s.driver.bought ? d.active_from : null;
    s.flow = S.flow; s.act = act; s.screen = screenOf(s);
    return s;
  }

  // ------------------------------------------------------------------ shared pieces
  function phone() {
    var screen = el('div.screen'), steps = el('div.stepper', { 'aria-label': 'مراحل رحلة السائق' }, SC.LIST.map(function (x) { return el('span.step', { 'data-screen': x[0] }, x[1]); }));
    var again = el('button.btn.small', { type: 'button', onclick: act.reset }, U.icon('back'), 'ابدأ الرحلة من جديد');
    refreshers.push(function (st) {
      SC.render(screen, st);
      Array.prototype.forEach.call(steps.children, function (b, k) {
        var at = SC.STEP_OF[st.screen]; b.className = 'step' + (k === at ? ' on' : k < at ? ' done' : '');
      });
    });
    return el('div.phone-col', null, el('div.phone', null, screen), steps, again);
  }

  /** The controls of the replay: which storm, play, speed, the hour. Every copy moves the same playhead. */
  function eventBar() {
    var select = el('select', { 'aria-label': 'الحدث', onchange: function () { load(select.value); } });
    var doc = el('optgroup', { label: 'سيول جدة الموثقة' }), others = {};
    D.events.forEach(function (e) {
      var o = el('option', { value: e.id }, RP.cityOf(e.city).ar + ' · ' + e.label_ar + (e.documented && !e.triggered ? ' (لم يلتقطه المؤشر)' : ''));
      if (e.documented) doc.appendChild(o);
      else { (others[e.city] = others[e.city] || el('optgroup', { label: 'أحداث أخرى في السجل · ' + RP.cityOf(e.city).ar })).appendChild(o); }
    });
    select.appendChild(doc); Object.keys(others).forEach(function (c) { select.appendChild(others[c]); });
    var playBtn = el('button.btn.primary', { type: 'button', 'data-role': 'play', onclick: function () { play(!S.playing); } });
    var speedBtn = el('button.btn', { type: 'button', onclick: function () { S.speed = S.speed === 1 ? 3 : 1; refresh(); } });
    var range = el('input', { type: 'range', step: 1, 'aria-label': 'الساعة', oninput: function () { play(false); S.i = +range.value; S.tampered = null; S.verdict = null; refresh(); } });
    var clock = el('div.clock');
    refreshers.push(function (st) {
      select.value = S.eventId; range.min = rp.startIndex; range.max = rp.n - 1; range.value = S.i;
      U.clear(playBtn); playBtn.appendChild(U.icon(S.playing ? 'pause' : 'play')); playBtn.appendChild(document.createTextNode(S.playing ? 'إيقاف' : 'تشغيل'));
      speedBtn.textContent = S.speed === 1 ? 'السرعة ×1' : 'السرعة ×3';
      clock.textContent = U.stampAr(st.time);
    });
    return el('div.controls', null, select, playBtn, speedBtn, range, clock);
  }

  /** The public ledger. In the live view it follows the playhead; with full = true it shows the whole event. */
  function ledgerCard(full) {
    var body = el('div.ledger'), verdict = el('div.verdict');
    function get() { return S.tampered || (full ? rp.at(rp.n - 1).ledger : rp.at(S.i).ledger); }
    var tools = el('div.controls', { style: 'margin-bottom:10px' },
      el('button.btn', { type: 'button', onclick: function () { var L = get(); S.verdict = L.length ? { ok: W.ledgerVerify(L), at: W.ledgerFirstBreak(L) } : null; refresh(); } }, U.icon('chain'), 'تحقق من السجل'),
      el('button.btn.danger', { type: 'button', onclick: function () { tamper(get()); } }, 'عدّل قيداً'),
      el('button.btn', { type: 'button', onclick: function () { S.tampered = null; S.verdict = null; refresh(); } }, U.icon('back'), 'أعد السجل'));
    refreshers.push(function () {
      var L = get(), broken = null;
      U.clear(body);
      if (!L.length) body.appendChild(el('div.empty', null, rp.trigger ? 'لا قيود بعد.' : 'لا قيود: لم يتحقق المحفّز في هذا الحدث.'));
      else body.appendChild(el('table.t', null, th(['#', 'الوقت', 'النوع', 'المحتوى', 'البصمة']),
        el('tbody', null, L.map(function (r, k) {
          var bad = S.verdict && !S.verdict.ok && k >= S.verdict.at;
          var tr = el('tr' + (bad ? '.broken' : ''), null, el('td', null, r.seq), el('td', null, el('span.ltr', null, r.time.replace('T', ' ').slice(5, 16))),
            el('td', null, TYPE_AR[r.type] || r.type), el('td', { title: r.payload }, el('code', null, r.payload)), el('td', { title: r.hash }, el('code', null, r.hash.slice(0, 10) + '…')));
          if (bad && !broken) broken = tr;
          return tr;
        }))));
      if (broken) body.scrollTop = Math.max(0, broken.offsetTop - 40);
      verdict.className = 'verdict' + (S.verdict ? (S.verdict.ok ? ' ok' : ' bad') : '');
      verdict.textContent = !S.verdict ? '' : S.verdict.ok ? 'السجل سليم: كل بصمة تطابق القيد والبصمة التي قبله.' : 'السجل لا يطابق بصماته: عُدّل القيد رقم ' + (S.verdict.at + 1) + ' بعد كتابته.';
    });
    return card('السجل العلني', 'متسلسل ببصمات SHA-256', el('div', null, tools, body, verdict));
  }
  function tamper(ledger) {
    var L = ledger.map(function (r) { return Object.assign({}, r); });
    var k = -1; L.forEach(function (r, j) { if (k < 0 && r.type === 'payout') k = j; });
    if (k < 0) return;
    L[k].payload = L[k].payload.replace(/"amount":\d+/, '"amount":50000');
    S.tampered = L; S.verdict = null; refresh();
  }
  function decisionText(x) {
    if (x.kind === 'policy') return 'صدر ملحق حماية المطر للوثيقة ' + x.payload.policy_id + '.';
    if (x.kind === 'trigger') return 'تحقق المحفّز: مجموع 24 ساعة = ' + U.mm(x.event.index_mm) + ' ملم، أي ' + Math.round(100 * x.event.index_mm / x.event.threshold_mm) + '% من العتبة.';
    return x.result.policy_id + ' · ' + (x.kind === 'payout' ? 'مقبول' : 'مرفوض') + ' · ' + x.result.message;
  }

  // ------------------------------------------------------------------ the live view
  function stageView() {
    var kRoll = el('div.v'), kRatio = el('div.v'), gauge = el('div.gauge', null, el('i')), kState = el('div.v'), kStateSub = el('div.s'), kPaid = el('div.v'), kCity = el('div.s'), stateTile;
    var chartBox = el('div.chart-wrap'), feed = el('div.feed'), published = el('small');
    refreshers.push(function (st) {
      kRoll.innerHTML = ''; kRoll.appendChild(U.n(st.roll, 1)); kRoll.appendChild(el('small', null, 'ملم'));
      kRatio.innerHTML = ''; kRatio.appendChild(U.n(100 * st.ratio, 0)); kRatio.appendChild(el('small', null, '%'));
      gauge.className = 'gauge' + (st.triggered ? ' hit' : ''); gauge.firstChild.style.width = Math.min(100, 100 * st.ratio) + '%';
      stateTile.className = 'tile' + (st.triggered ? ' alert' : '');
      kState.textContent = st.triggered ? 'تحقق' : 'لم يتحقق';
      kStateSub.textContent = st.triggered ? U.shortStamp(rp.trigger.trigger_time) + ' · قراءة ' + U.mm(rp.trigger.index_mm) + ' ملم' : 'يتحقق عند ' + U.mm(rp.threshold) + ' ملم';
      kPaid.innerHTML = ''; kPaid.appendChild(U.n(st.paid, 0)); kPaid.appendChild(el('small', null, 'ريال'));
      kCity.textContent = 'مؤشر التسوية · ' + rp.city.ar;
      published.textContent = rp.event.published_ar ? 'المعلن: ' + rp.event.published_ar : rp.city.ar + ' · ' + rp.event.label_ar;
      if (chart) chart.update(S.i);
      U.clear(feed);
      if (!st.steps.length) feed.appendChild(el('div.empty', null, rp.trigger ? 'لا قرارات بعد.' : 'لم يتحقق المحفّز في هذا الحدث، فلا تنبيه ولا صرف.'));
      var alerts = st.steps.filter(function (x) { return x.kind === 'alert'; });
      st.steps.slice().reverse().forEach(function (x) {
        if (x.kind === 'alert') { if (x === alerts[0]) feed.appendChild(item(x, 'أُرسل التنبيه إلى ' + alerts.length + ' وثائق سارية في المنطقة.')); return; }
        feed.appendChild(item(x, decisionText(x)));
      });
    });
    function item(x, text) { return el('div.item.' + x.kind, null, el('time', null, U.shortStamp(x.at)), el('div', null, text)); }

    stateTile = el('div.tile', null, el('div.k', null, 'المحفّز'), kState, kStateSub);
    var view = el('section.view', { id: 'view-stage' },
      el('div.stage', null,
        phone(),
        el('div.desk', null,
          el('div.card', null, eventBar()),
          el('div.grid.g4', null,
            el('div.tile', null, el('div.k', null, 'مجموع المطر في 24 ساعة'), kRoll, kCity),
            el('div.tile', null, el('div.k', null, 'نسبة القراءة من العتبة'), kRatio, gauge),
            stateTile,
            el('div.tile.ok', null, el('div.k', null, 'صُرف لوثائق الاختبار'), kPaid, el('div.s', null, 'وثائق اختبار دون بيانات شخصية'))),
          card('المطر ساعة بساعة', null, el('div', null, chartBox,
            el('div.legend', null, el('span.bar', null, el('i'), 'المطر في الساعة'), el('span', null, el('i', { style: 'border-color:#2a78d6' }), 'مجموع 24 ساعة متحرك'),
              el('span', null, el('i', { style: 'border-color:#d6336c;border-top-style:dashed' }), 'عتبة السنوات الخمس'), el('span.muted', null, D.source_ar))), published),
          el('div.grid.g2', null, card('القرارات', 'إصدار وتنبيهات وصرف ورفض', feed), ledgerCard()))));
    view._chartBox = chartBox;
    return view;
  }

  // ------------------------------------------------------------------ the driver
  function driverView() {
    var steps = [['الإضافة', 'عند شراء وثيقة ضد الغير أو تجديدها في منصة شريكة: خانة واحدة تضيف حماية المطر، ويُكتب الإصدار في السجل.'],
                 ['الحماية', 'يرى السائق مؤشر المطر في مدينته مقابل العتبة، وما يُصرف في كل شريحة.'],
                 ['التنبيه', 'عند تحقق المحفّز يصله تنبيه، وأمامه ' + N.confirm_hours + ' ساعة ليصوّر مركبته صورتين.'],
                 ['الفحص', 'تُقاس حدّة الصورة وإضاءتها، وتُحسب بصمتها، ويُقرأ خط الماء. اللوحة والموقع محاكاة في النموذج.'],
                 ['الصرف', 'يصل المبلغ الثابت خلال دقائق، وبحد أقصى ساعة من تأكيد الضرر، ومعه مرجع في السجل العلني.']];
    var cards = steps.map(function (s, k) {
      return el('div.card.stepcard', null, el('h3', null, el('span.chip.blue', null, k + 1), s[0]), el('p', { style: 'margin-top:6px;color:var(--ink-2)' }, s[1]));
    });
    refreshers.push(function (st) { cards.forEach(function (c, k) { c.classList.toggle('on', k === SC.STEP_OF[st.screen]); }); });
    return el('section.view', { id: 'view-driver' },
      viewHead('رحلة السائق', 'من الإضافة إلى الصرف، على العاصفة المعروضة'),
      el('div.stage', null, phone(), el('div.stack', null, el('div.card', null, eventBar()), cards)));
  }

  // ------------------------------------------------------------------ the insurer
  function eventDesk() {
    var tiles = el('div.grid.g4'), split = el('tbody'), decisions = el('tbody'), state = el('p.note');
    refreshers.push(function (st) {
      var k = RP.desk(rp, S.i), P0 = N.portfolio;
      U.clear(tiles);
      tiles.appendChild(tile('وثائق في ' + rp.city.ar, U.num(k.policies), 'نصيب المدينة من ' + U.num(P0.policies) + ' وثيقة بحسب السكان'));
      tiles.appendChild(tile('تنبيهات أُرسلت', U.num(k.alerts), k.on ? 'عند ' + U.shortStamp(rp.trigger.trigger_time) : rp.trigger ? 'لم يتحقق المحفّز بعد' : 'لم يتحقق المحفّز في هذا الحدث', k.on ? 'alert' : ''));
      tiles.appendChild(tile('تأكيدات بالصور', U.num(k.arrived) + ' من ' + U.num(k.expected), 'المتوقع: ' + N.damage_share + '% من وثائق المدينة'));
      tiles.appendChild(tile('المصروف حتى الآن', million(k.paid / 1e6, 2), 'أي ' + U.num(100 * k.share_of_premium, 0) + '% من أقساط السنة للمحفظة كلها', 'ok'));
      U.clear(split);
      k.tiers.forEach(function (t) {
        split.appendChild(el('tr', null, el('td', null, t.tier + ' · ' + t.label_ar), el('td', null, N.tier_mix[t.tier - 1] + '%'), el('td', null, U.num(t.count)), el('td', { style: 'font-weight:600' }, million(t.amount / 1e6, 2))));
      });
      U.clear(decisions);
      var rows = st.steps.filter(function (x) { return x.kind === 'payout' || x.kind === 'rejection'; });
      if (!rows.length) decisions.appendChild(el('tr', null, el('td', { colspan: 4, class: 'muted' }, 'لا قرارات بعد على وثائق الاختبار.')));
      rows.forEach(function (x) {
        decisions.appendChild(el('tr', null, el('td.nw', null, el('span.ltr', null, U.shortStamp(x.at))), el('td.nw', null, x.result.policy_id),
          el('td', null, el('span.chip.' + (x.kind === 'payout' ? 'green' : 'pink'), null, x.kind === 'payout' ? 'صرف ' + U.num(x.result.payout) : 'رفض')), el('td', null, x.result.message)));
      });
      state.textContent = rp.trigger ? '' : 'لم يتحقق المحفّز في هذا الحدث: لا تنبيه ولا تعويض، وإن تضررت مركبات. هذا هو خطر الأساس الذي نعلنه.';
    });
    return card('مكتب الحدث', 'محفظة التسعير أمام العاصفة المعروضة', el('div.stack', null, eventBar(), tiles, state,
      el('div.grid.g2', null,
        el('div', null, el('h4.sub', null, 'التعويضات بحسب الشريحة', el('small', null, 'تقدير')),
          el('table.t', null, th(['الشريحة', 'النسبة المفترضة', 'تأكيدات', 'المبلغ']), split)),
        el('div', null, el('h4.sub', null, 'قرارات المحرك على وثائق الاختبار', el('small', null, 'فعلية')),
          el('table.t', null, th(['الوقت', 'الوثيقة', 'القرار', 'السبب']), decisions))),
      el('p.note', null, 'أعداد المحفظة تقدير بافتراضات ملف المشروع: تضرر ' + N.damage_share + '% من المركبات عند تحقق المحفّز، وتوزيع الشرائح ' + N.tier_mix.join('/') +
        '. وصول التأكيدات موزعاً بانتظام على مهلة ' + N.confirm_hours + ' ساعة افتراض للعرض.')));
  }
  function insurerView() {
    var P0 = N.portfolio, ue = N.unit_economics, premium = P0.premium_m * 1e6, top = Math.max.apply(null, D.burn.map(function (b) { return b.payout; }).concat([premium]));
    var bars = el('div.bars', null, D.burn.map(function (b) {
      return el('div.b' + (b.payout > premium ? '.over' : b.payout > 0 ? '.hit' : ''), { style: 'height:' + (100 * b.payout / top) + '%', title: b.year + ': ' + U.num(b.payout / 1e6, 1) + ' مليون ريال' });
    }), el('div.premium', { style: 'bottom:' + (100 * premium / top) + '%' }));
    var parts = [['تعويضات بعد المستردّ من إعادة التأمين', ue.claims_net_of_recovery, '#2a78d6'], ['قسط إعادة التأمين', ue.reinsurance_premium, '#7fb2ec'], ['تكلفة رأس المال', ue.capital_cost, '#b9d4f5'],
                 ['رسوم منصة «ودق»', ue.platform_fee, '#1baf7a'], ['مصاريف الشركة وعمولاتها وهامشها', ue.insurer_remainder, '#cfd8e3']];
    var split = el('div', { style: 'display:flex;height:26px;border-radius:8px;overflow:hidden;direction:rtl' }, parts.map(function (p) { return el('div', { style: 'width:' + (100 * p[1] / N.price) + '%;background:' + p[2], title: p[0] }); }));
    var services = [['المؤشر كخدمة', 'قراءة مطر معتمدة لكل حي وقرار تحقق العتبة، عبر واجهة برمجية وسجل علني'], ['الملحق الجاهز «حماية المطر»', 'منتج كامل بعلامة الشركة: تسعير وإصدار وتحقق بالصور وأمر صرف'],
                    ['مكتب الحدث للتأمين الشامل', 'قائمة بوثائق الشركة في الأحياء المتضررة وفتح مطالبات استباقي'], ['تنبيهات الوقاية', 'رسالة «انقل مركبتك» لعملاء الشركة قبل العاصفة'],
                    ['مراقبة التراكم', 'تعرّض الشركة في كل حي، وتقرير حدث موحّد خلال 24 ساعة']];
    return el('section.view', { id: 'view-insurer' },
      viewHead('شركة التأمين', 'مكتب الحدث للعاصفة المعروضة، ثم ما تحمله محفظة من ' + U.num(P0.policies) + ' وثيقة في السنة'),
      el('div.stack', null,
        eventDesk(),
        el('div.grid.g4', null,
          tile('الأقساط', million(P0.premium_m, 2), U.num(P0.policies) + ' وثيقة × ' + N.price + ' ريالاً'),
          tile('التعويضات المتوقعة', million(P0.expected_claims_m, 2), 'محاكاة 100,000 سنة'),
          tile('معدل الخسارة المتوقع', N.loss_ratio + '%', 'تقدير؛ تضرر ' + N.damage_share + '% من المركبات عند تحقق المحفّز'),
          tile('أسوأ سنة في 200', U.num(P0.var200_m, 1) + ' ← ' + U.num(P0.var200_net_m, 1), 'مليون ريال، قبل إعادة تأمين وقف الخسارة وبعدها')),
        el('div.grid.g2', null,
          card('التعويضات سنة بسنة لو كان المنتج قائماً منذ 2001', 'تقدير', el('div', null, bars, el('div.bars-x', null, el('span', null, '2001'), el('span', null, '2013'), el('span', null, '2025')),
            el('p.note', { style: 'margin-top:8px' }, 'الخط المتقطع: أقساط السنة. أسوأ سنة ' + N.worst_year.year + ': ' + million(N.worst_year.payout_m) + '، أي ' + N.worst_year.share_of_premium + '% من الأقساط. زادت التعويضات على الأقساط في ' + N.worst_year.years_above_100 + ' سنوات من ' + N.years + '.'))),
          card('أين يذهب كل ' + N.price + ' ريالاً؟', 'تقدير', el('div', null, split, el('table.t', { style: 'margin-top:10px' }, el('tbody', null, parts.map(function (p) {
            return el('tr', null, el('td', null, el('span', { style: 'display:inline-block;width:10px;height:10px;border-radius:2px;margin-inline-end:8px;background:' + p[2] }), p[0]), el('td', { style: 'text-align:end;font-weight:600' }, U.n(p[1], p[0].indexOf('ودق') > -1 ? 2 : 1)));
          })))))),
        card('ما يقدّمه المحرك لشركة التأمين', 'خلف علامة الشركة', el('table.t', null, el('tbody', null, services.map(function (s) { return el('tr', null, el('td', { style: 'font-weight:600;white-space:nowrap' }, s[0]), el('td', null, s[1])); }))))));
  }

  // ------------------------------------------------------------------ the regulator
  function districtCard() {
    var Wd = 250, Hd = 420, pad = 16, lats = D.districts.map(function (d) { return d.lat; }), lons = D.districts.map(function (d) { return d.lon; });
    var la0 = Math.min.apply(null, lats), la1 = Math.max.apply(null, lats), lo0 = Math.min.apply(null, lons), lo1 = Math.max.apply(null, lons);
    function x(d) { return pad + (Wd - 2 * pad) * (d.lon - lo0) / (lo1 - lo0); }
    function y(d) { return pad + (Hd - 2 * pad) * (la1 - d.lat) / (la1 - la0); }
    var map = U.svg('svg', { viewBox: '0 0 ' + Wd + ' ' + Hd, role: 'img', 'aria-label': 'أحياء جدة' }), dots = [], rows = [], line = el('p.note');
    map.appendChild(U.svg('text', { x: Wd / 2, y: 14, 'text-anchor': 'middle', 'font-size': 11, fill: '#66768a' }, ['↑ الشمال']));
    D.districts.forEach(function (d) {
      var flooded = d.flood09 || d.flood11, g = U.svg('g', {}, []);
      if (flooded) g.appendChild(U.svg('circle', { cx: x(d), cy: y(d), r: 11, fill: 'none', stroke: '#0b1f3a', 'stroke-width': 1.5 }));
      var c = U.svg('circle', { cx: x(d), cy: y(d), r: 7.5, fill: BAND_COLOR[d.band] }), core = U.svg('circle', { cx: x(d), cy: y(d), r: 3, fill: '#0b1f3a', opacity: 0 });
      g.appendChild(c); g.appendChild(core);
      g.appendChild(U.svg('title', {}, [d.ar + ' · العتبة ' + U.mm(d.threshold) + ' ملم · فئة ' + BAND_AR[d.band]]));
      map.appendChild(g); dots.push(core);
      var tr = el('tr', null, el('td', null, d.ar), el('td', null, U.n(d.threshold, 1)), el('td', null, el('span.band', { style: 'background:' + BAND_COLOR[d.band] }), BAND_AR[d.band]),
        el('td', null, d.price), el('td', null, d.flood09 ? '2009' : d.flood11 ? '2011' : '—'));
      rows.push(tr);
    });
    refreshers.push(function (st) {
      var jeddah = rp.city.id === 'Jeddah', over = 0;
      D.districts.forEach(function (d, k) {
        var hit = jeddah && st.roll >= d.threshold; if (hit) over++;
        dots[k].setAttribute('opacity', hit ? 1 : 0); rows[k].className = hit ? 'hit' : '';
      });
      line.textContent = jeddah ? 'عند قراءة المدينة الآن (' + U.mm(st.roll) + ' ملم): ' + over + ' من ' + D.districts.length + ' حياً تجاوز عتبته المقترحة.'
                                : 'العاصفة المعروضة في ' + rp.city.ar + '. خريطة الأحياء في النموذج لجدة فقط.';
    });
    var legend = el('div.legend', null,
      ['low', 'medium', 'high'].map(function (b) { return el('span', null, el('span.band', { style: 'background:' + BAND_COLOR[b] }), 'فئة سعر ' + BAND_AR[b]); }),
      el('span', null, el('span.band.ring'), 'حي غمره سيل 2009 أو 2011'), el('span', null, el('span.band.core'), 'تجاوزت القراءة عتبته'));
    return card('أحياء جدة: عتبات وفئات سعر مقترحة', 'افتراضات تُعايَر ببيانات المركز الوطني للأرصاد', el('div.stack', null, eventBar(),
      el('div.districts', null, el('div.map', null, map),
        el('div', null, el('div.scroll', null, el('table.t', null, th(['الحي', 'العتبة (ملم في 24 ساعة)', 'فئة السعر', 'السعر (ريال)', 'سيل موثق']), el('tbody', null, rows))), line, legend)),
      el('p.note', null, 'مواقع الأحياء بحسب خطوط الطول والعرض، لا خريطة مساحية. المؤشر المجاني يعطي قراءة واحدة للمدينة كلها، والمحرك المعروض يسوّي بعتبة المدينة (' + U.mm(RP.cityOf('Jeddah').threshold) +
        ' ملم). التمييز بين الأحياء يحتاج رادار المركز ومحطاته.')));
  }
  function regulatorView() {
    var counts = {}; D.events.forEach(function (e) { if (e.triggered) counts[e.city] = (counts[e.city] || 0) + 1; });
    var I = N.index;
    return el('section.view', { id: 'view-regulator' },
      viewHead('الجهة التنظيمية', 'فجوة الحماية، والسجل العلني لكل قراءة وقرار'),
      el('div.stack', null,
        el('div.grid.g4', null,
          tile('مركبات ضد الغير بلا حماية من المطر', U.num(N.tpl_vehicles / 1e6, 2) + ' مليون', 'تقدير: ' + U.num(N.insured_vehicles / 1e6, 1) + ' مليون × ' + Math.round(100 * N.tpl_share) + '%'),
          tile('المدن المدروسة', N.cities + ' مدن', N.population_m + ' مليون نسمة، ' + N.population_share + '% من السكان'),
          tile('أحداث المحفّز في السجل', N.events, U.num(N.hours) + ' ساعة، 2001–2025'),
          tile('شكاوى المركبات لكل 10,000', 'أقل من ' + N.complaints_target, 'مستهدف؛ المعدل اليوم ' + N.complaints_motor)),
        el('div.grid.g2', null,
          ledgerCard(true),
          card('عتبات المدن الست', 'مطر لا يتكرر في المتوسط إلا مرة كل خمس سنوات', el('table.t', null,
            th(['المدينة', 'العتبة (ملم في 24 ساعة)', 'أحداث المحفّز 2001–2025']),
            el('tbody', null, D.cities.map(function (c) { return el('tr', null, el('td', null, c.ar), el('td', null, U.n(c.threshold, 1)), el('td', null, counts[c.id] || 0)); }))))),
        districtCard(),
        card('ما لا يلتقطه المؤشر المجاني', 'يُعلن كما هو', el('p', { style: 'color:var(--ink-2)' },
          'التقط المؤشر ثلاثة من سيول جدة الأربعة الموثقة، و' + I.doc_hits + ' من ' + I.doc_events + ' سيلاً موثقاً في المدن الست. هو أفضل مؤشر مجاني من ستة اختبرناها، ولا يكفي للتشغيل الفعلي، ولذلك نطلب رادار المركز الوطني للأرصاد ومحطاته.'))));
  }

  // ------------------------------------------------------------------ the partner
  function checkoutCard() {
    var box = el('div.checkout'), code = el('pre.code');
    refreshers.push(function (st) {
      var d = driver(), bought = d.active_from !== null, on = S.flow.toggled || bought, key = [S.eventId, on, bought, d.active_from].join('|');
      if (box._key === key) return;
      box._key = key; U.clear(box);
      var tick = el('input', { type: 'checkbox', id: 'addon-tick', onchange: act.toggle, disabled: bought ? '' : null }); tick.checked = on;
      box.appendChild(el('div.co-head', null, el('b', null, 'منصة تأمين شريكة'), el('span.note', null, 'صفحة الدفع · الخطوة 3 من 4')));
      box.appendChild(el('div.co-row', null, el('span', null, 'وثيقة التأمين ضد الغير'), el('span.muted', null, 'بحسب عرض شركة التأمين')));
      box.appendChild(el('div.co-row', null, el('span', null, 'المركبة'), el('span.plate', null, 'DEMO 001')));
      box.appendChild(el('div.co-row', null, el('span', null, 'المدينة'), el('span', null, rp.city.ar)));
      box.appendChild(el('label.co-addon' + (on ? '.on' : ''), { for: 'addon-tick' }, tick,
        el('div', null, el('b', null, 'حماية المطر'), el('div.note', null, 'مبلغ ثابت ' + U.num(N.tiers[0]) + ' أو ' + U.num(N.tiers[1]) + ' أو ' + U.num(N.tiers[2]) + ' ريال إذا أغرق المطر سيارتك')),
        el('b', null, '+ ', U.n(N.price), ' ريالاً في السنة')));
      if (bought) {
        box.appendChild(el('div.co-done', null, el('span.chip.green', null, 'صدر الملحق'), el('span', null, 'الوثيقة DEMO-001 · من ' + U.stampAr(d.active_from))));
        box.appendChild(el('button.btn', { type: 'button', onclick: act.reset }, U.icon('back'), 'ابدأ من جديد'));
      } else box.appendChild(el('button.btn.primary.wide', { type: 'button', onclick: act.buy, disabled: on ? null : '' }, on ? 'إتمام الدفع' : 'فعّل الإضافة أولاً'));
      var req = { plate: 'DEMO 001', area: rp.city.id, addon: 'rain', price: N.price, currency: 'SAR' }, issued = rp.at(rp.n - 1).ledger.filter(function (r) { return r.type === 'policy'; })[0];
      code.textContent = 'POST /v1/policies\n' + JSON.stringify(req, null, 2) + '\n\n' + (bought
        ? '→ 201\n' + JSON.stringify({ policy_id: 'DEMO-001', active_from: W.fmtISO(d.active_from), ledger_ref: issued ? issued.hash.slice(0, 12) + '…' : null }, null, 2)
        : '→ يصدر الملحق ويعود مرجعه في السجل العلني');
    });
    return card('جرّب صفحة الدفع', 'الإضافة نفسها التي تظهر في جوال السائق', el('div.grid.g2', null, box,
      el('div', null, el('h4.sub', null, 'ما ترسله صفحة الشريك وما يعود إليها'), code,
        el('p.note', null, 'الإصدار هنا يكتب قيداً في السجل نفسه الذي تراه في العرض الحي، ويبدأ رحلة السائق.'))));
  }
  function partnerView() {
    var ends = [['POST', '/v1/quotes', 'سعر فوري من رقم اللوحة والحي'], ['POST', '/v1/policies', 'إصدار الملحق مع وثيقة ضد الغير'], ['GET', '/v1/triggers/{area}', 'قراءة المؤشر وحالة العتبة في المنطقة'],
                ['POST', '/v1/claims', 'صورتا التأكيد، ويعود القرار والمبلغ'], ['GET', '/v1/ledger/{event_id}', 'قيود السجل العلني للحدث']];
    var sample = '<script src="https://api.wadq.example/addon.js"\n        data-partner="YOUR_SANDBOX_KEY"></' + 'script>\n\n<wadq-addon plate="DEMO 001" area="Jeddah"></wadq-addon>';
    var answer = 'POST /v1/claims  →  200\n{\n  "decision": "approved",\n  "tier": 2,\n  "amount": 5000,\n  "currency": "SAR",\n  "ledger_ref": "b338c0c4991f…"\n}';
    var how = [['1', 'مفتاح تجريبي', 'يسجّل الشريك ويحصل على مفتاح للبيئة التجريبية دون اجتماع ولا عقد ربط.'], ['2', 'جرّب على سيل حقيقي', 'يعيد تشغيل أمطار 24 نوفمبر 2022 في جدة ويرى التنبيه والصرف في منصته.'], ['3', 'سطران في صفحة الدفع', 'تظهر الإضافة خانةً واحدة عند شراء وثيقة ضد الغير أو تجديدها.']];
    return el('section.view', { id: 'view-partner' },
      viewHead('الشريك', 'إضافة واحدة في صفحة الدفع، يربطها الشريك بنفسه'),
      el('div.stack', null,
        checkoutCard(),
        el('div.grid.g3', null, how.map(function (h) { return el('div.card', null, el('h3', null, el('span.chip.blue', null, h[0]), h[1]), el('p', { style: 'margin-top:6px;color:var(--ink-2)' }, h[2])); })),
        el('div.grid.g2', null,
          card('الواجهة البرمجية', 'واجهة مقترحة', el('div', null, ends.map(function (e) { return el('div.endpoint', null, el('span.verb' + (e[0] === 'POST' ? '.post' : ''), null, e[0]), el('div', null, el('code', null, e[1]), el('div.note', null, e[2]))); }))),
          el('div.stack', null, card('في صفحة الشريك', null, el('pre.code', null, sample)), card('ما يعود به طلب الصرف', null, el('pre.code', null, answer)))),
        el('p.note', null, 'العنوان api.wadq.example للتوضيح، والواجهة مقترحة لم تُنشر. ما يعمل اليوم هو المحرك نفسه الذي تستدعيه هذه الواجهة، وصفحة الدفع أعلاه تستدعيه مباشرة.')));
  }

  // ------------------------------------------------------------------ about
  function visionCard() {
    var input = el('input.key', { type: 'password', autocomplete: 'off', placeholder: 'مفتاح نموذج الرؤية', 'aria-label': 'مفتاح نموذج الرؤية' });
    var status = el('p.note'), out = el('div');
    function say() { status.textContent = P.hasKey() ? 'المفتاح محفوظ في ذاكرة هذه الصفحة فقط. يُستعمل النموذج ' + P.MODEL + ' عند فحص الصورتين.' : 'دون مفتاح: خط الماء من القراءات المعدّة لصور الاختبار، وأي صورة أخرى تُحال إلى مراجعة بشرية.'; }
    function useKey() { P.setKey(input.value); input.value = ''; say(); }
    function runAll() {
      if (!P.hasKey()) { status.textContent = 'أدخل المفتاح أولاً.'; return Promise.resolve(); }
      U.clear(out); var body = el('tbody'), sum = el('p', { style: 'font-weight:600;margin-top:8px' }, 'تجري القراءة…'), agree = 0, done = 0;
      out.appendChild(el('table.t', null, th(['الحالة', 'قراءتنا بالعين', 'قراءة النموذج', 'سبب النموذج']), body)); out.appendChild(sum);
      function name(t) { return t === undefined ? 'مراجعة بشرية' : t === null ? 'لا شريحة' : 'الشريحة ' + t; }
      return P.PHOTOS.reduce(function (chain, p) {
        return chain.then(function () { return P.readWaterLine(p.close); }).then(function (m) {
          done++; if (m.tier === p.expected_tier) agree++;
          body.appendChild(el('tr', null, el('td', null, p.ar), el('td', null, name(p.expected_tier)), el('td', null, el('span.chip.' + (m.tier === p.expected_tier ? 'green' : 'amber'), null, name(m.tier))), el('td', null, m.reason)));
        }, function (err) { done++; body.appendChild(el('tr', null, el('td', null, p.ar), el('td', null, name(p.expected_tier)), el('td', { colspan: 2, class: 'muted' }, 'تعذّرت القراءة: ' + err.message))); });
      }, Promise.resolve()).then(function () { sum.textContent = 'وافق النموذج قراءتنا في ' + agree + ' من ' + done + ' صور. هذا عدّ على صور الاختبار، لا قياس دقة.'; });
    }
    say();
    return card('قراءة خط الماء بنموذج رؤية', 'عند الاتصال بالإنترنت', el('div.stack', null,
      el('div.controls', null, input, el('button.btn.primary', { type: 'button', onclick: useKey }, 'استعمل المفتاح في هذه الجلسة'),
        el('button.btn', { type: 'button', 'data-role': 'read-all', onclick: runAll }, 'اقرأ صور الاختبار الست بالنموذج')),
      status, out,
      el('p.note', null, 'المفتاح لا يُكتب في الصفحة ولا في المستودع ولا في تخزين المتصفح. عند القراءة تُرسل الصورة المقرّبة إلى خدمة النموذج. الخطوة لا تعمل دون اتصال، ولذلك يعتمد العرض على القراءات المعدّة.')));
  }
  function hostedVisionNote() {
    return card('قراءة خط الماء بنموذج رؤية', 'غير متاحة في هذه النسخة المستضافة', el('p', { style: 'color:var(--ink-2)' },
      'هذه الصفحة المستضافة لا تتصل بخدمات خارجية، فخط الماء فيها من القراءات المعدّة لصور الاختبار، وأي صورة أخرى تُحال إلى مراجعة بشرية. قراءة نموذج الرؤية تعمل في النسخة التي تُفتح من الملف، بمفتاح يُكتب عند التشغيل.'));
  }
  function creditsCard() {
    var CHANGE = { roof: 'قُص أعلى الصورة', below_sill: 'طُمست اللوحات ومن خلف الزجاج' };
    return card('صور الاختبار', 'من ويكيميديا كومنز، بتراخيص مفتوحة', el('div', null, el('div.scroll', null, el('table.t', null, th(['', 'ما تُظهره', 'المصوّر والمكان', 'الترخيص', 'التعديل']),
      el('tbody', null, P.PHOTOS.map(function (p) {
        return el('tr', null, el('td', null, el('img.mini', { src: p.close, alt: '' })), el('td', null, p.ar),
          el('td', null, el('a', { href: p.source, target: '_blank', rel: 'noopener' }, p.author), el('div.note', null, p.place)),
          el('td', null, el('a', { href: p.licence_url, target: '_blank', rel: 'noopener' }, p.licence)),
          el('td', null, 'صُغّرت وقُص منها مقطع مقرّب' + (CHANGE[p.id] ? '؛ ' + CHANGE[p.id] : '')));
      })))),
      el('p.note', { style: 'margin-top:8px' }, 'النسخ المعدّلة منشورة بترخيص كل صورة نفسه. قراءتنا لشريحة كل صورة تقدير بالعين لأغراض الاختبار، لا تقييم معاين.')));
  }
  function aboutView() {
    var scope = [['محرك المحفّز والسجل', 'يعمل على أمطار حقيقية', 'الربط المباشر بمحطات المركز الوطني للأرصاد ورادار الطقس'], ['التسعير والعتبات', 'منجز لست مدن من بيانات حقيقية', 'مطالبات فعلية تحل محلها افتراضات معلنة'],
                 ['الشراء والإصدار', 'جوال السائق وصفحة الشريك يصدران الملحق ويكتبانه في السجل', 'النفاذ الوطني ونجم والدفع'],
                 ['تأكيد التعرّض بالصور', 'بوابة الوضوح وبصمة الصورة تعملان في المتصفح؛ خط الماء يقرؤه نموذج رؤية عند الاتصال', 'مطابقة اللوحة والموقع، وكشف الصور المزوّرة؛ ودون اتصال قراءات معدّة لصور الاختبار'],
                 ['الصرف', 'قرار الصرف وسببه وقيد السجل', 'التحويل البنكي'], ['مكتب الحدث', 'قرارات المحرك على وثائق الاختبار', 'أعداد المحفظة تقدير من افتراضات التسعير'],
                 ['أحياء جدة', 'العتبات وفئات السعر المقترحة', 'قراءة مطر لكل حي: تحتاج رادار المركز']];
    var sources = [['المطر بالساعة', 'NASA Langley Research Center، مشروع POWER (MERRA-2)، 2001–2025، بيانات نموذجية'], ['العتبات', 'تحليل القيم المتطرفة على أعلى مجموع 24 ساعة في كل سنة'],
                   ['السكان', 'تعداد السعودية 2022 بحسب المدن'], ['الخط', 'IBM Plex Sans Arabic، بترخيص SIL Open Font License 1.1']];
    var selfBox = el('div');
    var ok = 0, bad = 0;                                             // the same comparison the test suite runs, repeated here in this browser
    D.events.forEach(function (e) {
      var r = RP.create(e.id), got = r.trigger ? W.fmtMinute(r.trigger.trigger_time) : null;
      if (got === e.r_trigger_time && (!r.trigger || Math.abs(r.trigger.index_mm - e.r_index_mm) < 0.006)) ok++; else bad++;
    });
    selfBox.appendChild(el('p', { style: 'font-weight:600;color:' + (bad ? 'var(--pink-700)' : 'var(--green-700)') },
      'في هذا المتصفح الآن: ' + ok + ' من ' + (ok + bad) + ' حدثاً مطابقاً لمحرك R في وقت التحقق وقراءة المؤشر.'));
    if (D.parity) selfBox.appendChild(el('p.note', { style: 'margin-top:6px' }, 'في الاختبار الكامل: ' + (D.parity.checks - D.parity.failed) + ' من ' + D.parity.checks + ' فحصاً، على ' + U.num(D.parity.hours) + ' ساعة و' + D.parity.events + ' حدثاً، و' + D.parity.ledger_records + ' قيداً في السجل بصمةً بصمة.'));
    return el('section.view', { id: 'view-about' },
      viewHead('عن النموذج الأولي', 'ما يعمل فعلاً، وما يُحاكى، ومن أين جاءت الأرقام'),
      el('div.stack', null,
        el('div.grid.g2', null,
          card('فحص المحرك', 'المتصفح مقابل محرك R', selfBox),
          card('مصادر البيانات', null, el('table.t', null, el('tbody', null, sources.map(function (s) { return el('tr', null, el('td', { style: 'font-weight:600;white-space:nowrap' }, s[0]), el('td', null, s[1])); }))))),
        card('ما الحقيقي وما المحاكى', null, el('table.t', null, th(['المكوّن', 'يعمل في النموذج الأولي', 'يُحاكى أو لم يُبنَ']),
          el('tbody', null, scope.map(function (s) { return el('tr', null, el('td', { style: 'font-weight:600' }, s[0]), el('td', null, s[1]), el('td', { class: 'muted' }, s[2])); })))),
        window.WADQ_HOSTED ? hostedVisionNote() : visionCard(), creditsCard(),
        el('p.note', null, 'الوثائق والمطالبات المعروضة مُعدّة للاختبار، دون بيانات شخصية. الأسعار والمبالغ تقديرات بافتراضات معلنة في ملف المشروع.')));
  }

  // ------------------------------------------------------------------ state
  function refresh() { var st = current(); refreshers.forEach(function (f) { f(st); }); }
  function load(eventId) {
    play(false);
    S.eventId = eventId; S.flow = newFlow(); S.tampered = null; S.verdict = null; rebuild(); S.i = rp.startIndex;
    chart = window.WadqChart.rain(document.getElementById('view-stage')._chartBox, rp, { from: rp.startIndex });
    refresh();
  }
  function play(on) {
    S.playing = on; clearInterval(timer);
    if (on) {
      if (S.i >= rp.n - 1) S.i = rp.startIndex;
      timer = setInterval(function () {
        var before = S.i; S.i = Math.min(rp.n - 1, S.i + S.speed); S.tampered = null; S.verdict = null;
        if (rp.driverAlerted && before < rp.trigIndex && S.i >= rp.trigIndex) { S.i = rp.trigIndex; play(false); }      // stop on the driver's alert: the next step is theirs
        else if (S.i >= rp.n - 1) play(false); else refresh();
      }, 250);
    }
    if (rp && chart) refresh();
  }
  function show(view) {
    S.view = view;
    VIEWS.forEach(function (v) {
      document.getElementById('view-' + v[0]).classList.toggle('on', v[0] === view);
      document.getElementById('tab-' + v[0]).setAttribute('aria-selected', v[0] === view ? 'true' : 'false');
    });
    if (view === 'about' || view === 'partner') play(false);
    window.scrollTo(0, 0);
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* file pages may refuse; the view still changes */ }
  }

  // ------------------------------------------------------------------ start
  function start() {
    rebuild();
    var tabs = el('nav.tabs', { role: 'tablist', 'aria-label': 'الأقسام' }, VIEWS.map(function (v) {
      return el('button.tab', { type: 'button', role: 'tab', id: 'tab-' + v[0], onclick: function () { show(v[0]); } }, v[1]);
    }));
    document.body.appendChild(el('header.top', null, el('div.brand', null, U.logo(), el('div', null, el('b', null, 'ودق'), el('span', null, 'يهطل المطر… فيصلك التعويض'))), tabs, el('div.proto-tag', null, 'نموذج أولي · أمطار حقيقية')));
    document.body.appendChild(el('main', null, stageView(), driverView(), insurerView(), regulatorView(), partnerView(), aboutView(),
      el('footer.src', null, 'النموذج الأولي لمشروع «ودق» · برمجان التأمين 2026 · ' + D.source_ar)));
    load(S.eventId);
    var want = (location.hash || '').slice(1);
    show(VIEWS.some(function (v) { return v[0] === want; }) ? want : 'stage');
    window.WadqApp = { state: S, load: load, show: show, play: play, act: act, current: current, seek: function (i) { play(false); S.i = i; S.tampered = null; S.verdict = null; refresh(); }, replay: function () { return rp; } };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
