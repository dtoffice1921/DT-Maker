// Ghép câu giữa các mã đề theo tệp Word và số liệu của thẻ Phân tích. Đề và học sinh ở đây đều là giả.
import assert from 'node:assert/strict';
import { zip } from '../js/xlsx.js';
import { readExamFiles, checkMap, parseExam, showText } from '../js/dethi.js';
import { defaultSettings, score } from '../js/scoring.js';
import { byStudent, byQuestion, worstFirst, content } from '../js/phantich.js';

const r = (t) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
const p = (...x) => `<w:p>${x.join('')}</w:p>`;
const pic = (id) => `<w:r><mc:AlternateContent><mc:Choice><a:blip r:embed="${id}"/></mc:Choice><mc:Fallback><v:imagedata r:id="${id}"/></mc:Fallback></mc:AlternateContent></w:r>`;
const sup = (t) => `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>${t}</w:t></w:r>`;
const frac = (a, b) => `<m:oMath><m:f><m:num><m:r><m:t>${a}</m:t></m:r></m:num><m:den><m:r><m:t>${b}</m:t></m:r></m:den></m:f></m:oMath>`;
const TAB = '<w:r><w:tab/></w:r>';

// Câu gốc: đáp án đúng luôn là phương án số 0.
const P1 = [
  { s: r('Phát biểu nào đúng?'), o: [r('Khí dễ nén.'), r('Lỏng dễ nén.'), r('Rắn dễ nén.'), r('Đều khó nén.')] },
  { s: r('Phát biểu nào đúng?'), o: [r('Va chạm đàn hồi.'), r('Đứng yên.'), r('Rất gần nhau.'), r('Có màu.')] },
  { s: r('Giá trị là'), o: ['-21', '-22', '-23', '-24'].map((x) => r('10') + sup(x) + r(' J')) },
  { s: r('Hệ thức đúng là'), o: [frac('p', 'V'), frac('V', 'p'), frac('V', 'T'), r('pV')] },
  { s: r('Đồ thị nào đúng?'), o: ['rId1', 'rId2', 'rId3', 'rId4'].map(pic) },
];
const P2 = [{ s: r('Bình kín.'), o: ['Ý một', 'Ý hai', 'Ý ba', 'Ý bốn'].map(r), k: 'DSSD' }, { s: r('Săm xe.'), o: ['Ý một', 'Ý năm', 'Ý sáu', 'Ý bảy'].map(r), k: 'SDSS' }];
const P3 = [{ s: r('Tính áp suất.'), k: '2,5' }, { s: r('Tính nhiệt độ.'), k: '300' }];
const perm = (n, k) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { k = (k * 7 + 3) % 101; const j = k % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function variant(code, k) {
  const v = { code, p1: perm(5, k).map((q, i) => ({ q, o: perm(4, k + i + 1) })), p2: perm(2, k + 5).map((q, i) => ({ q, o: perm(4, k + i + 9) })), p3: perm(2, k + 8).map((q) => ({ q })) };
  v.key = { p1: v.p1.map((x) => 'ABCD'[x.o.indexOf(0)]), p2: v.p2.map((x) => x.o.map((o) => P2[x.q].k[o])), p3: v.p3.map((x) => P3[x.q].k) };
  return v;
}
function examXml(v, codeInBody = true) {
  const out = [codeInBody ? p(r('Mã đề '), r(v.code)) : p(r('ĐỀ KIỂM TRA')), p(r('PHẦN I. Trắc nghiệm. Thí sinh trả lời từ câu 1 đến câu 5.'))];
  v.p1.forEach((x, i) => {
    out.push(p(r(`Câu ${i + 1}. `), P1[x.q].s));
    const os = x.o.map((o, j) => r(`${'ABCD'[j]}. `) + P1[x.q].o[o]);
    out.push(...(i % 2 ? os.map((t) => p(t)) : [p(os.join(TAB))])); // có câu bốn phương án trên một dòng
  });
  out.push(p(r('PHẦN II. Đúng sai.')));
  v.p2.forEach((x, i) => { out.push(p(r(`Câu ${i + 1}: `), P2[x.q].s), ...x.o.map((o, j) => p(r(`${'abcd'[j]}) `), P2[x.q].o[o]))); });
  out.push(p(r('PHẦN III. Trả lời ngắn.')));
  v.p3.forEach((x, i) => out.push(p(r(`Câu ${i + 1}. `), P3[x.q].s)));
  return out.join('') + p(r('- HẾT -')) + p(r('Thí sinh không dùng tài liệu.'));
}
const sect = (id) => p(`<w:pPr><w:sectPr><w:footerReference w:type="default" r:id="${id}"/></w:sectPr></w:pPr>`);
async function docx(body, footers = {}) {
  const rels = [1, 2, 3, 4].map((i) => `<Relationship Id="rId${i}" Target="media/i${i}.png"/>`).join('') + Object.keys(footers).map((k) => `<Relationship Id="${k}" Target="footer_${k}.xml"/>`).join('');
  return zip([['word/document.xml', `<w:document><w:body>${body}</w:body></w:document>`], ['word/_rels/document.xml.rels', `<Relationships>${rels}</Relationships>`],
    ...[1, 2, 3, 4].map((i) => [`word/media/i${i}.png`, 'hình ' + i]),
    ...Object.entries(footers).map(([k, c]) => [`word/footer_${k}.xml`, `<w:ftr>${p(r('Mã đề ' + c))}</w:ftr>`])]).arrayBuffer();
}

const V = [variant('1201', 5), variant('1202', 17), variant('1203', 40), variant('1204', 77)];
const keys = Object.fromEntries(V.map((v) => [v.code, v.key]));
function checkTruth(map) {
  assert.equal(Object.keys(map.codes).length, 4);
  const R = V.find((v) => v.code === map.ref);
  for (const v of V) for (const part of ['p1', 'p2', 'p3']) v[part].forEach((x, i) => {
    const g = map.codes[v.code][part][i], rq = R[part].findIndex((y) => y.q === x.q);
    assert.equal(g.q, rq, `${v.code} ${part} câu ${i + 1}`);
    if (x.o) assert.deepEqual(g.o, x.o.map((o) => R[part][rq].o.indexOf(o)), `${v.code} ${part} câu ${i + 1}: phương án`);
  });
  const c = checkMap(map, keys);
  assert.equal(c.bad, 0);
  assert.equal(c.codes.length, 4);
}

// 1) Đề gộp, mã đề ghi trong thân đề. 2) Mã đề chỉ ghi ở chân trang. 3) Từng tệp riêng, mã lấy từ tên tệp. 4) Gói zip.
const gop = await docx(V.map((v) => examXml(v)).join(''));
const map = await readExamFiles([{ name: 'Đề gộp tất cả các mã đề.docx', buf: gop }]);
checkTruth(map);
checkTruth(await readExamFiles([{ name: 'de.docx', buf: await docx(V.map((v, i) => examXml(v, false) + sect(`f${i}`)).join(''), Object.fromEntries(V.map((v, i) => [`f${i}`, v.code]))) }]));
checkTruth(await readExamFiles(await Promise.all(V.map(async (v) => ({ name: `Mã đề ${v.code}.docx`, buf: await docx(examXml(v, false)) })))));
checkTruth(await readExamFiles([{ name: 'goi.zip', buf: await zip([['Đáp án.xlsx', 'x'], ['Đề gộp tất cả các mã đề.docx', new Uint8Array(gop)]]).arrayBuffer() }]));
await assert.rejects(readExamFiles([{ name: 'a.docx', buf: new TextEncoder().encode('không phải zip, chỉ là chữ thôi nhé').buffer }]));

// Đáp án của lần trộn khác thì lệch nhiều.
const other = checkMap(map, { 1201: keys[1202], 1202: keys[1203], 1203: keys[1204], 1204: keys[1201] });
assert.ok(other.bad / other.total > 0.1);
// Một mã nhập sai một câu thì chỉ ra đúng câu đó.
const k2 = structuredClone(keys); k2['1202'].p3[0] = '7';
assert.deepEqual(checkMap(map, k2).badQs, [`p3:${map.codes['1202'].p3[0].q}`]);

// Chữ "A." trong câu dẫn, bốn phương án trên một dòng không có dấu tab.
const one = parseExam('Phần I\nCâu 1. Khí đi từ A. Hỏi đâu đúng? A. một B. hai C. ba D. bốn\nCâu 2: x\na) m\nb) n\nc) p\nd) q');
assert.deepEqual(one.p1[0].opts, ['một', 'hai', 'ba', 'bốn']);

// Phương án chỉ khác nhau dấu vectơ hay dấu căn vẫn phân biệt được.
const mr = (t) => `<m:r><m:t>${t}</m:t></m:r>`;
const vec = (t) => `<m:acc><m:accPr><m:chr m:val="\u20d7"/></m:accPr><m:e>${mr(t)}</m:e></m:acc>`;
const root = (t) => `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${mr(t)}</m:e></m:rad>`;
const om = (...x) => `<m:oMath>${x.join('')}</m:oMath>`;
const O1 = [om(mr('F=-P')), om(vec('F'), mr('=-'), vec('P')), om(vec('F'), mr('='), vec('P')), om(mr('F=P'))], O2 = [om(mr('5'), root('3')), om(mr('53')), om(root('53')), om(mr('35'))];
const vx = (code, k) => p(r(`Mã đề ${code}`)) + p(r('PHẦN I.')) + [O1, O2].map((O, i) => p(r(`Câu ${i + 1}. Chọn hệ thức ${i}`)) + k.map((o, j) => p(r(`${'ABCD'[j]}. `), O[o])).join('')).join('');
const mv = await readExamFiles([{ name: 'gop.docx', buf: await docx(vx('1301', [0, 1, 2, 3]) + vx('1302', [3, 1, 0, 2])) }]);
assert.deepEqual(mv.codes['1302'].p1, [{ q: 0, o: [3, 1, 0, 2] }, { q: 1, o: [3, 1, 0, 2] }]);
assert.deepEqual([mv.qs.p1[0].opts[1], mv.qs.p1[1].opts[0]].map((x) => showText(x)), ['F\u20d7 = −P\u20d7', '5√(3)']);

// Tệp được phần mềm khác lưu lại viết thẻ kiểu khác (<w:tab />, <w:tab></w:tab>, nháy đơn): nội dung và cách ghép phải y như cũ.
// Bốn phương án có công thức nằm trên một dòng, cách nhau bằng dấu tab; chữ dính sát công thức.
const O3 = [om(vec('P')) + r('và ') + om(vec('N')) + r('.'), om(mr('3 m/s')) + sup('2') + r('.'), om(`<m:f><m:num>${mr('p')}</m:num><m:den>${mr('V')}</m:den></m:f>`) + r('.'), r('Không có.')];
const vt = (code, k) => p(r(`Mã đề ${code}`)) + p(r('PHẦN I.')) + p(r('Câu 1. Lực '), om(vec('F')), r('nào đúng?')) + p(k.map((o, j) => r(`${'ABCD'[j]}. `) + O3[o]).join(TAB));
const base = vt('1301', [0, 1, 2, 3]) + vt('1302', [3, 1, 0, 2]);
const ways = [(x) => x, (x) => x.replace(/\/>/g, ' />'), (x) => x.replace(/<([\w:]+)((?:"[^"]*"|[^<>"])*?)\/>/g, '<$1$2></$1>'), (x) => x.replace(/m:val="([^"]*)"/g, "m:val = '$1'")];
for (const f of ways) {
  const m = await readExamFiles([{ name: 'gop.docx', buf: await docx(f(base)) }]);
  assert.equal(showText(m.qs.p1[0].stem), 'Lực F\u20d7 nào đúng?');
  assert.deepEqual(m.qs.p1[0].opts.map((x) => showText(x)), ['P\u20d7 và N\u20d7.', '3 m/s^2.', '(p)/(V).', 'Không có.']);
  assert.deepEqual(m.codes['1302'].p1, [{ q: 0, o: [3, 1, 0, 2] }]);
}
// Phương án viết dính liền nhau vẫn tách được.
assert.deepEqual(parseExam('Phần I\nCâu 1. Gia tốc là A. 4,5 m.B. 9 m.C. 2 m.D. 3 m.').p1[0].opts, ['4,5 m.', '9 m.', '2 m.', '3 m.']);
// Rút gọn không cắt ngang công thức.
assert.equal(showText('Tính ' + mv.qs.p1[1].opts[0] + ' rồi thêm chữ', 8), 'Tính 5…');

