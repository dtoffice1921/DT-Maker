// Công thức trong tệp Word (OMML) -> chuỗi có dấu ngoặc riêng -> hiện lên màn hình như trong đề, không cần mạng.
//
// Trong chuỗi, một công thức có cấu trúc ghi thành  OPEN + loại + phần 1 + SEP + phần 2 + ... + CLOSE :
//   i chữ nghiêng | v có dấu trên đầu: chữ, dấu | f phân số: tử, mẫu | r căn: biểu thức, bậc
//   s chỉ số: gốc, dưới, trên | n tổng, tích phân...: kí hiệu, dưới, trên | d ngoặc: mở, đóng, trong ngoặc
//   l chữ ghi trên hay dưới: gốc, dưới, trên | m nhiều dòng (hệ, ma trận): số cột, ô 1, ô 2...
// Bốn dấu này nằm ở vùng kí tự riêng của Unicode nên không lẫn với chữ của đề.
export const OPEN = '\ue010', SEP = '\ue011', CLOSE = '\ue012';
const box = (k, ...a) => OPEN + k + a.join(SEP) + CLOSE;
// Dấu độ và dấu phẩy trên vốn đã nằm cao nên không nâng thêm.
export const script = (base, sub, sup) => (!sub && /^[°′″]$/.test(sup) ? base + sup : sub || sup ? box('s', base, sub, sup) : base);

// ------------------------------------------------------------------ đọc XML

// Duyệt từng thẻ và từng đoạn chữ. Không dựa vào cách viết cụ thể (<w:tab/>, <w:tab />, <w:tab></w:tab>, thứ tự
// thuộc tính...), vì tệp có thể đã được Word hay phần mềm khác lưu lại.
const TAG = /<(\/?)([A-Za-z_][\w:.-]*)((?:[^<>"'/]|"[^"]*"|'[^']*'|\/(?!>))*)(\/?)>|<[?!][^>]*>|([^<]+)/g;
export const unesc = (s) => (s.includes('&') ? s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16)))
  .replace(/&amp;/g, '&') : s);
export function attr(a, name) {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(a || '');
  return m ? unesc(m[1] ?? m[2]) : undefined;
}
// on: { open(tên, thuộc tính), close(tên), text(chữ) }; thẻ tự đóng gọi cả open và close.
export function scan(xml, on) {
  TAG.lastIndex = 0;
  for (let m; (m = TAG.exec(xml));) {
    if (m[5] !== undefined) on.text(m[5]);
    else if (m[2] === undefined) continue;
    else if (m[1]) on.close(m[2]);
    else { on.open(m[2], m[3]); if (m[4]) on.close(m[2]); }
  }
}

// ------------------------------------------------------------------ kí hiệu

// Phông Symbol cũ: chữ cái ứng với chữ Hi Lạp và dấu toán.
const SYMBOL = {
  ...Object.fromEntries([...'ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ'].map((c, i) => [0x41 + i, c])),
  ...Object.fromEntries([...'αβχδεφγηιϕκλμνοπθρστυϖωξψζ'].map((c, i) => [0x61 + i, c])),
  0x2a: '∗', 0x2d: '−', 0x40: '≅', 0x5e: '⊥', 0x7e: '∼', 0xa2: '′', 0xa3: '≤', 0xa5: '∞', 0xab: '↔', 0xac: '←', 0xad: '↑', 0xae: '→', 0xaf: '↓',
  0xb0: '°', 0xb1: '±', 0xb2: '″', 0xb3: '≥', 0xb4: '×', 0xb5: '∝', 0xb6: '∂', 0xb7: '•', 0xb8: '÷', 0xb9: '≠', 0xba: '≡', 0xbb: '≈', 0xbc: '…',
  0xc7: '∩', 0xc8: '∪', 0xc9: '⊃', 0xcc: '⊂', 0xce: '∈', 0xcf: '∉', 0xd0: '∠', 0xd1: '∇', 0xd5: '∏', 0xd6: '√', 0xd7: '⋅', 0xdb: '⇔', 0xdc: '⇐', 0xde: '⇒',
  0xe5: '∑', 0xf2: '∫',
};
export function symbolChar(code) {
  const c = code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code;
  return SYMBOL[c] || (c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '·');
}
// Chữ của đề: bỏ kí tự trùng dấu riêng ở trên, đổi kí tự phông Symbol.
export const clean = (s) => (/[\ue000-\uf8ff]/.test(s) ? s.replace(/[\ue010-\ue012]/g, '').replace(/[\uf000-\uf0ff]/g, (c) => symbolChar(c.charCodeAt(0))) : s);

