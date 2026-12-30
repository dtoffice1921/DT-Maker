// Chụp thêm và đọc cùng lúc: kết quả không được khác khi có một hay nhiều luồng, khi đoán trước ảnh nhiễu hay không.
import assert from 'node:assert/strict';
import { readFrame } from '../js/dockhung.js';
import { Readers, extraReaders } from '../js/luongdoc.js';

const n = { p1: 4, p2: 0, p3: 0 };
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rect = (sd) => ({ w: 60, h: 60, data: Uint8Array.from({ length: 3600 }, () => 128 + sd * (rnd() - 0.5)) });
const doc = (p1, o = {}) => ({ ok: true, made: '1201', sharp: 50, flags: [], answers: { p1: [...p1], p2: [], p3: [] }, ...o });
// Bộ đọc giả: khung thứ k (byte đầu của ảnh) cho kết quả plan[k]; khung đã chuyển đi thì hết dùng được.
function fake(plan, lanes, log = []) {
  let busy = 0, max = 0;
  return { lanes, log, get max() { return max; }, ask: async (m, tr) => {
    max = Math.max(max, ++busy);
    const k = m.data ? m.data[0] : 'gop';
    assert.ok(!m.data || m.data.length === 4, 'khung đã bị chuyển đi rồi');
    for (const b of tr || []) structuredClone(b, { transfer: [b] });
    log.push(m.type === 'merge' ? 'gop' + m.rects.length : (m.loc ? 'loc' : 'doc') + k);
    await new Promise((r) => setTimeout(r, 15)); busy--;
    return structuredClone(m.type === 'merge' ? plan.merge : m.loc && plan.loc ? plan.loc[k] : plan.one[k]);
  } };
}
const shot = (more = {}) => { let k = 1; return { w: 1000, h: 1400, data: Uint8Array.of(0, 0, 0, 0), final: true, more: () => Uint8Array.of(k++, 0, 0, 0), ...more }; };
const open = (r) => r.flags.length;
const run = async (plan, lanes, memo = {}, frame = shot()) => { const f = fake(plan, lanes); const r = await readFrame(f, frame, { form: 'x', n, open, memo }); await new Promise((x) => setTimeout(x, 40)); return { r, log: f.log, memo, max: f.max }; };
const F = [{ part: 'p1', q: 0, reason: 'x' }], MO = [{ part: 'photo', reason: 'mờ' }];

// Ảnh rõ, không có gì phải xem: đọc đúng một lần, kể cả khi camera lần trước nhiễu.
let t = await run({ one: [doc('ABCD', { rect: rect(1) })] }, 3);
assert.deepEqual(t.log, ['doc0']);
// Ảnh rõ, còn chỗ nghi ngờ ở bài làm: giữ kết quả và lời báo, không đọc thêm.
t = await run({ one: [doc('ABCD', { rect: rect(1), flags: F })] }, 3);
assert.deepEqual([t.log, t.r.flags.length], [['doc0'], 1]);
// Ảnh nhiễu: đọc thêm 4 khung rồi gộp; một luồng hay nhiều luồng, đoán trước hay không đều ra như nhau.
const nh = doc('ABCA', { rect: rect(80), flags: F });
const nhieu = { one: [nh, nh, nh, nh], loc: [0, 1, 2, 3].map(() => doc('ABCD', { rect: rect(20) })), merge: doc('ABCD', { rect: rect(5) }) };
for (const [lanes, noisy] of [[1, false], [1, true], [3, false], [3, true], [4, true]]) {
  t = await run(nhieu, lanes, { noisy });
  assert.deepEqual([t.r.answers.p1.join(''), t.r.shots, t.memo.noisy], ['ABCD', 4, true], `${lanes} luồng`);
  assert.deepEqual([...t.log].sort(), ['doc0', 'gop4', 'loc0', 'loc1', 'loc2', 'loc3']);
  assert.ok(t.max <= lanes, `${lanes} luồng mà đọc cùng lúc ${t.max} khung`);
}
// Ảnh mờ: lấy khung nét hơn; đoán nhầm là nhiễu thì các khung chụp thêm vẫn dùng được.
const mo = { one: [doc('ABCA', { rect: rect(1), sharp: 5, flags: MO }), doc('ABCB', { sharp: 9, flags: MO }), doc('ABCD', { sharp: 40 }), doc('ABCC', { sharp: 60 })], loc: [nh, nh, nh, nh] };
for (const [lanes, noisy] of [[1, false], [3, false], [3, true]]) {
  t = await run(mo, lanes, { noisy });
  assert.deepEqual([t.r.answers.p1.join(''), t.memo.noisy], ['ABCD', false]);
}
// Chưa đọc được mà chưa phải lần cuối: trả lời ngay để camera thử lại.
t = await run({ one: [{ ok: false }] }, 3, {}, shot({ final: false }));
assert.deepEqual([t.r.ok, t.log], [false, ['doc0']]);
// Ảnh có sẵn (không có camera): đọc đúng một lần.
t = await run({ one: [nh] }, 3, { noisy: true }, shot({ more: undefined }));
assert.deepEqual(t.log, ['doc0']);

// Các luồng đọc: luồng thêm chỉ dùng khi đã báo nạp xong; luồng lỗi thì bỏ, việc còn lại vẫn chạy.
class W { constructor(name, ready = true) { this.name = name; this.ready = ready; this.on = { message: new Set(), error: new Set() }; this.got = []; }
  addEventListener(k, f) { this.on[k].add(f); } removeEventListener(k, f) { this.on[k].delete(f); } terminate() { this.dead = true; }
  postMessage(m) { this.got.push(m.type); if (this.ready && m.type !== 'treo') setTimeout(() => this.on.message.forEach((f) => f({ data: { id: m.id, by: this.name } })), 5); } }
const main = new W('chinh'), made = [new W('a'), new W('hong', false)], q = [...made];
const rd = new Readers(main, () => q.shift(), 2);
assert.equal((await rd.ask({ type: 'process' })).by, 'chinh'); assert.equal(rd.lanes, 1);
rd.warm(); rd.warm(); await new Promise((r) => setTimeout(r, 20));
assert.equal(rd.lanes, 2, 'luồng chưa nạp xong thì chưa tính');
assert.deepEqual((await Promise.all([1, 2].map(() => rd.ask({ type: 'process' })))).map((x) => x.by), ['chinh', 'a'], 'ưu tiên luồng đã quen việc');
const vong = []; for (let i = 0; i < 4; i++) vong.push((await rd.ask({ type: 'detect' })).by);
assert.deepEqual(vong.sort(), ['a', 'a', 'chinh', 'chinh'], 'dò phiếu xoay vòng');
rd.train({ type: 'process', data: Uint8Array.of(1) }); await new Promise((r) => setTimeout(r, 20));
assert.deepEqual([rd.main.reads, rd.more[0].reads], [2, 2]);
const ban = rd.ask({ type: 'process' }), treo = rd.ask({ type: 'treo' }); await ban; made[0].on.error.forEach((f) => f());
await assert.rejects(treo); assert.equal(rd.lanes, 1); assert.ok(made[0].dead);
assert.equal((await rd.ask({ type: 'process' })).by, 'chinh');
assert.deepEqual([extraReaders(2), extraReaders(4), extraReaders(8), extraReaders(8, 2)], [1, 2, 3, 1]);
console.log('đọc nhiều khung cùng lúc: OK');
