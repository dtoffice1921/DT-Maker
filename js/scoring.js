// Cài đặt bài kiểm tra và cách tính điểm.

export const LIMITS = { p1: 40, p2: 8, p3: 6 }; // số câu tối đa trên phiếu TNMaker mã đề 4 số

// Mặc định theo cài đặt thầy đang dùng (Phần 2: đúng 1/2/3/4 ý được 0,25/0,5/0,75/1).
export function defaultSettings() {
  return {
    p1: { on: true, n: 18, total: 4.5 },
    p2: { on: true, n: 4, pts: [0.25, 0.5, 0.75, 1] },
    p3: { on: true, n: 6, total: 1.5 },
    p3Compare: 'number', // 'number': 1,5 = 1,50; 'text': so đúng từng kí tự
  };
}

export function counts(settings) {
  return {
    p1: settings.p1.on ? settings.p1.n : 0,
    p2: settings.p2.on ? settings.p2.n : 0,
    p3: settings.p3.on ? settings.p3.n : 0,
  };
}

export function maxScore(s) {
  return round2((s.p1.on ? s.p1.total : 0) + (s.p2.on ? s.p2.n * s.p2.pts[3] : 0) + (s.p3.on ? s.p3.total : 0));
}

export function validateSettings(s, limits = LIMITS) {
  const errs = [];
  for (const p of ['p1', 'p2', 'p3']) {
    const n = s[p].n;
    if (!Number.isInteger(n) || n < 1 || n > limits[p]) errs.push(`Phần ${p[1]}: số câu phải từ 1 đến ${limits[p]}`);
  }
  if (!(s.p1.total >= 0)) errs.push('Phần 1: tổng điểm không hợp lệ');
  if (!(s.p3.total >= 0)) errs.push('Phần 3: tổng điểm không hợp lệ');
  if (s.p2.pts.some((x) => !(x >= 0))) errs.push('Phần 2: điểm từng mức không hợp lệ');
  return errs;
}

// Các chữ đáp án đúng của một câu Phần I: "B" -> ['B'], "A,B" hay "BA" -> ['A','B'].
export function p1Letters(k) { return [...new Set(String(k || '').toUpperCase().replace(/[^A-D]/g, ''))].sort(); }

export function round2(x) { return Math.round(x * 100 + 1e-9) / 100; }

export function parseNum(s) {
  if (s == null) return NaN;
  const t = String(s).trim().replace(',', '.');
  if (!/^-?\d*\.?\d+$/.test(t)) return NaN;
  return Number(t);
}

function sameP3(got, want, mode) {
  if (!got || want == null || want === '') return false;
  if (mode === 'text') return got.replace('.', ',') === String(want).replace('.', ',');
  const a = parseNum(got), b = parseNum(want);
  if (Number.isNaN(a) || Number.isNaN(b)) return got.trim() === String(want).trim();
  return Math.abs(a - b) < 1e-9;
}

// answers: { p1: ['A',...], p2: [['D','S','D','D'],...], p3: ['12','2,5',...] }
// key: cùng dạng. Trả về điểm từng phần và chi tiết đúng/sai từng câu.
export function score(answers, key, s) {
  const out = { p1: 0, p2: 0, p3: 0, total: 0, p1Correct: 0, p2Detail: [], p3Correct: 0, detail: { p1: [], p2: [], p3: [] } };
  if (!key) return null;
  if (s.p1.on) {
    const per = s.p1.total / s.p1.n;
    for (let i = 0; i < s.p1.n; i++) {
      // Đáp án có thể gồm nhiều chữ (câu đề sai, ví dụ "AB" hay "ABCD"): tô một ô bất kì trong đó là đúng.
      // Học sinh tô từ 2 ô trở lên thì máy đọc là '*', không được điểm như mọi câu khác.
      // Riêng câu đặt cả 4 đáp án (Tất cả) thì em nào cũng được điểm, kể cả bỏ trống hay tô nhiều ô.
      const a = answers.p1[i] || '', ks = p1Letters(key.p1[i]);
      const ok = ks.length === 4 || (/^[A-D]$/.test(a) && ks.includes(a));
      out.detail.p1.push(ok);
      if (ok) out.p1Correct++;
    }
    out.p1 = round2(out.p1Correct * per);
  }
  if (s.p2.on) {
    for (let i = 0; i < s.p2.n; i++) {
      const k = key.p2[i] || [];
      const a = answers.p2[i] || [];
      const items = [0, 1, 2, 3].map((j) => !!a[j] && !!k[j] && a[j] === k[j]);
      const c = items.filter(Boolean).length;
      out.detail.p2.push(items);
      out.p2Detail.push(c);
      out.p2 += c ? s.p2.pts[c - 1] : 0;
    }
    out.p2 = round2(out.p2);
  }
  if (s.p3.on) {
    const per = s.p3.total / s.p3.n;
    for (let i = 0; i < s.p3.n; i++) {
      const ok = sameP3(answers.p3[i], key.p3[i], s.p3Compare);
      out.detail.p3.push(ok);
      if (ok) out.p3Correct++;
    }
    out.p3 = round2(out.p3Correct * per);
  }
  out.total = round2(out.p1 + out.p2 + out.p3);
  return out;
}

export function fmt(x) {
  return String(round2(x)).replace('.', ',');
}
