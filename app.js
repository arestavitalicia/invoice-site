(function () {
var L = {
  title:'Invoices', photo:'Take a photo', files:'Choose files', hint:'Include the QR code in the photo. The details are filled in from it. Without one, they are read from the text.', recent:'Recently uploaded', none:'No invoices have been uploaded through the site yet.',
  up:'Upload', send:'Accountant', links:'Links', reading:'Reading the invoice', company:'Company', choose:'Choose a company', supplier:'Supplier', nif:'Supplier NIF', date:'Date', doc:'Document no.', total:'Total incl. VAT', vat:'VAT included', cur:'Currency', note:'Note (optional)',
  text:'No QR code here, so the details were read from the text. Compare them with the invoice before you save.', unsure:'The total is not certain. Please check it.',
  code:'Your 6-digit code', codeAgain:'Type your code to go on', codeTwice:'Type it again', codeChoose:'Choose a code', codeChooseHint:'Pick 6 digits that only you know. The site asks for them on a new phone, and again every 30 days.', codeSave:'Save code', codeEnter:'Enter your code', codeEnterHint:'Forgot it? Ask Avi to reset it.', codeDiff:'The two codes are different. Type them again.', open:'Open', show:'Show links', linksLock:'Links are shown only after you type your code.', codeSet:'Code set', codeNone:'No code yet', reset:'Reset code', resetSure:'Reset the code of {n}? They will choose a new one the next time they open their link.',
  wait:'One moment',
  zoom:'Invoice picture, tap to enlarge',
  adjust:'Adjust edges', asPhoto:'Use the photo', asScan:'Use the scan', noedge:'The edges of the paper are not clear, so the whole photo was kept. Tap Adjust edges to crop it.', drag:'Drag the four corners to the corners of the paper.', whole:'Whole photo', turn:'Turn', done:'Done', corner:'Corner {n}, move with the arrow keys', making:'Preparing the scan',
  save:'Save', edit:'Edit', drop:'Remove', saving:'Saving', saved:'Saved in:', toCheck:'Marked in the list for checking', noqr:'No QR code found. Fill in the details, or take a closer photo.', nonif:'This invoice was issued without the company NIF. It will be saved and marked for checking.', other:'The NIF on the invoice is {n}, which is not one of your companies. Check the company. The invoice will be marked for checking.', mismatch:'This invoice was issued to {n}, not to the chosen company.', multi:'This file has {n} invoices. The details are from the first one only. It is better to upload each one as a separate file.', dup:'This invoice seems to be in the list already:', force:'Save anyway', missing:'Some details are missing. Fill in the marked fields.',
  all:'Save {n} ready invoices', newsup:'New supplier. Type the name once and it will be filled in next time.',
  pending:'Invoices not sent yet', month:'Month', nothing:'No invoices are waiting to be sent.', how:'Open the folder in Drive on a computer, choose Download to get one ZIP, and email it to the accountant. Then mark the invoices as sent.', openDir:'Open in Drive', markN:'Mark as sent ({n})', marked:'Marked as sent: {n}.', cancel:'Cancel', older:'Only invoices uploaded through this site appear here. Older ones are in the year folders in Drive.', check:'To check',
  linksHint:'Send each person only their own link. They choose their own code the first time they open it.', copy:'Copy', copied:'Copied', loading:'Loading',
  E:{LOGIN:'Please enter your code again.', BAD_CODE:'Wrong code. Try again.', WEAK_CODE:'Choose 6 digits that are harder to guess, not 123456 or 000000.', WAIT:'Too many wrong codes. Wait 15 minutes and try again.', LOCKED:'This link is locked after too many wrong codes. Ask Avi to reset the code.', DENIED:'You do not have access. Ask Avi for a new link.', WRONG_COMPANY:'This invoice was issued to another company. Choose the right company, or ask Avi to upload it.', TOO_BIG:'The file is larger than 20 MB. Make it smaller and upload it again.', FILE_TYPE:'Only PDF files and images can be uploaded.', MISSING:'Some details are missing, or one of the amounts is not valid.', NOTHING:'There is nothing to send. Refresh the page.', SETUP:'The installation is not finished. Run setup.', X:'That did not work. Check your connection and try again.'}
};
var mem = {}, KEY = (/[#&]k=([0-9a-f]{64})/.exec(location.hash) || [])[1] || '';
if (KEY && KEY !== load('key')) { store('key', KEY); store('sid', ''); }
KEY = KEY || load('key');
var D = null, items = [], seq = 0;
var $ = function (s, r) { return (r || document).querySelector(s); };
function t(k, v) { return L[k].replace(/\{(\w)\}/g, function (_, x) { return v[x]; }); }
function el(tag, a, kids) {
  var n = document.createElement(tag);
  Object.keys(a || {}).forEach(function (k) {
    if (k === 'text') n.textContent = a[k]; else if (k.slice(0, 2) === 'on') n[k] = a[k];
    else if (a[k] === true) n.setAttribute(k, ''); else if (a[k] !== false && a[k] != null) n.setAttribute(k, a[k]);
  });
  (kids || []).forEach(function (c) { if (c) n.append(c); });
  return n;
}
function link(url, text) { return el('a', { href: /^https:/.test(url) ? url : null, target: '_blank', rel: 'noopener' }, [el('bdi', { text: text })]); }
function call(fn) { return ask(fn, '', [].slice.call(arguments, 1)); }
/* Cookies are never sent, so it does not matter which Google accounts are signed in on the phone. */
function ask(fn, pin, args) {
  return fetch(window.INVOICE_API, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ fn: fn, key: KEY, sid: load('sid'), pin: pin, args: args || [] }) })
    .then(function (r) { return r.json(); }).catch(function () { return { e: 'X' }; }).then(function (o) {
      if (!o.e) return o.r;
      if (o.e === 'LOGIN') codeForm(true);
      var x = new Error(L.E[o.e] || L.E.X); x.code = o.e; throw x;
    });
}
function load(k) { try { return localStorage.getItem('inv_' + k) || ''; } catch (e) { return mem[k] || ''; } }
function store(k, v) { mem[k] = v; try { localStorage.setItem('inv_' + k, v); } catch (e) {} }
document.querySelectorAll('[data-t]').forEach(function (n) { n.textContent = L[n.dataset.t]; });
$('#title').textContent = L.title;

/* ---------- text of the invoice: from the PDF itself, or recognised from the picture ---------- */
function linesOf(items) {
  var rows = [];
  items.filter(function (i) { return i.s.trim(); }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (i) {
    var r = rows[rows.length - 1];
    if (r && Math.abs(r.y - i.y) < Math.max(3, i.h * 0.5)) r.i.push(i); else rows.push({ y: i.y, i: [i] });
  });
  return rows.map(function (r) {
    var end = null;
    return r.i.sort(function (a, b) { return a.x - b.x; }).map(function (i) {
      var gap = end == null ? '' : i.x - end > i.h * 1.5 ? '   ' : i.x - end > i.h * 0.12 ? ' ' : ''; end = i.x + i.w; return gap + i.s;
    }).join('');
  });
}
async function pdfLines(page) {
  var vh = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
  return linesOf(tc.items.map(function (i) {
    var p = vh.convertToViewportPoint(i.transform[4], i.transform[5]);
    return { s: i.str, x: p[0], y: p[1], w: i.width, h: i.height || 8 };
  }));
}
/* ---------- finding the details in the text ---------- */
var AMT = /(?:^|[^\d.,])(-?\d{1,3}(?:[ .,]\d{3})+[.,] ?\d{2}|-?\d+ ?[.,] ?\d{2})(?![\d]|[.,]\d)/g;
function amounts(s) {
  var out = [], m; AMT.lastIndex = 0;
  s = s.replace(/(\d[.,]\d)(?= ?(?:€|₪|ILS|EUR|USD))/g, '$10').replace(/((?:₪|ש"ח|€) ?\d+[.,]\d)(?!\d)/g, '$10');
  s = s.replace(/\d+(?:[.,]\d+)?\s?%/g, ' ').replace(/%\s?\d+(?:[.,]\d+)?/g, ' ').replace(/\b\d{1,2}[-\/.]\d{1,2}[-\/.](?:20)?\d\d\b|\b20\d\d[-\/.]\d\d[-\/.]\d\d\b|\b\d\d:\d\d(:\d\d)?\b/g, ' ');
  while ((m = AMT.exec(s))) { var t = m[1].replace(/\s/g, ''); out.push(+(t.slice(0, -3).replace(/[.,]/g, '') + '.' + t.slice(-2))); AMT.lastIndex = m.index + m[0].length; }
  return out;
}
function ptNif(n) { if (!/^[125689]\d{8}$|^3\d{8}$/.test(n)) return false; for (var s = 0, i = 0; i < 8; i++) s += n[i] * (9 - i); var c = 11 - s % 11; return (c > 9 ? 0 : c) === +n[8]; }
var MON = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12 };
function dates(s, today) {
  var out = [], m, r;
  var put = function (y, mo, d, at) { y = +y; if (y < 100) y += 2000; mo = +mo; d = +d; var t = new Date(Date.UTC(y, mo - 1, d)), iso = y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2); if (mo >= 1 && mo <= 12 && t.getUTCDate() === d && y >= 2020 && iso <= today) out.push({ d: iso, at: at }); };
  r = /(?:^|\D)(20\d\d) ?[-\/.] ?(\d\d) ?[-\/.] ?(\d\d)(?!\d)/g; while ((m = r.exec(s))) put(m[1], m[2], m[3], m.index);
  r = /(?:^|[^\d\/.-])(\d{1,2}) ?[-\/.] ?(\d{1,2}) ?[-\/.] ?(20\d\d|\d\d)(?![\d\/.-]*\d)/g; while ((m = r.exec(s))) put(m[3], m[2], m[1], m.index);
  r = /([A-Za-z]{3})[a-zç]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (20\d\d)/g; while ((m = r.exec(s))) if (MON[m[1].toLowerCase()]) put(m[3], MON[m[1].toLowerCase()], m[2], m.index);
  r = /(\d{1,2})[ -](?:de )?([A-Za-z]{3})[a-zç]*\.?[ -](?:de )?(20\d\d)/g; while ((m = r.exec(s))) if (MON[m[2].toLowerCase()]) put(m[3], MON[m[2].toLowerCase()], m[1], m.index);
  return out;
}
function plain(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function guess(lines, suppliers, ownNifs, today) {
  var out = { nif: '', buyer: '', supplier: '', date: '', doc: '', total: '', vat: '', currency: 'EUR' };
  var L = lines.map(function (s) { return s.replace(/\u00a0/g, ' ').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/[\u0000-\u0008\u00ad\u2010-\u2015\u2212\ufffe\uffff]/g, '-'); }), P = L.map(plain), all = L.join('\n'), low = P.join('\n');
  if (!all.trim()) return out;

  // tax numbers
  var ids = [], squeeze = all.replace(/(\d{3})[ .](\d{3})[ .](\d{3})(?!\d)/g, '$1$2$3').replace(/(\d{6}) (\d{3})(?!\d)/g, '$1$2').replace(/(\d{3}) (\d{6})(?!\d)/g, '$1$2');
  (squeeze.match(/(?:^|[^\d])(\d{9})(?!\d)/g) || []).forEach(function (x) { x = x.replace(/\D/g, ''); if (ids.indexOf(x) < 0) ids.push(x); });
  out.buyer = ids.filter(function (x) { return ownNifs.indexOf(x) >= 0; })[0] || '';
  var known = {}; Object.keys(suppliers).forEach(function (k) { known[k.replace(/^PT(?=\d{9}$)/, '')] = suppliers[k]; });
  var up = squeeze.toUpperCase();
  var hit = Object.keys(known).filter(function (k) { return ownNifs.indexOf(k) < 0 && k.length > 7 && (/^\d{9}$/.test(k) ? ids.indexOf(k) >= 0 : up.indexOf(k.toUpperCase()) >= 0); });
  if (hit.length) out.nif = hit.sort(function (a, b) { return up.indexOf(a.toUpperCase()) - up.indexOf(b.toUpperCase()); })[0];
  else {
    var lab = /(?:n\.?i\.?p?\.?[fc]\.?|contribuinte|vat(?: (?:number|no|id|reg))?|matr[ií]cula)[^\d\n]{0,25}(\d{9})(?!\d)/ig, m;
    while (!out.nif && (m = lab.exec(squeeze))) if (ptNif(m[1]) && ownNifs.indexOf(m[1]) < 0) out.nif = m[1];
    if (!out.nif) out.nif = ids.filter(function (x) { return /^5/.test(x) && ptNif(x) && ownNifs.indexOf(x) < 0; })[0] || '';
    if (!out.nif && (m = /\b(?:vat|iva|tax)[^\n]{0,30}?\b((?:IE|ES|FR|DE|NL|LU|EU|IT|BE|GB)[0-9A-Z]{8,12})\b/i.exec(squeeze))) out.nif = m[1].toUpperCase();
  }
  if (known[out.nif]) out.supplier = known[out.nif];
  else {
    var names = Object.keys(suppliers).map(function (k) { return [k, suppliers[k]]; }).filter(function (p) { return p[1].length >= 4; }), best = null;
    names.forEach(function (p) {
      var re = new RegExp('(^|[^a-z0-9])' + plain(p[1]).replace(/[^a-z0-9]+/g, '[^a-z0-9]{0,3}') + '($|[^a-z0-9])'), i = low.search(re);
      if (i >= 0 && (!best || i - p[1].length * 12 < best.i)) best = { i: i - p[1].length * 12, p: p };
    });
    if (!best) {
      // a new supplier: suggest its registered name
      for (var q = 0; q < Math.min(L.length, 60) && !out.supplier; q++) {
        var nm = /([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9&'.\- ]{2,45}?),?[ -]+(?:unipessoal\b|lda\b|limitada\b|s\.? ?a\.?(?=$|[ ,])|limited\b|ltd\b|inc\b|gmbh\b|s\.?l\.?u?\.?(?=$|[ ,])|b\.?v\.?(?=$|[ ,]))/i.exec(L[q]);
        if (nm && !/aresta|atalho|copyright|sistema|processado|software|programa|unipessoal|instalado|\btotal\b/i.test(nm[1]) && (nm[1].match(/[A-Za-zÀ-ÿ]/g) || []).length > nm[1].length * 0.7) out.supplier = nm[1].trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[ \-&.])([a-zà-ÿ])/g, function (_, a, b) { return a + b.toUpperCase(); });
      }
      out.fresh = !!out.supplier;
    }
    if (best) { out.supplier = best.p[1]; if (!out.nif) out.nif = best.p[0].replace(/^PT(?=\d{9}$)/, ''); }
  }

  // date: a labelled one first, never a due date
  var ds = [];
  P.forEach(function (s, i) {
    dates(L[i], today).forEach(function (x) {
      var near = (P[i - 1] || '').slice(0, 60) + ' | ' + s, w = 0, before = s.slice(0, x.at + 1);
      if (/venc|due|validade|expir|valid until|period|entrega|nascim|\bate\b/.test(before.slice(-40))) w -= 6;
      if (/data (?:de |da |do )?(?:emiss|fatura|doc)|date of issue|invoice date|issue date|emitid|emissao|תאריך/.test(near)) w += 4;
      else if (/\bdata\b|\bdate\b|fatura|invoice|תאריך|recibo/.test(near)) w += 2;
      ds.push({ d: x.d, w: w - i * 0.01 });
    });
  });
  ds.forEach(function (x) { x.w += 0.5 * Math.min(4, ds.filter(function (y) { return y.d === x.d; }).length - 1); });
  ds.sort(function (a, b) { return b.w - a.w; }); if (ds[0]) out.date = ds[0].d;

  // document number
  var dm = /\b(FT|FS|FR|FAC|FRD|NC|ND|FTR|FAT|FRCA|FRA)[ .:]{0,2}([A-Z0-9][A-Z0-9.\-_]{0,22} ?[\/-] ?\d{1,15})\b/.exec(all)
    || /(?:invoice (?:number|no\.?|#)|receipt (?:number|no\.?)|n(?:[uú]mero|[.ºo°]*) ?(?:da |de |do )?(?:fatura|factura|documento|doc)|factur[ae] n[.ºo°]*|fatura(?:[- \/]recibo)?(?: \([^)]*\))?(?: n[.ºo°]*)?)[ :#]*([A-Z0-9][A-Z0-9\/\-]*\d[A-Z0-9\/\-]*(?: ?\/ ?\d+)?)/i.exec(all);
  if (!dm) P.some(function (s, i) {
    if (!/invoice no|invoice number|n[.ºo°]* ?(?:da |de )?(?:fatura|documento)/.test(s)) return false;
    var t = (L[i + 1] || '').split(/\s{2,}/).filter(function (x) { return /^[A-Z0-9][A-Z0-9\/-]*\d{4,}$/i.test(x) && !dates(x, today).length; })[0];
    return t && (dm = [t, t]);
  });
  if (dm) out.doc = (dm[2] ? dm[1] + ' ' + dm[2].replace(/ ?([\/-]) ?/, '$1') : dm[1]).trim();
  else if ((dm = /(\d{3,9}) מס' : חשבונית|חשבונית מס[^\d\n]*(\d{3,9})/.exec(all))) out.doc = dm[1] || dm[2];

  // total: labelled lines, supported by the same amount elsewhere (card slip, sum of net and VAT)
  var seen = {}; P.forEach(function (s, i) { amounts(L[i]).forEach(function (a) { seen[a] = (seen[a] || 0) + 1; }); });
  var c = [];
  P.forEach(function (s, i) {
    var w = 0;
    if (/total (?:a pagar|em eur|in eur|do documento|geral|final|fatura|c\/? ?iva|com iva|liquido a pagar)|valor (?:a pagar|total)|a pagar|amount (?:due|paid)|total due|grand total|montante total|total pago|total with tax|לתשלום/.test(s)) w = 9;
    else if (/\b[tl]o[ty]a[l1i]\b|סה"כ|סך הכו?ל|לו?כה ךס/.test(s)) w = 5;
    else if (/\bcompra\b|multibanco|importe|cartao|visa|mastercard|numerario|\bpago\b/.test(s)) w = 2;
    if (!w) return;
    if (/sub-? ?total|total (?:iva|de iva|do iva|imposto|desconto|s\/|sem|liquido(?! a pagar)|iliquido|incid|merc|excl|artigos|taxas?|bruto|unid|qt)|excluding|s\/ ?iva|sem iva|i.{0,3}c.?denc|quantidade|desconto|לפני|הנחה|troco|poupan|troca|saldo/.test(s)) w -= 9;
    if (w <= 0) return;
    var a = amounts(L[i]), k = 0; if (!a.length && !/compra|cartao|visa|master/.test(s)) { if (w < 9 && (s.match(/iva|base|taxa|valor|preco|unit|quant/g) || []).length > 1) return; a = amounts(L[i + 1] || ''); k = 1; }
    a.forEach(function (v, j) { if (v > 0) c.push({ v: v, w: w - k + (j === a.length - 1 ? 0.5 : 0) + Math.min(2, (seen[v] - 1) * 0.7) + (v === Math.max.apply(0, a) ? 0.4 : 0) }); });
  });
  var vals = Object.keys(seen).map(Number).filter(function (v) { return v > 0; });
  c.forEach(function (x) { if (vals.some(function (v) { return v <= x.v * 0.1875 + 0.02 && v >= x.v * 0.03 && seen[+(x.v - v).toFixed(2)]; })) { x.w += 3; x.ok = 1; } });
  c.forEach(function (x) { x.w += c.filter(function (y) { return y !== x && y.v === x.v; }).length * 0.5; });
  c.sort(function (a, b) { return b.w - a.w || b.v - a.v; });
  if (c[0]) { out.total = c[0].v; out.sure = !!c[0].ok || seen[c[0].v] > 1; }

  // VAT: only when it fits the total
  if (out.total !== '') {
    var vs = [], sums = Object.keys(seen).map(Number);
    P.forEach(function (s, i) {
      if (!/\biva\b|\bvat\b|\btva\b|imposto|\bi\.v\.a|tax\b|taxa|מע"מ|^\W*(?:23|13|6)[.,]?0{0,2} ?%/.test(s)) return;
      amounts(L[i]).forEach(function (v) {
        if (v < 0 || v > out.total * 0.1875 + 0.02) return;
        var net = +(out.total - v).toFixed(2), w = v > 0 && seen[net] ? 5 : 0;
        [0.23, 0.13, 0.06, 0.18, 0.22, 0.16].forEach(function (r) { if (v > 0 && Math.abs(out.total - out.total / (1 + r) - v) < 0.015) w = Math.max(w, 4); });
        if (/total|valor/.test(s)) w += 1;
        if (v === 0 && /0 ?%|reverse|isen/.test(s)) w += 1.5;
        if (w) vs.push({ v: v, w: w });
      });
    });
    vs.sort(function (a, b) { return b.w - a.w || b.v - a.v; }); if (vs[0] && vs[0].w >= 1.5) out.vat = vs[0].v;
  }
  if (/₪|ש"ח|\bILS\b|\bNIS\b/.test(all) && !/€|\bEUR\b/.test(all)) out.currency = 'ILS';
  return out;
}
/* ---------- reading ---------- */
ZXingWASM.prepareZXingModule({ overrides: { locateFile: function (p) { return 'vendor/' + p; } } });
var pdfReady = null;
function pdfLib() {
  if (!pdfReady) { pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; pdfReady = Promise.resolve(pdfjsLib); }
  return pdfReady;
}
function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }
function shrink(src, w, h, max) {
  var k = Math.min(1, max / Math.max(w, h)), c = canvasOf(w * k, h * k), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height); return c;
}
async function qrs(c) {
  var out = [], sizes = [Math.max(c.width, c.height), 2200, 1300];
  for (var i = 0; i < sizes.length && !out.length; i++) {
    if (i && sizes[i] >= sizes[0]) continue;
    var s = i ? shrink(c, c.width, c.height, sizes[i]) : c;
    var res = await ZXingWASM.readBarcodes(s.getContext('2d').getImageData(0, 0, s.width, s.height), { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 10 });
    out = res.map(function (r) { return r.text; }).filter(function (x) { return /^A:[^*]+\*B:/.test(x); });
  }
  return out;
}
function parseQR(s) {
  var f = {}; s.split('*').forEach(function (p) { var i = p.indexOf(':'); if (i > 0) f[p.slice(0, i)] = p.slice(i + 1).trim(); });
  var neg = f.D === 'NC' ? -1 : 1, d = /^(\d{4})(\d\d)(\d\d)$/.exec(f.F || '');
  return { qr: true, nif: f.A, buyer: f.B || '', type: f.D || '', date: d ? d[1] + '-' + d[2] + '-' + d[3] : '', doc: f.G || '',
    vat: f.N ? String(neg * Math.abs(+f.N)) : '', total: f.O ? String(neg * Math.abs(+f.O)) : '', currency: 'EUR' };
}
var OCR = new URL('vendor/ocr/', location.href.split('#')[0]).href, ocrReady = null;
var simd = WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
function ocrLines(canvas) {
  if (!ocrReady) ocrReady = new Promise(function (ok, no) {
    var s = document.createElement('script'); s.src = OCR + 'tesseract.min.js'; s.onload = ok; s.onerror = no; document.head.append(s);
  }).then(function () {
    return Tesseract.createWorker('por', 1, { workerPath: OCR + 'worker.min.js', workerBlobURL: false, corePath: OCR + (simd ? 'tesseract-core-simd-lstm.js' : 'tesseract-core-lstm.js'), langPath: OCR.slice(0, -1) });
  }).catch(function (e) { ocrReady = null; throw e; });
  var late = new Promise(function (_, no) { setTimeout(function () { no(new Error('slow')); }, 60000); });
  return Promise.race([ocrReady.then(function (w) { return w.recognize(canvas); }), late]).then(function (r) { return r.data.text.split('\n').filter(function (x) { return x.trim(); }); });
}
function applyText(it, lines) {
  var now = new Date(), today = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
  var g = guess(lines, D.suppliers, D.companies.map(function (c) { return c.nif; }), today), v = it.inv, first = !it.read;
  ['nif', 'buyer', 'supplier', 'date', 'doc', 'total', 'vat'].forEach(function (k) { if (v[k] === '' && g[k] !== '') { v[k] = String(g[k]); it.read = true; if (k === 'total') it.unsure = !g.sure; } });
  if (first) v.currency = g.currency;
}
function b64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result.split(',')[1]); }; r.onerror = no; r.readAsDataURL(blob); }); }
async function readFile(it) {
  var f = it.file, codes = [], first, lines = [], pages = [];
  if (it.mime === 'application/pdf') {
    var lib = await pdfLib(), task = lib.getDocument({ data: await f.arrayBuffer() }), pdf = await task.promise;
    for (var p = 1; p <= Math.min(pdf.numPages, 15); p++) {
      var pg = await pdf.getPage(p), v = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(3, 3000 / Math.max(v.width, v.height)) });
      var c = canvasOf(vp.width, vp.height); await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      first = first || c; codes = codes.concat(await qrs(c));
      if (p <= 3) lines = lines.concat(await pdfLines(pg));
      if (p <= 2) pages.push(c);
    }
    task.destroy();
  } else {
    first = await photo(f); codes = await qrs(first); await tick();
    var got = null; try { got = Scan.find(first); } catch (e) { console.warn('edges', e); }
    it.scan = { found: got, corners: got && got.sure ? got.corners : Scan.WHOLE, mask: got && got.sure ? got : null, turn: 0, on: true };
    it.scan.vague = !it.scan.mask && !paperOnly(first);
    var page = await makeFile(it, first); it.thumb = small(page);
    if (!codes.length && it.scan.mask) codes = await qrs(page);
    pages.push(page);
  }
  if (first && !it.thumb) it.thumb = small(first);
  codes = codes.filter(function (x, i) { return codes.indexOf(x) === i; });
  if (codes.length) { Object.assign(it.inv, parseQR(codes[0])); it.count = codes.length; it.inv.multi = codes.length > 1; return; }
  if (lines.join('').length > 80) applyText(it, lines);
  if (!it.inv.date || it.inv.total === '') {
    lines = [];
    for (var k = 0; k < pages.length; k++) lines = lines.concat(await ocrLines(shrink(pages[k], pages[k].width, pages[k].height, 2600)));
    applyText(it, lines);
    // faint print is sometimes clearer in the photo itself
    if (it.scan && (!it.inv.date || it.inv.total === '')) applyText(it, await ocrLines(shrink(first, first.width, first.height, 2600)));
  }
}
function tick() { return new Promise(function (ok) { setTimeout(ok, 30); }); }
function small(c) { return shrink(c, c.width, c.height, 1100).toDataURL('image/jpeg', .7); }
async function photo(f) {
  var url = URL.createObjectURL(f), img = new Image(); img.src = url;
  try { await img.decode(); return shrink(img, img.naturalWidth, img.naturalHeight, 4096); } finally { URL.revokeObjectURL(url); }
}
/* A picture that is already a clean page, such as a screenshot of an invoice, has a white frame. */
function paperOnly(c) {
  var s = shrink(c, c.width, c.height, 200), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data, on = 0, all = 0;
  for (var y = 0; y < s.height; y++) for (var x = 0; x < s.width; x++) if (x < 4 || y < 4 || x >= s.width - 4 || y >= s.height - 4) { var i = (y * s.width + x) * 4; all++; if (Math.min(d[i], d[i + 1], d[i + 2]) > 235) on++; }
  return on > all * 0.85;
}
/* The file that will be saved: a PDF that looks scanned, or the photo itself. */
async function makeFile(it, src) {
  var s = it.scan;
  if (s.on) try {
    var c = Scan.render(src, { corners: s.corners, mask: s.mask, trim: s.corners !== Scan.WHOLE, turn: s.turn, max: 2400 });
    it.blob = await Scan.pdf(c); it.mime = 'application/pdf'; return c;
  } catch (e) { console.warn('scan', e); s.on = false; }
  it.blob = it.file; it.mime = it.file.type;
  if (it.file.size > 1.5e6 || Math.max(src.width, src.height) > 2600) { it.blob = await new Promise(function (ok) { shrink(src, src.width, src.height, 2400).toBlob(ok, 'image/jpeg', .85); }); it.mime = 'image/jpeg'; }
  return src;
}
async function redo(it) {
  it.work = true; it.edges = null; it.err = ''; draw(it); await tick();
  try { it.thumb = small(await makeFile(it, await photo(it.file))); } catch (e) { it.err = L.E.X; }
  it.work = false; draw(it);
}
async function openEdges(it) {
  it.work = true; draw(it); await tick();
  try { var c = await photo(it.file); it.edges = { pic: shrink(c, c.width, c.height, 1400), pts: (it.scan.corners !== Scan.WHOLE ? it.scan.corners : it.scan.found ? it.scan.found.corners : [[.08, .08], [.92, .08], [.92, .92], [.08, .92]]).map(function (p) { return p.slice(); }), turn: it.scan.turn }; } catch (e) { it.err = L.E.X; }
  it.work = false; draw(it); var n = $('#s' + it.id); if (n) n.scrollIntoView({ block: 'start' });
}
/* The photo with four corners to drag. A round glass shows the spot under the finger. */
function edgeBox(it) {
  var e = it.edges, NS = 'http://www.w3.org/2000/svg', pic = e.pic, W = pic.width, H = pic.height, svg = document.createElementNS(NS, 'svg'), poly = document.createElementNS(NS, 'polygon');
  if (!e.url) e.url = pic.toDataURL('image/jpeg', .75);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.append(poly);
  var glass = canvasOf(220, 220); glass.className = 'glass'; glass.hidden = true;
  var box = el('div', { class: 'edges' }, [el('img', { src: e.url, alt: '', draggable: 'false' }), svg, glass]), dots = [];
  var show = function () { poly.setAttribute('points', e.pts.map(function (p) { return p[0] * W + ',' + p[1] * H; }).join(' ')); dots.forEach(function (d, i) { d.style.left = e.pts[i][0] * 100 + '%'; d.style.top = e.pts[i][1] * 100 + '%'; }); };
  var look = function (p) {
    var x = glass.getContext('2d'), r = W * 0.09; x.fillStyle = '#000'; x.fillRect(0, 0, 220, 220); x.drawImage(pic, p[0] * W - r, p[1] * H - r, 2 * r, 2 * r, 0, 0, 220, 220);
    x.strokeStyle = '#1F4FD8'; x.lineWidth = 3; x.beginPath(); x.moveTo(110, 85); x.lineTo(110, 135); x.moveTo(85, 110); x.lineTo(135, 110); x.stroke();
    var b = box.getBoundingClientRect(), gx = p[0] * b.width - 55, gy = p[1] * b.height - 150; if (b.top + gy < 4) { gy += 95; gx += p[0] < 0.5 ? 100 : -100; }
    glass.style.left = Math.max(-10, Math.min(b.width - 100, gx)) + 'px'; glass.style.top = gy + 'px'; glass.hidden = false;
  };
  var set = function (i, x, y) { e.pts[i] = [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]; show(); };
  [0, 1, 2, 3].forEach(function (i) {
    var d = el('button', { type: 'button', class: 'dot', 'aria-label': t('corner', { n: i + 1 }) }), hold = null;
    d.onpointerdown = function (ev) { ev.preventDefault(); d.focus({ preventScroll: true }); d.setPointerCapture(ev.pointerId); var b = box.getBoundingClientRect(); hold = { dx: e.pts[i][0] - (ev.clientX - b.left) / b.width, dy: e.pts[i][1] - (ev.clientY - b.top) / b.height }; look(e.pts[i]); };
    d.onpointermove = function (ev) { if (!hold) return; var b = box.getBoundingClientRect(); set(i, (ev.clientX - b.left) / b.width + hold.dx, (ev.clientY - b.top) / b.height + hold.dy); look(e.pts[i]); };
    d.onpointerup = d.onpointercancel = function () { hold = null; glass.hidden = true; };
    d.onkeydown = function (ev) { var m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!m) return; ev.preventDefault(); set(i, e.pts[i][0] + m[0] * .005, e.pts[i][1] + m[1] * .005); };
    dots.push(d); box.append(d);
  });
  show();
  var use = function (pts) { var s = it.scan; s.corners = pts; s.mask = null; s.vague = false; s.on = true; redo(it); };
  return el('div', {}, [el('p', { class: 'hint', text: L.drag }), box, el('div', { class: 'acts' }, [
    el('button', { class: 'btn main', text: L.done, onclick: function () { var same = it.scan.found && it.scan.mask && JSON.stringify(e.pts) === JSON.stringify(it.scan.corners); if (same) { it.edges = null; draw(it); } else use(Scan.order(e.pts.map(function (p) { return [p[0] * W, p[1] * H]; })).map(function (p) { return [p[0] / W, p[1] / H]; })); } }),
    el('button', { class: 'btn', text: L.whole, onclick: function () { use(Scan.WHOLE); } }),
    el('button', { class: 'btn', text: L.cancel, onclick: function () { it.edges = null; draw(it); } })])]);
}
async function add(files) {
  var fresh = [].map.call(files, function (f) {
    var it = { id: ++seq, file: f, blob: f, mime: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : ''), state: 'reading', count: 0, company: '',
      inv: { qr: false, nif: '', buyer: '', type: '', date: '', doc: '', vat: '', total: '', currency: 'EUR', supplier: '', note: '' } };
    items.push(it); return it;
  });
  draw();
  for (var i = 0; i < fresh.length; i++) {
    var it = fresh[i];
    if (!/^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/.test(it.mime)) { it.state = 'dead'; it.err = L.E.FILE_TYPE; draw(it); continue; }
    if (it.file.size > 2e7) { it.state = 'dead'; it.err = L.E.TOO_BIG; draw(it); continue; }
    try { await readFile(it); } catch (e) { console.warn('read', e); }
    var v = it.inv, own = D.companies.filter(function (c) { return c.nif === v.buyer; })[0];
    it.company = own ? own.id : D.companies.length === 1 ? D.companies[0].id : '';
    v.supplier = D.suppliers[v.nif] || D.suppliers['PT' + v.nif] || v.supplier || ''; it.newsup = v.qr && !v.supplier;
    it.state = 'open'; it.edit = !v.qr || !ready(it); draw(it); check(it);
  }
}
function ready(it) { var v = it.inv; return !!(it.company && v.supplier.trim() && v.date && v.total !== '' && isFinite(+v.total)); }
async function check(it) {
  if (!ready(it) || it.state !== 'open') return;
  try { var d = await call('check', it.company, it.inv); if (it.state === 'open' && (it.err || !!d !== !!it.dup)) { it.dup = d; it.err = ''; draw(it); } } catch (e) { if (e.code === 'WRONG_COMPANY' && it.state === 'open') { it.err = e.message; draw(it); } }
}
async function save(it, force) {
  if (it.work || it.edges) return;
  if (!ready(it)) { it.edit = true; it.tried = true; draw(it); return; }
  it.state = 'saving'; it.err = ''; draw(it);
  try {
    var r = await call('upload', it.company, Object.assign({}, it.inv, { read: !!it.read, force: !!force }), { name: it.file.name, mime: it.mime, data: await b64(it.blob) });
    if (r.dup) { it.dup = r.dup; it.state = 'open'; }
    else { it.state = 'done'; it.res = r; if (it.inv.nif) D.suppliers[it.inv.nif] = it.inv.supplier; D.recent.unshift({ name: r.name, url: r.url, state: r.state, company: r.company }); recent(); }
  } catch (e) { it.state = 'open'; it.err = e.message; }
  draw(it);
}

