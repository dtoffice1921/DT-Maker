// Đọc tệp Word các mã đề (tệp "Đề gộp tất cả các mã đề.docx" hoặc cả gói _TNMaker.zip do DT Mix xuất) để biết
// câu nào của mã này ứng với câu nào của mã kia. Tệp đáp án Excel và mã QR không ghi điều đó, vì mỗi mã đã xáo
// câu và xáo phương án; nhưng nội dung câu hỏi trong tệp Word thì giống nhau giữa các mã nên ghép lại được.
//
// Kết quả lưu vào bài kiểm tra (e.map), chỉ nằm trên máy thầy cô:
//   { ref: '1201',                      mã đề dùng để gọi số câu
//     qs: { p1: [{ stem, opts: [4] }], p2: [{ stem, opts: [4] }], p3: [{ stem }] },   nội dung theo mã ref
//     codes: { '1202': { p1: [{ q, o: [..4] } | null, ...], p2: [...], p3: [{ q }] } } }
//   q: số câu (từ 0) trong mã ref; o[j]: phương án (ý) thứ j của mã này là phương án thứ o[j] trong mã ref.
import { unzip } from './xlsx.js';
import { OPEN, SEP, CLOSE, scan, attr, unesc, clean, symbolChar, script, mathText, tree, plain, cut, draw } from './congthuc.js';
import { p1Letters, parseNum } from './scoring.js';

const PARTS = ['p1', 'p2', 'p3'];
export const MAP_V = 2; // cách ghi nội dung câu trong e.map: từ 2 trở đi công thức giữ nguyên cấu trúc

// ------------------------------------------------------------------ Word -> chữ

// Hình (và công thức MathType, vốn lưu dưới dạng hình) ghi thành ⟦mã⟧, mã lấy theo nội dung tệp hình.
// Công thức của Word ghi theo js/congthuc.js.
const PIC = /⟦[^⟧]*⟧/g;
const END = '\u0001'; // hết một phần (section) của tệp Word

function xmlToText(xml, relKey, relCodes) {
  const out = [];
  let va = '', refs = [], inText = false, skip = 0, last = '', afterMath = false;
  let math = null; // các thẻ đang mở trong công thức, từ m:oMath trở vào
  const put = (t) => { if (t) { out.push(t); last = t[t.length - 1]; afterMath = false; } };
  scan(xml, {
    open(n, a) {
      if (n === 'mc:Fallback') { skip++; return; } // khung chữ, hình ghi hai lần cho Word cũ và Word mới: bỏ bản cho Word cũ
      if (skip) return;
      if (math) { const x = { n, a, c: [], t: '' }; math[math.length - 1].c.push(x); math.push(x); return; }
      switch (n) {
        case 'm:oMath': math = [{ n, a, c: [], t: '' }]; break;
        case 'w:r': va = ''; break;
        case 'w:t': inText = true; break;
        case 'w:vertAlign': va = attr(a, 'w:val') || ''; break;
        case 'a:blip': case 'v:imagedata': { const id = attr(a, 'r:embed') || attr(a, 'r:id') || attr(a, 'r:link'); if (id) put(`⟦${relKey(id)}⟧`); break; }
        case 'w:sym': put(/symbol/i.test(attr(a, 'w:font') || 'symbol') ? symbolChar(parseInt(attr(a, 'w:char') || '0', 16)) : '·'); break;
        case 'w:footerReference': case 'w:headerReference': refs.push(attr(a, 'r:id')); break;
        case 'w:tab': if (attr(a, 'w:val') === undefined && attr(a, 'w:pos') === undefined) put('\t'); break; // thẻ có w:val là mốc tab của đoạn
        case 'w:ptab': put('\t'); break;
        case 'w:br': case 'w:cr': put('\n'); break;
        case 'w:noBreakHyphen': put('-'); break;
        default:
      }
    },
    close(n) {
      if (n === 'mc:Fallback') { skip--; return; }
      if (skip) return;
      if (math) {
        const x = math.pop();
        if (math.length) return;
        math = null;
        const t = mathText(x);
        // Chữ viết sát công thức ("lực F⃗và"): thêm một khoảng cách cho dễ đọc.
        if (t && /\p{L}/u.test(last) && !t.startsWith(`${OPEN}s${SEP}`) && /^\p{L}/u.test(plain(t))) put(' ');
        put(t);
        afterMath = !!t;
        return;
      }
      if (n === 'w:t') inText = false;
      else if (n === 'w:p') put('\n');
      else if (n === 'w:sectPr') { put(END + (refs.map(relCodes).find(Boolean) || '') + END); refs = []; }
    },
    text(t) {
      if (skip) return;
      if (math) { const x = math[math.length - 1]; if (x.n === 'm:t') x.t += clean(unesc(t)); return; }
      if (!inText) return;
      const c = clean(unesc(t));
      if (afterMath && /^\p{L}/u.test(c)) put(' ');
      put(va === 'superscript' ? script('', '', c) : va === 'subscript' ? script('', c, '') : c);
    },
  });
  return out.join('').normalize('NFC').replace(/\u00a0/g, ' ');
}

