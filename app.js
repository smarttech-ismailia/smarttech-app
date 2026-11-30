/* Smart Tech - quotations & invoices PWA */
(function () {
'use strict';

var LS_KEY = 'smarttech.v1';
var DEFAULTS = {
  seq: 1,
  docs: [],
  settings: {
    company: 'سمارت تك - الإسماعيلية',
    owner: 'Eng. Ahmed Saleh Mohamed Ali',
    phones: '01000268312 - 01114482177',
    city: 'الإسماعيلية - مصر',
    line: 'كاميرات المراقبة والأنظمة الأمنية',
    tax: ''
  }
};
var TYPE_LABEL = { quotation: 'عرض سعر', invoice: 'فاتورة بيع' };

var state = load();
var draft = newDraft();

function load() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULTS));
    var s = JSON.parse(raw);
    if (typeof s.seq !== 'number' || !Array.isArray(s.docs) || !s.settings) throw new Error('bad');
    s.settings = Object.assign({}, DEFAULTS.settings, s.settings);
    return s;
  } catch (e) { return JSON.parse(JSON.stringify(DEFAULTS)); }
}
function persist() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
function newDraft() {
  return { type: 'quotation', client: '', phone: '', subject: '',
    items: [{ d: '', q: '', p: '' }], discount: '', taxRate: state.settings.tax || '', terms: '' };
}
function num(s) {
  var n = parseFloat(String(s).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/,/g, '.'));
  return isFinite(n) && n > 0 ? n : 0;
}
function fmt(n) { return n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' جنيه'; }
function dateLabel(iso) {
  try { return new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); }
  catch (e) { return new Date(iso).toLocaleDateString(); }
}
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function toast(msg) {
  var t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 2200);
}

/* ---------- draft calc ---------- */
function calcItems(items) {
  return items.map(function (it) { return { d: it.d.trim(), q: num(it.q), p: num(it.p) }; })
    .filter(function (it) { return it.d || it.q || it.p; });
}
function totals(items, discount, taxRate) {
  var sub = items.reduce(function (s, it) { return s + it.q * it.p; }, 0);
  var disc = num(discount), rate = num(taxRate);
  var taxable = Math.max(0, sub - disc);
  var tax = Math.round(taxable * rate) / 100;
  return { sub: sub, disc: disc, rate: rate, tax: tax, total: taxable + tax };
}

/* ---------- rendering: new doc ---------- */
function renderItemRows() {
  var wrap = $('items'); wrap.innerHTML = '';
  draft.items.forEach(function (it, i) {
    var div = document.createElement('div');
    div.className = 'item';
    div.innerHTML =
      '<label>البيان ' + (i + 1) + '<input data-i="' + i + '" data-f="d" value="' + esc(it.d) + '" autocomplete="off"></label>' +
      '<div class="row2">' +
      '<label>الكمية<input data-i="' + i + '" data-f="q" inputmode="decimal" value="' + esc(it.q) + '"></label>' +
      '<label>سعر الوحدة<input data-i="' + i + '" data-f="p" inputmode="decimal" value="' + esc(it.p) + '"></label>' +
      '</div>' +
      '<div class="item-foot"><span class="line-total">' + (num(it.q) * num(it.p) > 0 ? fmt(num(it.q) * num(it.p)) : '') + '</span>' +
      (draft.items.length > 1 ? '<button class="btn btn-secondary btn-sm" data-remove="' + i + '">مسح البند</button>' : '') +
      '</div>';
    wrap.appendChild(div);
  });
}
function renderTotals() {
  var t = totals(calcItems(draft.items), draft.discount, draft.taxRate);
  $('tSub').textContent = fmt(t.sub);
  $('tDiscRow').hidden = t.disc <= 0;
  $('tDisc').textContent = fmt(t.disc);
  $('tTaxRow').hidden = t.tax <= 0;
  $('tTax').textContent = fmt(t.tax) + (t.rate ? ' (' + t.rate + '%)' : '');
  $('tTotal').textContent = fmt(t.total);
}
function renderMeta() {
  $('docNumLabel').textContent = 'رقم ' + state.seq;
  $('docDateLabel').textContent = 'التاريخ: ' + dateLabel(new Date().toISOString());
}