/* ---------- drawing ---------- */
function field(it, k, label, a, wide) {
  var i = el(a && a.options ? 'select' : 'input', Object.assign({ name: k }, a && a.options ? {} : a), (a && a.options || []).map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
  var box = k === 'company' ? it : it.inv; i.value = box[k];
  var need = { company: 1, supplier: 1, date: 1, total: 1 }[k], w = el('label', { class: 'f' + (wide ? ' wide' : '') }, [label, i]);
  var mark = function () { w.classList.toggle('miss', !!need && !String(box[k]).trim()); }; mark();
  i.oninput = function () { box[k] = i.type === 'text' && i.inputMode === 'decimal' ? i.value.replace(',', '.').trim() : i.value; mark(); allBtn(); };
  i.onchange = function () { it.dup = null; if (k === 'company') draw(it); check(it); };
  return w;
}
function money(v) { return (v.currency === 'ILS' ? '₪' : '€') + (+v.total).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function slip(it) {
  var v = it.inv, co = D.companies.filter(function (c) { return c.id === it.company; })[0], k = [], busy = it.state === 'saving' || it.work;
  var remove = function () { items = items.filter(function (x) { return x !== it; }); draw(); };
  var sum = el('div', { class: 'sum' });
  if (it.state === 'reading') sum.append(el('div', { class: 'sup', text: L.reading }), el('div', { class: 'meta' }, [el('bdi', { text: it.file.name })]));
  else {
    if (v.total !== '' && isFinite(+v.total)) sum.append(el('div', { class: 'amount' }, [el('bdi', { dir: 'ltr', text: money(v) })]));
    sum.append(el('div', { class: 'sup' }, [el('bdi', { text: v.supplier || v.nif || it.file.name })]));
    sum.append(el('div', { class: 'meta' }, [el('bdi', { text: [v.date.split('-').reverse().join('/'), v.doc].filter(Boolean).join(', ') })]));
    if (co) sum.append(el('div', { class: 'meta' }, [el('bdi', { text: co.name })]));
  }
  k.push(el('div', { class: 'top' }, [it.thumb ? el('img', { class: 'thumb' + (it.big ? ' big' : ''), src: it.thumb, alt: L.zoom, title: L.zoom, onclick: function () { it.big = !it.big; draw(it); } }) : el('div', { class: 'thumb' }), sum]));
  var msg = function (text, cls, kid) { k.push(el('p', { class: 'msg ' + (cls || '') }, [text, kid])); };
  if (it.edges) { k.length = 0; k.push(edgeBox(it)); return el('article', { class: 'slip', id: 's' + it.id }, k); }
  if (it.scan && (it.state === 'open' || busy)) {
    k.push(el('div', { class: 'tools' }, it.work ? [el('span', { text: L.making })] : [
      el('button', { class: 'lk', disabled: busy, text: L.adjust, onclick: function () { openEdges(it); } }),
      it.scan.on ? el('button', { class: 'lk', disabled: busy, text: L.turn, onclick: function () { it.scan.turn++; redo(it); } }) : null,
      el('button', { class: 'lk', disabled: busy, text: it.scan.on ? L.asPhoto : L.asScan, onclick: function () { it.scan.on = !it.scan.on; redo(it); } })]));
    if (it.scan.vague && it.scan.on && !it.work) msg(L.noedge);
  }
  if (it.err) msg(it.err, 'bad');
  if (it.state === 'done') {
    msg(L.saved, 'ok', link(it.res.url, it.res.path));
    if (it.res.state === 'A verificar') k.push(el('p', { class: 'meta', text: L.toCheck }));
  }
  if (it.state === 'open' || busy) {
    if (!v.qr) { msg(it.read ? L.text : L.noqr); if (it.unsure) msg(L.unsure); }
    else if (v.buyer === '999999990') msg(L.nonif);
    else if (!D.companies.some(function (c) { return c.nif === v.buyer; })) msg(t('other', { n: v.buyer || '?' }));
    else if (co && co.nif !== v.buyer) msg(t('mismatch', { n: v.buyer }));
    if (it.count > 1) msg(t('multi', { n: it.count }));
    if (it.newsup) msg(L.newsup);
    if (it.tried && !ready(it)) msg(L.missing, 'bad');
    if (it.dup) msg(L.dup + ' ', 'bad', link(it.dup.url, it.dup.name));
    if (it.edit) {
      var g = el('div', { class: 'grid' }), num = { type: 'text', inputmode: 'decimal', class: 'ltr' }, ltr = { type: 'text', class: 'ltr', autocomplete: 'off' };
      if (D.companies.length > 1) g.append(field(it, 'company', L.company, { options: [['', L.choose]].concat(D.companies.map(function (c) { return [c.id, c.name]; })) }, true));
      g.append(field(it, 'supplier', L.supplier, { type: 'text', dir: 'auto', list: 'sup', autocomplete: 'off' }, true), field(it, 'date', L.date, { type: 'date' }), field(it, 'total', L.total, num),
        field(it, 'vat', L.vat, num), field(it, 'currency', L.cur, { options: [['EUR', '€ EUR'], ['ILS', '₪ ILS']] }), field(it, 'nif', L.nif, ltr), field(it, 'doc', L.doc, ltr), field(it, 'note', L.note, { type: 'text', dir: 'auto' }, true));
      k.push(g);
    }
    k.push(el('div', { class: 'acts' }, [
      el('button', { class: 'btn main', disabled: busy, text: busy ? L.saving : it.dup ? L.force : L.save, onclick: function () { save(it, !!it.dup); } }),
      it.edit ? null : el('button', { class: 'btn', disabled: busy, text: L.edit, onclick: function () { it.edit = true; draw(it); } }),
      el('button', { class: 'btn', disabled: busy, text: L.drop, onclick: remove })]));
  }
  if (it.state === 'dead') k.push(el('div', { class: 'acts' }, [el('button', { class: 'btn', text: L.drop, onclick: remove })]));
  var n = el('article', { class: 'slip', id: 's' + it.id }, k);
  if (busy) n.querySelectorAll('input,select').forEach(function (i) { i.disabled = true; });
  return n;
}
function draw(it) {
  var old = it && $('#s' + it.id);
  if (old) { var n = slip(it); n.style.animation = 'none'; old.replaceWith(n); } else $('#queue').replaceChildren.apply($('#queue'), items.map(slip));
  allBtn();
}
function good() { return items.filter(function (i) { return i.state === 'open' && !i.work && !i.edges && ready(i) && !i.dup && !i.err && !(i.read && i.edit); }); }
function allBtn() { var n = good().length, b = $('#all'); b.hidden = n < 2; b.textContent = t('all', { n: n }); }
$('#all').onclick = async function () { var g = good(); this.disabled = true; for (var i = 0; i < g.length; i++) await save(g[i]); this.disabled = false; };
function recent() {
  $('#recent').replaceChildren.apply($('#recent'), D.recent.length ? D.recent.slice(0, 10).map(function (r) {
    var c = D.companies.filter(function (x) { return x.id === r.company; })[0];
    return el('li', {}, [link(r.url, r.name), el('small', { text: c.name + (r.state === 'A verificar' ? ', ' + L.toCheck : '') })]);
  }) : [el('li', { text: L.none })]);
}
['#cam', '#fil'].forEach(function (s) { $(s).onchange = function () { if (D && this.files.length) add([].slice.call(this.files)); this.value = ''; }; });

/* ---------- owner only ---------- */
function tab(id) { ['up', 'send', 'links'].forEach(function (x) { $('#t-' + x).hidden = x !== id; }); [].forEach.call($('#tabs').children, function (b) { b.setAttribute('aria-selected', b.dataset.id === id); }); only(id); if (id === 'send') sendTab(); if (id === 'links') linksTab(); }
function sendTab() {
  var box = $('#t-send'), list = el('div'), say = function (n, text, cls) { n.replaceChildren(el('p', { class: 'msg ' + cls, text: text })); };
  var sel = el('select', { class: 'line', 'aria-label': L.company }, D.companies.map(function (c) { return el('option', { value: c.id, text: c.name }); }));
  box.replaceChildren(el('h2', { text: L.pending }), sel, list, el('p', { class: 'hint', text: L.older }));
  sel.onchange = function () { show(); }; show();
  function show(top) {
    var c = D.companies.filter(function (x) { return x.id === sel.value; })[0];
    if (!top) list.replaceChildren(el('p', { class: 'hint', text: L.loading }));
    call('unsent', c.id).then(function (got) {
      var rows = got.rows;
      if (sel.value !== c.id) return;
      if (!rows.length) { list.replaceChildren.apply(list, [top, el('p', { class: 'hint', text: L.nothing })].filter(Boolean)); return; }
      var ms = rows.map(function (r) { return r.month; }).filter(function (m, i, a) { return a.indexOf(m) === i; }).sort().reverse();
      var pick = el('select', { class: 'line', 'aria-label': L.month }, ms.map(function (m) { return el('option', { value: m, text: m.split('-').reverse().join('/') }); }));
      var ul = el('ul', { class: 'list', style: 'margin-top:12px' }), act = el('div');
      var chosen = function () { return [].map.call(ul.querySelectorAll('input:checked'), function (i) { return i.value; }); };
      var count = function () {
        var n = chosen().length, dir = got.folders[pick.value];
        act.replaceChildren(el('p', { class: 'hint', text: L.how }), el('div', { class: 'acts' }, [
          dir ? el('a', { class: 'btn main', style: 'text-decoration:none', href: dir, target: '_blank', rel: 'noopener', text: L.openDir }) : null,
          el('button', { class: 'btn', disabled: !n, text: t('markN', { n: n }), onclick: function () {
            this.disabled = true;
            call('markSent', c.id, chosen()).then(function (n) { show(el('p', { class: 'msg ok', text: t('marked', { n: n }) })); }, function (e) { say(act, e.message, 'bad'); });
          } })]));
      };
      var fill = function () {
        ul.replaceChildren.apply(ul, rows.filter(function (r) { return r.month === pick.value; }).map(function (r) {
          var x = el('input', { type: 'checkbox', value: r.id }); x.checked = true; x.onchange = count;
          return el('li', {}, [el('label', {}, [x, el('span', {}, [link(r.url, r.name), r.state === 'A verificar' ? el('small', { dir: 'auto', text: L.check + (r.note ? ': ' + r.note : '') }) : null])])]);
        })); count();
      };
      pick.onchange = fill; fill(); list.replaceChildren.apply(list, [top, el('div', { style: 'height:10px' }), pick, ul, act].filter(Boolean));
    }, function (e) { say(list, e.message, 'bad'); });
  }
}
/* Asks for the personal code again before a sensitive step. */
function withCode(box, label, run, text, cancel) {
  var i = codeBox(L.code), err = el('div');
  var go = el('button', { class: 'btn main', text: label, onclick: function () {
    go.disabled = no.disabled = true; err.replaceChildren(el('p', { class: 'hint', text: L.wait }));
    run(i.value).catch(function (e) { go.disabled = no.disabled = false; i.value = ''; err.replaceChildren(el('p', { class: 'msg bad', text: e.message })); });
  } });
  var no = el('button', { class: 'btn', text: L.cancel, onclick: function () { box.replaceChildren(); if (cancel) cancel(); } });
  box.replaceChildren(el('div', { class: 'ask' }, [text ? el('p', { class: 'msg', text: text }) : null, el('label', { class: 'f' }, [L.codeAgain, i]), err, el('div', { class: 'acts' }, [go, no])]));
  i.focus();
}
function codeBox(label, fresh) { return el('input', { class: 'line ltr code', type: 'password', inputmode: 'numeric', maxlength: 6, autocomplete: fresh ? 'new-password' : 'current-password', 'aria-label': label }); }
function linksTab(people) {
  var box = $('#t-links');
  if (!people) { box.replaceChildren(el('p', { class: 'hint', text: L.linksLock })); var a = el('div'); box.append(a); withCode(a, L.show, function (pin) { return ask('links', pin).then(linksTab); }, '', function () { tab('up'); }); return; }
  box.replaceChildren(el('p', { class: 'msg', text: L.linksHint }), el('ul', { class: 'list', style: 'margin-top:16px' }, people.map(function (l) {
    var i = el('input', { class: 'line ltr', readonly: true, 'aria-label': l.name }), more = el('div'); i.value = l.url;
    return el('li', {}, [el('b', { text: l.name }), el('small', { text: l.companies.join(', ') + '. ' + (l.hasCode ? L.codeSet : L.codeNone) }), i, el('div', { class: 'acts' }, [el('button', { class: 'btn', text: L.copy, onclick: function () {
      var b = this; i.select(); var done = function () { b.textContent = L.copied; };
      (navigator.clipboard ? navigator.clipboard.writeText(l.url) : Promise.reject()).then(done, function () { if (document.execCommand('copy')) done(); });
    } }), l.hasCode && !l.self ? el('button', { class: 'btn', text: L.reset, onclick: function () { withCode(more, L.reset, function (pin) { return ask('resetCode', pin, [l.id]).then(linksTab); }, t('resetSure', { n: l.name })); } }) : null]), more]);
  })));
}
function only(id) { ['code', 'up', 'send', 'links'].forEach(function (x) { $('#t-' + x).hidden = x !== id; }); }
function fail(m) { $('#who').textContent = ''; only(''); $('#tabs').hidden = true; $('#fatal').hidden = false; $('#fatal').textContent = m; }
/* First visit: choose a code. A new phone, or after 30 days: type it. */
function codeForm(known, name) {
  var a = codeBox(L.code, !known), b = known ? null : codeBox(L.codeTwice, true), err = el('div');
  var send = function (ev) {
    ev.preventDefault();
    if (b && a.value !== b.value) { err.replaceChildren(el('p', { class: 'msg bad', text: L.codeDiff })); return; }
    go.disabled = true;
    ask(known ? 'login' : 'setCode', a.value).then(function (r) { store('sid', r.sid); if (D) { $('#tabs').hidden = !D.admin; if (D.admin) tab('up'); else only('up'); } else start(); }, function (e) {
      go.disabled = false; a.value = ''; if (b) b.value = ''; err.replaceChildren(el('p', { class: 'msg bad', text: e.message }));
    });
  };
  var go = el('button', { class: 'btn main', type: 'submit', text: known ? L.open : L.codeSave });
  $('#tabs').hidden = true; only('code'); if (name) $('#who').textContent = name;
  $('#t-code').replaceChildren(el('form', { onsubmit: send }, [el('h2', { text: known ? L.codeEnter : L.codeChoose }), el('p', { class: 'hint', text: known ? L.codeEnterHint : L.codeChooseHint }), el('label', { class: 'f' }, [L.code, a]), b ? el('label', { class: 'f' }, [L.codeTwice, b]) : null, err, el('div', { class: 'acts' }, [go])]));
}
function start() {
  $('#who').textContent = L.loading;
  call('init').then(function (d) {
    D = d; $('#who').textContent = d.name; recent();
    document.body.append(el('datalist', { id: 'sup' }, Object.keys(d.suppliers).map(function (k) { return d.suppliers[k]; }).filter(function (s, i, a) { return a.indexOf(s) === i; }).map(function (s) { return el('option', { value: s }); })));
    if (d.admin) { $('#tabs').hidden = false; $('#tabs').replaceChildren.apply($('#tabs'), ['up', 'send', 'links'].map(function (x) { return el('button', { role: 'tab', 'data-id': x, text: L[x], onclick: function () { tab(x); } }); })); tab('up'); } else only('up');
  }, function (e) { if (e.code !== 'LOGIN') fail(e.message); });
}
window.addEventListener('hashchange', function () { location.reload(); });
if (!KEY) fail(L.E.DENIED);
else { $('#who').textContent = L.loading; ask('hello').then(function (h) { if (h.hasCode && load('sid')) start(); else codeForm(h.hasCode, h.name); }, function (e) { fail(e.message); }); }
})();
