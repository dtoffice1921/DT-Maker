// Đáp án: đọc tệp Excel và mã QR theo dạng của TNMaker (DT Mix xuất ra đúng dạng này).
//
// Mã QR TNMaker là chữ JSON, ví dụ:
//   {"success":true,"type":5,"1201":"BBDD...#SĐĐĐ_ĐĐSS_SSĐĐ_ĐSĐĐ#33_7479_181_2,6_198_517", ...}
//   Phần I: chuỗi chữ cái; Phần II: các nhóm Đ/S nối bằng "_"; Phần III: các đáp số nối bằng "_".
//
// Tệp Excel: hàng tiêu đề có các mã đề; mỗi hàng sau là một câu. Cột đầu ghi "Phần I/II/III" và số câu,
// hoặc chỉ ghi số câu (đánh lại từ 1 ở mỗi phần), khi đó phần được đoán theo nội dung đáp án.
//
// Dạng lưu trong DT Maker: { p1: ['B','B',...], p2: [['S','D','D','D'],...], p3: ['33','2,6',...] }
// Với Phần II, 'D' là Đúng, 'S' là Sai.

const normTF = (ch) => {
  const c = ch.toUpperCase();
  if (c === 'Đ' || c === 'D' || c === 'T' || c === '1') return 'D';
  if (c === 'S' || c === 'F' || c === '0') return 'S';
  return '';
};

export function parseQrText(text) {
  let obj;
  try { obj = JSON.parse(text.trim()); } catch { throw new Error('Mã QR không phải dạng đáp án TNMaker'); }
  const keys = {};
  for (const [code, val] of Object.entries(obj)) {
    if (!/^\d{3,4}$/.test(code) || typeof val !== 'string') continue;
    keys[code.padStart(4, '0')] = parseKeyString(val);
  }
  if (!Object.keys(keys).length) throw new Error('Mã QR không có mã đề nào');
  return keys;
}

export function parseKeyString(s) {
  const [a = '', b = '', c = ''] = s.split('#');
  return {
    p1: [...a.trim()].map((x) => x.toUpperCase()),
    p2: b ? b.split('_').map((g) => [...g.trim()].map(normTF)) : [],
    p3: c ? c.split('_').map((x) => x.trim()) : [],
  };
}

// Câu Phần I nhiều đáp án đúng ghi trong ngoặc, ví dụ AB[CD]D.
export function keyToString(k) {
  return `${k.p1.map((x) => (String(x || '').length > 1 ? `[${x}]` : x)).join('')}#${k.p2.map((g) => g.map((x) => (x === 'D' ? 'Đ' : x)).join('')).join('_')}#${k.p3.join('_')}`;
}

// Nhãn phần ở cột đầu, ví dụ "Phần I", "PHẦN II", "Part 3", hay chỉ "III".
// Một ô chỉ có số (như "1", "2") là số câu, không phải nhãn phần.
function partOf(label) {
  const t = String(label ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!t || /^\d+$/.test(t)) return null;
  const m = /^(?:PH(?:Ầ|A)N|PART)\s*([IVX]+|\d)\b/.exec(t) || /^([IVX]+)\.?$/.exec(t);
  if (!m) return null;
  const n = { I: 1, II: 2, III: 3, '1': 1, '2': 2, '3': 3 }[m[1]];
  return n ? `p${n}` : null;
}

// Đoán phần theo nội dung đáp án của một hàng, dùng khi tệp không ghi nhãn phần:
// một chữ A đến D là Phần I; 4 kí tự Đ/S là Phần II; còn lại là Phần III.
function partByContent(vals) {
  const count = { p1: 0, p2: 0, p3: 0 };
  for (const v of vals) {
    const t = v.replace(/[\s_,;|-]/g, '').toUpperCase();
    if (/^[A-D]$/.test(t)) count.p1++;
    else if (/^[ĐDSTF]{4}$/.test(t)) count.p2++;
    else count.p3++;
  }
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
}

