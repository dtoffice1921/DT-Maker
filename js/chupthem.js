// Camera điện thoại cũ cho ảnh nhiễu hạt hoặc chưa kịp lấy nét, đọc một khung hình dễ sai. Khi khung đầu còn
// chỗ nghi ngờ, trang chụp thêm vài khung của cùng phiếu, lọc nhiễu rồi gộp trung bình và đọc lại ảnh đã gộp.
// Chỉ xử lí ảnh trước khi đưa cho bộ đọc, không sửa bộ đọc phiếu nào.

// Lọc nhiễu nhẹ: mỗi lượt lấy trung bình có trọng số 3×3 (1 2 1 theo hàng rồi 1 2 1 theo cột, cộng số nguyên nên
// ra đúng từng điểm ảnh như cộng 9 điểm một lúc, mà nhanh hơn). Viền ngoài cùng giữ nguyên.
export function smooth({ w, h, data }, times = 4) {
  let d = data;
  const rows = [new Uint16Array(w), new Uint16Array(w), new Uint16Array(w)];
  const across = (y, r) => { for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) r[x] = d[i - 1] + 2 * d[i] + d[i + 1]; };
  for (let t = 0; t < times && w > 2 && h > 2; t++) {
    const o = new Uint8Array(d);
    let [a, b, c] = rows;
    across(0, a); across(1, b);
    for (let y = 1; y < h - 1; y++) {
      across(y + 1, c);
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) o[i] = (a[x] + 2 * b[x] + c[x] + 8) >> 4;
      const k = a; a = b; b = c; c = k;
    }
    d = o;
  }
  return { w, h, data: d };
}

// Trung bình các ảnh phiếu đã nắn (cùng cỡ).
export function average(rects) {
  const { w, h } = rects[0], sum = new Uint16Array(w * h), out = new Uint8Array(w * h);
  for (const r of rects) for (let i = 0; i < sum.length; i++) sum[i] += r.data[i];
  for (let i = 0; i < out.length; i++) out[i] = Math.round(sum[i] / rects.length);
  return { w, h, data: out };
}

// Mọi câu đang dùng (n: số câu từng phần), mỗi chỗ một mục để so hai lần đọc.
function cells(a, n) {
  const out = [];
  for (let q = 0; q < n.p1; q++) out.push([{ part: 'p1', q }, a.p1[q]]);
  for (let q = 0; q < n.p2; q++) for (let item = 0; item < 4; item++) out.push([{ part: 'p2', q, item }, a.p2[q][item]]);
  for (let q = 0; q < n.p3; q++) out.push([{ part: 'p3', q }, a.p3[q]]);
  return out;
}
const differs = (a, b, n) => { const y = cells(b, n); return cells(a, n).filter(([, v], i) => v !== y[i][1]).length; };

// Các lần đọc cùng một phiếu với lần đầu: cùng mã đề và khác không quá 1/4 số chỗ; bỏ khung mờ hẳn so với khung nét nhất.
export function sameSheet(reads, n) {
  const ok = reads.filter((r) => r.ok);
  if (!ok.length) return [];
  const best = Math.max(...ok.map((r) => r.sharp)), a = ok[0], total = cells(a.answers, n).length;
  return ok.filter((r) => r.sharp >= best / 2 && r.made === a.made && differs(r.answers, a.answers, n) <= total / 4);
}

// Chỗ nào chưa tới nửa số lần đọc giống ảnh gộp thì báo để thầy xem lại, không im lặng nhận.
export function doubts(merged, reads, n) {
  const all = reads.map((r) => cells(r.answers, n));
  return cells(merged.answers, n).filter(([f, v], i) => all.filter((c) => c[i][1] === v).length * 2 < reads.length
    && !merged.flags.some((g) => g.part === f.part && g.q === f.q && (g.item == null || g.item === f.item)))
    .map(([f]) => ({ ...f, reason: 'Ảnh nhiễu, các lần chụp đọc khác nhau' }));
}

// Độ nhiễu hạt của ảnh phiếu đã nắn (cỡ độ lệch chuẩn theo mức xám). Ảnh điện thoại mới chừng 1 tới 2,5.
export const NOISY = 3; // từ mức này bộ đọc bắt đầu báo nghi ngờ hoặc đọc sai vì nhiễu (đo trên phiếu thật thêm nhiễu)
export function noise({ w, h, data: d }) {
  const s = 3, u = s * w, cnt = new Uint32Array(2048);
  let n = 0;
  for (let y = s; y < h - s; y += 3) {
    for (let x = s, i = y * w + s; x < w - s; x += 3, i += 3, n++) {
      cnt[Math.abs(4 * d[i] - 2 * (d[i - s] + d[i + s] + d[i - u] + d[i + u]) + d[i - u - s] + d[i - u + s] + d[i + u - s] + d[i + u + s])]++;
    }
  }
  let k = 0;
  for (let a = cnt[0]; a < n / 2; a += cnt[k]) k++;
  return k / 4.05; // trung vị của |6 lần độ lệch chuẩn|
}

// Khung đầu đã báo nghi ngờ một đáp số Phần III (hay gặp khi học sinh gạch bỏ) mà ảnh gộp lại đọc khác: vẫn báo,
// trừ khi đáp số vừa đọc trùng đáp án (right: đúng/sai từng câu), vì nhiễu khó mà ngẫu nhiên ra đúng đáp án.
export function keepP3Flags(merged, first, right = []) {
  return first.flags.filter((f) => f.part === 'p3' && !right[f.q] && merged.answers.p3[f.q] !== first.answers.p3[f.q]
    && !merged.flags.some((g) => g.part === 'p3' && g.q === f.q));
}