/* ---------- saved list ---------- */
function renderSaved() {
  var list = $('savedList'); list.innerHTML = '';
  var docs = state.docs.slice().sort(function (a, b) { return b.n - a.n; });
  $('savedEmpty').hidden = docs.length > 0;
  $('savedCount').textContent = docs.length ? '(' + docs.length + ')' : '';
  docs.forEach(function (doc) {
    var div = document.createElement('div');
    div.className = 'doc';
    div.innerHTML =
      '<div class="doc-head"><span class="doc-name">' + TYPE_LABEL[doc.type] + ' رقم ' + doc.n + ' - ' + esc(doc.client) + '</span>' +
      '<span class="doc-total">' + fmt(doc.total) + '</span></div>' +
      '<div class="doc-detail">' + dateLabel(doc.date) + ' • ' + doc.items.length + ' بند</div>' +
      '<div class="doc-actions">' +
      '<button class="btn btn-primary" data-view="' + doc.n + '">عرض وPDF</button>' +
      '<button class="btn btn-secondary" data-copy="' + doc.n + '">نسخ نص</button>' +
      '<button class="btn btn-danger" data-del="' + doc.n + '">مسح</button>' +
      '</div>';
    list.appendChild(div);
  });
}
function findDoc(n) { return state.docs.filter(function (d) { return d.n === n; })[0]; }

/* ---------- doc text ---------- */
function docText(doc) {
  var L = [];
  L.push(state.settings.company + ' - ' + state.settings.line);
  L.push(TYPE_LABEL[doc.type] + ' رقم ' + doc.n);
  L.push('التاريخ: ' + dateLabel(doc.date));
  L.push('العميل: ' + doc.client);
  if (doc.phone) L.push('تليفون: ' + doc.phone);
  if (doc.subject) L.push('الموضوع: ' + doc.subject);
  L.push('البنود:');
  doc.items.forEach(function (it, i) {
    L.push((i + 1) + '. ' + it.d + ' - ' + it.q + ' × ' + fmt(it.p) + ' = ' + fmt(it.q * it.p));
  });
  var t = totals(doc.items, doc.discount, doc.taxRate);
  L.push('الإجمالي: ' + fmt(t.sub));
  if (t.disc > 0) L.push('الخصم: ' + fmt(t.disc));
  if (t.tax > 0) L.push('الضريبة (' + t.rate + '%): ' + fmt(t.tax));
  L.push('الإجمالي النهائي: ' + fmt(t.total));
  if (doc.terms) L.push('الشروط: ' + doc.terms);
  L.push(state.settings.owner + ' - ' + state.settings.phones);
  return L.join('\n');
}

/* ---------- A4 preview ---------- */
function buildA4(doc) {
  var t = totals(doc.items, doc.discount, doc.taxRate);
  var rows = doc.items.map(function (it, i) {
    return '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(it.d) + '</td><td class="num">' + it.q + '</td>' +
      '<td class="num">' + fmt(it.p) + '</td><td class="num">' + fmt(it.q * it.p) + '</td></tr>';
  }).join('');
  $('a4').innerHTML =
    '<div class="a4-header"><img class="a4-logo" src="' + (window.LOGO_URI || 'logo.png') + '" alt="">' +
    '<div><div class="a4-company">' + esc(state.settings.company) + '</div>' +
    '<div class="a4-line">' + esc(state.settings.line) + '</div></div></div>' +
    '<div class="a4-body">' +
    '<div class="a4-title-row"><span class="a4-doctype">' + TYPE_LABEL[doc.type] + '</span>' +
    '<span class="a4-num">رقم ' + doc.n + ' • ' + dateLabel(doc.date) + '</span></div>' +
    '<div class="a4-meta"><div><b>اسم العميل:</b> ' + esc(doc.client) + '</div>' +
    (doc.phone ? '<div><b>تليفون:</b> ' + esc(doc.phone) + '</div>' : '<div></div>') +
    (doc.subject ? '<div><b>الموضوع:</b> ' + esc(doc.subject) + '</div>' : '') +
    '</div>' +
    '<table class="a4-table"><tr><th>#</th><th>البيان</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr>' + rows + '</table>' +
    '<div class="a4-totals"><div class="r"><span>الإجمالي</span><span>' + fmt(t.sub) + '</span></div>' +
    (t.disc > 0 ? '<div class="r"><span>الخصم</span><span>' + fmt(t.disc) + '</span></div>' : '') +
    (t.tax > 0 ? '<div class="r"><span>الضريبة (' + t.rate + '%)</span><span>' + fmt(t.tax) + '</span></div>' : '') +
    '<div class="r grand"><span>الإجمالي النهائي</span><span>' + fmt(t.total) + '</span></div></div>' +
    (doc.terms ? '<div class="a4-terms"><b>الشروط:</b> ' + esc(doc.terms) + '</div>' : '') +
    '<div class="a4-sign"><span>توقيع العميل: ..............................</span><span>عن الشركة: ' + esc(state.settings.owner) + '</span></div>' +
    '</div>' +
    '<div class="a4-footer"><span>' + esc(state.settings.owner) + ' • ' + esc(state.settings.phones) + '</span><span>' + esc(state.settings.city) + '</span></div>';
  var scale = Math.min((window.innerWidth - 20) / 794, 1);
  var wrap = $('a4Scale');
  wrap.style.width = '794px';
  wrap.style.height = '1123px';
  wrap.style.transform = 'scale(' + scale + ')';
  wrap.style.transformOrigin = 'top left';
  wrap.parentNode.style.height = Math.ceil(1123 * scale) + 'px';
}

