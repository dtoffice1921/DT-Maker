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

export function keyToString(k) {
  return `${k.p1.join('')}#${k.p2.map((g) => g.map((x) => (x === 'D' ? 'Đ' : x)).join('')).join('_')}#${k.p3.join('_')}`;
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
      if (part === 'p1') keys[code].p1[q - 1] = v.toUpperCase();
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

// Kiểm tra đáp án có đủ số câu theo cài đặt không; trả về danh sách cảnh báo.
export function checkKeys(keys, settings) {
  const warn = [];
  for (const [code, k] of Object.entries(keys)) {
    if (settings.p1.on && k.p1.filter(Boolean).length < settings.p1.n) warn.push(`Mã ${code}: Phần I có ${k.p1.filter(Boolean).length}/${settings.p1.n} câu`);
    if (settings.p2.on && k.p2.filter((g) => g.length === 4).length < settings.p2.n) warn.push(`Mã ${code}: Phần II có ${k.p2.filter((g) => g.length === 4).length}/${settings.p2.n} câu`);
    if (settings.p3.on && k.p3.filter(Boolean).length < settings.p3.n) warn.push(`Mã ${code}: Phần III có ${k.p3.filter(Boolean).length}/${settings.p3.n} câu`);
  }
  return warn;
}
