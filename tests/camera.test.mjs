// Lúc nào thì tự chụp: phiếu đứng yên, có tay che, máy chậm, và tự động quét như cũ.
import assert from 'node:assert/strict';
import { SheetCamera } from '../js/camera.js';
globalThis.document = { createElement: () => ({}) };
const C = (d = 0) => [[10 + d, 10], [400 + d, 10], [400 + d, 600], [10 + d, 600]];
const P = (k = 0) => Uint8Array.from({ length: 100 }, (_, i) => (i < k ? 90 : 200)); // k điểm bị che
const cam = (auto) => new SheetCamera({}, {}, null, { form: 'tnmaker2025', auto });
const see = (c, seq) => { c.history = []; for (const [t, d, k] of seq) { c.note(C(d), P(k)); c.history[c.history.length - 1].t = t; } return c.steady(9.6, c.once); };
const a = cam(true);
assert.equal(see(a, [[0], [900]]), false, 'tự động quét: vẫn cần 3 lần');
assert.equal(see(a, [[0], [100], [200]]), true);
assert.equal(see(a, [[0, 40], [100], [200]]), false);
const m = cam(false); m.waitNext();
assert.equal(see(m, [[0]]), false);
assert.equal(see(m, [[0], [120]]), false, 'máy nhanh: 2 lần sát nhau chưa đủ');
assert.equal(see(m, [[0], [120], [240]]), true);
assert.equal(see(m, [[0], [600]]), true, 'máy chậm: 2 lần cách nhau đủ lâu');
assert.equal(see(m, [[0, 40], [600]]), false, 'phiếu còn xê dịch');
assert.equal(see(m, [[0], [600, 0, 30]]), false, 'tay còn che');
assert.equal(see(m, [[0, 0, 30], [120, 0, 30], [240]]), false, 'tay vừa rút ra');
assert.equal(see(m, [[0], [1, 0, 30], [2], [3, 0, 30], [4]]), true, 'đèn nhấp nháy: không chờ mãi');
// Đang soát bài mà tờ mới đã nằm yên thì bấm Chụp bài tiếp theo là dùng luôn các lần đã thấy; thấy lâu rồi thì bỏ.
m.rest(true); m.once = false; for (let i = 0; i < 4; i++) m.note(C(), P());
m.waitNext(); assert.equal(m.history.length, 3);
m.history.forEach((x) => { x.t -= 5000; }); m.waitNext(); assert.equal(m.history.length, 0);
console.log('đứng yên thì chụp: OK');
