// Đáp án: đọc tệp Excel và mã QR theo dạng của TNMaker (DT Mix xuất ra đúng dạng này).
//
// Mã QR TNMaker là chữ JSON, ví dụ:
//   {"success":true,"type":5,"1201":"BBDD...#SĐĐĐ_ĐĐSS_SSĐĐ_ĐSĐĐ#33_7479_181_2,6_198_517", ...}
//   Phần I: chuỗi chữ cái; Phần II: các nhóm Đ/S nối bằng "_"; Phần III: các đáp số nối bằng "_".
//
// Tệp Excel: hàng tiêu đề có các mã đề; mỗi hàng sau là một câu: cột A "Phần I/II/III", cột B số câu.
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

function partOf(label) {
  const t = String(label || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (/III|\b3\b/.test(t)) return 'p3';
  if (/II|\b2\b/.test(t)) return 'p2';
  if (/I|\b1\b/.test(t)) return 'p1';
  return null;
}

// rows: mảng 2 chiều đọc từ trang Excel đầu tiên có mã đề.
export function parseKeySheet(rows) {
  let hdr = -1, codeCols = [];
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const cols = [];
    (rows[r] || []).forEach((v, c) => { if (/^\d{3,4}$/.test(String(v ?? '').trim())) cols.push(c); });
    if (cols.length) { hdr = r; codeCols = cols; break; }
  }
  if (hdr < 0) throw new Error('Không thấy hàng mã đề trong tệp Excel');
  const keys = {};
  for (const c of codeCols) keys[String(rows[hdr][c]).trim().padStart(4, '0')] = { p1: [], p2: [], p3: [] };
  let part = null;
  for (let r = hdr + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const p = partOf(row[0]);
    if (p) part = p;
    const q = parseInt(String(row[1] ?? '').trim(), 10);
    if (!part || !(q >= 1)) continue;
    for (const c of codeCols) {
      const code = String(rows[hdr][c]).trim().padStart(4, '0');
      const v = String(row[c] ?? '').trim();
      if (part === 'p1') keys[code].p1[q - 1] = v.toUpperCase();
      else if (part === 'p2') keys[code].p2[q - 1] = [...v].map(normTF);
      else keys[code].p3[q - 1] = v;
    }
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
