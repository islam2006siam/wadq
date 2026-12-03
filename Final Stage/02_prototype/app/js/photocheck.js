/* photocheck.js — the photo check of the second condition.
 *
 * What is real here:
 *   - the quality gate: sharpness and brightness are measured from the pixels, in the browser, and a photo
 *     that is too blurred, too dark or too bright is refused;
 *   - the fingerprint: a SHA-256 of the reduced picture, written to the ledger with the decision and used
 *     to refuse two identical photos, or a photo already used in an earlier confirmation.
 * What is prepared or simulated, and labelled so on screen:
 *   - the water line of the six test cases is the team's own reading by eye (photos.json); reading it from the
 *     picture automatically is not built;
 *   - a photo that is not one of the test photos has no reading and goes to human review;
 *   - plate match and place are switches on the check screen.
 */
window.WadqPhoto = (function () {
  'use strict';
  var W = window.Wadq, PHOTOS = window.WADQ_PHOTOS || [];
  // limits of the quality gate. Measured with tools/flow_check.py --measure: the twelve test photos score 292 to 5,090 for sharpness,
  // and copies of them blurred by 4 px or more score 10 or less.
  var LIMITS = { sharp: 60, dark: 40, bright: 235 };
  var SIZE = 320, known = null;

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image(); img.onload = function () { resolve(img); }; img.onerror = function () { reject(new Error('الصورة لا تُفتح')); }; img.src = src;
    });
  }
  function fileToDataURL(file) {
    return new Promise(function (resolve, reject) { var r = new FileReader(); r.onload = function () { resolve(r.result); }; r.onerror = reject; r.readAsDataURL(file); });
  }
  /** A phone photo is several megabytes: reduce it to at most 1280 px before it is checked, kept or sent. */
  function reduced(src) {
    return loadImage(src).then(function (img) {
      var k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      if (k === 1 && /^data:image\/jpeg/.test(src)) return src;
      var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    });
  }
  function gray(img) {
    var w = SIZE, h = Math.max(1, Math.round(img.naturalHeight * SIZE / img.naturalWidth));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    var d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
    for (var i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return { w: w, h: h, g: g };
  }
  /** Sharpness (variance of the Laplacian), brightness (mean, 0 to 255) and a fingerprint of the reduced picture. */
  function measure(img) {
    var G = gray(img), w = G.w, h = G.h, g = G.g, sum = 0, n = 0, lap = 0, lap2 = 0, x, y, i, v, bytes = '';
    for (i = 0; i < g.length; i++) sum += g[i];
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; v = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i]; lap += v; lap2 += v * v; n++;
    }
    for (i = 0; i < g.length; i += 7) bytes += String.fromCharCode(Math.round(g[i]) >> 2);     // a coarse copy: the same picture gives the same fingerprint
    return { sharpness: Math.round(lap2 / n - (lap / n) * (lap / n)), brightness: Math.round(sum / g.length), fingerprint: W.sha256(bytes).slice(0, 16) };
  }
  function gate(m) {
    var reasons = [];
    if (m.sharpness < LIMITS.sharp) reasons.push('الصورة غير واضحة: أعد التقاطها والجوال ثابت');
    if (m.brightness < LIMITS.dark) reasons.push('الصورة معتمة: اقترب من ضوء أو شغّل الفلاش');
    if (m.brightness > LIMITS.bright) reasons.push('الصورة شديدة السطوع');
    return reasons;
  }
  /** Fingerprints of the test photos (two views of each case), measured once. */
  function knownPhotos() {
    if (!known) {
      var list = [];
      PHOTOS.forEach(function (p) { ['wide', 'close'].forEach(function (v) { list.push({ src: p[v], view: v, photo: p }); }); });
      known = Promise.all(list.map(function (k) { return loadImage(k.src).then(function (img) { k.fingerprint = measure(img).fingerprint; return k; }); }));
    }
    return known;
  }
  /** Checks one picture: quality, fingerprint, and whether it is one of the test photos. */
  function check(src) {
    return Promise.all([loadImage(src), knownPhotos()]).then(function (r) {
      var m = measure(r[0]), reasons = gate(m);
      var hit = r[1].filter(function (k) { return k.fingerprint === m.fingerprint; })[0];
      return { src: src, sharpness: m.sharpness, brightness: m.brightness, fingerprint: m.fingerprint, quality_ok: !reasons.length, reasons: reasons,
               photo: hit ? hit.photo : null, view: hit ? hit.view : null };
    });
  }
  /** A blurred copy of a picture, to try the quality gate. */
  function blurred(src, px) {
    return loadImage(src).then(function (img) {
      var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      var ctx = c.getContext('2d'); ctx.filter = 'blur(' + (px || 6) + 'px)'; ctx.drawImage(img, 0, 0);
      return c.toDataURL('image/jpeg', 0.8);
    });
  }

  return { PHOTOS: PHOTOS, LIMITS: LIMITS, check: check, measure: measure, loadImage: loadImage, fileToDataURL: fileToDataURL, reduced: reduced, blurred: blurred };
})();