const CODE = /m[ãa]\s*đ[ềe](?:\s*(?:thi|số|kiểm\s*tra))?\s*[:.]?\s*(\d{3,4})(?!\d)/i;
const codeIn = (t) => { const m = CODE.exec(t); return m ? m[1].padStart(4, '0') : ''; };

async function docxText(z) {
  const xml = await z.text('word/document.xml');
  if (!xml) throw new Error('Tệp này không phải tệp Word (.docx)');
  const rels = {};
  for (const m of ((await z.text('word/_rels/document.xml.rels')) || '').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0]), t = /\bTarget="([^"]+)"/.exec(m[0]);
    if (id && t) rels[id[1]] = t[1].startsWith('/') ? t[1].slice(1) : `word/${t[1]}`;
  }
  // Mã đề có khi chỉ ghi ở chân trang.
  const codeOf = {};
  for (const [id, name] of Object.entries(rels)) {
    if (!/\/(?:footer|header)[^/]*\.xml$/i.test(name)) continue;
    const x = await z.text(name);
    if (x) codeOf[id] = codeIn(xmlToText(x, () => '', () => ''));
  }
  return xmlToText(xml, (id) => z.crc(rels[id]) || rels[id] || id, (id) => codeOf[id]);
}

// ------------------------------------------------------------------ chữ -> từng mã đề, từng câu

// Tách phần chữ của từng mã đề: { mã: chữ }.
export function splitCodes(text, fallback = '') {
  const out = {};
  const add = (code, t) => { if (code && /(?:^|\n)\s*Câu\s*\d+/i.test(t)) out[code] = (out[code] ? out[code] + '\n' : '') + t; };
  let last = '';
  const secs = text.split(END); // chữ, mã ở chân trang, chữ, mã, ..., chữ
  for (let i = 0; i < secs.length; i += 2) {
    const t = secs[i], foot = secs[i + 1] || '';
    const marks = [];
    for (const m of t.matchAll(new RegExp(CODE.source, 'gi'))) {
      const c = m[1].padStart(4, '0');
      if (!marks.length || marks[marks.length - 1].c !== c) marks.push({ c, at: m.index });
    }
    if (!marks.length) { last = foot || last || fallback; add(last, t); continue; }
    marks.forEach((k, j) => add(k.c, t.slice(j ? k.at : 0, j + 1 < marks.length ? marks[j + 1].at : undefined)));
    last = marks[marks.length - 1].c;
  }
  return out;
}

const QUESTION = /(?:^|\n)[ \t]*Câu\s*(\d{1,3})\s*[.:)]?[ \t]*/gi;
const PART = /(?:^|\n)[ \t]*PH[ẦA]N\s+(IV|III|II|I|[1-4])(?![\p{L}\d])/giu;
const PARTNO = { I: 1, II: 2, III: 3, IV: 4, 1: 1, 2: 2, 3: 3, 4: 4 };

// Che phần nằm trong công thức (giữ nguyên độ dài) để không nhầm chữ trong công thức với nhãn câu, nhãn phương án.
function mask(s) {
  if (!s.includes(OPEN)) return s;
  let deep = 0, out = '';
  for (const c of s.split('')) {
    if (c === OPEN) deep++;
    out += deep ? CLOSE : c;
    if (c === CLOSE) deep--;
  }
  return out;
}

// Tìm 4 nhãn liên tiếp (A. B. C. D. hoặc a) b) c) d)), lấy bộ nhãn cuối cùng trong câu. Thường nhãn đứng đầu dòng hay
// sau dấu tab; sau đó mới thử nhãn sau khoảng cách, cuối cùng là nhãn viết dính vào phương án trước ("9 m/s².C. 2 m/s²").
function labels(s, letters) {
  const t = mask(s);
  for (const lead of ['(?:^|[\\n\\t]) *', '(?:^|\\s)', `(?:^|[\\s.;,)${CLOSE}])`]) {
    let end = t.length;
    const at = [];
    for (let i = 3; i >= 0; i--) {
      const re = new RegExp(`(${lead})${letters[i]}[ ]?[.)][ \\t]*`, 'g');
      let hit = null;
      for (const m of t.matchAll(re)) { if (m.index + m[0].length > end) break; hit = m; }
      if (!hit) break;
      at.unshift([hit.index + hit[1].length, hit.index + hit[0].length]);
      end = at[0][0];
    }
    if (at.length === 4) {
      return { stem: s.slice(0, at[0][0]), opts: at.map((a, i) => s.slice(a[1], i < 3 ? at[i + 1][0] : undefined)) };
    }
  }
  return null;
}

