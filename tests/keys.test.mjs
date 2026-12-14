import assert from 'node:assert/strict';
import { parseQrText, parseKeySheet, keyToString, checkKeys } from '../js/keys.js';
import { defaultSettings } from '../js/scoring.js';
import { readXlsx, writeXlsx } from '../js/xlsx.js';

// Mẫu QR theo dạng TNMaker (đáp án bịa, không phải đề thật).
const qr = JSON.stringify({
  success: true, type: 5,
  '1201': 'ABCDABCDABCDABCDAB#ĐĐSS_SĐSĐ_ĐSĐS_SSĐĐ#12_2,5_-3_0,75_100_7',
  '1202': 'DCBADCBADCBADCBADC#SSĐĐ_ĐĐĐĐ_SSSS_ĐSSĐ#1_2_3_4_5_6',
});
const k = parseQrText(qr);
assert.deepEqual(Object.keys(k).sort(), ['1201', '1202']);
assert.equal(k['1201'].p1.join(''), 'ABCDABCDABCDABCDAB');
assert.deepEqual(k['1201'].p2[0], ['D', 'D', 'S', 'S']);
assert.deepEqual(k['1201'].p3, ['12', '2,5', '-3', '0,75', '100', '7']);
assert.equal(keyToString(k['1201']), 'ABCDABCDABCDABCDAB#ĐĐSS_SĐSĐ_ĐSĐS_SSĐĐ#12_2,5_-3_0,75_100_7');
assert.deepEqual(checkKeys(k, defaultSettings()), []);
assert.throws(() => parseQrText('hello'));

// Excel: viết ra theo dạng tệp TNMaker rồi đọc lại.
const rows = [['Phần', 'Câu\\Mã Đề', '1201', '1202']];
for (let i = 0; i < 18; i++) rows.push([i === 0 ? 'Phần I' : '', i + 1, k['1201'].p1[i], k['1202'].p1[i]]);
for (let i = 0; i < 4; i++) rows.push([i === 0 ? 'Phần II' : '', i + 1, k['1201'].p2[i].map((x) => (x === 'D' ? 'Đ' : x)).join(''), k['1202'].p2[i].map((x) => (x === 'D' ? 'Đ' : x)).join('')]);
for (let i = 0; i < 6; i++) rows.push([i === 0 ? 'Phần III' : '', i + 1, k['1201'].p3[i], k['1202'].p3[i]]);
const blob = writeXlsx([{ name: 'Đáp án', rows }]);
const sheets = await readXlsx(await blob.arrayBuffer());
assert.equal(sheets[0].name, 'Đáp án');
const k2 = parseKeySheet(sheets[0].rows);
assert.deepEqual(k2, k);

// Excel dạng DT Mix: cột A chỉ có số câu, đánh lại từ 1 ở mỗi phần, không ghi nhãn phần.
// Phần III ở đây chỉ có 3 câu và đáp số trùng số câu (1, 2, 3) để chắc bộ đọc không lẫn số câu với nhãn phần.
const rowsB = [['Câu\\Mã Đề', '1201', '1202']];
for (let i = 0; i < 18; i++) rowsB.push([String(i + 1), k['1201'].p1[i], k['1202'].p1[i]]);
for (let i = 0; i < 4; i++) rowsB.push([String(i + 1), k['1201'].p2[i].map((x) => (x === 'D' ? 'Đ' : x)).join(''), k['1202'].p2[i].map((x) => (x === 'D' ? 'Đ' : x)).join('')]);
for (const [i, a, b] of [[1, '144', '3'], [2, '36', '2,5'], [3, '1', '37']]) rowsB.push([String(i), a, b]);
const kB = parseKeySheet((await readXlsx(await writeXlsx([{ name: 'Đáp án', rows: rowsB }]).arrayBuffer()))[0].rows);
assert.equal(kB['1201'].p1.join(''), k['1201'].p1.join(''));
assert.deepEqual(kB['1202'].p2, k['1202'].p2);
assert.deepEqual(kB['1201'].p3, ['144', '36', '1']);
assert.deepEqual(kB['1202'].p3, ['3', '2,5', '37']);

// Tệp Excel thật của thầy (chỉ chạy trên máy có tệp, không đưa vào kho mã).
const real = process.env.DTM_REAL_XLSX;
if (real) {
  const fs = await import('node:fs');
  const s = await readXlsx(fs.readFileSync(real));
  const kr = parseKeySheet(s[0].rows);
  console.log('  tệp thật:', Object.keys(kr).length, 'mã đề; cảnh báo:', checkKeys(kr, defaultSettings()).length);
  if (process.env.DTM_REAL_QR) {
    const qrk = {};
    for (const t of process.env.DTM_REAL_QR.split('\n').filter(Boolean)) Object.assign(qrk, parseQrText(t));
    assert.deepEqual(qrk, kr);
    console.log('  QR thật khớp Excel thật:', Object.keys(qrk).length, 'mã đề');
  }
}
console.log('keys: OK');

