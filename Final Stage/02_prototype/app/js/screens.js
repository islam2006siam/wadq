/* screens.js — the driver's phone screens.
 * Template stage: each screen is laid out with the real product numbers; the steps are not yet
 * joined into one flow. Numbers come from the fact sheet (WADQ_DATA.numbers) and the running replay. */
window.WadqScreens = (function () {
  'use strict';
  var U = window.WadqUI, el = U.el, W = window.Wadq, D = window.WADQ_DATA, N = D.numbers;
  var LIST = [['add', 'الإضافة'], ['home', 'الحماية'], ['alert', 'التنبيه'], ['check', 'الفحص'], ['paid', 'الصرف']];
  var TIER_SHORT = ['فوق عتبة الباب', 'فوق مدخل الهواء', 'غمر كامل أو انجراف'];

  function tiers(on) {
    return el('div.tiers', null, W.TIERS.map(function (t, i) {
      return el('div.tier' + (on === t.tier ? '.on' : ''), null, el('span.n', null, t.tier), el('span', null, 'خط الماء ' + TIER_SHORT[i]), el('b', null, U.num(t.payout) + ' ريال'));
    }));
  }
  function row(k, v) { return el('div.p-row', null, el('span', null, k), el('span', null, v)); }
  function bar(title, who) { return el('div.app-bar', null, el('b', null, title), el('span.who', null, who)); }
  function check(label, detail) { return el('div.check', null, el('span.dot', null, U.icon('check')), el('span', null, label), el('small', null, detail || '')); }

  var SCREENS = {
    // 1. the add-on at a partner's checkout
    add: function (s) {
      return [bar('الإضافات', 'منصة تأمين شريكة · الخطوة 3 من 4'),
        el('div.app-body', null,
          el('div.p-card', null, el('h4', null, 'وثيقة التأمين ضد الغير'),
            row('المركبة', el('span.plate', null, 'DEMO 001')), row('المدينة', s.cityAr), row('الحالة', el('span.chip.green', null, 'جاهزة للإصدار'))),
          el('div.addon', null,
            el('div.addon-head', null, el('span.ic', null, U.icon('rain')), el('div', null, el('h4', null, 'حماية المطر'), el('div.note', null, 'مبلغ ثابت إذا أغرق المطر سيارتك، دون زيارة معاين ولا معاملات ورقية'))),
            tiers(0),
            el('div.price', null, el('b.num', null, N.price), el('span', null, 'ريالاً في السنة'), el('span.note', null, '· نحو ' + N.per_month + ' ريالات في الشهر')),
            el('div.toggle', null, el('span', null, 'أضف إلى وثيقتي'), el('span.switch'))),
          el('div.note', null, 'تكتتب الخطر شركة تأمين مرخّصة. السعر تقديري.')),
        el('div.app-foot', null, el('button.cta', { type: 'button' }, 'متابعة الدفع'))];
    },
    // 2. cover active
    home: function (s) {
      var pct = Math.min(100, Math.round(100 * s.ratio));
      return [bar('ودق', 'حماية المطر'),
        el('div.app-body', null,
          el('div.hero', null, el('div.sub', null, 'حمايتك سارية'), el('div.big', null, 'حماية المطر · ' + s.cityAr),
            el('div.sub', null, 'مؤشر المطر الآن: ' + U.mm(s.roll) + ' من ' + U.mm(s.threshold) + ' ملم في 24 ساعة'),
            el('div.meter', null, el('i', { style: 'width:' + pct + '%' }))),
          el('div.p-card', null, el('h4', null, 'متى يُصرف التعويض؟'),
            el('div.checks', { style: 'margin-top:8px' },
              check('مطر شديد في حيّك', 'يقيسه طرف محايد'), check('صورتان لمركبتك', 'خلال ' + N.confirm_hours + ' ساعة'))),
          el('div.p-card', null, el('h4', { style: 'margin-bottom:8px' }, 'كم يُصرف؟'), tiers(0))),
        el('div.app-foot', null, el('button.cta.ghost', { type: 'button' }, 'السجل العلني لقراءات المطر'))];
    },
    // 3. the trigger alert
    alert: function (s) {
      var reading = s.trigger ? U.mm(s.trigger.index_mm) + ' ملم، أي ' + Math.round(100 * s.trigger.index_mm / s.threshold) + '% من العتبة' : '—';
      return [bar('تنبيه', U.shortStamp(s.trigger ? s.trigger.trigger_time : s.time)),
        el('div.app-body', null,
          el('div.hero.alert', null, el('div.big', null, 'تحقق المحفّز في حيّك'), el('div', null, 'هل تضررت مركبتك؟')),
          el('div.p-card', null, row('قراءة المؤشر', reading), row('العتبة', U.mm(s.threshold) + ' ملم في 24 ساعة'),
            row('المهلة', s.deadline ? N.confirm_hours + ' ساعة · حتى ' + U.shortStamp(s.deadline) : N.confirm_hours + ' ساعة')),
          el('div.shots', null,
            el('div.shot', null, el('div', null, U.icon('camera'), 'الصورة 1', el('br'), 'المركبة واللوحة')),
            el('div.shot', null, el('div', null, U.icon('camera'), 'الصورة 2', el('br'), 'خط الماء'))),
          el('div.note', null, 'التقاط من داخل التطبيق فقط. يُسجَّل وقت الصورة وموقعها.')),
        el('div.app-foot', null, el('button.cta', { type: 'button' }, 'صوّر مركبتك'))];
    },
    // 4. the photo check
    check: function () {
      return [bar('فحص الصورتين', 'آلي'),
        el('div.app-body', null,
          el('div.p-card', null, el('div.checks', null,
            check('الصورة واضحة', 'الحدّة والإضاءة'), check('اللوحة مطابقة للوثيقة', 'DEMO 001'),
            check('الوقت والموقع ضمن الحدث', 'داخل المهلة'), check('خط الماء مقروء', 'فوق مدخل الهواء'))),
          el('div.p-card', null, el('h4', { style: 'margin-bottom:8px' }, 'الشريحة من الصورة'), tiers(2)),
          el('div.note', null, 'الشريحة يحددها خط الماء الظاهر على المركبة، لا وصف العميل.')),
        el('div.app-foot', null, el('button.cta', { type: 'button' }, 'تأكيد وإرسال'))];
    },
    // 5. paid
    paid: function (s) {
      var pay = s.steps.filter(function (x) { return x.kind === 'payout'; })[0];
      var ref = pay ? s.ledger.filter(function (r) { return r.type === 'payout'; })[0] : null;
      var t = W.TIERS[1];
      return [bar('تم الصرف', 'حماية المطر'),
        el('div.app-body', null,
          el('div.hero.paid', null, el('div', null, 'تم تحويل'), el('div.amount', null, U.num(t.payout) + ' ريال'), el('div.sub', null, 'إلى حسابك المسجّل')),
          el('div.p-card', null, row('الشريحة', t.tier + ' · ' + t.label_ar), row('قرار الصرف', 'آلي، في أقل من ثانية'),
            row('المرجع في السجل العلني', el('span.ltr', null, ref ? ref.hash.slice(0, 12) + '…' : '—'))),
          el('div.note', null, 'التحويل البنكي محاكاة في النموذج الأولي.')),
        el('div.app-foot', null, el('button.cta.green', { type: 'button' }, 'تم'), el('button.cta.ghost', { type: 'button' }, 'هل تود الترقية إلى التأمين الشامل؟'))];
    }
  };

  /** Draws one screen inside a phone frame. state comes from WadqReplay.at(i), with the replay's city and threshold added. */
  function render(screenNode, name, state) {
    U.clear(screenNode);
    screenNode.appendChild(el('div.status', null, el('span', null, U.clockAr(state.time)), el('span.island'), el('span', null, '5G')));
    (SCREENS[name] || SCREENS.add)(state).forEach(function (n) { screenNode.appendChild(n); });
  }
  return { render: render, LIST: LIST };
})();