// rows: mảng 2 chiều đọc từ trang Excel đầu tiên có mã đề.
// Đọc được hai dạng:
//  1) cột A ghi "Phần I/II/III", cột B số câu, các cột sau là mã đề (dạng TNMaker);
//  2) cột A chỉ có số câu, đánh lại từ 1 ở mỗi phần, không ghi nhãn phần (dạng DT Mix).
export function parseKeySheet(rows) {
  let hdr = -1, codeCols = [];
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const cols = [];
    (rows[r] || []).forEach((v, c) => { if (/^\d{3,4}$/.test(String(v ?? '').trim())) cols.push(c); });
    if (cols.length) { hdr = r; codeCols = cols; break; }
  }
  if (hdr < 0) throw new Error('Không thấy hàng mã đề trong tệp Excel');
  const codes = codeCols.map((c) => String(rows[hdr][c]).trim().padStart(4, '0'));
  const keys = {};
  for (const code of codes) keys[code] = { p1: [], p2: [], p3: [] };
  const first = codeCols[0];
  const hasLabels = rows.slice(hdr + 1).some((row) => (row || []).slice(0, first).some((v) => partOf(v)));
  const next = { p1: 0, p2: 0, p3: 0 };
  let part = null;
  for (let r = hdr + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const vals = codeCols.map((c) => String(row[c] ?? '').trim());
    const pre = row.slice(0, first).map((v) => String(v ?? '').trim());
    if (hasLabels) {
      for (const v of pre) { const p = partOf(v); if (p) { part = p; break; } }
    }
    if (!vals.some(Boolean)) continue;
    if (!hasLabels) part = partByContent(vals.filter(Boolean));
    if (!part) continue;
    const qCell = [...pre].reverse().find((v) => /^\d{1,3}$/.test(v));
    const q = qCell ? parseInt(qCell, 10) : next[part] + 1;
    if (!(q >= 1)) continue;
    next[part] = Math.max(next[part], q);
    codes.forEach((code, i) => {
      const v = vals[i];
      if (part === 'p1') keys[code].p1[q - 1] = normKeyP1(v);
      else if (part === 'p2') keys[code].p2[q - 1] = [...v.replace(/[\s_,;|-]/g, '')].map(normTF);
      else keys[code].p3[q - 1] = v;
    });
  }
  for (const k of Object.values(keys)) {
    k.p1 = Array.from(k.p1, (x) => x || '');
    k.p2 = Array.from(k.p2, (x) => x || []);
    k.p3 = Array.from(k.p3, (x) => x || '');
  }
  return keys;
}

// Xuất đáp án ra bảng Excel cùng dạng tệp nhập vào (dạng TNMaker): cột A "Phần I/II/III", cột B số câu,
// mỗi mã đề một cột. Phần I nhiều đáp án đúng ghi liền (AB, ABCD là Tất cả); Phần II ghi Đ/S, ý chưa có ghi "?";
// mọi ô là chữ để giữ nguyên dạng (2,6 hay 05). Nhập lại tệp này ra đúng đáp án đang lưu.
export function keysToRows(keys, settings) {
  const codes = Object.keys(keys).sort();
  const pads = codes.map((c) => padKey(keys[c], settings));
  const rows = [['Phần', 'Câu\\Mã Đề', ...codes]];
  const len = (p) => Math.max(0, ...pads.map((k) => k[p].length));
  const LABEL = { p1: 'Phần I', p2: 'Phần II', p3: 'Phần III' };
  for (const p of ['p1', 'p2', 'p3']) {
    for (let i = 0; i < len(p); i++) {
      rows.push([LABEL[p], String(i + 1), ...pads.map((k) => {
        const v = k[p][i];
        if (p === 'p2') return v && v.some(Boolean) ? v.map((x) => (x === 'D' ? 'Đ' : x || '?')).join('') : '';
        return String(v ?? '');
      })]);
    }
  }
  return rows;
}

// Kiểm tra đáp án có đủ số câu theo cài đặt không; trả về danh sách cảnh báo.
export function checkKeys(keys, settings) {
  const warn = [];
  for (const [code, k] of Object.entries(keys)) {
    if (settings.p1.on && k.p1.filter(Boolean).length < settings.p1.n) warn.push(`Mã ${code}: Phần I có ${k.p1.filter(Boolean).length}/${settings.p1.n} câu`);
    if (settings.p2.on && k.p2.filter((g) => g.length === 4 && g.every(Boolean)).length < settings.p2.n) warn.push(`Mã ${code}: Phần II có ${k.p2.filter((g) => g.length === 4 && g.every(Boolean)).length}/${settings.p2.n} câu`);
    if (settings.p3.on && k.p3.filter(Boolean).length < settings.p3.n) warn.push(`Mã ${code}: Phần III có ${k.p3.filter(Boolean).length}/${settings.p3.n} câu`);
  }
  return warn;
}

// ---------- Sửa đáp án từng câu trong thẻ Đáp án

// Đáp án Phần I lưu thành các chữ A–D xếp theo thứ tự, không trùng: "B", "AB", "ABCD" (cả 4 đều đúng).
export function normKeyP1(v) { return [...new Set(String(v ?? '').toUpperCase().replace(/[^A-D]/g, ''))].sort().join(''); }

