// Tính số liệu cho thẻ Phân tích: câu nào cả lớp sai nhiều, em nào yếu phần nào.
// Chỉ dùng những bài đã có điểm, không đụng tới bộ đọc phiếu và cách tính điểm.
import { score, p1Letters, parseNum, counts } from './scoring.js';

export const WEAK = 50; // một em dưới 50% điểm của phần nào thì tính là yếu phần đó
const PARTS = ['p1', 'p2', 'p3'];

export function partMax(s) {
  return { p1: s.p1.on ? s.p1.total : 0, p2: s.p2.on ? s.p2.n * s.p2.pts[3] : 0, p3: s.p3.on ? s.p3.total : 0 };
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// Cả lớp và từng em: phần trăm điểm đạt được ở mỗi phần.
export function byStudent(e, list) {
  const max = partMax(e.settings);
  const parts = PARTS.filter((p) => max[p] > 0);
  const done = list.map((x, i) => ({ x, stt: i + 1 })).filter((r) => r.x.score);
  const students = done.map(({ x, stt }) => {
    const pct = Object.fromEntries(parts.map((p) => [p, 100 * x.score[p] / max[p]]));
    return { x, stt, total: x.score.total, pct, weak: parts.filter((p) => pct[p] < WEAK - 1e-9) };
  });
  return {
    parts, max, students, skipped: list.length - done.length,
    mean: mean(students.map((s) => s.total)),
    part: Object.fromEntries(parts.map((p) => [p, {
      mean: mean(students.map((s) => s.x.score[p])), pct: mean(students.map((s) => s.pct[p])),
      weak: students.filter((s) => s.weak.includes(p)).length,
    }])),
  };
}

// Các mã đề của những bài đã có điểm: [[mã, số bài], ...]
export function usedCodes(list) {
  const n = {};
  for (const x of list) if (x.score) n[x.made] = (n[x.made] || 0) + 1;
  return Object.entries(n).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

const numText = (v) => { const n = parseNum(v); return Number.isNaN(n) ? String(v ?? '').trim() : String(n); };
const same = (i) => ({ q: i, o: [0, 1, 2, 3] });

// Cách biết câu i của một mã đề ứng với câu nào, cho từng phần. Trả về { how, ref, at(code, i) }:
//   one: chỉ có một mã đề;  file: ghép theo tệp Word các mã đề;  same: mọi mã cùng một dãy đáp án nên không xáo;
//   answer: Phần III ghép theo đáp số (mọi mã cùng một bộ đáp số, không có hai câu trùng đáp số);
//   none: chưa ghép được, không cộng chung các mã.
function linker(e, part, codes) {
  const n = counts(e.settings)[part];
  if (codes.length === 1) return { how: 'one', ref: codes[0], at: (c, i) => same(i) };
  const has = codes.filter((c) => e.map && e.map.codes[c] && e.map.codes[c][part].length);
  if (has.length) return { how: 'file', ref: e.map.ref, left: codes.filter((c) => !has.includes(c)), at: (c, i) => (has.includes(c) ? e.map.codes[c][part][i] || null : null) };
  const keyOf = (c) => ((e.keys[c] || {})[part] || []).slice(0, n);
  const ref = codes[0];
  // Đủ dài thì hai mã đã xáo không thể tình cờ trùng cả dãy đáp án.
  if (n >= (part === 'p1' ? 8 : 3) && codes.every((c) => JSON.stringify(keyOf(c)) === JSON.stringify(keyOf(ref)))
    && (part !== 'p3' || new Set(keyOf(ref).map(numText)).size > 1)) return { how: 'same', ref, at: (c, i) => same(i) };
  if (part === 'p3') {
    const vals = Object.fromEntries(codes.map((c) => [c, keyOf(c).map(numText)]));
    const set = [...vals[ref]].sort().join('|');
    if (vals[ref].length === n && vals[ref].every(Boolean) && new Set(vals[ref]).size === n
      && codes.every((c) => [...vals[c]].sort().join('|') === set)) return { how: 'answer', ref, at: (c, i) => ({ q: vals[ref].indexOf(vals[c][i]) }) };
  }
  return { how: 'none' };
}

// Số liệu từng câu. code: chỉ xem một mã đề (null là mọi mã).
export function byQuestion(e, list, code = null) {
  const n = counts(e.settings);
  const done = list.filter((x) => x.score && (!code || x.made === code));
  const codes = usedCodes(done).map(([c]) => c);
  const out = { n: done.length, codes, how: {}, left: {}, refs: [], qs: [] };
  if (!done.length) return out;
  const rows = done.map((x) => ({ x, d: score(x.answers, e.keys[x.made], e.settings).detail }));
  for (const p of PARTS) {
    if (!n[p]) continue;
    const L = linker(e, p, codes);
    out.how[p] = L.how;
    if (L.how === 'none') continue;
    if (!out.refs.includes(L.ref)) out.refs.push(L.ref);
    if (L.left && L.left.length) out.left[p] = L.left;
    const Q = new Map();
    const at = (q) => {
      if (!Q.has(q)) Q.set(q, { part: p, q, ref: L.ref, how: L.how, n: 0, wrong: 0, blank: 0, key: null, opt: [0, 0, 0, 0], multi: 0, items: [0, 1, 2, 3].map(() => ({ n: 0, wrong: 0, blank: 0, key: '' })), got: new Map() });
      return Q.get(q);
    };
    for (const { x, d } of rows) {
      const key = e.keys[x.made][p];
      for (let i = 0; i < n[p]; i++) {
        const l = L.at(x.made, i);
        if (!l) continue;
        const a = x.answers[p][i];
        if (p === 'p1') {
          const r = at(l.q);
          r.n++;
          if (!d.p1[i]) r.wrong++;
          if (!a) r.blank++; else if (!/^[A-D]$/.test(a)) r.multi++;
          else if (l.o) r.opt[l.o['ABCD'.indexOf(a)]]++;
          if (l.o && !r.key) r.key = p1Letters(key[i]).map((c) => 'ABCD'[l.o['ABCD'.indexOf(c)]]).sort().join('');
        } else if (p === 'p2') {
          const r = at(l.q);
          r.n++;
          for (let j = 0; j < 4; j++) {
            const ok = d.p2[i][j];
            if (!ok) r.wrong += 0.25;
            if (!l.o) continue; // chưa biết ý nào ứng với ý nào ở mã này: chỉ tính cho cả câu
            const it = r.items[l.o[j]];
            it.n++; if (!ok) it.wrong++;
            if (!(a || [])[j]) it.blank++;
            it.key = it.key || (key[i] || [])[j] || '';
          }
        } else {
          const r = at(l.q);
          r.n++;
          if (!d.p3[i]) { r.wrong++; if (/\*/.test(a || '')) r.multi++; else if (a) { const v = numText(a).replace('.', ','); r.got.set(v, (r.got.get(v) || 0) + 1); } }
          if (!a) r.blank++;
          r.key = r.key || String(key[i] ?? '');
        }
      }
    }
    for (const r of Q.values()) {
      r.rate = r.n ? 100 * r.wrong / r.n : 0;
      r.got = [...r.got.entries()].sort((a, b) => b[1] - a[1]);
      out.qs.push(r);
    }
  }
  const order = (r) => PARTS.indexOf(r.part) * 100 + r.q;
  out.qs.sort((a, b) => order(a) - order(b));
  return out;
}

// Nội dung câu hỏi (nếu đã có tệp Word), theo đúng số câu và thứ tự phương án đang dùng để gọi câu đó.
export function content(e, r) {
  const m = e.map, c = m && m.codes[r.ref];
  const l = c && c[r.part][r.q];
  const x = l && m.qs[r.part][l.q];
  if (!x) return null;
  return { stem: x.stem, opts: x.opts && l.o ? l.o.map((k) => x.opts[k]) : null };
}

export const worstFirst = (qs) => [...qs].sort((a, b) => b.rate - a.rate);
