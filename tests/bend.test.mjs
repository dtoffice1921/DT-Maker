// Phiếu cong (giấy vênh khi chụp): vẽ một phiếu giả theo khuôn, tô vài ô, uốn cong ảnh như phiếu mã 1219
// (giữa mép trên võng xuống, mép trái hõm vào khoảng nửa tới một hàng ô), rồi đọc lại.
import assert from 'node:assert/strict';
import tpl from '../js/phieu/tnmaker2025/template.js';
import { processImage } from '../js/phieu/tnmaker2025/omr.js';
import { sheetMarks } from '../js/marks.js';

const W = 1100, H = Math.round(W / tpl.aspect), PAD = 60;
const IW = W + 2 * PAD, IH = H + 2 * PAD;
const P = (u, v) => [PAD + u * W, PAD + v * H];

function render(ans) {
  const img = new Float32Array(IW * IH).fill(225);
  const disk = (cx, cy, r, val, ring = 0) => {
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (ring ? Math.abs(d - r) < ring : d <= r) img[y * IW + x] = val;
    }
  };
  const square = (cx, cy, s) => {
    for (let y = Math.round(cy - s / 2); y < cy + s / 2; y++) for (let x = Math.round(cx - s / 2); x < cx + s / 2; x++) img[y * IW + x] = 25;
  };
  for (const m of tpl.markers) { const [x, y] = P(m.x, m.y); square(x, y, m.s * W); }
  const r = tpl.bubbleR * W;
  const bubble = (u, v, on) => { const [x, y] = P(u, v); disk(x, y, r, 110, 1); if (on) disk(x, y, r * 0.9, 60); };
  tpl.made.x.forEach((x, c) => tpl.made.y.forEach((y, k) => bubble(x, y, +ans.made[c] === k)));
  tpl.sbd.x.forEach((x) => tpl.sbd.y.forEach((y) => bubble(x, y, false)));
  tpl.p1.forEach((q, i) => q.x.forEach((x, k) => bubble(x, q.y, ans.p1[i] === 'ABCD'[k])));
  tpl.p2.forEach((q, i) => q.forEach((it, j) => it.x.forEach((x, k) => bubble(x, it.y, (ans.p2[i] || '')[j] === 'DS'[k]))));
  tpl.p3.forEach((q, i) => {
    const want = ans.p3[i] || {}; // cột -> chữ số
    bubble(q.minus.x, q.minus.y, false);
    q.comma.x.forEach((x) => bubble(x, q.comma.y, false));
    q.x.forEach((x, c) => q.digitsY.forEach((y, k) => bubble(x, y, want[c] === k)));
  });
  return img;
}

// Uốn: lấy mẫu ở (x - dx, y - dy). Bốn góc đứng yên.
function bend(img, ax, ay) {
  const out = new Uint8Array(IW * IH);
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
    const u = (x - PAD) / W, v = (y - PAD) / H;
    const cu = Math.min(1, Math.max(0, u)), cv = Math.min(1, Math.max(0, v));
    const dy = ay * Math.sin(Math.PI * cu) * Math.sin(Math.PI * Math.min(1, cv * 1.4));
    const dx = ax * Math.sin(Math.PI * cv) * (1 - cu) ** 1.5;
    const sx = Math.min(IW - 2, Math.max(0, x - dx)), sy = Math.min(IH - 2, Math.max(0, y - dy));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, i = y0 * IW + x0;
    const t = img[i] + (img[i + 1] - img[i]) * fx, b = img[i + IW] + (img[i + IW + 1] - img[i + IW]) * fx;
    out[y * IW + x] = Math.round(t + (b - t) * fy);
  }
  return out;
}

const ans = {
  made: '1219',
  p1: 'BADBCDADADDBDADBBD'.split(''),
  p2: ['DSDD', 'DDSS', 'SSDD', 'DDSD'],
  // Câu 4: học sinh tô 1 ở cột 1, bỏ trống cột 2, tô 9 và 8 ở cột 3, 4.
  p3: [{ 0: 3, 1: 3 }, { 0: 1, 1: 4 }, { 0: 6, 3: 1 }, { 0: 1, 2: 9, 3: 8 }],
};
const flat = render(ans);
for (const [ax, ay] of [[0, 0], [18, 24], [24, 32], [-14, -22]]) {
  const img = { w: IW, h: IH, data: bend(flat, ax, ay) };
  const r = processImage(img, tpl, { p1: 18, p2: 4, p3: 4 });
  assert.ok(r.ok, `uốn ${ax},${ay}: không thấy 4 góc`);
  assert.equal(r.made, '1219');
  assert.deepEqual(r.answers.p1, ans.p1, `uốn ${ax},${ay}: Phần I`);
  assert.deepEqual(r.answers.p2.map((g) => g.join('')), ans.p2, `uốn ${ax},${ay}: Phần II`);
  assert.deepEqual(r.answers.p3, ['33', '14', '61', '198'], `uốn ${ax},${ay}: Phần III`);
  assert.deepEqual(r.flags.filter((f) => ['p1', 'p2', 'p3'].includes(f.part)), [], `uốn ${ax},${ay}: không báo câu nào`);
  assert.deepEqual(r.p3cols[3], [0, 2, 3]);
  assert.deepEqual(r.p3cols[2], [0, 3]);
}

// Khoanh Phần III theo đúng cột học sinh tô (bỏ trống cột giữa).
const pos = { p1: [], p2: [], p3: [{ minus: [0, 0], comma: [[1, 0], [2, 0]], digits: [0, 1, 2, 3].map((c) => Array.from({ length: 10 }, (_, k) => [c, k])) }] };
const x = { answers: { p1: [], p2: [], p3: ['198'] }, read: { p3: ['198'] }, p3cols: [[0, 2, 3]] };
const settings = { p1: { on: false, n: 0 }, p2: { on: false, n: 0 }, p3: { on: true, n: 1, pts: 0.25 } };
let mk = sheetMarks(x, { p1: [], p2: [], p3: ['198'] }, settings, pos);
assert.deepEqual(mk.map((m) => [m.x, m.y, m.kind]), [[0, 1, 'ok'], [2, 9, 'ok'], [3, 8, 'ok']]);
// Thầy đã sửa câu đó thì khoanh liền từ cột đầu như trước.
mk = sheetMarks({ ...x, answers: { p1: [], p2: [], p3: ['198'] }, read: { p3: ['19'] } }, { p1: [], p2: [], p3: ['198'] }, settings, pos);
assert.deepEqual(mk.map((m) => [m.x, m.y]), [[0, 1], [1, 9], [2, 8]]);
console.log('phiếu cong: OK');