/* ---------- PDF ---------- */
var currentDoc = null;
function makePdf(doc, cb) {
  buildA4(doc);
  var el = $('a4').cloneNode(true);
  el.id = 'a4';
  el.style.position = 'absolute'; el.style.left = '-10000px'; el.style.top = '0'; el.style.transform = 'none'; el.style.width = '794px'; el.style.height = '1123px'; el.style.webkitTextSizeAdjust = 'none';
  document.body.appendChild(el);
  html2canvas(el, { scale: 2, width: 794, height: 1123, windowWidth: 1000, backgroundColor: '#ffffff', logging: false }).then(function (canvas) {
    el.remove();
    var pdf = new jspdf.jsPDF('p', 'mm', 'a4');
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
    cb(pdf);
  }).catch(function (err) { el.remove(); document.title = 'PDFFAIL ' + (err && err.message ? err.message : String(err)); toast('حصلت مشكلة في تجهيز الـPDF'); });
}
function pdfName(doc) { return (doc.type === 'quotation' ? 'quotation' : 'invoice') + '-' + doc.n + '.pdf'; }

/* ---------- modal ---------- */
function openModal(doc) {
  currentDoc = doc;
  buildA4(doc);
  $('modal').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  $('modal').hidden = true;
  document.body.style.overflow = '';
  currentDoc = null;
}