// Sửa đáp án từng câu
import { normP1, normP3, padKey, keyDiff } from '../js/keys.js';
assert.equal(normP1('b'), 'B'); assert.equal(normP1('BC'), 'C'); assert.equal(normP1(''), ''); assert.equal(normP1('x'), null); assert.equal(normP1('E'), null);
assert.deepEqual(normP3('2.5'), { value: '2,5' }); assert.deepEqual(normP3('2,5'), { value: '2,5' }); assert.deepEqual(normP3(' -3 '), { value: '-3' });
assert.deepEqual(normP3('.75'), { value: ',75' }); assert.deepEqual(normP3(''), { value: '' });
assert.ok(normP3('1,2,3').err); assert.ok(normP3('abc').err); assert.ok(normP3('12345').err); assert.ok(normP3('-1,25').err);
const pk = padKey({ p1: ['A'], p2: [['D']], p3: [] }, defaultSettings());
assert.equal(pk.p1.length, 18); assert.deepEqual(pk.p2[0], ['D', '', '', '']); assert.equal(pk.p2.length, 4); assert.equal(pk.p3.length, 6);
assert.deepEqual(keyDiff(k['1201'], k['1201']), []);
const ed = structuredClone(k['1201']); ed.p1[2] = 'A'; ed.p2[1][3] = 'S'; ed.p3[1] = '2,6';
assert.deepEqual(keyDiff(k['1201'], ed), ['p1:2', 'p2:1:3', 'p3:1']);
// Đáp án sửa bằng dấu chấm và bài làm tô dấu phẩy vẫn khớp khi chấm
import { score } from '../js/scoring.js';
const key2 = structuredClone(k['1201']); key2.p3[1] = normP3('2.5').value;
const ans = { p1: [...key2.p1], p2: key2.p2.map((g) => [...g]), p3: [...key2.p3] };
assert.equal(score(ans, key2, defaultSettings()).p3Correct, 6);
for (const mode of ['number', 'text']) { const s = { ...defaultSettings(), p3Compare: mode }; const a2 = structuredClone(ans); a2.p3[1] = '2.5'; assert.equal(score(a2, key2, s).p3Correct, 6, mode); }
console.log('sửa đáp án: ok');

// Phần I nhiều đáp án đúng (câu đề sai)
import { normKeyP1, showKeyP1 } from '../js/keys.js';
import { sheetMarks } from '../js/marks.js';
assert.equal(normKeyP1('b,a'), 'AB'); assert.equal(normKeyP1('DCBA'), 'ABCD'); assert.equal(normKeyP1(''), '');
assert.equal(showKeyP1('AB'), 'A, B'); assert.equal(showKeyP1('ABCD'), 'Tất cả'); assert.equal(showKeyP1('C'), 'C');
assert.match(keyToString({ p1: ['A', 'BC', 'D'], p2: [], p3: [] }), /^A\[BC\]D#/);
{
  const s = defaultSettings();
  const key = structuredClone(k['1201']); key.p1[0] = 'ABCD'; key.p1[1] = 'BC';
  const a = { p1: [...k['1201'].p1], p2: k['1201'].p2.map((g) => [...g]), p3: [...k['1201'].p3] };
  const full = score(a, key, s); // câu 1 tô A (trong ABCD), câu 2 tô B (trong BC)
  assert.equal(full.p1Correct, 18);
  a.p1[0] = 'D'; a.p1[1] = 'C'; assert.equal(score(a, key, s).p1Correct, 18);
  a.p1[1] = 'A'; assert.equal(score(a, key, s).p1Correct, 17); // A không thuộc BC
  a.p1[0] = '*'; assert.equal(score(a, key, s).p1Correct, 17); // câu Tất cả: tô 2 ô vẫn có điểm
  a.p1[0] = ''; assert.equal(score(a, key, s).p1Correct, 17); // câu Tất cả: bỏ trống vẫn có điểm
  key.p1[0] = 'ABC'; assert.equal(score(a, key, s).p1Correct, 16); a.p1[0] = '*'; assert.equal(score(a, key, s).p1Correct, 16); // 3 đáp án: bỏ trống, tô 2 ô không điểm
  a.p1[0] = ''; key.p1[0] = 'ABCD';
  // khoanh: câu 2 tô A sai -> đỏ ở A, vàng nét đứt ở B và C; câu 1 bỏ trống -> vàng ở cả 4 ô
  const pos = { p1: Array.from({ length: 18 }, (_, i) => [0, 1, 2, 3].map((j) => [j, i])), p2: [], p3: [] };
  const m = sheetMarks({ answers: a }, key, { ...s, p2: { ...s.p2, on: false }, p3: { ...s.p3, on: false } }, pos);
  const at = (q) => m.filter((x) => x.y === q).map((x) => `${'ABCD'[x.x]}${x.kind}${x.dashed ? '-' : ''}`).sort().join(' ');
  assert.equal(at(0), ''); // câu Tất cả bỏ trống: không khoanh
  key.p1[0] = 'ABC'; assert.equal(sheetMarks({ answers: a }, key, { ...s, p2: { ...s.p2, on: false }, p3: { ...s.p3, on: false } }, pos).filter((x) => x.y === 0).map((x) => 'ABCD'[x.x] + x.kind).sort().join(' '), 'Ablank Bblank Cblank');
  key.p1[0] = 'ABCD';
  assert.equal(at(1), 'Abad Bblank- Cblank-');
  a.p1[1] = 'C'; assert.equal(at.call(null, 1) && sheetMarks({ answers: a }, key, { ...s, p2: { ...s.p2, on: false }, p3: { ...s.p3, on: false } }, pos).filter((x) => x.y === 1).map((x) => `${'ABCD'[x.x]}${x.kind}`).join(), 'Cok');
}
console.log('nhiều đáp án đúng: ok');
