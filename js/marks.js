// Các vòng khoanh vẽ lên ảnh cả phiếu để thầy xem học sinh đúng, sai câu nào.
//  - xanh: ô học sinh tô đúng
//  - đỏ: ô học sinh tô sai
//  - vàng: đáp án đúng của câu (ý) học sinh bỏ trống
//  - vàng nét đứt: đáp án đúng của câu (ý) học sinh làm sai
import { score } from './scoring.js';

export const MARK = { ok: '#22c55e', bad: '#ef4444', blank: '#facc15' };

const P1 = ['A', 'B', 'C', 'D'];
const P2 = ['D', 'S'];

// Chữ số / dấu của đáp số Phần III ứng với ô nào trên phiếu (4 cột: cột 1 có dấu trừ, cột 2 và 3 có dấu phẩy).
export function p3Cells(str, pos) {
  const out = [];
  const t = String(str || '').trim().replace('.', ',');
  [...t].slice(0, 4).forEach((ch, c) => {
    if (ch === '-' && c === 0) out.push(pos.minus);
    else if (ch === ',' && (c === 1 || c === 2)) out.push(pos.comma[c - 1]);
    else if (/\d/.test(ch)) out.push(pos.digits[c][+ch]);
  });
  return out.filter(Boolean);
}

export function sheetMarks(x, key, settings, pos) {
  const marks = [];
  if (!key) return marks;
  const sc = score(x.answers, key, settings);
  const add = (p, kind, dashed = false) => { if (p) marks.push({ x: p[0], y: p[1], kind, dashed }); };
  pos.p1.forEach((q, i) => {
    const a = x.answers.p1[i] || '', k = (key.p1[i] || '').toUpperCase();
    if (!k) return;
    const ka = P1.indexOf(k);
    if (!a) add(q[ka], 'blank');
    else if (sc.detail.p1[i]) add(q[ka], 'ok');
    else { if (P1.includes(a)) add(q[P1.indexOf(a)], 'bad'); add(q[ka], 'blank', true); }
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
    if (!a) p3Cells(k, q).forEach((p) => add(p, 'blank'));
    else if (sc.detail.p3[i]) p3Cells(a, q).forEach((p) => add(p, 'ok'));
    else { p3Cells(a, q).forEach((p) => add(p, 'bad')); p3Cells(k, q).forEach((p) => add(p, 'blank', true)); }
  });
  return marks;
}

// Vẽ các vòng lên ngữ cảnh 2D của canvas cùng cỡ ảnh phiếu.
export function drawMarks(ctx, marks, r) {
  ctx.save();
  for (const m of marks) {
    ctx.beginPath();
    ctx.lineWidth = m.dashed ? Math.max(3, r * 0.4) : Math.max(4, r * 0.6);
    ctx.setLineDash(m.dashed ? [r * 0.7, r * 0.45] : []);
    ctx.strokeStyle = MARK[m.kind];
    ctx.arc(m.x, m.y, r * (m.dashed ? 1.85 : 1.5), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