/* ---------- events ---------- */
function bind() {
  var tabs = document.querySelectorAll('.tab');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.toggle('is-active', t === tab); });
      ['new', 'saved', 'settings'].forEach(function (v) { $('view-' + v).hidden = v !== tab.dataset.view; });
      if (tab.dataset.view === 'saved') renderSaved();
    });
  });

  document.querySelectorAll('#typeSeg button').forEach(function (b) {
    b.addEventListener('click', function () {
      draft.type = b.dataset.type;
      document.querySelectorAll('#typeSeg button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      $('saveBtn').textContent = 'حفظ ' + TYPE_LABEL[draft.type];
    });
  });

  $('items').addEventListener('input', function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.i != null) {
      draft.items[+el.dataset.i][el.dataset.f] = el.value;
      renderTotals();
      var foot = el.closest('.item').querySelector('.line-total');
      var it = draft.items[+el.dataset.i];
      foot.textContent = num(it.q) * num(it.p) > 0 ? fmt(num(it.q) * num(it.p)) : '';
    }
  });
  $('items').addEventListener('click', function (e) {
    if (e.target.dataset && e.target.dataset.remove != null) {
      draft.items.splice(+e.target.dataset.remove, 1);
      renderItemRows(); renderTotals();
    }
  });
  $('addItem').addEventListener('click', function () {
    if (draft.items.length >= 20) { toast('الحد الأقصى 20 بند'); return; }
    draft.items.push({ d: '', q: '', p: '' });
    renderItemRows();
  });

  [['fClient', 'client'], ['fPhone', 'phone'], ['fSubject', 'subject'], ['fDiscount', 'discount'], ['fTax', 'taxRate'], ['fTerms', 'terms']]
    .forEach(function (pair) {
      $(pair[0]).addEventListener('input', function () {
        draft[pair[1]] = this.value;
        $('formError').hidden = true;
        if (pair[1] === 'discount' || pair[1] === 'taxRate') renderTotals();
      });
    });

  $('saveBtn').addEventListener('click', function () {
    var items = calcItems(draft.items).filter(function (it) { return it.d && it.q > 0 && it.p > 0; });
    var err = '';
    if (!draft.client.trim()) err = 'اكتب اسم العميل الأول.';
    else if (!items.length) err = 'اكتب بند واحد على الأقل: البيان والكمية وسعر الوحدة.';
    if (err) { $('formError').textContent = err; $('formError').hidden = false; return; }
    var t = totals(items, draft.discount, draft.taxRate);
    var doc = { n: state.seq, type: draft.type, client: draft.client.trim(), phone: draft.phone.trim(),
      subject: draft.subject.trim(), items: items, discount: t.disc, taxRate: t.rate, terms: draft.terms.trim(),
      total: t.total, date: new Date().toISOString() };
    state.docs.push(doc); state.seq += 1; persist();
    draft = newDraft();
    ['fClient', 'fPhone', 'fSubject', 'fDiscount', 'fTerms'].forEach(function (id) { $(id).value = ''; });
    $('fTax').value = draft.taxRate;
    renderItemRows(); renderTotals(); renderMeta(); renderSaved();
    toast('اتحفظ ' + TYPE_LABEL[doc.type] + ' رقم ' + doc.n);
  });

  $('previewBtn').addEventListener('click', function () {
    var items = calcItems(draft.items).filter(function (it) { return it.d; });
    var t = totals(items, draft.discount, draft.taxRate);
    openModal({ n: state.seq, type: draft.type, client: draft.client.trim() || '..............',
      phone: draft.phone.trim(), subject: draft.subject.trim(), items: items.length ? items : [{ d: '..............', q: 0, p: 0 }],
      discount: t.disc, taxRate: t.rate, terms: draft.terms.trim(), total: t.total, date: new Date().toISOString() });
  });

  $('savedList').addEventListener('click', function (e) {
    var d = e.target.dataset || {};
    if (d.view) { openModal(findDoc(+d.view)); return; }
    if (d.copy) { copyText(findDoc(+d.copy)); return; }
    if (d.del) {
      if (e.target.dataset.confirm) {
        state.docs = state.docs.filter(function (doc) { return doc.n !== +d.del; });
        persist(); renderSaved(); toast('اتمسح');
      } else {
        e.target.dataset.confirm = '1';
        e.target.textContent = 'متأكد؟ اضغط تاني';
        setTimeout(function () { if (e.target.isConnected) { delete e.target.dataset.confirm; e.target.textContent = 'مسح'; } }, 3000);
      }
    }
  });

  $('closeModal').addEventListener('click', closeModal);
  $('copyTextBtn').addEventListener('click', function () { if (currentDoc) copyText(currentDoc); });
  $('downloadPdfBtn').addEventListener('click', function () {
    if (!currentDoc) return;
    toast('بيجهز الـPDF...');
    makePdf(currentDoc, function (pdf) { pdf.save(pdfName(currentDoc)); });
  });
  $('sharePdfBtn').addEventListener('click', function () {
    if (!currentDoc) return;
    toast('بيجهز الـPDF...');
    makePdf(currentDoc, function (pdf) {
      var file = new File([pdf.output('blob')], pdfName(currentDoc), { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: pdfName(currentDoc) }).catch(function () {});
      } else {
        pdf.save(pdfName(currentDoc));
        toast('المشاركة مش مدعومة هنا - نزّل الـPDF وابعته');
      }
    });
  });

  /* settings */
  $('saveSettings').addEventListener('click', function () {
    state.settings.company = $('sCompany').value.trim() || DEFAULTS.settings.company;
    state.settings.owner = $('sOwner').value.trim() || DEFAULTS.settings.owner;
    state.settings.phones = $('sPhones').value.trim() || DEFAULTS.settings.phones;
    state.settings.city = $('sCity').value.trim() || DEFAULTS.settings.city;
    state.settings.line = $('sLine').value.trim() || DEFAULTS.settings.line;
    state.settings.tax = $('sTax').value.trim();
    persist();
    document.querySelector('.topbar-name').textContent = state.settings.company;
    toast('اتحفظت البيانات');
  });

  $('exportBtn').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'smarttech-backup.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  });
  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function () {
    var f = this.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var s = JSON.parse(r.result);
        if (typeof s.seq !== 'number' || !Array.isArray(s.docs)) throw new Error('bad');
        s.settings = Object.assign({}, DEFAULTS.settings, s.settings || {});
        state = s; persist();
        fillSettings(); renderSaved(); renderMeta();
        toast('اترجعت النسخة: ' + s.docs.length + ' مستند');
      } catch (e) { toast('الملف ده مش نسخة احتياطية صح'); }
      $('importFile').value = '';
    };
    r.readAsText(f);
  });
  $('wipeBtn').addEventListener('click', function () {
    if (this.dataset.confirm) {
      state = JSON.parse(JSON.stringify(DEFAULTS));
      persist(); fillSettings(); renderSaved(); renderMeta();
      draft = newDraft();
      ['fClient', 'fPhone', 'fSubject', 'fDiscount', 'fTerms'].forEach(function (id) { $(id).value = ''; });
      $('fTax').value = '';
      renderItemRows(); renderTotals();
      delete this.dataset.confirm; this.textContent = 'مسح كل المستندات والإعدادات';
      toast('اتمسح كل حاجة');
    } else {
      this.dataset.confirm = '1';
      this.textContent = 'متأكد؟ ده هيمسح كل حاجة - اضغط تاني';
      var btn = this;
      setTimeout(function () { delete btn.dataset.confirm; btn.textContent = 'مسح كل المستندات والإعدادات'; }, 4000);
    }
  });
}