// ------------------------------------------------------------------ OMML -> chuỗi

const kid = (x, n) => x.c.find((y) => y.n === n);
const val = (x, pr, n) => { const p = kid(x, pr), y = p && kid(p, n); return y ? attr(y.a, 'm:val') ?? '' : undefined; };
const on = (v) => v !== undefined && !/^(0|off|false)$/i.test(v);
const ARROW = /^[\u20d7\u20d1\u2192\u27f6\u21c0]$/, BAR = /^[\u0305\u0304\u00af\u203e\u0332_\u2015]$/;
const REL = '=<>≤≥≈≠≡∼≅→⇒⇔∝';

function runText(x, tight, first) {
  const p = kid(x, 'm:rPr');
  const sty = val(x, 'm:rPr', 'm:sty');
  const up = (p && kid(p, 'm:nor') && on(val(x, 'm:rPr', 'm:nor') || '1')) || sty === 'p' || sty === 'b';
  let t = x.c.filter((y) => y.n === 'm:t').map((y) => y.t).join('');
  t = t.replace(/[\u{1d400}-\u{1d7ff}]/gu, (c) => c.normalize('NFKC')).replace(/-/g, '−');
  if (!tight) {
    // Giãn quanh dấu = và dấu cộng trừ như Word vẫn làm; dấu âm ở đầu thì viết liền.
    t = t.replace(new RegExp(`\\s*([${REL}])\\s*`, 'g'), ' $1 ').replace(/([\p{L}\d)\]°%])\s*([+−±])\s*(?=\S)/gu, '$1 $2 ');
    if (!first) t = t.replace(/^\s*([+−±])\s*/, ' $1 ');
    t = t.replace(new RegExp(`([${REL}])  ?([+−±]) `, 'g'), '$1 $2');
  }
  if (up || !/[A-Za-zα-ωϑϕϖ]/.test(t)) return t;
  return t.replace(/[A-Za-zα-ωϑϕϖ]+/g, (w) => box('i', w));
}

function many(xs, tight) {
  let s = '';
  for (const x of xs) s += enc(x, tight, !s);
  return s;
}
function accent(base, chr) {
  const c = ARROW.test(chr) ? '→' : BAR.test(chr) ? '¯' : { '\u0302': 'ˆ', '\u0303': '˜', '\u0307': '˙', '\u0308': '¨', '\u030c': 'ˇ', '\u20d6': '←', '\u20e1': '↔' }[chr] || chr;
  return c ? box('v', base, c) : base;
}
function enc(x, tight, first) {
  const part = (n, t = tight) => { const k = kid(x, n); return k ? many(k.c, t).trim() : ''; };
  switch (x.n) {
    case 'm:r': return runText(x, tight, first);
    case 'm:t': return x.t;
    case 'm:acc': return accent(part('m:e'), val(x, 'm:accPr', 'm:chr') ?? '\u0302');
    case 'm:bar': return val(x, 'm:barPr', 'm:pos') === 'top' ? accent(part('m:e'), '\u0305') : part('m:e');
    case 'm:groupChr': return val(x, 'm:groupChrPr', 'm:pos') === 'top' ? accent(part('m:e'), val(x, 'm:groupChrPr', 'm:chr') ?? '⏞') : part('m:e');
    case 'm:limUpp': { const l = part('m:lim', true); return ARROW.test(l) ? accent(part('m:e'), l) : box('l', part('m:e'), '', l); }
    case 'm:limLow': return box('l', part('m:e'), part('m:lim', true), '');
    case 'm:f': return val(x, 'm:fPr', 'm:type') === 'lin' ? `${part('m:num')}/${part('m:den')}` : box('f', part('m:num'), part('m:den'));
    case 'm:rad': return box('r', part('m:e'), on(val(x, 'm:radPr', 'm:degHide')) ? '' : part('m:deg', true));
    case 'm:sSup': { const k = kid(x, 'm:e'), b = k ? many(k.c, tight) : ''; return script(b, '', part('m:sup', true)); }
    case 'm:sSub': { const k = kid(x, 'm:e'), b = k ? many(k.c, tight) : ''; return script(b, part('m:sub', true), ''); }
    case 'm:sSubSup': return script(part('m:e'), part('m:sub', true), part('m:sup', true));
    case 'm:sPre': return script('', part('m:sub', true), part('m:sup', true)) + part('m:e');
    case 'm:nary': return box('n', val(x, 'm:naryPr', 'm:chr') || '∫', part('m:sub', true), part('m:sup', true)) + part('m:e');
    case 'm:d': {
      const es = x.c.filter((y) => y.n === 'm:e').map((y) => many(y.c, tight).trim());
      return box('d', val(x, 'm:dPr', 'm:begChr') ?? '(', val(x, 'm:dPr', 'm:endChr') ?? ')', es.join(val(x, 'm:dPr', 'm:sepChr') ?? '|'));
    }
    case 'm:func': { const f = part('m:fName'), e = part('m:e'); return (first ? '' : ' ') + f + (e.startsWith(OPEN + 'd') ? '' : ' ') + e; }
    case 'm:eqArr': return box('m', '1', ...x.c.filter((y) => y.n === 'm:e').map((y) => many(y.c, tight).trim().replace(/&/g, '')));
    case 'm:m': {
      const rows = x.c.filter((y) => y.n === 'm:mr').map((r) => r.c.filter((y) => y.n === 'm:e').map((y) => many(y.c, tight).trim()));
      return box('m', String(Math.max(1, ...rows.map((r) => r.length))), ...rows.flat());
    }
    default: return /Pr$/.test(x.n) ? '' : many(x.c, tight);
  }
}
// x: cây thẻ của m:oMath { n: tên, a: thuộc tính, c: [thẻ con], t: chữ }
export const mathText = (x) => many(x.c, false).trim();

