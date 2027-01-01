// Phiếu TNMaker mẫu in chữ số trong ô số báo danh, mã đề (js/phieu/tnmakerso): vẽ phiếu giả từ khuôn rồi đọc lại.
import assert from 'node:assert/strict';
import { formById, otherForm, sameFamily } from '../js/phieu/index.js';

const so = formById('tnmakerso'), trong = formById('tnmaker2025');
const tpl = so.tpl;
const W = 1080, H = Math.round(W / tpl.aspect), M = 70;
// 7 nét của chữ số kiểu đồng hồ: trên, trái trên, phải trên, giữa, trái dưới, phải dưới, dưới
const SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];

function draw(a, { digits = true, ink = 70 } = {}) {
  const w = W + 2 * M, h = H + 2 * M, data = new Uint8Array(w * h).fill(225);
  const P = (u, v) => [M + u * W, M + v * H], R = tpl.bubbleR * W;
  const rect = (x0, y0, x1, y1, c) => { for (let y = Math.round(y0); y < Math.round(y1); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) data[y * w + x] = Math.min(data[y * w + x], c); };
  const ring = (x, y, c) => { for (let t = 0; t < 360; t++) { const q = t * Math.PI / 180; data[Math.round(y + R * Math.sin(q)) * w + Math.round(x + R * Math.cos(q))] = c; } };
  const disk = (x, y, c, r = R) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) { const k = Math.round(y + dy) * w + Math.round(x + dx); data[k] = Math.min(data[k], c); } };
  for (const m of tpl.markers) { const [x, y] = P(m.x, m.y), s = m.s * W / 2; rect(x - s, y - s, x + s, y + s, 25); }
  const bubble = (u, v, on) => { const [x, y] = P(u, v); ring(x, y, 120); if (on) disk(x, y, ink); };
  const table = (t, str) => t.x.forEach((u, c) => t.y.forEach((v, k) => {
    const [x, y] = P(u, v), cw = tpl.cell[0] * W, ch = tpl.cell[1] * W;
    if (digits) {
      for (const [x0, y0, x1, y1] of [[x - cw, y - ch, x + cw, y - ch + 2], [x - cw, y - ch, x - cw + 2, y + ch]]) rect(x0, y0, x1, y1, 70);
      const a0 = 4, b = 7, n = 2, s = SEG[k];
      const L = [[-a0, -b, a0, -b + n], [-a0, -b, -a0 + n, 0], [a0 - n, -b, a0, 0], [-a0, -1, a0, 1], [-a0, 0, -a0 + n, b], [a0 - n, 0, a0, b], [-a0, b - n, a0, b]];
      L.forEach((r, i) => { if (s[i] === '1') rect(x + r[0], y + r[1], x + r[2], y + r[3], 50); });
    }
    bubble(u, v, (str[c] || '').includes(String(k)));
  }));
  table(tpl.sbd, a.sbd); table(tpl.made, a.made);
  tpl.p1.forEach((q, i) => q.x.forEach((u, j) => bubble(u, q.y, a.p1[i] === 'ABCD'[j])));
  tpl.p2.forEach((q, i) => q.forEach((it, k) => it.x.forEach((u, j) => bubble(u, it.y, (a.p2[i] || '')[k] === 'DS'[j]))));
  tpl.p3.forEach((q, i) => { // từng cột là chuỗi các kí tự tô trong cột đó
    const c = a.p3[i] || [];
    bubble(q.minus.x, q.minus.y, (c[0] || '').includes('-'));
    q.comma.x.forEach((u, j) => bubble(u, q.comma.y, (c[j + 1] || '').includes(',')));
    q.x.forEach((u, j) => q.digitsY.forEach((v, k) => bubble(u, v, (c[j] || '').includes(String(k)))));
  });
  return { w, h, data };
}
const copy = (g) => ({ ...g, data: new Uint8Array(g.data) });

const A = { sbd: [...'12226022'], made: [...'1222'], p1: 'ABCDABCDABCDABCDAB', p2: ['DSDS', 'DDSS', 'SSDD', 'DSSD'],
  p3: [['2', '0', ',', '3'], ['1', '9', '8'], ['4', '2', ',8', '1'], ['-', '3'], ['2', '', '', '8'], []] };
const g = draw(A);
const r = so.read(copy(g));
assert.ok(r.ok);
assert.equal(r.made, '1222'); // cả bốn cột mã đề và nhiều cột số báo danh tô cùng hàng vẫn đọc đúng
assert.equal(r.sbd, '12226022');
assert.equal(r.answers.p1.join(''), A.p1);
assert.deepEqual(r.answers.p2.slice(0, 4).map((x) => x.join('')), A.p2);
assert.deepEqual(r.answers.p3, ['20,3', '198', '42,81', '-3', '28', '']);
assert.deepEqual(r.flags, []);

// Không tô số báo danh: để trống, không báo. Mã đề tô hai ô một cột: báo, không đoán bừa.
const r2 = so.read(copy(draw({ ...A, sbd: [], made: ['1', '2', '05', '3'] })));
assert.equal(r2.sbd, '--------');
assert.equal(r2.made, '12*3');
assert.ok(r2.flags.some((f) => f.part === 'made' && f.reason === 'Tô nhiều ô') && !r2.flags.some((f) => f.part === 'sbd'));

// Bút chì nhạt vẫn đọc được mã đề.
assert.equal(so.read(copy(draw(A, { ink: 165 }))).made, '1222');

// Nhận ra phiếu in chữ số khi bài kiểm tra đang chọn mẫu ô trống; không nhận nhầm mẫu ô trống.
assert.equal(otherForm('tnmaker2025', trong.read(copy(g)).rect), so);
assert.equal(otherForm(undefined, trong.read(copy(g)).rect), so); // bài cũ chưa ghi loại phiếu
assert.equal(otherForm('tnmaker2025', trong.read(copy(draw(A, { digits: false }))).rect), null);
assert.equal(otherForm('tnmakerso', r.rect), null);
assert.equal(otherForm('bgd1239', r.rect), null);
assert.ok(sameFamily('tnmaker2025', 'tnmakerso') && !sameFamily('tnmakerso', 'bgd1239'));
// Hai mẫu dùng chung ảnh đã lưu: các ô Phần I, II, III phải trùng chỗ.
for (const p of ['p1', 'p2', 'p3', 'markers', 'aspect', 'bubbleR']) assert.deepEqual(so.tpl[p], trong.tpl[p]);
console.log('mauso: OK');