export function parseExam(text) {
  const out = { p1: [], p2: [], p3: [] };
  const het = /\n[\s\-–—_.*]*H[ẾE]T[\s\-–—_.*]*(?=\n|$)/i.exec(text);
  const full = het ? text.slice(0, het.index) : text, t = mask(full);
  const marks = [];
  for (const m of t.matchAll(PART)) marks.push({ at: m.index, end: m.index, part: PARTNO[m[1].toUpperCase()] });
  for (const m of t.matchAll(QUESTION)) marks.push({ at: m.index, end: m.index + m[0].length, n: +m[1] });
  for (const m of t.matchAll(/(?:^|\n)[ \t]*(?:[B-D][.)]\s*)?(?:PH[ẦA]N\s+)?T[ỰU] LU[ẬA]N/gi)) marks.push({ at: m.index, end: m.index, part: 4 });
  marks.sort((a, b) => a.at - b.at);
  let part = 0;
  marks.forEach((k, i) => {
    if (k.part) { part = k.part; return; }
    if (part === 4) return;
    const body = full.slice(k.end, i + 1 < marks.length ? marks[i + 1].at : undefined);
    const abcd = part !== 2 && part !== 3 ? labels(body, 'ABCD') : null;
    const items = part !== 1 && part !== 3 && !abcd ? labels(body, 'abcd') : null;
    const p = part ? `p${part}` : abcd ? 'p1' : items ? 'p2' : 'p3';
    const r = abcd || items || { stem: body };
    out[p].push({ n: k.n, stem: r.stem.trim(), ...(r.opts ? { opts: r.opts.map((x) => x.trim()) } : {}) });
  });
  return out;
}

// ------------------------------------------------------------------ ghép câu giữa các mã

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[.;:,]+$/, '');
const sig = (x) => norm(x.stem) + '|' + (x.opts || []).map(norm).sort().join('|');
const grams = (s) => { const g = new Map(); for (let i = 0; i + 3 <= s.length; i++) { const k = s.slice(i, i + 3); g.set(k, (g.get(k) || 0) + 1); } return g; };
function alike(a, b) {
  let hit = 0, n = 0;
  for (const [k, v] of a) { n += v; hit += Math.min(v, b.get(k) || 0); }
  for (const v of b.values()) n += v;
  return n ? 2 * hit / n : 0;
}

// Ghép hai danh sách một đối một: trước hết giống hệt, sau đó giống nhất (ít nhất min và hơn hẳn chỗ thứ hai).
function pair(from, to, min = 0.75, gap = 0.05) {
  const res = from.map(() => -1), used = new Set();
  from.forEach((s, i) => { const j = to.findIndex((x, k) => !used.has(k) && x === s); if (j >= 0) { res[i] = j; used.add(j); } });
  const left = res.map((r, i) => (r < 0 ? i : -1)).filter((i) => i >= 0);
  if (!left.length) return res;
  const cand = to.map((x, j) => (used.has(j) ? null : { j, g: grams(x) })).filter(Boolean);
  for (const i of left) {
    const g = grams(from[i]);
    const s = cand.filter((c) => !used.has(c.j)).map((c) => ({ j: c.j, v: alike(g, c.g) })).sort((a, b) => b.v - a.v);
    if (s.length && s[0].v >= min && (s.length < 2 || s[0].v - s[1].v >= gap)) { res[i] = s[0].j; used.add(s[0].j); }
  }
  return res;
}

// exams: { mã: { p1, p2, p3 } } -> bảng ghép.
export function buildMap(exams) {
  const codes = Object.keys(exams).sort();
  const size = (c) => PARTS.reduce((s, p) => s + exams[c][p].length, 0);
  const most = Math.max(0, ...codes.map(size));
  if (!most) throw new Error('Không thấy câu hỏi nào trong tệp Word');
  const ref = codes.find((c) => size(c) === most);
  const R = exams[ref];
  const refSig = Object.fromEntries(PARTS.map((p) => [p, R[p].map(sig)]));
  // Hai câu giống hệt nhau (hay hai phương án giống hệt nhau, như phương án chỉ có hình mà tệp không giữ hình)
  // thì không biết câu nào ứng với câu nào: để trống, không đoán.
  const twin = Object.fromEntries(PARTS.map((p) => [p, refSig[p].map((s, i) => refSig[p].some((t, j) => j !== i && t === s))]));
  const map = { v: MAP_V, ref, qs: {}, codes: {}, twins: PARTS.flatMap((p) => twin[p].map((t, i) => (t ? `${p}:${i}` : '')).filter(Boolean)) };
  for (const p of PARTS) map.qs[p] = R[p].map((x) => ({ stem: x.stem, ...(x.opts ? { opts: x.opts } : {}) }));
  for (const c of codes) {
    map.codes[c] = {};
    for (const p of PARTS) {
      const qs = exams[c][p];
      map.codes[c][p] = pair(qs.map(sig), refSig[p]).map((q, i) => {
        if (q < 0 || (twin[p][q] && c !== ref)) return null;
        if (p === 'p3') return { q };
        const a = qs[i].opts, b = R[p][q].opts;
        if (!a || !b) return { q };
        if (new Set(b.map(norm)).size < 4) return { q };
        const o = pair(a.map(norm), b.map(norm), 0.6, 0.02);
        // Còn đúng một phương án chưa ghép thì nó ứng với chỗ còn lại.
        if (o.filter((x) => x < 0).length === 1) o[o.indexOf(-1)] = [0, 1, 2, 3].find((x) => !o.includes(x));
        return o.includes(-1) ? { q } : { q, o };
      });
    }
  }
  return map;
}

