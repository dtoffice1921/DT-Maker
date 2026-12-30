// Sao chép bài kiểm tra: cùng cấu hình và đáp án, chưa có bài chấm nào (mỗi phòng thi một bài riêng).

// Tên gợi ý cho bản sao: "... Phòng 1" thành "... Phòng 2"; tên chưa ghi phòng thì thêm "- Phòng 2". Không trùng tên đã có.
export function nextName(name, taken = []) {
  const nm = String(name || '').normalize('NFC').trim();
  const used = new Set(taken.map(sameName));
  const all = [...nm.matchAll(/(phòng(?:\s+thi)?(?:\s+số)?\s*)(\d{1,4})(?!\d)/gi)];
  const m = all[all.length - 1];
  const make = m
    ? (k) => nm.slice(0, m.index) + m[1] + String(k).padStart(m[2].length, '0') + nm.slice(m.index + m[0].length)
    : (k) => `${nm} - Phòng ${k}`;
  let k = m ? Number(m[2]) + 1 : 2;
  while (used.has(sameName(make(k)))) k++;
  return make(k);
}

// Hai tên coi là một nếu chỉ khác chữ hoa, chữ thường hay dấu cách.
export const sameName = (s) => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// Bản sao đứng riêng hẳn: sửa đáp án hay cấu hình ở bản sao không đụng tới bài gốc. Các bài đã chấm nằm ở kho
// khác, theo id bài kiểm tra, nên không đi theo. Tệp Đề gộp của thẻ Phân tích (map) thuộc về đề nên đi theo.
export function copyExam(e, name, id, now = Date.now()) {
  const c = structuredClone(e);
  delete c.pending;
  return { ...c, id, name, created: now, count: 0 };
}
