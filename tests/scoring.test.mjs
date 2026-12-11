import assert from 'node:assert/strict';
import { defaultSettings, score, maxScore, validateSettings, counts } from '../js/scoring.js';

const s = defaultSettings();
assert.equal(maxScore(s), 10);
assert.deepEqual(validateSettings(s), []);
const key = {
  p1: [...'ABCDABCDABCDABCDAB'],
  p2: [['D', 'D', 'S', 'S'], ['S', 'D', 'S', 'D'], ['D', 'S', 'D', 'S'], ['S', 'S', 'D', 'D']],
  p3: ['12', '2,5', '-3', '0,75', '100', '7'],
};
// Bài đúng hết.
assert.equal(score(key, key, s).total, 10);
// Phần I sai 2 câu, bỏ 1; Phần II đúng 4/3/2/1 ý; Phần III ghi 2.50 vẫn đúng, sai 1 câu.
const ans = {
  p1: ['A', 'B', 'C', 'D', 'B', 'B', 'C', 'D', 'A', '', 'C', 'D', 'A', 'B', 'C', 'D', 'A', '*'],
  p2: [['D', 'D', 'S', 'S'], ['S', 'D', 'S', 'S'], ['D', 'S', 'S', 'D'], ['S', 'D', 'S', 'S']],
  p3: ['12', '2,50', '-3', '0,7', '100', '7'],
};
const r = score(ans, key, s);
assert.equal(r.p1Correct, 15); // sai câu 5, bỏ câu 10, tô nhiều câu 18
assert.equal(r.p1, 3.75);
assert.deepEqual(r.p2Detail, [4, 3, 2, 1]);
assert.equal(r.p2, 2.5);
assert.equal(r.p3Correct, 5);
assert.equal(r.p3, 1.25);
assert.equal(r.total, 7.5);
// Đổi cài đặt: tắt Phần III, Phần I 12 câu 6 điểm, Phần II 2 câu.
const s2 = defaultSettings();
s2.p1.n = 12; s2.p1.total = 6; s2.p2.n = 2; s2.p3.on = false;
assert.deepEqual(counts(s2), { p1: 12, p2: 2, p3: 0 });
assert.equal(maxScore(s2), 8);
const r2 = score(ans, key, s2);
assert.equal(r2.p1, 5); // 10/12 đúng
assert.equal(r2.p2, 1.75);
assert.equal(r2.total, 6.75);
// Kiểm tra giới hạn.
const bad = defaultSettings(); bad.p1.n = 41; bad.p3.n = 0;
assert.equal(validateSettings(bad).length, 2);
console.log('scoring: OK');