// Đọc một hay nhiều tệp (.docx hoặc gói .zip) -> bảng ghép. files: [{ name, buf }]
export async function readExamFiles(files) {
  const exams = {};
  const addDoc = async (z, name) => {
    const byName = /(?:^|\D)(\d{3,4})(?!\d)/.exec(name.replace(/\.docx$/i, '').split('/').pop());
    const parts = splitCodes(await docxText(z), byName ? byName[1].padStart(4, '0') : '');
    for (const [c, t] of Object.entries(parts)) if (!exams[c]) exams[c] = parseExam(t);
  };
  for (const f of files) {
    let z;
    try { z = await unzip(f.buf); } catch { throw new Error(`${f.name}: không phải tệp .docx hay .zip`); }
    if (z.names.includes('word/document.xml')) { await addDoc(z, f.name); continue; }
    const docs = z.names.filter((n) => /\.docx$/i.test(n) && !/(^|\/)(\._|~\$|__MACOSX)/.test(n));
    // Trong gói của DT Mix, tệp đề gộp đã có đủ mọi mã nên chỉ cần đọc tệp đó.
    const all = docs.filter((n) => /g[ộo]p/i.test(n.normalize('NFC')));
    const read = async (list) => { for (const n of list) await addDoc(await unzip((await z.bytes(n)).slice().buffer), n); };
    await read(all.length ? all : docs);
    if (!Object.keys(exams).length && all.length) await read(docs.filter((n) => !all.includes(n)));
  }
  if (!Object.keys(exams).length) throw new Error('Không thấy mã đề và câu hỏi trong tệp Word');
  return buildMap(exams);
}

// ------------------------------------------------------------------ đối chiếu với đáp án

// Ghép đúng thì đáp án của cùng một câu phải như nhau ở mọi mã. Trả về số chỗ đã so, số chỗ khác, và các câu có chỗ khác.
export function checkMap(map, keys) {
  let total = 0, bad = 0;
  const badQs = new Set();
  const seen = {};
  const codes = Object.keys(map.codes).filter((c) => (keys || {})[c]);
  const vote = (id, v, qid) => { const s = (seen[id] = seen[id] || { qid, m: new Map() }); s.m.set(v, (s.m.get(v) || 0) + 1); };
  for (const c of codes) {
    for (const p of PARTS) {
      map.codes[c][p].forEach((x, i) => {
        if (!x) return;
        const k = (keys[c][p] || [])[i];
        const qid = `${p}:${x.q}`;
        if (p === 'p1') { if (k && x.o) vote(qid, p1Letters(k).map((l) => x.o['ABCD'.indexOf(l)]).sort().join(''), qid); }
        else if (p === 'p2') { if (x.o) (k || []).forEach((v, j) => { if (v) vote(`${qid}:${x.o[j]}`, v, qid); }); }
        else if (k) { const n = parseNum(k); vote(qid, Number.isNaN(n) ? String(k).trim() : String(n), qid); }
      });
    }
  }
  for (const s of Object.values(seen)) {
    const cs = [...s.m.values()], sum = cs.reduce((a, b) => a + b, 0), top = Math.max(...cs);
    total += sum; bad += sum - top;
    if (sum > top) badQs.add(s.qid);
  }
  return { codes, total, bad, badQs: [...badQs] };
}

// Nội dung để hiện lên màn hình: các mẩu chữ và công thức đã vẽ. max: rút gọn còn khoảng ngần ấy kí tự.
function nodes(s, max = 0) {
  const t = tree(String(s || '').replace(PIC, ' [hình] ').replace(/\s+/g, ' ').trim());
  return max ? cut(t, max) : t;
}
export const showNodes = (s, max = 0) => draw(nodes(s, max));
export const showText = (s, max = 0) => plain(nodes(s, max));
