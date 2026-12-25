// Lọc và gộp ảnh cho camera cũ, tự giải nén tệp Excel, và lệnh thay thế cho trình duyệt cũ.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { smooth, average, noise, NOISY, sameSheet, doubts, keepP3Flags } from '../js/chupthem.js';
import { inflateJs } from '../js/xlsx.js';

// Nhiễu: đo đúng cỡ, gộp và lọc thì giảm.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const img = (sd) => ({ w: 300, h: 300, data: Uint8Array.from({ length: 90000 }, () => 150 + sd * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())) });
const a = img(10), sach = img(1);
assert.ok(Math.abs(noise(a) - 10) < 1.5, 'đo nhiễu ' + noise(a));
assert.ok(noise(sach) < NOISY);
assert.ok(noise(average([a, img(10), img(10), img(10)])) < 6.5);
assert.ok(noise(smooth(a)) < 5);

// Gộp các lần đọc.
const n = { p1: 4, p2: 1, p3: 2 };
const doc = (p1, p3, more = {}) => ({ ok: true, made: '1201', sharp: 50, flags: [], answers: { p1: [...p1], p2: [['D', 'S', 'D', 'S']], p3 }, ...more });
const r1 = doc('ABCD', ['144', '36']), r2 = doc('ABCA', ['144', '36']), r3 = doc('ABCA', ['144', '36']);
assert.equal(sameSheet([r1, r2, { ok: false }, doc('ABCD', ['144', '36'], { made: '1202' }), doc('ABCD', ['144', '36'], { sharp: 5 })], n).length, 2);
assert.equal(sameSheet([r1, doc('DCBA', ['1', '2'])], n).length, 1, 'phiếu khác không được gộp chung');
assert.deepEqual(doubts(r1, [r1, r2, r3], n).map((f) => [f.part, f.q]), [['p1', 3]]);
assert.deepEqual(doubts(r2, [r1, r2, r3], n), []);
const dau = doc('ABCD', ['7', '36'], { flags: [{ part: 'p3', q: 0, reason: 'x' }] });
assert.equal(keepP3Flags(doc('ABCD', ['75', '36']), dau, [false, true]).length, 1, 'đáp số gạch bỏ vẫn phải báo');
assert.equal(keepP3Flags(doc('ABCD', ['144', '36']), dau, [true, true]).length, 0);
assert.equal(keepP3Flags(doc('ABCD', ['7', '36']), dau, []).length, 0);

// Tự giải nén phải khớp zlib ở mọi kiểu nén.
for (const b of [Buffer.alloc(0), Buffer.from('a'), fs.readFileSync(new URL('../js/app.js', import.meta.url)), Buffer.alloc(100000, 7)]) {
  for (const level of [0, 1, 9]) for (const strategy of [0, 2, 4]) {
    assert.equal(Buffer.compare(Buffer.from(inflateJs(new Uint8Array(zlib.deflateRawSync(b, { level, strategy })))), b), 0);
  }
}

// structuredClone thay thế: chép sâu, sửa bản chép không đổi bản gốc.
const w = {};
class K { replaceChildren() {} }
new Function('window', 'Element', 'Document', 'DocumentFragment', 'navigator', 'document', fs.readFileSync(new URL('../js/tuong-thich.js', import.meta.url), 'utf8'))(w, K, K, K, { userAgent: '' }, {});
const g = { p1: ['A', ''], p2: [['D', 'S']], x: null, n: 1 }, c = w.structuredClone(g);
assert.deepEqual(c, g); c.p2[0][0] = 'S'; assert.equal(g.p2[0][0], 'D');
console.log('chụp thêm, trình duyệt cũ: OK');
