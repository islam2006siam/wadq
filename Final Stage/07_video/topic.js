/* Topic: Wadq («ودق»), a short demonstration of the working prototype for the Insurance Hackathon 2026.
   The stage shows pictures taken from the packed prototype itself (tools/make_shots.py -> shots/): the driver's phone beside the
   event desk on the storm of Jeddah, 24 November 2022, then the insurer, regulator and partner views, then the flood the index missed.
   Every number comes from wadq_demo.R (lesson_data.json), which reads the fact sheet and re-checks the readings on the hourly rain. */
Lesson.define(h=>{
const {D,say,sayInt,ltr}=h;
const L=ltr,F=D.F,SH=D.shots;
const fx=(x,d=0)=>Number(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const N=(x,d=0)=>L(fx(x,d));
const r1=v=>Math.round(v*10)/10;
const Y=y=>say(y,0,{comma:false});                              // a year: shown without a comma

/* ---------- the stage: a phone pane (P) beside a desk pane (D), or one wide pane (W) ---------- */
const PANES={P:{x:551,y:10,w:239,h:480},D:{x:10,y:10,w:526,h:480},W:{x:10,y:10,w:780,h:480}};
const SHOWN={P:['phone_add','phone_home','phone_alert','phone_photos','phone_check','phone_paid','phone_miss'],
             D:['desk_start','desk_trig','desk_paid','desk_tamper','desk_miss'],
             W:['desk_rise','desk_trig','desk_miss','wide_insurer','wide_districts','wide_partner']};
/* the parts the narration points at: pane, picture, part, and the kind of mark (good = paid, trig = the trigger, bad = a miss or a broken record) */
const RINGS=[['P','phone_add','switch',''],['P','phone_add','price',''],['W','desk_rise','tiles',''],['W','desk_rise','chart',''],
             ['W','desk_trig','chart',''],['W','desk_trig','state','trig'],['P','phone_alert','hero','trig'],['P','phone_photos','shots',''],
             ['P','phone_check','checks',''],['P','phone_check','tier','good'],['P','phone_paid','amount','good'],['D','desk_paid','ledger',''],
             ['D','desk_tamper','verdict','bad'],['W','desk_miss','chart','bad'],['P','phone_miss','note','bad']];
const geo=(pk,n)=>{const s=SH[n],p=PANES[pk],k=p.w/s.w;return {x:p.x,y:p.y,w:p.w,h:s.h*k}};       // a picture is drawn at its pane's width
const img=(pk,n)=>{const g=geo(pk,n);return `<image class="shot" data-n="${pk}:${n}" href="${SH[n].file}" x="${g.x}" y="${g.y}" width="${g.w}" height="${r1(g.h)}" preserveAspectRatio="none"/>`};
const ring=([pk,n,b,cls])=>{const g=geo(pk,n),q=SH[n].boxes[b],m=3;
  return `<rect class="ring ${cls}" data-r="${pk}:${n}.${b}" x="${r1(g.x+q[0]*g.w-m)}" y="${r1(g.y+q[1]*g.h-m)}" width="${r1(q[2]*g.w+2*m)}" height="${r1(q[3]*g.h+2*m)}" rx="6"/>`};
const paneSvg=pk=>{const p=PANES[pk];
  return `<g class="pane g${pk}"><g clip-path="url(#cp${pk})"><g class="cam cam${pk}">${SHOWN[pk].map(n=>img(pk,n)).join('')}${RINGS.filter(r=>r[0]===pk).map(ring).join('')}</g></g>`+
         `<rect class="pframe" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${pk==='P'?20:10}"/></g>`};
const clip=pk=>{const p=PANES[pk];return `<clipPath id="cp${pk}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${pk==='P'?20:10}"/></clipPath>`};
const STAGE=`<svg class="chart shotv" viewBox="0 0 800 500" role="img" aria-label="Wadq prototype: pictures of the working app"><defs>${clip('P')}${clip('D')}${clip('W')}</defs>${paneSvg('W')}${paneSvg('D')}${paneSvg('P')}</svg>`;

/* the camera of a pane: '' = the top of the picture, 'bottom', the name of a measured part, or 'f:x:y:s' (focus point and zoom) */
function camera(pk,n,cam){
  const p=PANES[pk],g=geo(pk,n);let s=1,cx=g.x+g.w/2,cy=g.y+p.h/2;
  if(cam==='bottom')cy=g.y+g.h-p.h/2;
  else if(cam&&cam.slice(0,2)==='f:'){const a=cam.split(':');cx=g.x+a[1]*g.w;cy=g.y+a[2]*g.h;s=+a[3]}
  else if(cam&&SH[n].boxes&&SH[n].boxes[cam]){const q=SH[n].boxes[cam];
    cx=g.x+(q[0]+q[2]/2)*g.w;cy=g.y+(q[1]+q[3]/2)*g.h;s=Math.max(1,Math.min(1.9,.9*p.w/(q[2]*g.w),.9*p.h/(q[3]*g.h)))}
  let tx=p.x+p.w/2-s*cx,ty=p.y+p.h/2-s*cy;
  tx=Math.max(p.x+p.w-s*(g.x+g.w),Math.min(p.x-s*g.x,tx));                                   // never show past the picture's edges
  ty=s*g.h>=p.h?Math.max(p.y+p.h-s*(g.y+g.h),Math.min(p.y-s*g.y,ty)):p.y-s*g.y;
  return `translate(${r1(tx)}px,${r1(ty)}px) scale(${s})`}
const VIEW={root:null,
  build(root){VIEW.root=root},
  render(S){const root=VIEW.root;if(!root)return;const svg=root.querySelector('svg');if(!svg)return;
    const phone=!!S.ph,on={P:phone?S.ph:'',D:phone?S.d:'',W:phone?'':S.w};
    ['P','D','W'].forEach(pk=>{svg.querySelector('.g'+pk).classList.toggle('on',!!on[pk]);
      if(pk!=='P'&&on[pk])svg.querySelector('.cam'+pk).style.transform=camera(pk,on[pk],S.cam)});
    svg.querySelectorAll('.shot').forEach(e=>{const a=e.dataset.n.split(':');e.classList.toggle('on',on[a[0]]===a[1])});
    svg.querySelectorAll('.ring').forEach(e=>e.classList.toggle('on',e.dataset.r===S.hi))}};

/* ---------- the script ---------- */
const P=o=>Object.assign({view:'shot',fset:'',lines:0,hl:-1,note:'',ask:'',d:'',w:'',ph:'',cam:'',hi:''},o);
const cues=[
 /* ---- 0 The driver's journey ---- */
 {id:'h1',sc:0,hook:true,
  t:`On ${say(24,0)} November ${Y(2022)}, rain flooded Jeddah; in this prototype, a driver with third-party cover receives ${say(F.tier2,0)} riyals once two photos confirm the damage.`,
  enter:P({w:'desk_trig'}),
  marks:[{at:'rain',set:{hi:'W:desk_trig.chart'}},{at:'receives',set:{w:'',d:'desk_trig',ph:'phone_paid',hi:'P:phone_paid.amount'}}],hold:0.3},
 {id:'a0',sc:0,
  t:`Let's go back to the start, and follow this driver.`,
  enter:P({d:'desk_trig',ph:'phone_paid',hi:'P:phone_paid.amount'}),
  marks:[{at:'back',set:{hi:''}},{at:'start',set:{d:'desk_start',ph:'phone_add'}}]},
 {id:'a1',sc:0,
  t:`At checkout, one switch adds Rain Protection to the third-party policy, for ${say(F.price,0)} riyals a year.`,
  enter:P({d:'desk_start',ph:'phone_add'}),
  marks:[{at:'switch',set:{hi:'P:phone_add.switch'}},{at:'riyals',set:{hi:'P:phone_add.price'}}]},
 {id:'a2',sc:0,
  t:`The prototype replays Jeddah's real rain; the index, the total over twenty four hours, climbs toward the threshold of ${say(F.thr,0)} millimetres.`,
  enter:P({w:'desk_rise'}),
  marks:[{at:'index',set:{hi:'W:desk_rise.tiles'}},{at:'climbs',set:{hi:'W:desk_rise.chart'}}]},
 {id:'a3',sc:0,
  t:`At ${say(11,0)} o'clock the index reads ${say(F.idx,0)} millimetres: the trigger fires, and the alert reaches the phone.`,
  enter:P({w:'desk_trig'}),
  marks:[{at:'reads',set:{hi:'W:desk_trig.state'}},{at:'alert',set:{w:'',d:'desk_trig',ph:'phone_alert',hi:'P:phone_alert.hero'}}]},
 {id:'a4',sc:0,
  t:`The driver has ${say(F.hours,0)} hours for two photos: the vehicle with its plate, and the water line.`,
  enter:P({d:'desk_trig',ph:'phone_alert'}),
  marks:[{at:'photos',set:{ph:'phone_photos',hi:'P:phone_photos.shots'}}]},
 {id:'a5',sc:0,
  t:`The check measures each photo's sharpness and fingerprints it; for these test photos the water line is a prepared reading: the second tier.`,
  enter:P({d:'desk_trig',ph:'phone_check'}),
  marks:[{at:'sharpness',set:{hi:'P:phone_check.checks'}},{at:'tier',set:{hi:'P:phone_check.tier'}}]},
 {id:'a6',sc:0,
  t:`Payment is approved at once: ${say(F.tier2,0)} riyals, with a reference in the public ledger.`,
  enter:P({d:'desk_paid',ph:'phone_paid'}),
  marks:[{at:'riyals',set:{hi:'P:phone_paid.amount'}},{at:'ledger',set:{cam:'ledger',hi:'D:desk_paid.ledger'}}]},
 {id:'a7',sc:0,
  t:`Every record carries the fingerprint of the one before; change one amount, and the check exposes it.`,
  enter:P({d:'desk_paid',ph:'phone_paid',cam:'ledger',hi:'D:desk_paid.ledger'}),
  marks:[{at:'change',set:{d:'desk_tamper',hi:''}},{at:'exposes',set:{hi:'D:desk_tamper.verdict'}}],hold:0.4},

 /* ---- 1 Insurer, regulator and partner ---- */
 {id:'b1',sc:1,
  t:`The insurer follows the same storm on an event desk: alerts, confirmations and payouts, for a portfolio of ${say(F.policies,0)} policies.`,
  enter:P({w:'wide_insurer'})},
 {id:'b2',sc:1,
  t:`The regulator sees every reading and decision, with proposed thresholds for Jeddah's districts; a partner adds the cover with one tick box.`,
  enter:P({w:'wide_districts'}),
  marks:[{at:'partner',set:{w:'wide_partner'}}]},
 {id:'b3',sc:1,
  t:`What we do not hide: the free index caught ${sayInt(F.hits)} of ${say(F.floods,0)} documented floods, and missed January ${Y(2011)}; that is why we ask for the radar of the National Center for Meteorology.`,
  enter:P({w:'desk_miss'}),
  marks:[{at:'missed',set:{hi:'W:desk_miss.chart'}},{at:'radar',set:{w:'',d:'desk_miss',ph:'phone_miss',hi:'P:phone_miss.note'}}]},
 {id:'b5',sc:1,
  t:`The rain, the thresholds and the ledger are real; plate matching and the bank transfer are simulated. Wadq: the rain falls, and the payout reaches you.`,
  enter:P({d:'desk_paid',ph:'phone_paid'}),
  marks:[{at:'Wadq',set:{hi:'P:phone_paid.amount'}}],hold:0.6}
];

/* ---------- Arabic (MSA): numbers stay left-to-right through L() ---------- */
const AR={
 h1:`في ${L('24')} نوفمبر ${L('2022')} أغرق المطر جدة؛ وفي هذا النموذج الأولي يستلم سائق مؤمَّن ضد الغير ${N(F.tier2)} ريال، فور تأكيد الضرر بصورتين.`,
 a0:`لنعد إلى البداية، ونتابع هذا السائق.`,
 a1:`عند الدفع، خانة واحدة تضيف «حماية المطر» إلى وثيقة ضد الغير، مقابل ${N(F.price)} ريالاً في السنة.`,
 a2:`يعيد النموذج تشغيل مطر جدة الحقيقي؛ والمؤشر، أي مجموع ${L('24')} ساعة، يصعد نحو العتبة: ${N(F.thr)} ملم.`,
 a3:`عند الساعة ${L('11')} يبلغ المؤشر ${N(F.idx)} ملم: يتحقق المحفّز، ويصل التنبيه إلى الجوال.`,
 a4:`أمام السائق ${N(F.hours)} ساعة لصورتين: المركبة ولوحتها، وخط الماء.`,
 a5:`يقيس الفحص وضوح الصورة ويحسب بصمتها؛ وخط الماء في صور الاختبار قراءة معدّة سلفاً: الشريحة الثانية.`,
 a6:`يُعتمد الصرف في الحال: ${N(F.tier2)} ريال، بمرجع في السجل العلني.`,
 a7:`كل قيد يحمل بصمة ما قبله؛ فإذا عُدّل مبلغ واحد كشفه التحقق.`,
 b1:`وتتابع شركة التأمين العاصفة نفسها من مكتب الحدث: تنبيهات وتأكيدات وتعويضات، لمحفظة من ${N(F.policies)} وثيقة.`,
 b2:`وترى الجهة التنظيمية كل قراءة وقرار، وعتبات مقترحة لأحياء جدة؛ ويضيف الشريك الحماية بخانة واحدة.`,
 b3:`وما لا نخفيه: المؤشر المجاني التقط ${N(F.hits)} من ${N(F.floods)} سيلاً موثقاً، وفاته سيل يناير ${L('2011')}؛ ولذلك نطلب رادار المركز الوطني للأرصاد.`,
 b5:`المطر والعتبات والسجل حقيقية؛ ومطابقة اللوحة والتحويل البنكي محاكاة. «ودق»: يهطل المطر… فيصلك التعويض.`
};
cues.forEach(c=>{c.ar=AR[c.id]});

return {
  id:'wadq-prototype-demo',
  scenes:[`The driver's journey`,'Insurer, regulator and partner'],
  scenesAr:['رحلة السائق','شركة التأمين والهيئة والشريك'],
  partGroups:[{label:'The whole demonstration',parts:[0,1],note:'The journey on the storm of 24 November 2022, then the three other views and the limits'}],
  partNeeds:{1:[0]},
  init:{d:'',w:'desk_trig',ph:'',cam:'',hi:''},
  views:{shot:{html:STAGE,build:VIEW.build,render:VIEW.render,formula:false}},
  formulas:{},cues,
  sfx:[{sel:'.ring.good',sfx:'ding'},{sel:'.ring.trig',sfx:'stamp'},{sel:'.ring.bad',sfx:'drop'},{sel:'.ring',sfx:'tick'}],
  terms:[{en:'third-party',ar:['ضد الغير']},{en:'index',ar:['المؤشر','مؤشر']},{en:'threshold',ar:['العتبة','عتبة','العتبات','عتبات']},
         {en:'trigger',ar:['المحفّز','محفّز']},{en:'public ledger',ar:['السجل العلني']}],
  hints:{Wadq:'WAD-k',Jeddah:'JED-dah',millimetres:'MIL-i-mee-terz',Meteorology:'mee-tee-uh-ROL-uh-jee'},
  verify(D){
    const used=new Set();cues.forEach(c=>[c.enter].concat((c.marks||[]).map(m=>m.set)).forEach(s=>{['d','w','ph'].forEach(k=>{if(s&&s[k])used.add(s[k])})}));
    const missing=[...used].filter(n=>!SH[n]).length+RINGS.filter(r=>!(SH[r[1]]&&SH[r[1]].boxes&&SH[r[1]].boxes[r[2]])).length;
    const e1=Math.abs(Math.round(F.idx_raw*10)/10-F.idx),e2=F.idx_raw>=F.thr?0:1,e3=F.peak2011<F.thr?0:1,e4=F.hits<=F.floods?0:1;
    return [
      {name:'js_pictures',what:'every picture and every pointed-at part named in the script exists',err:missing,tol:0,ok:missing===0},
      {name:'js_reading',what:'the reading shown (32.0) is the engine reading rounded to one decimal',err:e1,tol:1e-9,ok:e1<1e-9},
      {name:'js_trigger',what:'the reading of 24 November 2022 is at or above the threshold',err:e2,tol:0,ok:e2===0},
      {name:'js_miss',what:'the January 2011 peak is below the threshold',err:e3,tol:0,ok:e3===0},
      {name:'js_floods',what:'floods caught do not exceed floods documented',err:e4,tol:0,ok:e4===0}];
  }
};
});
