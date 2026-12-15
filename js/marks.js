// Các vòng khoanh vẽ lên ảnh cả phiếu để thầy xem học sinh đúng, sai câu nào.
//  - xanh: ô học sinh tô đúng
//  - đỏ: ô học sinh tô sai
//  - vàng: đáp án đúng của câu (ý) học sinh bỏ trống
//  - vàng nét đứt: đáp án đúng của câu (ý) học sinh làm sai ở Phần I, II
//  Phần III so từng cột: kí tự đúng vòng xanh, kí tự sai vòng đỏ, ô đáp án của cột sai hoặc thiếu vòng vàng.
import { score, p1Letters } from './scoring.js';

export const MARK = { ok: '#22c55e', bad: '#ef4444', blank: '#facc15' };

const P1 = ['A', 'B', 'C', 'D'];
const P2 = ['D', 'S'];

// Ô ứng với kí tự thứ c của đáp số Phần III (4 cột: cột 1 có dấu trừ, cột 2 và 3 có dấu phẩy).
function p3Cell(ch, c, pos) {
  if (c > 3 || !ch) return null;
  if (ch === '-') return c === 0 ? pos.minus : null;
  if (ch === ',') return c === 1 || c === 2 ? pos.comma[c - 1] : null;
  return /\d/.test(ch) ? pos.digits[c][+ch] : null;
}
const p3Chars = (str) => [...String(str || '').trim().replace('.', ',')].slice(0, 4);
// cols: cột thật của từng kí tự (học sinh bỏ trống cột giữa, như 1 _ 9 8); không có thì các kí tự nằm liền từ cột đầu.
export function p3Cells(str, pos, cols = null) {
  const ch = p3Chars(str);
  const cs = cols && cols.length === ch.length ? cols : ch.map((_, c) => c);
  return ch.map((x, k) => p3Cell(x, cs[k], pos)).filter(Boolean);
}

export function sheetMarks(x, key, settings, pos) {
  const marks = [];
  if (!key) return marks;
  const sc = score(x.answers, key, settings);
  const add = (p, kind, dashed = false) => { if (p) marks.push({ x: p[0], y: p[1], kind, dashed }); };
  pos.p1.forEach((q, i) => {
    const a = x.answers.p1[i] || '', ks = p1Letters(key.p1[i]);
    if (!ks.length) return;
    const at = (l) => q[P1.indexOf(l)];
    // Câu nhiều đáp án đúng: tô một ô trong đó thì khoanh xanh ô đó; bỏ trống hay sai thì khoanh vàng mọi ô đúng.
    // Câu Tất cả: ai cũng có điểm, chỉ khoanh xanh ô học sinh tô (nếu tô một ô).
    if (ks.length === 4) { if (P1.includes(a)) add(at(a), 'ok'); return; }
    if (!a) ks.forEach((l) => add(at(l), 'blank'));
    else if (sc.detail.p1[i]) add(at(a), 'ok');
    else { if (P1.includes(a)) add(at(a), 'bad'); ks.forEach((l) => add(at(l), 'blank', true)); }
  });
  pos.p2.forEach((q, i) => q.forEach((it, j) => {
    const a = (x.answers.p2[i] || [])[j] || '', k = (key.p2[i] || [])[j] || '';
    if (!k) return;
    const ka = P2.indexOf(k);
    if (!a) add(it[ka], 'blank');
    else if (sc.detail.p2[i] && sc.detail.p2[i][j]) add(it[ka], 'ok');
    else { if (P2.includes(a)) add(it[P2.indexOf(a)], 'bad'); add(it[ka], 'blank', true); }
  }));
  pos.p3.forEach((q, i) => {
    const a = x.answers.p3[i] || '', k = key.p3[i];
    if (k == null || k === '') return;
    const cols = x.p3cols && x.read && x.read.p3 && x.read.p3[i] === a ? x.p3cols[i] : null;
    if (!a) p3Cells(k, q).forEach((p) => add(p, 'blank'));
    else if (sc.detail.p3[i]) p3Cells(a, q, cols).forEach((p) => add(p, 'ok'));
    else {
      // So từng cột: kí tự tô đúng vòng xanh, tô sai vòng đỏ, cột tô sai hoặc bỏ trống thì vòng vàng ở ô đáp án.
      const a0 = p3Chars(a), kc = p3Chars(k), ac = [];
      const cs = cols && cols.length === a0.length ? cols : a0.map((_, c) => c);
      a0.forEach((ch, j) => { if (cs[j] < 4) ac[cs[j]] = ch; });
      for (let c = 0; c < 4; c++) {
        if (ac[c] && ac[c] === kc[c]) { add(p3Cell(ac[c], c, q), 'ok'); continue; }
        if (ac[c]) add(p3Cell(ac[c], c, q), 'bad');
        if (kc[c]) add(p3Cell(kc[c], c, q), 'blank');
      }
    }
  });
  return marks;
}

// Vẽ các vòng lên ngữ cảnh 2D của canvas cùng cỡ ảnh phiếu.
export function drawMarks(ctx, marks, r) {
  ctx.save();
  for (const m of marks) {
    ctx.beginPath();
    // Vòng vừa khít vòng tròn in sẵn của ô, không trùm sang ô bên cạnh.
    ctx.lineWidth = Math.max(3, r * 0.34);
    ctx.setLineDash(m.dashed ? [r * 0.55, r * 0.4] : []);
    ctx.strokeStyle = MARK[m.kind];
    ctx.arc(m.x, m.y, r * 1.08, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Ghi điểm máy chấm bằng chữ đỏ vào ô "Điểm" trên ảnh phiếu (viền trắng mỏng cho dễ đọc khi đè lên nét bút).
export function drawScore(ctx, text, box) {
  if (!text) return;
  ctx.save();
  let size = box.h * 0.78;
  const font = (px) => `700 ${px}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  ctx.font = font(size);
  const tw = ctx.measureText ? ctx.measureText(text).width : 0;
  if (tw > box.w * 0.9) { size *= box.w * 0.9 / tw; ctx.font = font(size); }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, size * 0.12);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeText(text, cx, cy);
  ctx.fillStyle = '#dc2626';
  ctx.fillText(text, cx, cy);
  ctx.restore();
}
