/* main.js — builds the page: the live view (phone beside the event desk) and the views for the
 * driver, the insurer, the regulator, the partner and the notes about the prototype. */
(function () {
  'use strict';
  var U = window.WadqUI, el = U.el, W = window.Wadq, D = window.WADQ_DATA, N = D.numbers, RP = window.WadqReplay, SC = window.WadqScreens;
  var VIEWS = [['stage', 'العرض الحي'], ['driver', 'السائق'], ['insurer', 'شركة التأمين'], ['regulator', 'الهيئة'], ['partner', 'الشريك'], ['about', 'عن النموذج']];
  var TYPE_AR = { trigger: 'تحقق المحفّز', alert: 'تنبيه', payout: 'صرف', rejection: 'رفض' };
  var S = { view: 'stage', eventId: 'JED-2022', i: 0, playing: false, speed: 1, screen: 'add', tampered: null, verdict: null };
  var rp = null, chart = null, timer = null, refreshers = [];

  function million(x, d) { return U.num(x, d === undefined ? 1 : d) + ' مليون ريال'; }
  function tile(k, v, s, cls) { return el('div.tile' + (cls ? '.' + cls : ''), null, el('div.k', null, k), el('div.v', null, v), s ? el('div.s', null, s) : null); }
  function card(title, small, body, tools) {
    return el('div.card', null, el('div.card-head', null, el('h3', null, title, small ? el('small', null, small) : null), tools || null), body);
  }
  function viewHead(title, sub) { return el('div.view-head', null, el('h1', null, title), el('p', null, sub)); }
  function current() { var s = rp.at(S.i); s.cityAr = rp.city.ar; s.threshold = rp.threshold; s.trigger = rp.trigger; return s; }

  // ------------------------------------------------------------------ shared pieces
  function phone() {
    var screen = el('div.screen'), steps = el('div.stepper', { role: 'tablist', 'aria-label': 'شاشات السائق' });
    SC.LIST.forEach(function (x) {
      steps.appendChild(el('button.step', { type: 'button', 'data-screen': x[0], role: 'tab', onclick: function () { S.screen = x[0]; refresh(); } }, x[1]));
    });
    refreshers.push(function (st) {
      SC.render(screen, S.screen, st);
      Array.prototype.forEach.call(steps.children, function (b) { b.setAttribute('aria-selected', b.getAttribute('data-screen') === S.screen ? 'true' : 'false'); });
    });
    return el('div.phone-col', null, el('div.phone', null, screen), steps);
  }

  /** The public ledger. In the live view it follows the playhead; with full = true it shows the whole event. */
  function ledgerCard(full) {
    var body = el('div.ledger'), verdict = el('div.verdict');
    function get() { return S.tampered || (full ? rp.at(rp.n - 1).ledger : current().ledger); }
    var tools = el('div.controls', { style: 'margin-bottom:10px' },
      el('button.btn', { type: 'button', onclick: function () { var L = get(); S.verdict = L.length ? { ok: W.ledgerVerify(L), at: W.ledgerFirstBreak(L) } : null; refresh(); } }, U.icon('chain'), 'تحقق من السجل'),
      el('button.btn.danger', { type: 'button', onclick: function () { tamper(get()); } }, 'عدّل قيداً'),
      el('button.btn', { type: 'button', onclick: function () { S.tampered = null; S.verdict = null; refresh(); } }, U.icon('back'), 'أعد السجل'));
    refreshers.push(function () {
      var L = get(), broken = null;
      U.clear(body);
      if (!L.length) body.appendChild(el('div.empty', null, rp.trigger ? 'لا قيود بعد: السجل يبدأ عند تحقق المحفّز.' : 'لا قيود: لم يتحقق المحفّز في هذا الحدث.'));
      else body.appendChild(el('table.t', null,
        el('thead', null, el('tr', null, ['#', 'الوقت', 'النوع', 'المحتوى', 'البصمة'].map(function (h) { return el('th', null, h); }))),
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

  // ------------------------------------------------------------------ the live view
  function stageView() {
    var select = el('select', { 'aria-label': 'الحدث', onchange: function () { load(select.value); } });
    var doc = el('optgroup', { label: 'سيول جدة الموثقة' }), others = {};
    D.events.forEach(function (e) {
      var o = el('option', { value: e.id }, RP.cityOf(e.city).ar + ' · ' + e.label_ar + (e.documented && !e.triggered ? ' (لم يلتقطه المؤشر)' : ''));
      if (e.documented) doc.appendChild(o);
      else { (others[e.city] = others[e.city] || el('optgroup', { label: 'أحداث أخرى في السجل · ' + RP.cityOf(e.city).ar })).appendChild(o); }
    });
    select.appendChild(doc); Object.keys(others).forEach(function (c) { select.appendChild(others[c]); });
    select.value = S.eventId;

    var playBtn = el('button.btn.primary', { type: 'button', onclick: function () { play(!S.playing); } });
    var speedBtn = el('button.btn', { type: 'button', onclick: function () { S.speed = S.speed === 1 ? 3 : 1; refresh(); } });
    var range = el('input', { type: 'range', step: 1, 'aria-label': 'الساعة', oninput: function () { play(false); S.i = +range.value; S.tampered = null; S.verdict = null; refresh(); } });
    var clock = el('div.clock');
    var kRoll = el('div.v'), kRatio = el('div.v'), gauge = el('div.gauge', null, el('i')), kState = el('div.v'), kStateSub = el('div.s'), kPaid = el('div.v'), stateTile;
    var chartBox = el('div.chart-wrap'), feed = el('div.feed'), published = el('small');

    refreshers.push(function (st) {
      select.value = S.eventId; range.min = rp.startIndex; range.max = rp.n - 1; range.value = S.i;
      U.clear(playBtn); playBtn.appendChild(U.icon(S.playing ? 'pause' : 'play')); playBtn.appendChild(document.createTextNode(S.playing ? 'إيقاف' : 'تشغيل'));
      speedBtn.textContent = S.speed === 1 ? 'السرعة ×1' : 'السرعة ×3';
      clock.textContent = U.stampAr(st.time);
      kRoll.innerHTML = ''; kRoll.appendChild(U.n(st.roll, 1)); kRoll.appendChild(el('small', null, 'ملم'));
      kRatio.innerHTML = ''; kRatio.appendChild(U.n(100 * st.ratio, 0)); kRatio.appendChild(el('small', null, '%'));
      gauge.className = 'gauge' + (st.triggered ? ' hit' : ''); gauge.firstChild.style.width = Math.min(100, 100 * st.ratio) + '%';
      stateTile.className = 'tile' + (st.triggered ? ' alert' : '');
      kState.textContent = st.triggered ? 'تحقق' : 'لم يتحقق';
      kStateSub.textContent = st.triggered ? U.shortStamp(rp.trigger.trigger_time) + ' · قراءة ' + U.mm(rp.trigger.index_mm) + ' ملم' : 'يتحقق عند ' + U.mm(rp.threshold) + ' ملم';
      kPaid.innerHTML = ''; kPaid.appendChild(U.n(st.paid, 0)); kPaid.appendChild(el('small', null, 'ريال'));
      published.textContent = rp.event.published_ar ? 'المعلن: ' + rp.event.published_ar : rp.city.ar + ' · ' + rp.event.label_ar;
      chart.update(S.i);
      U.clear(feed);
      if (!st.steps.length) feed.appendChild(el('div.empty', null, rp.trigger ? 'لا قرارات بعد.' : 'لم يتحقق المحفّز في هذا الحدث، فلا تنبيه ولا صرف.'));
      var alerts = st.steps.filter(function (x) { return x.kind === 'alert'; });
      st.steps.slice().reverse().forEach(function (x) {
        if (x.kind === 'alert') { if (x !== alerts[0]) return; feed.appendChild(item(x, 'أُرسل التنبيه إلى ' + alerts.length + ' وثائق سارية في المنطقة.')); return; }
        if (x.kind === 'trigger') { feed.appendChild(item(x, 'تحقق المحفّز: مجموع 24 ساعة = ' + U.mm(x.event.index_mm) + ' ملم، أي ' + Math.round(100 * x.event.index_mm / x.event.threshold_mm) + '% من العتبة.')); return; }
        feed.appendChild(item(x, x.result.policy_id + ' · ' + (x.kind === 'payout' ? 'مقبول' : 'مرفوض') + ' · ' + x.result.message));
      });
    });
    function item(x, text) { return el('div.item.' + x.kind, null, el('time', null, U.shortStamp(x.at)), el('div', null, text)); }

    stateTile = el('div.tile', null, el('div.k', null, 'المحفّز'), kState, kStateSub);
    var view = el('section.view', { id: 'view-stage' },
      el('div.stage', null,
        phone(),
        el('div.desk', null,
          el('div.card', null, el('div.controls', null, select, playBtn, speedBtn, range, clock)),
          el('div.grid.g4', null,
            el('div.tile', null, el('div.k', null, 'مجموع المطر في 24 ساعة'), kRoll, el('div.s', null, 'مؤشر التسوية · ' + rp.city.ar)),
            el('div.tile', null, el('div.k', null, 'نسبة القراءة من العتبة'), kRatio, gauge),
            stateTile,
            el('div.tile.ok', null, el('div.k', null, 'صُرف لوثائق الاختبار'), kPaid, el('div.s', null, 'ثلاث وثائق اختبار دون بيانات شخصية'))),
          card('المطر ساعة بساعة', null, el('div', null, chartBox,
            el('div.legend', null, el('span.bar', null, el('i'), 'المطر في الساعة'), el('span', null, el('i', { style: 'border-color:#2a78d6' }), 'مجموع 24 ساعة متحرك'),
              el('span', null, el('i', { style: 'border-color:#d6336c;border-top-style:dashed' }), 'عتبة السنوات الخمس'), el('span.muted', null, D.source_ar))), published),
          el('div.grid.g2', null, card('القرارات', 'تنبيهات وصرف ورفض', feed), ledgerCard()))));
    view._chartBox = chartBox;
    return view;
  }

  // ------------------------------------------------------------------ the driver
  function driverView() {
    var steps = [['الإضافة', 'عند شراء وثيقة ضد الغير أو تجديدها في منصة شريكة: خانة واحدة تضيف حماية المطر.'],
                 ['الحماية', 'يرى السائق مؤشر المطر في مدينته مقابل العتبة، وما يُصرف في كل شريحة.'],
                 ['التنبيه', 'عند تحقق المحفّز يصله تنبيه، وأمامه ' + N.confirm_hours + ' ساعة ليصوّر مركبته صورتين.'],
                 ['الفحص', 'يتحقق النظام من وضوح الصورة واللوحة والوقت والموقع، ويقرأ خط الماء.'],
                 ['الصرف', 'يصل المبلغ الثابت خلال دقائق، وبحد أقصى ساعة من تأكيد الضرر، ومعه مرجع في السجل العلني.']];
    return el('section.view', { id: 'view-driver' },
      viewHead('رحلة السائق', 'خمس شاشات من الإضافة إلى الصرف'),
      el('div.stage', null, phone(),
        el('div.stack', null, steps.map(function (s, k) {
          return el('div.card', null, el('h3', null, el('span.chip.blue', null, k + 1), s[0]), el('p', { style: 'margin-top:6px;color:var(--ink-2)' }, s[1]));
        }))));
  }

  // ------------------------------------------------------------------ the insurer
  function insurerView() {
    var P = N.portfolio, ue = N.unit_economics, premium = P.premium_m * 1e6, top = Math.max.apply(null, D.burn.map(function (b) { return b.payout; }).concat([premium]));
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
      viewHead('شركة التأمين', 'ما تحمله محفظة من ' + U.num(P.policies) + ' وثيقة في السنة'),
      el('div.stack', null,
        el('div.grid.g4', null,
          tile('الأقساط', million(P.premium_m, 2), U.num(P.policies) + ' وثيقة × ' + N.price + ' ريالاً'),
          tile('التعويضات المتوقعة', million(P.expected_claims_m, 2), 'محاكاة 100,000 سنة'),
          tile('معدل الخسارة المتوقع', N.loss_ratio + '%', 'تقدير؛ تضرر ' + N.damage_share + '% من المركبات عند تحقق المحفّز'),
          tile('أسوأ سنة في 200', U.num(P.var200_m, 1) + ' ← ' + U.num(P.var200_net_m, 1), 'مليون ريال، قبل إعادة تأمين وقف الخسارة وبعدها')),
        el('div.grid.g2', null,
          card('التعويضات سنة بسنة لو كان المنتج قائماً منذ 2001', 'تقدير', el('div', null, bars, el('div.bars-x', null, el('span', null, '2001'), el('span', null, '2013'), el('span', null, '2025')),
            el('p.note', { style: 'margin-top:8px' }, 'الخط المتقطع: أقساط السنة. أسوأ سنة ' + N.worst_year.year + ': ' + million(N.worst_year.payout_m) + '، أي ' + N.worst_year.share_of_premium + '% من الأقساط. زادت التعويضات على الأقساط في ' + N.worst_year.years_above_100 + ' سنوات من ' + N.years + '.'))),
          card('أين يذهب كل ' + N.price + ' ريالاً؟', 'تقدير', el('div', null, split, el('table.t', { style: 'margin-top:10px' }, el('tbody', null, parts.map(function (p) {
            return el('tr', null, el('td', null, el('span', { style: 'display:inline-block;width:10px;height:10px;border-radius:2px;margin-inline-end:8px;background:' + p[2] }), p[0]), el('td', { style: 'text-align:end;font-weight:600' }, U.n(p[1], p[0].indexOf('ودق') > -1 ? 2 : 1)));
          })))))),
        card('ما يقدّمه المحرك لشركة التأمين', 'خلف علامة الشركة', el('table.t', null, el('tbody', null, services.map(function (s) { return el('tr', null, el('td', { style: 'font-weight:600;white-space:nowrap' }, s[0]), el('td', null, s[1])); }))))));
  }

  // ------------------------------------------------------------------ the regulator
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
            el('thead', null, el('tr', null, ['المدينة', 'العتبة (ملم في 24 ساعة)', 'أحداث المحفّز 2001–2025'].map(function (h) { return el('th', null, h); }))),
            el('tbody', null, D.cities.map(function (c) { return el('tr', null, el('td', null, c.ar), el('td', null, U.n(c.threshold, 1)), el('td', null, counts[c.id] || 0)); }))))),
        card('ما لا يلتقطه المؤشر المجاني', 'يُعلن كما هو', el('p', { style: 'color:var(--ink-2)' },
          'التقط المؤشر ثلاثة من سيول جدة الأربعة الموثقة، و' + I.doc_hits + ' من ' + I.doc_events + ' سيلاً موثقاً في المدن الست. هو أفضل مؤشر مجاني من ستة اختبرناها، ولا يكفي للتشغيل الفعلي، ولذلك نطلب رادار المركز الوطني للأرصاد ومحطاته.'))));
  }

  // ------------------------------------------------------------------ the partner
  function partnerView() {
    var ends = [['POST', '/v1/quotes', 'سعر فوري من رقم اللوحة والحي'], ['POST', '/v1/policies', 'إصدار الملحق مع وثيقة ضد الغير'], ['GET', '/v1/triggers/{area}', 'قراءة المؤشر وحالة العتبة في المنطقة'],
                ['POST', '/v1/claims', 'صورتا التأكيد، ويعود القرار والمبلغ'], ['GET', '/v1/ledger/{event_id}', 'قيود السجل العلني للحدث']];
    var sample = '<script src="https://api.wadq.example/addon.js"\n        data-partner="YOUR_SANDBOX_KEY"></' + 'script>\n\n<wadq-addon plate="DEMO 001" area="Jeddah"></wadq-addon>';
    var answer = 'POST /v1/claims  →  200\n{\n  "decision": "approved",\n  "tier": 2,\n  "amount": 5000,\n  "currency": "SAR",\n  "ledger_ref": "b338c0c4991f…"\n}';
    var how = [['1', 'مفتاح تجريبي', 'يسجّل الشريك ويحصل على مفتاح للبيئة التجريبية دون اجتماع ولا عقد ربط.'], ['2', 'جرّب على سيل حقيقي', 'يعيد تشغيل أمطار 24 نوفمبر 2022 في جدة ويرى التنبيه والصرف في منصته.'], ['3', 'سطران في صفحة الدفع', 'تظهر الإضافة خانةً واحدة عند شراء وثيقة ضد الغير أو تجديدها.']];
    return el('section.view', { id: 'view-partner' },
      viewHead('الشريك', 'إضافة واحدة في صفحة الدفع، يربطها الشريك بنفسه'),
      el('div.stack', null,
        el('div.grid.g3', null, how.map(function (h) { return el('div.card', null, el('h3', null, el('span.chip.blue', null, h[0]), h[1]), el('p', { style: 'margin-top:6px;color:var(--ink-2)' }, h[2])); })),
        el('div.grid.g2', null,
          card('الواجهة البرمجية', 'واجهة مقترحة', el('div', null, ends.map(function (e) { return el('div.endpoint', null, el('span.verb' + (e[0] === 'POST' ? '.post' : ''), null, e[0]), el('div', null, el('code', null, e[1]), el('div.note', null, e[2]))); }))),
          el('div.stack', null, card('في صفحة الشريك', null, el('pre.code', null, sample)), card('ما يعود به طلب الصرف', null, el('pre.code', null, answer)))),
        el('p.note', null, 'العنوان api.wadq.example للتوضيح. ما يعمل اليوم هو المحرك نفسه الذي تستدعيه هذه الواجهة.')));
  }

  // ------------------------------------------------------------------ about
  function aboutView() {
    var scope = [['محرك المحفّز والسجل', 'يعمل على أمطار حقيقية', 'الربط المباشر بمحطات المركز الوطني للأرصاد ورادار الطقس'], ['التسعير والعتبات', 'منجز لست مدن من بيانات حقيقية', 'مطالبات فعلية تحل محلها افتراضات معلنة'],
                 ['الشراء والإصدار', 'شاشات السائق', 'النفاذ الوطني ونجم'], ['تأكيد التعرّض بالصور', 'شاشتا التنبيه والفحص', 'كشف الصور المزوّرة'], ['الصرف', 'قرار الصرف وقيد السجل', 'التحويل البنكي']];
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
        card('ما الحقيقي وما المحاكى', null, el('table.t', null,
          el('thead', null, el('tr', null, ['المكوّن', 'في النموذج الأولي', 'يُحاكى'].map(function (h) { return el('th', null, h); }))),
          el('tbody', null, scope.map(function (s) { return el('tr', null, el('td', { style: 'font-weight:600' }, s[0]), el('td', null, s[1]), el('td', { class: 'muted' }, s[2])); })))),
        el('p.note', null, 'الوثائق والمطالبات المعروضة مُعدّة للاختبار، دون بيانات شخصية. الأسعار والمبالغ تقديرات بافتراضات معلنة في ملف المشروع.')));
  }

  // ------------------------------------------------------------------ state
  function refresh() { var st = current(); refreshers.forEach(function (f) { f(st); }); }
  function load(eventId) {
    play(false);
    S.eventId = eventId; rp = RP.create(eventId); S.i = rp.startIndex; S.tampered = null; S.verdict = null; S.screen = 'add';
    chart = window.WadqChart.rain(document.getElementById('view-stage')._chartBox, rp, { from: rp.startIndex });
    refresh();
  }
  function play(on) {
    S.playing = on; clearInterval(timer);
    if (on) {
      if (S.i >= rp.n - 1) S.i = rp.startIndex;
      timer = setInterval(function () { S.i = Math.min(rp.n - 1, S.i + S.speed); S.tampered = null; S.verdict = null; if (S.i >= rp.n - 1) play(false); else refresh(); }, 250);
    }
    if (rp && chart) refresh();
  }
  function show(view) {
    S.view = view;
    VIEWS.forEach(function (v) {
      document.getElementById('view-' + v[0]).classList.toggle('on', v[0] === view);
      document.getElementById('tab-' + v[0]).setAttribute('aria-selected', v[0] === view ? 'true' : 'false');
    });
    if (view !== 'stage') play(false);
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* file pages may refuse; the view still changes */ }
  }

  // ------------------------------------------------------------------ start
  function start() {
    rp = RP.create(S.eventId);
    var tabs = el('nav.tabs', { role: 'tablist', 'aria-label': 'الأقسام' }, VIEWS.map(function (v) {
      return el('button.tab', { type: 'button', role: 'tab', id: 'tab-' + v[0], onclick: function () { show(v[0]); } }, v[1]);
    }));
    document.body.appendChild(el('header.top', null, el('div.brand', null, U.logo(), el('div', null, el('b', null, 'ودق'), el('span', null, 'يهطل المطر… فيصلك التعويض'))), tabs, el('div.proto-tag', null, 'نموذج أولي · أمطار حقيقية')));
    document.body.appendChild(el('main', null, stageView(), driverView(), insurerView(), regulatorView(), partnerView(), aboutView(),
      el('footer.src', null, 'النموذج الأولي لمشروع «ودق» · برمجان التأمين 2026 · ' + D.source_ar)));
    load(S.eventId);
    var want = (location.hash || '').slice(1);
    show(VIEWS.some(function (v) { return v[0] === want; }) ? want : 'stage');
    window.WadqApp = { state: S, load: load, show: show, play: play, seek: function (i) { play(false); S.i = i; refresh(); }, replay: function () { return rp; } };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