// Số liệu: 8 em, mỗi mã 2 em. Câu gốc 0 Phần I: em nào cũng chọn phương án gốc 2 (sai).
const s = defaultSettings(); s.p1.n = 5; s.p2.n = 2; s.p3.n = 2;
const e = { settings: s, keys, map };
const list = [0, 1].flatMap((t) => V.map((v, i) => {
  const a = structuredClone(v.key);
  a.p1[v.p1.findIndex((x) => x.q === 0)] = 'ABCD'[v.p1.find((x) => x.q === 0).o.indexOf(2)];
  if (t && i < 2) { const j = v.p2.findIndex((x) => x.q === 1), k = v.p2[j].o.indexOf(3); a.p2[j][k] = 'D'; }
  if (t) a.p3 = ['', ''];
  return { id: `${t}${i}`, made: v.code, answers: a, score: score(a, v.key, s) };
}));
list.push({ id: 'x', made: '9999', answers: { p1: [], p2: [], p3: [] }, score: null });
const Q = byQuestion(e, list), R = V.find((v) => v.code === map.ref);
assert.deepEqual(Q.how, { p1: 'file', p2: 'file', p3: 'file' });
const w = worstFirst(Q.qs)[0], w0 = R.p1.findIndex((x) => x.q === 0);
assert.deepEqual([w.part, w.q, w.n, w.wrong, w.rate], ['p1', w0, 8, 8, 100]);
assert.equal(w.opt[R.p1[w0].o.indexOf(2)], 8);
assert.equal(w.key, keys[map.ref].p1[w0]);
assert.equal(content(e, w).opts.length, 4);
const s1 = Q.qs.find((x) => x.part === 'p2' && x.q === R.p2.findIndex((y) => y.q === 1));
assert.deepEqual(s1.items.map((x) => x.wrong), R.p2.find((y) => y.q === 1).o.map((o) => (o === 3 ? 2 : 0)));
assert.deepEqual(Q.qs.filter((x) => x.part === 'p3').map((x) => [x.wrong, x.blank]), [[4, 4], [4, 4]]);
// Chưa có tệp Word: Phần I, II không cộng chung được, Phần III ghép theo đáp số ra cùng kết quả.
const Q0 = byQuestion({ ...e, map: null }, list);
assert.deepEqual(Q0.how, { p1: 'none', p2: 'none', p3: 'answer' });
assert.deepEqual(Q0.qs.map((x) => x.wrong), [4, 4]);
// Xem riêng một mã đề thì đếm theo số câu của mã đó.
const Q1 = byQuestion(e, list, '1203');
assert.equal(Q1.n, 2);
assert.equal(Q1.qs.find((x) => x.part === 'p1' && x.rate === 100).q, V[2].p1.findIndex((x) => x.q === 0));
// Mã đề không có trong tệp Word thì không tính vào phần theo câu.
const m2 = structuredClone(map); delete m2.codes['1204'];
const Q2 = byQuestion({ ...e, map: m2 }, list);
assert.deepEqual(Q2.left, { p1: ['1204'], p2: ['1204'], p3: ['1204'] });
assert.equal(Q2.qs[0].n, 6);
// Em yếu phần nào.
const S = byStudent(e, list);
assert.equal(S.students.length, 8);
assert.equal(S.skipped, 1);
assert.equal(S.part.p3.weak, 4);
assert.equal(S.part.p1.weak, 0);
assert.equal(S.part.p3.pct, 50);
assert.equal(Math.round(S.part.p1.pct), 80);
console.log('phân tích: OK');