function copyText(doc) {
  var text = docText(doc);
  function done() { toast('اتنسخ - ابعته لأي حد'); }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
  } else { legacyCopy(text); done(); }
}
function legacyCopy(text) {
  var ta = document.createElement('textarea');
  ta.value = text; document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

function fillSettings() {
  $('sCompany').value = state.settings.company;
  $('sOwner').value = state.settings.owner;
  $('sPhones').value = state.settings.phones;
  $('sCity').value = state.settings.city;
  $('sLine').value = state.settings.line;
  $('sTax').value = state.settings.tax;
}

/* install prompt */
var deferredInstall = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstall = e;
  $('installBtn').hidden = false;
});
$('installBtn').addEventListener('click', function () {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  deferredInstall = null;
  $('installBtn').hidden = true;
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(function () {});
}

if (location.hash === '#test-a4') {
  openModal({n:12, type:'quotation', client:'شركة النيل للمقاولات', phone:'01000000000', subject:'توريد وتركيب كاميرات', items:[{d:'كاميرا مراقبة 4MP',q:4,p:1500},{d:'جهاز تسجيل DVR 8 قنوات',q:1,p:3200}], discount:500, taxRate:14, terms:'الأسعار سارية لمدة 15 يوماً من تاريخ العرض. الدفع: 50% مقدم و50% عند التسليم.', total:0, date:new Date().toISOString()});
}
if (location.hash === '#test-pdf') {
  $('modal').hidden = false;
  makePdf({n:12, type:'quotation', client:'شركة النيل', phone:'', subject:'', items:[{d:'كاميرا 4MP',q:4,p:1500}], discount:0, taxRate:14, terms:'', total:0, date:new Date().toISOString()}, function (pdf) {
    document.title = 'PDFOK ' + pdf.output('datauristring').length;
    var holder = document.createElement('div');
    holder.id = 'pdfdata';
    holder.textContent = pdf.output('datauristring');
    document.body.appendChild(holder);
  });
}

if (location.hash === '#test-canvas') {
  buildA4({n:12, type:'quotation', client:'شركة النيل للمقاولات', phone:'01000000000', subject:'توريد وتركيب كاميرات', items:[{d:'كاميرا مراقبة 4MP',q:4,p:1500},{d:'جهاز تسجيل DVR 8 قنوات',q:1,p:3200}], discount:500, taxRate:14, terms:'الأسعار سارية 15 يوماً', total:0, date:new Date().toISOString()});
  $('modal').hidden = false;
  html2canvas($('a4'), { scale: 1, backgroundColor: '#ffffff', logging: false }).then(function (canvas) {
    document.body.innerHTML = '';
    canvas.style.width = '794px';
    document.body.appendChild(canvas);
    document.title = 'CANVASOK ' + canvas.width + 'x' + canvas.height;
  }).catch(function (err) { document.title = 'CANVASFAIL ' + err; });
}

/* init */
fillSettings();
$('fTax').value = draft.taxRate;
renderMeta();
renderItemRows();
renderTotals();
renderSaved();
bind();
})();
