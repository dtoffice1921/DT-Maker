// Nhận ra tờ vừa chấm khi nó còn nằm dưới camera (chế độ tắt Tự động quét, sau khi bấm "Chụp bài tiếp theo").
// So bằng bài làm máy đọc được, không so bằng hình: bài cắt phách không còn họ tên nên hai tờ nhìn rất giống nhau,
// còn tờ vừa chấm thì đã có thêm điểm thầy ghi lên nên hình lại khác đi.

const definite = (v) => !!v && !/[-*]/.test(v);

// a, b: { made, sbd, answers, flags }; n: số câu từng phần đang dùng. Trả về số chỗ khác nhau chắc chắn (hard),
// trong đó cả hai lần đều đọc rõ mà khác (clash), và số chỗ khác nhau nhưng máy đã báo nghi ngờ (soft).
export function compareSheets(a, b, n) {
  const out = { hard: 0, clash: 0, soft: 0 };
  const unsure = (part, q, item) => [a, b].some((s) => (s.flags || []).some((f) => f.part === part
    && (q == null || f.q === q) && (item == null || f.item == null || f.item === item)));
  const put = (x, y, part, q, item, sure) => {
    if ((x || '') === (y || '')) return;
    if (unsure(part, q, item)) { out.soft++; return; }
    out.hard++;
    if (sure(x) && sure(y)) out.clash++;
  };
  for (const part of ['made', 'sbd']) {
    const x = String(a[part] || ''), y = String(b[part] || '');
    for (let i = 0; i < Math.max(x.length, y.length); i++) put(x[i], y[i], part, null, null, definite);
  }
  for (let q = 0; q < n.p1; q++) put(a.answers.p1[q], b.answers.p1[q], 'p1', q, null, definite);
  for (let q = 0; q < n.p2; q++) for (let j = 0; j < 4; j++) put((a.answers.p2[q] || [])[j], (b.answers.p2[q] || [])[j], 'p2', q, j, definite);
  for (let q = 0; q < n.p3; q++) put(a.answers.p3[q], b.answers.p3[q], 'p3', q, null, (v) => !!v && v !== '*');
  return out;
}

// strict: đã biết là tờ vừa chấm và nó chưa rời khung. Lúc này tay thầy che lên phiếu làm mất vài ô, nên chỉ coi là
// tờ khác khi có chỗ cả hai lần đều đọc rõ mà khác nhau.
export function samePaper(a, b, n, strict = false) {
  const d = compareSheets(a, b, n);
  return strict ? d.clash === 0 : d.hard === 0;
}