// ------------------------------------------------------------------ chuỗi -> cây -> màn hình

// Cây: [chữ | { k, a: [cây, ...] }, ...]
export function tree(s) {
  let i = 0;
  const list = () => {
    const out = [];
    let t = '';
    const flush = () => { if (t) out.push(t); t = ''; };
    while (i < s.length && s[i] !== SEP && s[i] !== CLOSE) {
      if (s[i] !== OPEN) { t += s[i++]; continue; }
      flush();
      const k = s[i + 1], a = [];
      i += 2;
      do { a.push(list()); } while (s[i] === SEP && ++i);
      i++; // CLOSE
      out.push({ k, a });
    }
    flush();
    return out;
  };
  const out = [];
  while (i < s.length) { out.push(...list()); if (i < s.length) i++; }
  return out;
}

// Dạng chữ thường, dùng khi cần độ dài hay so sánh.
export function plain(x) {
  if (typeof x === 'string') return x.includes(OPEN) ? plain(tree(x)) : x;
  if (Array.isArray(x)) return x.map(plain).join('');
  const a = x.a.map(plain);
  switch (x.k) {
    case 'i': return a[0];
    case 'v': return a[0] + (a[1] === '→' ? '\u20d7' : a[1]);
    case 'f': return `(${a[0]})/(${a[1]})`;
    case 'r': return `${a[1] || ''}√(${a[0]})`;
    case 's': case 'l': return a[0] + (a[1] ? `_${a[1]}` : '') + (a[2] ? `^${a[2]}` : '');
    case 'n': return a[0] + (a[1] ? `_${a[1]}` : '') + (a[2] ? `^${a[2]}` : '') + ' ';
    case 'd': return a[0] + a[2] + a[1];
    case 'm': return a.slice(1).join('; ');
    default: return a.join(' ');
  }
}

// Rút gọn còn khoảng max kí tự, cắt ở chỗ cách chữ, không cắt ngang công thức.
export function cut(nodes, max) {
  const out = [];
  let left = max;
  for (const x of nodes) {
    const t = plain(x);
    if (t.length <= left) { out.push(x); left -= t.length; continue; }
    if (typeof x === 'string') out.push(x.slice(0, left).replace(/\s*\S*$/, ''));
    out.push('…');
    return out;
  }
  return out;
}

