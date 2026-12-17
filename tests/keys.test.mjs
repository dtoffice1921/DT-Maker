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

// Tự nhập mã đề và đáp án
import { normCode, parseQuickP1, parseQuickP2, parseQuickP3, quickText, keyHasAny, keysToRows } from '../js/keys.js';
assert.deepEqual(normCode(' 1201 '), { code: '1201' }); assert.deepEqual(normCode('123'), { code: '0123' });
assert.ok(normCode('').err); assert.ok(normCode('12').err); assert.ok(normCode('12345').err); assert.ok(normCode('12a4').err);
assert.deepEqual(parseQuickP1('abcd').value, ['A', 'B', 'C', 'D']);
assert.deepEqual(parseQuickP1('1B 2C, 3.D 4) A').value, ['B', 'C', 'D', 'A']);
assert.deepEqual(parseQuickP1('A[BA]-[ABCD]').value, ['A', 'AB', '', 'ABCD']);
assert.ok(parseQuickP1('ABE').err); assert.ok(parseQuickP1('A[B').err); assert.ok(parseQuickP1('[]').err);
assert.deepEqual(parseQuickP2('ĐĐSS sđsđ').value, [['D', 'D', 'S', 'S'], ['S', 'D', 'S', 'D']]);
assert.deepEqual(parseQuickP2('DDSSSDSD').value, [['D', 'D', 'S', 'S'], ['S', 'D', 'S', 'D']]);
assert.deepEqual(parseQuickP2('- ĐĐĐĐ').value, [['', '', '', ''], ['D', 'D', 'D', 'D']]);
assert.ok(parseQuickP2('ĐĐS').err); assert.ok(parseQuickP2('ĐĐSX').err);
// Kiểu nào cũng nhận: T/F, D/S, Đ/S, hoa hay thường, gõ trộn.
const DDSD = [['D', 'D', 'S', 'D']], TFTF = [['D', 'S', 'D', 'S']];
assert.deepEqual(parseQuickP2('TFTF').value, TFTF);
assert.deepEqual(parseQuickP2('tftf').value, TFTF);
assert.deepEqual(parseQuickP2('DSDS').value, TFTF);
assert.deepEqual(parseQuickP2('ĐSĐS').value, TFTF);
assert.deepEqual(parseQuickP2('TsĐf').value, TFTF);
assert.deepEqual(parseQuickP2('DDSD').value, DDSD);
assert.deepEqual(parseQuickP2('ddsd').value, DDSD);
// Bộ gõ Telex biến DD thành Đ: ĐSD vẫn là DDSD, ĐĐ là DDDD.
assert.deepEqual(parseQuickP2('ĐSD').value, DDSD);
assert.deepEqual(parseQuickP2('đsd').value, DDSD);
assert.deepEqual(parseQuickP2('ĐĐ ĐSD TFTF').value, [['D', 'D', 'D', 'D'], ['D', 'D', 'S', 'D'], ['D', 'S', 'D', 'S']]);
assert.deepEqual(parseQuickP2('ĐSDTFTFSSĐ').value, [['D', 'D', 'S', 'D'], ['T', 'F', 'T', 'F'].map((c) => (c === 'T' ? 'D' : 'S')), ['S', 'S', 'D', 'D']]);
// Gõ Đ có chủ ý mà đủ 4 kí tự thì giữ nguyên, không đọc lại.
assert.deepEqual(parseQuickP2('ĐSSĐ DSSD').value, [['D', 'S', 'S', 'D'], ['D', 'S', 'S', 'D']]);
assert.ok(parseQuickP2('ĐSĐ').err);
// Gõ liền cả dãy qua Telex: chọn cách đọc cho đúng số câu đã đặt.
const liền = 'SSDDSDDSDSSDDDDD'.replace(/DD/g, 'Đ'); // 'SSĐSĐSDSSĐĐD' như Telex hiện ra
assert.deepEqual(parseQuickP2(liền, 4).value, parseQuickP2('SSDDSDDSDSSDDDDD').value);
assert.equal(parseQuickP2(liền, 4).value.length, 4);
assert.deepEqual(parseQuickP2('ĐĐĐĐ', 4).value, [['D', 'D', 'D', 'D']]);
assert.deepEqual(parseQuickP3('12 2.5 -3 ,75 - 7').value, ['12', '2,5', '-3', ',75', '', '7']);
assert.ok(parseQuickP3('12345').err);
// Gõ lại đáp án một mã đề bằng tay (theo chuỗi gõ nhanh) ra y hệt đáp án đọc từ QR/Excel, và chấm y hệt.
{
  const src = structuredClone(k['1201']); src.p1[3] = 'AB';
  const s = defaultSettings();
  const pad = padKey(src, s);
  const typed = {
    p1: parseQuickP1(quickText(pad, 'p1')).value,
    p2: parseQuickP2(quickText(pad, 'p2')).value,
    p3: parseQuickP3(quickText(pad, 'p3')).value,
  };
  assert.deepEqual(padKey(typed, s), pad);
  assert.deepEqual(keyDiff(pad, padKey(typed, s)), []);
  const a = { p1: [...pad.p1.map((x) => x[0])], p2: pad.p2.map((g) => [...g]), p3: ['12', '2.5', '', '0,75', '1', '7'] };
  assert.deepEqual(score(a, padKey(typed, s), s), score(a, src, s));
  const half = padKey({ p1: ['A', '', 'C'], p2: [[], ['D', 'S', 'S', 'D']], p3: ['', '5'] }, s);
  assert.equal(quickText(half, 'p1'), 'A-C'); assert.equal(quickText(half, 'p2'), '- ĐSSĐ'); assert.equal(quickText(half, 'p3'), '- 5');
  assert.equal(keyHasAny(padKey(null, s)), false); assert.equal(keyHasAny(half), true);
}
console.log('tự nhập đáp án: ok');

// Xuất đáp án ra Excel rồi nhập lại: ra y hệt, kể cả câu nhiều đáp án, Tất cả, câu trống, ý Phần II chưa có, đáp số 05.
{
  const st = { p1: { on: true, n: 4 }, p2: { on: true, n: 3 }, p3: { on: true, n: 3 } };
  const keys = {
    '0123': { p1: ['B', 'AB', 'ABCD', ''], p2: [['D', 'S', 'D', 'S'], ['D', '', 'S', ''], ['', '', '', '']], p3: ['2,6', '05', ''] },
    '1201': { p1: ['A', 'C', 'D', 'B'], p2: [['S', 'S', 'S', 'S'], ['D', 'D', 'D', 'D'], ['D', 'S', 'S', 'D']], p3: ['-3', '1,25', '7479'] },
  };
  const rows = keysToRows(keys, st);
  assert.deepEqual(rows[0], ['Phần', 'Câu\\Mã Đề', '0123', '1201']);
  assert.deepEqual(rows[1], ['Phần I', '1', 'B', 'A']);
  assert.equal(rows.length, 1 + 4 + 3 + 3);
  const back = parseKeySheet(rows);
  for (const c of Object.keys(keys)) assert.deepEqual(padKey(back[c], st), padKey(keys[c], st), c);
  console.log('xuất đáp án: ok');
}
