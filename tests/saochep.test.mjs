// Sao chép bài kiểm tra: tên gợi ý và bản sao không dính vào bài gốc.
import assert from 'node:assert/strict';
import { nextName, sameName, copyExam } from '../js/saochep.js';

assert.equal(nextName('KT cuối kì 1 Lý 12'), 'KT cuối kì 1 Lý 12 - Phòng 2');
assert.equal(nextName('KT cuối kì 1 - Phòng 1'), 'KT cuối kì 1 - Phòng 2');
assert.equal(nextName('Phòng thi số 09'), 'Phòng thi số 10');
assert.equal(nextName('HK1 phòng 01 khối 12'), 'HK1 phòng 02 khối 12');
assert.equal(nextName('HK1', ['HK1', 'hk1 -  phòng 2']), 'HK1 - Phòng 3');
assert.equal(nextName('HK1 - Phòng 1', ['HK1 - Phòng 1', 'HK1 - Phòng 2']), 'HK1 - Phòng 3');
assert.equal(nextName('HK1 - Phòng 1'.normalize('NFD')), 'HK1 - Phòng 2');
assert.equal(nextName('Bài kiểm tra 30/12/2026'), 'Bài kiểm tra 30/12/2026 - Phòng 2');
assert.ok(sameName(' HK1  A') === sameName('hk1 a'));

const e = { id: 'a', name: 'HK1', created: 1, form: 'tnmaker2025', count: 30, rule: 2, manual: true, pending: 'p1',
  settings: { p1: { on: true, n: 18, total: 4.5 } }, keys: { 1201: { p1: ['A', 'B'], p2: [['D', 'S', 'D', 'S']], p3: ['1,5'] } }, map: { v: 2, codes: { 1201: {} } } };
const before = JSON.stringify(e);
const c = copyExam(e, 'HK1 - Phòng 2', 'b', 9);
assert.deepEqual([c.id, c.name, c.created, c.count, c.form, c.rule, c.manual], ['b', 'HK1 - Phòng 2', 9, 0, 'tnmaker2025', 2, true]);
assert.ok(!('pending' in c));
assert.deepEqual([c.settings, c.keys, c.map], [e.settings, e.keys, e.map]);
c.keys[1201].p1[0] = 'C'; c.keys[1201].p2[0][0] = 'S'; c.settings.p1.n = 5; c.map.codes[1201].x = 1; delete c.keys[1201].p3;
assert.equal(JSON.stringify(e), before, 'sửa bản sao không được làm đổi bài gốc');
console.log('saochep: OK');