const TALL = (x) => typeof x !== 'string' && ('fnm'.includes(x.k) || x.a.some((l) => l.some(TALL)));
const NS = 'http://www.w3.org/2000/svg';
// Nét vẽ co giãn theo khung chứa nó (dấu căn, ngoặc cao), độ dày nét giữ nguyên.
function stroke(cls, w, d) {
  const g = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  g.setAttribute('class', names(cls)); g.setAttribute('viewBox', `0 0 ${w} 100`); g.setAttribute('preserveAspectRatio', 'none'); g.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('vector-effect', 'non-scaling-stroke');
  g.append(p);
  return g;
}
const FENCE = {
  '(': 'M9 1Q1 25 1 50T9 99', ')': 'M1 1Q9 25 9 50T1 99', '[': 'M9 1H2V99H9', ']': 'M1 1H8V99H1', '|': 'M5 1V99',
  '{': 'M9 1Q5 1 5 12V38Q5 50 1 50Q5 50 5 62V88Q5 99 9 99', '}': 'M1 1Q5 1 5 12V38Q5 50 9 50Q5 50 5 62V88Q5 99 1 99',
};
const names = (cls) => cls.split(' ').filter(Boolean).map((c) => `m-${c}`).join(' '); // tên lớp trong css/app.css
function el(cls, ...kids) {
  const e = document.createElement('span');
  if (cls) e.className = names(cls);
  e.append(...kids.flat());
  return e;
}
export function draw(nodes) {
  // Dấu chấm, dấu phẩy, ngoặc viết sát công thức thì đi liền với công thức, không rớt xuống đầu dòng sau.
  const out = [];
  for (const x of nodes) {
    if (typeof x !== 'string') {
      const g = el(plain(x).length < 25 ? 'nw' : ''), b = out[out.length - 1], m = b && b.nodeType === 3 && /[(\[“"]+$/.exec(b.data);
      if (m) { b.data = b.data.slice(0, m.index); g.append(m[0]); }
      g.append(one(x));
      out.push(g);
      continue;
    }
    const g = out[out.length - 1], m = g && g.nodeType === 1 && /^[.,;:!?)\]”"%°]+/.exec(x);
    if (m) g.append(m[0]);
    // Xuống dòng trước dấu bằng, không để dấu bằng nằm lại cuối dòng.
    out.push(document.createTextNode((m ? x.slice(m[0].length) : x).replace(/ ([=<>≤≥≈≠]) /g, ' $1\u00a0')));
  }
  return out.map((x) => (x.nodeType === 1 && x.childNodes.length === 1 ? x.firstChild : x));
}
function one(x) {
  const a = x.a.map(draw), has = (i) => !!(x.a[i] && x.a[i].length);
  switch (x.k) {
    case 'i': return el('mi', a[0]);
    case 'v': {
      const c = plain(x.a[1]);
      return c === '→' || c === '←' || c === '↔' ? el(`mv ${c === '→' ? 'r' : c === '←' ? 'l' : 'r l'}`, a[0], el('ar'))
        : c === '¯' ? el('mv bar', a[0], el('ar')) : el('mv', a[0], el('hat', c));
    }
    case 'f': return el('mf', el('', a[0]), el('', a[1]));
    case 'r': return el('mr', has(1) ? el('deg', a[1]) : '', el('rt', stroke('sg', 12, 'M0 62L3 56L7 97L12 1'), el('in', a[0])));
    case 's': {
      // Gốc và chỉ số không được tách ra hai dòng, nhưng gốc dài ("90 km/h") thì chỉ giữ liền chữ cuối.
      const sc = has(1) && has(2) ? el('mss', el('', a[2]), el('', a[1])) : has(2) ? el('sup', a[2]) : el('sub', a[1]);
      const b = x.a[0], last = b[b.length - 1];
      const k = typeof last === 'string' ? last.search(/\S+$/) : -1;
      if (k > 0) return el('', draw(b.slice(0, -1)), last.slice(0, k), el('nw', last.slice(k), sc));
      return el('nw', a[0], sc);
    }
    case 'n': return el('nw', el('big', a[0]), has(1) || has(2) ? el('mss', el('', a[2]), el('', a[1])) : '');
    case 'l': return el('ml', el('lim', has(2) ? a[2] : ''), el('', a[0]), el('lim', has(1) ? a[1] : ''));
    case 'd': {
      const o = plain(x.a[0]), c = plain(x.a[1]);
      if (!x.a[2].some(TALL)) return el('', o, a[2], c);
      const side = (ch, cls) => (!ch ? '' : FENCE[ch] ? stroke(`fn ${cls}`, 10, FENCE[ch]) : ch);
      return el('md' + (FENCE[o] ? ' o' : '') + (FENCE[c] ? ' c' : ''), side(o, 'fo'), a[2], side(c, 'fc'));
    }
    case 'm': { const g = el('mm', a.slice(1).map((c) => el('', c))); g.style.gridTemplateColumns = `repeat(${+plain(x.a[0]) || 1}, auto)`; return g; }
    default: return el('', a);
  }
}