// Cách hiện một ô đáp án Phần I: "B", "A, B", "Tất cả".
export function showKeyP1(v) { const t = normKeyP1(v); return t.length === 4 ? 'Tất cả' : [...t].join(', '); }

// Phần I: lấy chữ A–D cuối cùng vừa gõ (gõ đè lên chữ cũ vẫn được). Trả về '' nếu ô trống, null nếu không hợp lệ.
export function normP1(v) {
  const t = String(v ?? '').trim().toUpperCase();
  if (!t) return '';
  const last = t[t.length - 1];
  return /[A-D]/.test(last) ? last : null;
}

// Phần III: nhận cả dấu chấm và dấu phẩy thập phân, lưu bằng dấu phẩy như TNMaker (2.5 -> 2,5).
// Phiếu chỉ có 4 cột tô (dấu trừ, chữ số, dấu phẩy) nên đáp số dài quá 4 kí tự không tô được.
export function normP3(v) {
  const t = String(v ?? '').trim().replace(/\s+/g, '').replace(/[.]/g, ',').replace(/^[−–]/, '-');
  if (!t) return { value: '' };
  if (!/^-?(\d+(,\d+)?|,\d+)$/.test(t)) return { err: 'Đáp số chỉ gồm chữ số, có thể có dấu trừ ở đầu và một dấu phẩy hoặc dấu chấm thập phân' };
  if (t.length > 4) return { err: 'Phiếu chỉ tô được 4 kí tự (kể cả dấu trừ và dấu phẩy)' };
  return { value: t };
}

// Bản đáp án một mã đề đủ số câu theo Cấu hình, để hiện và sửa từng ô.
export function padKey(k, settings) {
  const src = k || { p1: [], p2: [], p3: [] };
  const n = (p) => Math.max(settings[p].on ? settings[p].n : 0, (src[p] || []).length);
  return {
    p1: Array.from({ length: n('p1') }, (_, i) => normKeyP1(src.p1[i])),
    p2: Array.from({ length: n('p2') }, (_, i) => [0, 1, 2, 3].map((j) => ((src.p2[i] || [])[j] || ''))),
    p3: Array.from({ length: n('p3') }, (_, i) => String(src.p3[i] ?? '')),
  };
}

// Các ô khác nhau giữa hai bản đáp án, dạng 'p1:3', 'p2:1:0', 'p3:2'.
export function keyDiff(a, b) {
  const out = [];
  const A = a || { p1: [], p2: [], p3: [] }, B = b || { p1: [], p2: [], p3: [] };
  const len = (p) => Math.max((A[p] || []).length, (B[p] || []).length);
  for (let i = 0; i < len('p1'); i++) if ((A.p1[i] || '') !== (B.p1[i] || '')) out.push(`p1:${i}`);
  for (let i = 0; i < len('p2'); i++) for (let j = 0; j < 4; j++) if (((A.p2[i] || [])[j] || '') !== ((B.p2[i] || [])[j] || '')) out.push(`p2:${i}:${j}`);
  for (let i = 0; i < len('p3'); i++) if (String(A.p3[i] ?? '') !== String(B.p3[i] ?? '')) out.push(`p3:${i}`);
  return out;
}

// ---------- Tự nhập mã đề và đáp án (không cần tệp Excel hay mã QR)

// Mã đề thầy cô gõ: 3 hoặc 4 chữ số, lưu đủ 4 số như khi đọc tệp Excel/QR (123 thành 0123).
export function normCode(v) {
  const t = String(v ?? '').trim().replace(/\s+/g, '');
  if (!t) return { err: 'Chưa gõ mã đề' };
  if (!/^\d{3,4}$/.test(t)) return { err: 'Mã đề gồm 3 hoặc 4 chữ số, đúng như học sinh tô trên phiếu' };
  return { code: t.padStart(4, '0') };
}

