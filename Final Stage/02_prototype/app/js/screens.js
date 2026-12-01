/* screens.js — the driver's phone, as one flow tied to the storm being replayed:
 * add the cover → cover active → alert when the trigger fires → two photos → check → paid (or refused).
 * The screen shown follows the state of the replay (st, from main.js); the buttons call st.act.
 * Numbers come from the fact sheet (WADQ_DATA.numbers) and from the engine's own decisions. */
window.WadqScreens = (function () {
  'use strict';
  var U = window.WadqUI, el = U.el, W = window.Wadq, D = window.WADQ_DATA, N = D.numbers, P = window.WadqPhoto;
  var LIST = [['add', 'الإضافة'], ['home', 'الحماية'], ['alert', 'التنبيه'], ['check', 'الفحص'], ['paid', 'الصرف']];
  var STEP_OF = { add: 0, home: 1, alert: 2, photo: 3, check: 3, paid: 4, rejected: 4 };
  var TIER_SHORT = ['فوق عتبة الباب', 'فوق مدخل الهواء', 'غمر كامل أو انجراف'];

  function tiers(on) {
    return el('div.tiers', null, W.TIERS.map(function (t, i) {
      return el('div.tier' + (on === t.tier ? '.on' : ''), null, el('span.n', null, t.tier), el('span', null, 'خط الماء ' + TIER_SHORT[i]), el('b', null, U.num(t.payout) + ' ريال'));
    }));
  }
  function row(k, v) { return el('div.p-row', null, el('span', null, k), el('span', null, v)); }
  function bar(title, who) { return el('div.app-bar', null, el('b', null, title), el('span.who', null, who)); }
  /** One line of a check list. state: ok, bad, wait or sim (a switch that stands in for a part not built). */
  function check(state, label, detail, onclick) {
    return el('div.check.' + state, onclick ? { onclick: onclick, role: 'button', tabindex: 0 } : null,
      el('span.dot', null, U.icon(state === 'bad' ? 'cross' : state === 'wait' ? 'clock' : 'check')), el('span', null, label), el('small', null, detail || ''));
  }
  function cta(cls, label, onclick, disabled) { return el('button.cta' + (cls ? '.' + cls : ''), { type: 'button', onclick: onclick, disabled: disabled ? '' : null }, label); }
  function ledgerRef(s) {
    var mine = s.ledger.filter(function (r) { return (r.type === 'payout' || r.type === 'rejection') && r.payload.indexOf('"DEMO-001"') > -1; });
    return mine.length ? mine[mine.length - 1].hash.slice(0, 12) + '…' : '—';
  }

  var SCREENS = {
    // 1. the add-on at a partner's checkout
    add: function (s) {
      var f = s.flow, on = f.toggled || s.pending;
      return [bar('الإضافات', 'منصة تأمين شريكة · الخطوة 3 من 4'),
        el('div.app-body', null,
          el('div.p-card', null, el('h4', null, 'وثيقة التأمين ضد الغير'),
            row('المركبة', el('span.plate', null, 'DEMO 001')), row('المدينة', s.cityAr), row('الحالة', el('span.chip.green', null, 'جاهزة للإصدار'))),
          el('div.addon' + (on ? '.on' : ''), null,
            el('div.addon-head', null, el('span.ic', null, U.icon('rain')), el('div', null, el('h4', null, 'حماية المطر'), el('div.note', null, 'مبلغ ثابت إذا أغرق المطر سيارتك، دون زيارة معاين ولا معاملات ورقية'))),
            tiers(0),
            el('div.price', null, el('b.num', null, N.price), el('span', null, 'ريالاً في السنة'), el('span.note', null, '· نحو ' + N.per_month + ' ريالات في الشهر')),
            el('div.toggle', { onclick: s.pending ? null : s.act.toggle, role: 'switch', 'aria-checked': on ? 'true' : 'false', tabindex: 0 }, el('span', null, 'أضف إلى وثيقتي'), el('span.switch' + (on ? '' : '.off')))),
          el('div.note', null, s.pending ? 'صدرت الحماية في ' + U.shortStamp(s.pending) + '، بعد هذه اللحظة من الإعادة.' : 'تكتتب الخطر شركة تأمين مرخّصة. السعر تقديري.')),
        el('div.app-foot', null, cta('', on ? 'ادفع وأصدر الوثيقة' : 'فعّل الإضافة للمتابعة', s.act.buy, !f.toggled || !!s.pending))];
    },
    // 2. cover active
    home: function (s) {
      var pct = Math.min(100, Math.round(100 * s.ratio)), late = s.triggered && !s.driver.alerted, note = null;
      if (late) note = 'بدأت حمايتك بعد تحقق المحفّز في هذا الحدث، فلا يشمله الملحق. تشمل حمايتك ما يأتي بعده.';
      else if (s.missed) note = 'بلغ مجموع المطر ذروته عند ' + U.mm(s.peak) + ' ملم، دون العتبة. لا تنبيه ولا صرف في هذا الحدث.';
      return [bar('ودق', 'حماية المطر'),
        el('div.app-body', null,
          el('div.hero', null, el('div.sub', null, 'حمايتك سارية'), el('div.big', null, 'حماية المطر · ' + s.cityAr),
            el('div.sub', null, 'مؤشر المطر الآن: ' + U.mm(s.roll) + ' من ' + U.mm(s.threshold) + ' ملم في 24 ساعة'),
            el('div.meter', null, el('i', { style: 'width:' + pct + '%' }))),
          note ? el('div.p-card.warn', null, note) : null,
          el('div.p-card', null, el('h4', null, 'متى يُصرف التعويض؟'),
            el('div.checks', { style: 'margin-top:8px' },
              check('ok', 'مطر شديد في حيّك', 'يقيسه طرف محايد'), check('ok', 'صورتان لمركبتك', 'خلال ' + N.confirm_hours + ' ساعة'))),
          el('div.p-card', null, el('h4', { style: 'margin-bottom:8px' }, 'كم يُصرف؟'), tiers(0))),
        el('div.app-foot', null, cta('ghost', 'السجل العلني لقراءات المطر', s.act.openLedger))];
    },
    // 3. the trigger alert
    alert: function (s) {
      var over = s.time > s.deadline;
      return [bar('تنبيه', U.shortStamp(s.trigger.trigger_time)),
        el('div.app-body', null,
          el('div.hero.alert', null, el('div.big', null, 'تحقق المحفّز في حيّك'), el('div', null, over ? 'انتهت مهلة التأكيد.' : 'هل تضررت مركبتك؟')),
          el('div.p-card', null, row('قراءة المؤشر', U.mm(s.trigger.index_mm) + ' ملم، أي ' + Math.round(100 * s.trigger.index_mm / s.threshold) + '% من العتبة'),
            row('العتبة', U.mm(s.threshold) + ' ملم في 24 ساعة'), row('المهلة', N.confirm_hours + ' ساعة · حتى ' + U.shortStamp(s.deadline))),
          el('div.shots', null,
            el('div.shot', null, el('div', null, U.icon('camera'), 'الصورة 1', el('br'), 'المركبة واللوحة')),
            el('div.shot', null, el('div', null, U.icon('camera'), 'الصورة 2', el('br'), 'خط الماء'))),
          el('div.note', null, 'التقاط من داخل التطبيق فقط. يُسجَّل وقت الصورة وموقعها.')),
        el('div.app-foot', null, cta('', 'صوّر مركبتك', s.act.toPhotos, over))];
    },
    // 4a. the two photos
    photo: function (s) {
      var f = s.flow, labels = ['المركبة واللوحة', 'خط الماء'];
      function slot(k) {
        var input = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: '', onchange: function () { if (input.files && input.files[0]) s.act.pickFile(k, input.files[0]); } });
        return el('label.shot' + (f.photos[k] ? '.filled' : ''), null, input,
          f.photos[k] ? el('img', { src: f.photos[k], alt: labels[k] }) : el('div', null, U.icon('camera'), 'الصورة ' + (k + 1), el('br'), labels[k]),
          f.photos[k] ? el('span.cap', null, labels[k]) : null);
      }
      return [bar('صوّر مركبتك', 'حتى ' + U.shortStamp(s.deadline)),
        el('div.app-body', null,
          el('div.shots', null, slot(0), slot(1)),
          el('div.p-card', null, el('h4', null, 'صور اختبار', el('small.tag', null, 'لقطة واسعة ومقطع مقرّب')),
            el('div.gallery', null, P.PHOTOS.map(function (p) {
              return el('button.thumb' + (f.caseId === p.id ? '.on' : ''), { type: 'button', 'data-case': p.id, onclick: function () { s.act.pickCase(p.id); } }, el('img', { src: p.close, alt: p.ar }), el('span', null, p.ar));
            })),
            el('div.toggle.small', { onclick: s.act.toggleBlur, role: 'switch', 'aria-checked': f.blur ? 'true' : 'false', tabindex: 0 }, el('span', null, 'جرّب نسخة مهزوزة من الصورة 2'), el('span.switch' + (f.blur ? '' : '.off')))),
          el('div.note', null, 'اضغط على خانة لتصوير مركبتك بالكاميرا، أو اختر حالة من صور الاختبار.')),
        el('div.app-foot', null, cta('', 'افحص الصورتين', s.act.runCheck, !(f.photos[0] && f.photos[1])), cta('ghost', 'رجوع', s.act.back))];
    },
    // 4b. the photo check
    check: function (s) {
      var f = s.flow, R = f.result;
      if (f.checking || !R) {
        return [bar('فحص الصورتين', 'آلي'), el('div.app-body', null, el('div.p-card.busy', null, f.error ? 'تعذّر الفحص: ' + f.error : (P.canRead() ? 'يجري الفحص وقراءة خط الماء…' : 'يجري الفحص…'))),
                el('div.app-foot', null, cta('ghost', 'أعد التصوير', s.act.retake))];
      }
      var hours = Math.round((s.time - s.trigger.trigger_time) / W.HOUR), inTime = s.time <= s.deadline;
      var line, lineState = 'ok', tierBox;
      if (R.reading === 'model') line = 'قراءة نموذج الرؤية';
      else if (R.reading === 'prepared') line = 'قراءة معدّة لصور الاختبار';
      else { line = 'لا قراءة دون اتصال'; lineState = 'wait'; }
      if (R.tier === undefined) { tierBox = el('div.p-card.warn', null, 'لم يُقرأ خط الماء: يُحال الطلب إلى مراجعة بشرية.'); lineState = 'wait'; }
      else if (R.tier === null) tierBox = el('div.p-card.warn', null, 'خط الماء تحت عتبة الباب: لا شريحة تُصرف.');
      else tierBox = el('div.p-card', null, el('h4', { style: 'margin-bottom:8px' }, 'الشريحة من الصورة'), tiers(R.tier));
      var fresh = !R.same && !R.usedBefore, blocked = !R.quality_ok || !fresh;
      return [bar('فحص الصورتين', 'آلي'),
        el('div.app-body', null,
          el('div.pair', null, el('img', { src: R.a.src, alt: '' }), el('img', { src: R.b.src, alt: '' })),
          el('div.p-card', null, el('div.checks', null,
            check(R.quality_ok ? 'ok' : 'bad', 'وضوح الصورتين', 'الحدّة ' + R.a.sharpness + ' و' + R.b.sharpness + ' · الحد ' + P.LIMITS.sharp),
            check(fresh ? 'ok' : 'bad', R.same ? 'الصورتان متطابقتان' : R.usedBefore ? 'صورة استُعملت في تأكيد سابق' : 'صورتان مختلفتان، لم تُستعملا من قبل', 'بصمة ' + R.b.fingerprint.slice(0, 6)),
            check(inTime ? 'ok' : 'bad', 'الوقت داخل المهلة', 'بعد التنبيه بـ ' + hours + ' ساعة'),
            check(f.plate ? 'sim' : 'bad', 'اللوحة مطابقة للوثيقة', 'محاكاة · اضغط للتبديل', function () { s.act.setSwitch('plate'); }),
            check(f.place ? 'sim' : 'bad', 'موقع الصورة داخل منطقة الحدث', 'محاكاة · اضغط للتبديل', function () { s.act.setSwitch('place'); }),
            check(lineState, 'خط الماء', line))),
          R.quality_ok ? null : el('div.p-card.warn', null, R.reasons.join(' · ')),
          R.modelError ? el('div.note', null, 'تعذّرت قراءة النموذج (' + R.modelError + ')، فاستُعملت القراءة البديلة.') : null,
          R.reason ? el('div.note', null, 'النموذج: ' + R.reason) : null,
          blocked ? null : tierBox,
          el('div.note', null, 'الشريحة يحددها خط الماء الظاهر على المركبة، لا وصف العميل.')),
        el('div.app-foot', null, cta('', blocked ? 'أعد التصوير للمتابعة' : 'تأكيد وإرسال', blocked ? s.act.retake : s.act.submit), blocked ? null : cta('ghost', 'أعد التصوير', s.act.retake))];
    },
    // 5a. paid
    paid: function (s) {
      var r = s.driver.result, t = W.TIERS.filter(function (x) { return x.tier === r.tier; })[0];
      return [bar('تم الصرف', 'حماية المطر'),
        el('div.app-body', null,
          el('div.hero.paid', null, el('div', null, 'تم تحويل'), el('div.amount', null, U.num(r.payout) + ' ريال'), el('div.sub', null, 'إلى حسابك المسجّل')),
          el('div.p-card', null, row('الشريحة', t.tier + ' · ' + t.label_ar), row('وقت القرار', U.shortStamp(r.confirm_time)), row('قرار الصرف', 'آلي، في أقل من ثانية'),
            row('المرجع في السجل العلني', el('span.ltr', null, ledgerRef(s)))),
          el('div.note', null, 'التحويل البنكي محاكاة في النموذج الأولي. القرار والقيد من المحرك نفسه.')),
        el('div.app-foot', null, cta('green', 'اعرض القيد في السجل العلني', s.act.openLedger), cta('ghost', 'هل تود الترقية إلى التأمين الشامل؟', function () {}))];
    },
    // 5b. not paid
    rejected: function (s) {
      var r = s.driver.result, open = s.time <= s.deadline;
      return [bar('لم يُصرف', 'حماية المطر'),
        el('div.app-body', null,
          el('div.hero.alert', null, el('div.big', null, 'لم يُصرف التعويض'), el('div', null, r.message)),
          el('div.p-card', null, row('وقت القرار', U.shortStamp(r.confirm_time)), row('المرجع في السجل العلني', el('span.ltr', null, ledgerRef(s))),
            row('المهلة', open ? 'مفتوحة حتى ' + U.shortStamp(s.deadline) : 'انتهت')),
          el('div.note', null, 'كل قرار، صرفاً كان أو رفضاً، يُكتب في السجل العلني بسببه.')),
        el('div.app-foot', null, cta('', 'أعد التصوير', s.act.retake, !open), cta('ghost', 'السجل العلني', s.act.openLedger))];
    }
  };
  // what each screen depends on besides the flow itself: a screen is rebuilt only when this changes, so a tap is never lost to a redraw
  var KEY = {
    add: function (s) { return s.cityAr + (s.pending || ''); },
    home: function (s) { return U.mm(s.roll) + s.triggered + s.missed; },
    alert: function (s) { return s.time > s.deadline; },
    photo: function () { return ''; },
    check: function (s) { return Math.round((s.time - s.trigger.trigger_time) / W.HOUR) + '' + (s.time > s.deadline); },
    paid: function (s) { return s.driver.result.confirm_time + ledgerRef(s); },
    rejected: function (s) { return s.driver.result.confirm_time + s.driver.result.message + (s.time > s.deadline); }
  };

  /** Draws the current screen inside a phone frame. st comes from main.js: the replay state plus flow, screen and act. */
  function render(node, st) {
    var name = SCREENS[st.screen] ? st.screen : 'add', key = name + '|' + st.flow.rev + '|' + KEY[name](st);
    if (!node._clock) { node._clock = el('span'); node.appendChild(el('div.status', null, node._clock, el('span.island'), el('span', null, '5G'))); }
    node._clock.textContent = U.clockAr(st.time);
    if (node._key === key) return;
    node._key = key; node.setAttribute('data-screen', name);
    while (node.childNodes.length > 1) node.removeChild(node.lastChild);
    SCREENS[name](st).forEach(function (n) { node.appendChild(n); });
  }
  return { render: render, LIST: LIST, STEP_OF: STEP_OF };
})();
