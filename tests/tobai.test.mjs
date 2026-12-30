// Nhận ra tờ vừa chấm khi chờ chụp bài tiếp theo.
import assert from 'node:assert/strict';
import { compareSheets, samePaper } from '../js/tobai.js';

const n = { p1: 3, p2: 1, p3: 2 };
const sheet = (o = {}) => ({ made: '1201', sbd: '--------', flags: [], ...o,
  answers: { p1: ['A', 'B', 'C'], p2: [['D', 'S', 'D', 'S']], p3: ['12', '2,5'], ...(o.answers || {}) } });
const a = sheet();

assert.ok(samePaper(a, sheet(), n) && samePaper(a, sheet(), n, true));
// Khác đúng một câu hay khác mã đề là tờ khác.
for (const b of [sheet({ answers: { p1: ['B', 'B', 'C'] } }), sheet({ answers: { p3: ['12', '2,6'] } }),
  sheet({ answers: { p2: [['D', 'S', 'D', 'D']] } }), sheet({ made: '1202' })]) {
  assert.ok(!samePaper(a, b, n) && !samePaper(a, b, n, true));
}
// Tay che mất một câu: đã biết là tờ cũ thì vẫn là tờ cũ, còn tờ mới đặt vào thì không coi là giống.
const hid = sheet({ answers: { p1: ['', 'B', 'C'] } });
assert.ok(samePaper(a, hid, n, true) && !samePaper(a, hid, n));
// Chỗ máy đã báo nghi ngờ thì hai lần đọc khác nhau cũng không tính.
const faint = sheet({ answers: { p1: ['A', 'B', ''] }, flags: [{ part: 'p1', q: 2 }] });
assert.ok(samePaper(a, faint, n));
assert.equal(compareSheets(a, faint, n).soft, 1);
// Câu không dùng trong bài kiểm tra thì bỏ qua.
assert.ok(samePaper(a, sheet({ answers: { p1: ['A', 'B', 'D'] } }), { ...n, p1: 2 }));
console.log('nhận ra tờ vừa chấm: OK');