// Gõ nhanh cả Phần I: "BBDCA…" (có thể có dấu cách, dấu phẩy, số thứ tự câu như "1B 2C"), câu nhiều
// đáp án đúng ghi trong ngoặc: "AB[CD]D", "[ABCD]" là Tất cả. Dấu "-" hay "_" là câu để trống.
export function parseQuickP1(text) {
  const t = String(text ?? '').toUpperCase().replace(/\d+\s*[.):]?/g, ' ');
  const out = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '[' || c === '(') {
      const end = t.indexOf(c === '[' ? ']' : ')', i);
      if (end < 0) return { err: 'Thiếu dấu đóng ngoặc' };
      const inner = t.slice(i + 1, end);
      if (/[^A-D\s,;]/.test(inner)) return { err: `Trong ngoặc chỉ ghi các chữ A, B, C, D (câu ${out.length + 1})` };
      const v = normKeyP1(inner);
      if (!v) return { err: `Ngoặc trống ở câu ${out.length + 1}` };
      out.push(v); i = end + 1; continue;
    }
    if (/[A-D]/.test(c)) out.push(c);
    else if (c === '-' || c === '_') out.push('');
    else if (!/[\s,;.]/.test(c)) return { err: `Kí tự "${c}" không phải A, B, C, D (sau câu ${out.length})` };
    i++;
  }
  return { value: out };
}

// Gõ nhanh cả Phần II: mỗi câu 4 kí tự theo ý a, b, c, d. Đúng gõ Đ, D, T hoặc 1; Sai gõ S, F hoặc 0;
// chữ hoa hay thường đều được. Các câu cách nhau bằng dấu cách, dấu "_" hoặc xuống dòng; gõ liền một dãy
// thì cứ 4 kí tự là một câu. Dấu "-" đứng riêng là câu để trống.
// Bộ gõ Telex tự đổi "DD" thành "Đ" (gõ DDSD thì hiện ĐSD), nên một câu thiếu kí tự mà có Đ thì đọc mỗi Đ là DD.
// Gõ liền cả dãy mà hai cách đọc đều được thì chọn cách cho đúng số câu đang đặt ở thẻ Cấu hình (max).
const twoD = (g) => g.replace(/đ/gi, 'DD');
export function parseQuickP2(text, max) {
  const t = String(text ?? '').replace(/\d+\s*[.):]/g, ' ').trim();
  if (!t) return { value: [] };
  let groups = t.split(/[\s_,;|]+/).filter(Boolean);
  if (groups.length === 1 && groups[0].length > 4) {
    const ok = [groups[0], twoD(groups[0])].filter((x, i, a) => x.length % 4 === 0 && a.indexOf(x) === i);
    const pick = ok.find((x) => x.length / 4 === max) || ok.find((x) => !max || x.length / 4 <= max) || ok[0];
    if (pick) groups = pick.match(/.{4}/g);
  }
  const out = [];
  for (const [i, g0] of groups.entries()) {
    if (/^-+$/.test(g0)) { out.push(['', '', '', '']); continue; }
    const g = g0.length !== 4 && twoD(g0).length === 4 ? twoD(g0) : g0;
    const v = [...g].map(normTF);
    if (v.length !== 4 || v.some((x) => !x)) return { err: `Câu ${i + 1} ("${g0}") phải đủ 4 kí tự Đúng (D, T, Đ) hoặc Sai (S, F)` };
    out.push(v);
  }
  return { value: out };
}

// Gõ nhanh cả Phần III: các đáp số cách nhau bằng dấu cách, dấu "_", dấu ";" hoặc xuống dòng
// (dấu phẩy là dấu thập phân). Dấu "-" đứng riêng là câu để trống.
export function parseQuickP3(text) {
  const t = String(text ?? '').trim();
  if (!t) return { value: [] };
  const out = [];
  for (const [i, x] of t.split(/[\s_;|]+/).filter(Boolean).entries()) {
    if (x === '-') { out.push(''); continue; }
    const r = normP3(x);
    if (r.err) return { err: `Câu ${i + 1} ("${x}"): ${r.err}` };
    out.push(r.value);
  }
  return { value: out };
}

// Chuỗi hiện sẵn trong ô gõ nhanh (cùng dạng parseQuick… đọc lại được).
// Câu trống ở cuối được bỏ đi; câu trống ở giữa ghi "-".
export function quickText(k, part) {
  const trim = (a) => { const b = [...a]; while (b.length && b[b.length - 1] === '-') b.pop(); return b; };
  if (part === 'p1') return trim(k.p1.map((x) => (!x ? '-' : x.length > 1 ? `[${x}]` : x))).join('');
  if (part === 'p2') return trim(k.p2.map((g) => (g.some(Boolean) ? g.map((x) => (x === 'D' ? 'Đ' : x || '?')).join('') : '-'))).join(' ');
  return trim(k.p3.map((x) => x || '-')).join(' ');
}

// Đáp án có ít nhất một câu đã nhập.
export function keyHasAny(k) {
  return !!k && (k.p1.some(Boolean) || k.p2.some((g) => g.some(Boolean)) || k.p3.some(Boolean));
}
