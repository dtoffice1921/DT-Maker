// Lõi nhận diện phiếu trắc nghiệm, bản riêng cho phiếu của Bộ GD&ĐT (CV 1239). Chép từ bộ đọc phiếu TNMaker
// bản 2026-12-15-25 (js/phieu/tnmaker2025/omr.js, đã khoá) rồi tách riêng: sửa tệp này không ảnh hưởng phiếu TNMaker.
// Chỗ khác bản gốc: vùng họ tên và vùng ghi điểm lấy theo khuôn (nameBox, scoreBox) thay vì số cố định.
//
// Viết bằng JavaScript thuần, chạy được trong trình duyệt
// (luồng chính hoặc Web Worker) và trong Node để kiểm thử.
//
// Ảnh vào là ảnh xám: { w, h, data: Uint8Array } (0 = đen, 255 = trắng).
// Các bước:
//   1. findCorners: tìm 4 dấu vuông ở góc phiếu, kiểm tra bằng các dấu phụ trên phiếu.
//   2. rectify: nắn phiếu về hình chữ nhật chuẩn theo phép biến đổi phối cảnh.
//   3. refine: dò lại từng dấu phụ trên ảnh đã nắn để sửa lệch cục bộ (phiếu cong, giấy gợn).
//   4. đo độ đậm từng ô: tìm vết tô trong cả vùng quanh ô, không chỉ ở tâm ô.
//   5. ngưỡng tính riêng cho từng phiếu; câu nào không chắc thì gắn cờ để giáo viên xem.

// ---------------------------------------------------------------- tiện ích ảnh

export function rgbaToGray(rgba, w, h) {
  const out = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  }
  return { w, h, data: out };
}

export function downscale(img, maxSide) {
  const s = Math.max(img.w, img.h) / maxSide;
  if (s <= 1) return { img, scale: 1 };
  const w = Math.max(1, Math.round(img.w / s));
  const h = Math.max(1, Math.round(img.h / s));
  const out = new Uint8Array(w * h);
  // lấy trung bình theo khối để không mất dấu nhỏ
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * s), y1 = Math.min(img.h, Math.max(y0 + 1, Math.floor((y + 1) * s)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * s), x1 = Math.min(img.w, Math.max(x0 + 1, Math.floor((x + 1) * s)));
      let sum = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        const row = yy * img.w;
        for (let xx = x0; xx < x1; xx++) { sum += img.data[row + xx]; n++; }
      }
      out[y * w + x] = sum / n;
    }
  }
  return { img: { w, h, data: out }, scale: s };
}

function integral(img) {
  const { w, h, data } = img;
  const W = w + 1;
  const I = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x];
      I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row;
    }
  }
  return I;
}

function boxMean(I, w, h, x0, y0, x1, y1) {
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
  const W = w + 1;
  const a = (x1 - x0) * (y1 - y0);
  if (a <= 0) return 255;
  return (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / a;
}

// Độ nét: phương sai của toán tử Laplace trên ảnh xám (càng lớn càng nét).
export function sharpness(img) {
  const { w, h, data } = img;
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      const v = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      s += v; s2 += v * v; n++;
    }
  }
  if (!n) return 0;
  const m = s / n;
  return s2 / n - m * m;
}

// ---------------------------------------------------------------- phép biến đổi phối cảnh

// Tìm ma trận H (3x3) sao cho dst ~ H * src, với 4 cặp điểm.
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(A, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

export function applyH(H, x, y) {
  const d = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
}

// ---------------------------------------------------------------- tìm dấu góc

// Tìm các vùng đen đặc gần vuông (ứng viên dấu định vị) bằng ngưỡng thích nghi.
export function findBlobs(img, k = 0.72) {
  const { w, h, data } = img;
  const I = integral(img);
  const win = Math.max(15, Math.round(Math.max(w, h) / 12));
  const r = win >> 1;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const m = boxMean(I, w, h, x - r, y - r, x + r + 1, y + r + 1);
      const v = data[y * w + x];
      if (v < m * k && v < 150) mask[y * w + x] = 1;
    }
  }
  const lab = new Int32Array(w * h);
  const blobs = [];
  const stack = [];
  let id = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || lab[i]) continue;
    id++;
    let n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, dark = 0;
    stack.push(i); lab[i] = id;
    while (stack.length) {
      const j = stack.pop();
      const x = j % w, y = (j / w) | 0;
      n++; sx += x; sy += y; dark += data[j];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && mask[j - 1] && !lab[j - 1]) { lab[j - 1] = id; stack.push(j - 1); }
      if (x < w - 1 && mask[j + 1] && !lab[j + 1]) { lab[j + 1] = id; stack.push(j + 1); }
      if (y > 0 && mask[j - w] && !lab[j - w]) { lab[j - w] = id; stack.push(j - w); }
      if (y < h - 1 && mask[j + w] && !lab[j + w]) { lab[j + w] = id; stack.push(j + w); }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (n < 6 || bw < 3 || bh < 3) continue;
    const ar = bw / bh, fill = n / (bw * bh);
    if (ar < 0.55 || ar > 1.8 || fill < 0.6) continue;
    // độ sáng vòng quanh mảng: dấu in trên giấy trắng thì vòng quanh sáng hơn hẳn
    const e = Math.max(2, Math.round(Math.max(bw, bh) * 0.5));
    const outer = boxMean(I, w, h, x0 - e, y0 - e, x1 + 1 + e, y1 + 1 + e), inner = boxMean(I, w, h, x0, y0, x1 + 1, y1 + 1);
    const ao = (Math.min(w, x1 + 1 + e) - Math.max(0, x0 - e)) * (Math.min(h, y1 + 1 + e) - Math.max(0, y0 - e)), ai = bw * bh;
    const ring = ao > ai ? (outer * ao - inner * ai) / (ao - ai) : 255;
    blobs.push({ x: sx / n, y: sy / n, w: bw, h: bh, size: Math.sqrt(n), area: n, fill, mean: dark / n, ring });
  }
  return blobs;
}

function orderQuad(p) {
  const c = p.reduce((a, q) => [a[0] + q.x / 4, a[1] + q.y / 4], [0, 0]);
  return p.slice().sort((a, b) => Math.atan2(a.y - c[1], a.x - c[0]) - Math.atan2(b.y - c[1], b.x - c[0]));
}

function convex(q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cr) < 1e-6) return false;
    const s = Math.sign(cr);
    if (!sign) sign = s; else if (s !== sign) return false;
  }
  return true;
}

// Trả về { corners: [TL, TR, BR, BL] theo toạ độ ảnh vào, score, matched, total } hoặc null.
// Nền rối (vải hoa, mặt bàn, chồng phiếu bên dưới) có nhiều mảng tối, nên không chỉ lấy vài mảng
// lớn nhất làm góc: lấy nhiều ô vuông đặc, rồi chọn bộ 4 góc nào khớp được nhiều dấu phụ nhất trên phiếu.
export function findCorners(img, tpl, maxSide = 900) {
  const { img: small, scale } = downscale(img, maxSide);
  // Ngưỡng thường, và ngưỡng chặt hơn để tách dấu góc khỏi bóng tối hay nền tối dính sát.
  const blobs = findBlobs(small);
  for (const b of findBlobs(small, 0.5)) {
    if (!blobs.some((o) => Math.abs(o.x - b.x) < 2 && Math.abs(o.y - b.y) < 2 && Math.abs(o.size - b.size) < 2)) blobs.push(b);
  }
  if (blobs.length < 4) return null;
  // Ứng viên góc: ô vuông đặc, đủ lớn.
  const minSize = Math.max(3, Math.max(small.w, small.h) * 0.006);
  let big = blobs.filter((b) => b.fill >= 0.5 && b.size >= minSize && b.w / b.h > 0.6 && b.w / b.h < 1.65)
    .sort((a, b) => b.area - a.area);
  // lấy các mảng to nhất và các mảng nổi rõ nhất trên nền sáng (dấu in trên giấy)
  const diff = big.slice().sort((a, b) => (b.ring - b.mean) - (a.ring - a.mean));
  const ratio = big.slice().sort((a, b) => (b.ring - b.mean) / (b.mean + 20) - (a.ring - a.mean) / (a.mean + 20));
  const pick = new Set([...big.slice(0, 16), ...diff.slice(0, 28), ...ratio.slice(0, 28)]);
  big.length = 0; big.push(...pick);
  if (big.length < 4) return null;
  // lưới tra cứu nhanh các ứng viên
  const cell = 16, gw = Math.ceil(small.w / cell) + 1, grid = new Map();
  blobs.forEach((b, i) => {
    const k = Math.floor(b.y / cell) * gw + Math.floor(b.x / cell);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  const near = (x, y, rad) => {
    const out = [];
    const cx0 = Math.floor((x - rad) / cell), cx1 = Math.floor((x + rad) / cell);
    const cy0 = Math.floor((y - rad) / cell), cy1 = Math.floor((y + rad) / cell);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const l = grid.get(cy * gw + cx); if (l) out.push(...l);
    }
    return out;
  };
  const unit = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const minSide = Math.min(small.w, small.h) * 0.25; // phiếu phải chiếm một phần đáng kể khung hình
  let best = null;
  const n = big.length;
  const sim = (p, q) => p.size <= 1.9 * q.size && q.size <= 1.9 * p.size;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    if (!sim(big[a], big[b])) continue;
    for (let c = b + 1; c < n; c++) {
      if (!sim(big[a], big[c]) || !sim(big[b], big[c])) continue;
      for (let d = c + 1; d < n; d++) {
        if (!sim(big[a], big[d]) || !sim(big[b], big[d]) || !sim(big[c], big[d])) continue;
        const q = orderQuad([big[a], big[b], big[c], big[d]]);
        if (!convex(q)) continue;
        const sides = [0, 1, 2, 3].map((i) => Math.hypot(q[(i + 1) % 4].x - q[i].x, q[(i + 1) % 4].y - q[i].y));
        if (Math.min(...sides) < minSide) continue;
        // cạnh đối diện không chênh quá nhiều (chụp nghiêng vừa phải)
        if (Math.max(sides[0], sides[2]) > 1.7 * Math.min(sides[0], sides[2]) || Math.max(sides[1], sides[3]) > 1.7 * Math.min(sides[1], sides[3])) continue;
        // dấu góc phải to cỡ 2,9% bề ngang phiếu
        const meanSize = (q[0].size + q[1].size + q[2].size + q[3].size) / 4;
        const shortS = Math.min((sides[0] + sides[2]) / 2, (sides[1] + sides[3]) / 2);
        const rel = meanSize / shortS;
        if (rel < tpl.cornerSize * 0.4 || rel > tpl.cornerSize * 2.2) continue;
        for (let rot = 0; rot < 4; rot++) {
          const pts = [0, 1, 2, 3].map((i) => q[(i + rot) % 4]);
          // độ dài cạnh phải khớp tỉ lệ khung phiếu
          const top = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const left = Math.hypot(pts[3].x - pts[0].x, pts[3].y - pts[0].y);
          const ratio = top / left;
          if (ratio < tpl.aspect * 0.6 || ratio > tpl.aspect * 1.6) continue;
          const H = homography(unit, pts.map((p) => [p.x, p.y]));
          if (!H) continue;
          const sheetW = (top + Math.hypot(pts[2].x - pts[3].x, pts[2].y - pts[3].y)) / 2;
          let matched = 0, missed = 0;
          const allow = tpl.markers.length - (best ? Math.ceil(best.score * tpl.markers.length) : 0);
          for (const m of tpl.markers) {
            const [px, py] = applyH(H, m.x, m.y);
            const ms = m.s * sheetW;
            const tol = Math.max(3, ms * 0.85); // nới cho phiếu hơi cong
            let hit = false;
            for (const i of near(px, py, tol)) {
              const bl = blobs[i];
              if (Math.hypot(bl.x - px, bl.y - py) <= tol && bl.size > ms * 0.35 && bl.size < ms * 2) { hit = true; break; }
            }
            if (hit) matched++; else if (++missed > allow) break;
          }
          const score = matched / tpl.markers.length;
          if (!best || score > best.score || (score === best.score && sheetW > best.sheetW)) best = { score, matched, pts, sheetW };
        }
      }
    }
  }
  if (!best || best.score < 0.6) return best ? { score: best.score, matched: best.matched, corners: null } : null;
  return {
    corners: best.pts.map((p) => [p.x * scale, p.y * scale]),
    score: best.score, matched: best.matched, total: tpl.markers.length,
  };
}

// "Dấu vân" của một phiếu trong khung xem trước: độ đậm tại mọi ô tô và vùng họ tên, chia cho nền giấy.
// Dùng để biết phiếu đang trong khung là phiếu vừa chấm hay đã thay phiếu mới (rút phiếu khỏi chồng).
export function sheetPrint(img, corners, tpl) {
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], corners);
  if (!H) return null;
  const I = integral(img);
  const sheetW = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]);
  const r = Math.max(1, Math.round(tpl.bubbleR * sheetW * 0.8));
  const pts = [];
  for (const q of tpl.p1) for (const x of q.x) pts.push([x, q.y]);
  for (const q of tpl.p2) for (const it of q) for (const x of it.x) pts.push([x, it.y]);
  for (const q of tpl.p3) for (let c = 0; c < q.x.length; c++) for (const y of q.digitsY) pts.push([q.x[c], y]);
  for (const x of tpl.sbd.x) for (const y of tpl.sbd.y) pts.push([x, y]);
  for (const x of tpl.made.x) for (const y of tpl.made.y) pts.push([x, y]);
  const [nu0, nv0, nu1, nv1] = tpl.nameBox;
  for (let i = 0; i < 24; i++) for (let j = 0; j < 4; j++) pts.push([nu0 + (i + 0.5) * (nu1 - nu0) / 24, nv0 + (j + 0.5) * (nv1 - nv0) / 4]); // họ tên
  const v = pts.map(([u, w]) => { const [x, y] = applyH(H, u, w); return boxMean(I, img.w, img.h, Math.round(x) - r, Math.round(y) - r, Math.round(x) + r + 1, Math.round(y) + r + 1); });
  const base = v.slice().sort((a, b) => a - b)[Math.floor(v.length * 0.8)] || 1;
  return Uint8Array.from(v, (x) => Math.max(0, Math.min(255, Math.round(x / base * 200))));
}

// Hai dấu vân khác nhau bao nhiêu: tỉ lệ điểm lệch rõ (0 = như nhau, 1 = khác hẳn).
export function printDiff(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 18) n++;
  return n / a.length;
}

// ---------------------------------------------------------------- nắn phiếu

const MARGIN = 0.035; // lề quanh khung để thấy trọn dấu góc

export function rectify(img, corners, tpl, width = 1200) {
  const uSpan = 1 + 2 * MARGIN;
  const vSpan = 1 + 2 * MARGIN;
  const W = width;
  const Hh = Math.round(width / tpl.aspect * (vSpan / uSpan));
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], corners);
  const out = new Uint8Array(W * Hh);
  const { w, h, data } = img;
  for (let y = 0; y < Hh; y++) {
    const v = y / Hh * vSpan - MARGIN;
    for (let x = 0; x < W; x++) {
      const u = x / W * uSpan - MARGIN;
      const [sx, sy] = applyH(H, u, v);
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { out[y * W + x] = 255; continue; }
      const fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
      const top = data[i] + (data[i + 1] - data[i]) * fx;
      const bot = data[i + w] + (data[i + w + 1] - data[i + w]) * fx;
      out[y * W + x] = top + (bot - top) * fy;
    }
  }
  const toPx = (u, v) => [(u + MARGIN) / uSpan * W, (v + MARGIN) / vSpan * Hh];
  return { img: { w: W, h: Hh, data: out }, toPx, scale: W / uSpan };
}

// Tìm tâm một dấu vuông cỡ s quanh (cx, cy): lấy trọng tâm phần tối trong khung, dời khung theo trọng tâm
// vài lần để dấu nằm trọn trong khung (dấu lệch xa chỗ đoán thì lần đầu chỉ thấy một phần).
function findMarker(rimg, cx, cy, s) {
  const { w, h, data } = rimg;
  const R = Math.round(s * 1.3), expect = s * s;
  let x = cx, y = cy, got = null;
  for (let it = 0; it < 4; it++) {
    const x0 = Math.max(0, Math.round(x - R)), x1 = Math.min(w - 1, Math.round(x + R));
    const y0 = Math.max(0, Math.round(y - R)), y1 = Math.min(h - 1, Math.round(y + R));
    if (x1 <= x0 || y1 <= y0) return null;
    let mn = 255, mx = 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const v = data[yy * w + xx]; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    if (mx - mn < 60) return null;
    const t = (mn + mx) / 2;
    let n = 0, sx = 0, sy = 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      if (data[yy * w + xx] < t) { n++; sx += xx; sy += yy; }
    }
    if (n < expect * 0.15) return null;
    const nx = sx / n, ny = sy / n;
    got = { x: nx, y: ny, n };
    const moved = Math.hypot(nx - x, ny - y);
    x = nx; y = ny;
    if (moved < 0.5) break;
  }
  if (!got || got.n < expect * 0.4 || got.n > expect * 2.2) return null;
  return got;
}

// Dò lại tâm từng dấu phụ trên ảnh đã nắn; trả về danh sách độ lệch (px).
// Giấy cong hay vênh khi chụp làm các dấu giữa phiếu lệch xa chỗ của nó (có phiếu lệch gần 2 lần cỡ dấu),
// nên dò dần: trước tiên các dấu lệch ít, rồi đoán chỗ các dấu còn lại theo độ lệch của các dấu đã thấy gần đó.
function measureMarkers(rimg, tpl, toPx, scale) {
  const todo = tpl.markers.map((m) => {
    const [px, py] = toPx(m.x, m.y);
    return { m, px, py, s: m.s * scale };
  });
  const res = [];
  for (let pass = 0; pass < 8 && todo.length; pass++) {
    const corr = makeCorrection(res);
    let added = 0;
    for (let i = todo.length - 1; i >= 0; i--) {
      const t = todo[i];
      const [ex, ey] = corr(t.m.x, t.m.y);
      const f = findMarker(rimg, t.px + ex, t.py + ey, t.s);
      if (!f) continue;
      if (Math.hypot(f.x - t.px - ex, f.y - t.py - ey) > t.s * 0.9) continue;
      const dx = f.x - t.px, dy = f.y - t.py;
      if (Math.hypot(dx, dy) > t.s * 3.5) continue;
      res.push({ u: t.m.x, v: t.m.y, dx, dy });
      todo.splice(i, 1);
      added++;
    }
    if (!added) break;
  }
  return res;
}

function makeCorrection(meas) {
  if (meas.length < 3) return () => [0, 0];
  return (u, v) => {
    // nội suy theo nghịch đảo khoảng cách từ 4 dấu gần nhất
    const d = meas.map((m) => ({ m, d: (m.u - u) ** 2 + ((m.v - v) * 1.48) ** 2 }));
    d.sort((a, b) => a.d - b.d);
    let sw = 0, sx = 0, sy = 0;
    for (const { m, d: dd } of d.slice(0, 4)) {
      const wt = 1 / (dd + 1e-4);
      sw += wt; sx += m.dx * wt; sy += m.dy * wt;
    }
    return [sx / sw, sy / sw];
  };
}

// ---------------------------------------------------------------- dò vòng tròn in sẵn

// Mọi ô trên phiếu (toạ độ khuôn), chia nhóm theo bảng in (ô cùng bảng lệch gần như nhau khi giấy cong).
function allBubbles(tpl) {
  const out = [];
  const add = (u, v, g) => out.push({ u, v, g });
  for (const x of tpl.sbd.x) for (const y of tpl.sbd.y) add(x, y, 'sbd');
  for (const x of tpl.made.x) for (const y of tpl.made.y) add(x, y, 'made');
  tpl.p1.forEach((q, i) => q.x.forEach((x) => add(x, q.y, 'p1:' + Math.floor(i / 10))));
  tpl.p2.forEach((q, i) => q.forEach((it) => it.x.forEach((x) => add(x, it.y, 'p2:' + Math.floor(i / 2)))));
  tpl.p3.forEach((q, i) => {
    add(q.minus.x, q.minus.y, 'p3:' + i);
    q.comma.x.forEach((x) => add(x, q.comma.y, 'p3:' + i));
    q.x.forEach((x) => q.digitsY.forEach((y) => add(x, y, 'p3:' + i)));
  });
  return out;
}

const bkey = (u, v) => `${Math.round(u * 1e5)},${Math.round(v * 1e5)}`;

// Phiếu của Bộ chỉ có dấu đen ở hai mép, nên chỗ giấy cong giữa phiếu (chụp phiếu không phẳng) lệch xa chỗ
// nội suy từ dấu. Dò lại từng ô theo chính vòng tròn in sẵn: vòng in tối hơn giấy ngay ngoài nó, kể cả khi ô
// đã tô. Mỗi ô lấy độ lệch chung của các ô gần nó trong cùng bảng (một ô lẻ có thể bị vết bút làm nhiễu).
// Trả về Map khoá ô -> [dx, dy] px, cộng thêm vào độ lệch đo từ dấu.
function snapBubbles(rimg, tpl, toPx, corr, r) {
  const { w, h, data } = rimg;
  const px = (x, y) => {
    const xi = x | 0, yi = y | 0;
    if (xi < 0 || yi < 0 || xi >= w - 1 || yi >= h - 1) return 255;
    const fx = x - xi, fy = y - yi, i = yi * w + xi;
    const a = data[i] + (data[i + 1] - data[i]) * fx, b = data[i + w] + (data[i + w + 1] - data[i + w]) * fx;
    return a + (b - a) * fy;
  };
  const N = 28;
  // Vòng so sánh ngoài ô: bảng số báo danh, mã đề kẻ ô sát vòng tròn (nửa ô rộng 1,35 bán kính) nên lấy gần hơn.
  const ring = [], outWide = [], outNear = [];
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    ring.push([c * r, sn * r]);
    outWide.push([c * r * 1.45, sn * r * 1.45]);
    outNear.push([c * r * 1.22, sn * r * 1.22]);
  }
  const S = Math.max(3, Math.round(r * 1.6));
  const side = 2 * S + 1;
  const bs = allBubbles(tpl).map((b) => {
    const [x0, y0] = toPx(b.u, b.v);
    const [cx, cy] = corr(b.u, b.v);
    return { ...b, x: x0 + cx, y: y0 + cy };
  });
  // Điểm khớp vòng tròn tại mọi độ lệch trong khung ±S quanh chỗ đoán của từng ô.
  for (const b of bs) {
    const G = new Float32Array(side * side);
    const out = b.g === 'sbd' || b.g === 'made' ? outNear : outWide;
    for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) {
      const x = b.x + dx, y = b.y + dy;
      let sr = 0, so = 0;
      for (let k = 0; k < N; k++) { sr += px(x + ring[k][0], y + ring[k][1]); so += px(x + out[k][0], y + out[k][1]); }
      G[(dy + S) * side + dx + S] = (so - sr) / N;
    }
    b.G = G;
  }
  const res = new Map();
  const R2 = (r * 6.5) ** 2;
  const groups = new Map();
  for (const b of bs) { if (!groups.has(b.g)) groups.set(b.g, []); groups.get(b.g).push(b); }
  // Tìm độ lệch tốt nhất của một nhóm ô trong khung [x0..x1] × [y0..y1], ưu tiên độ lệch nhỏ.
  const search = (nb, x0, x1, y0, y1, pen) => {
    let best = -1e9, bdx = 0, bdy = 0, zero = null;
    for (let dy = y0; dy <= y1; dy++) for (let dx = x0; dx <= x1; dx++) {
      const j = (dy + S) * side + dx + S;
      let t = 0;
      for (const o of nb) t += o.G[j];
      t /= nb.length;
      if (dx === x0 + (x1 - x0) / 2 && dy === y0 + (y1 - y0) / 2) zero = t;
      const sc = t - pen * Math.hypot(dx, dy) / S;
      if (sc > best) { best = sc; bdx = dx; bdy = dy; }
    }
    return { best, bdx, bdy, zero };
  };
  // Bảng số báo danh in vòng tròn kép mờ (khó dò) và nằm sát bảng mã đề, nên dời theo bảng mã đề.
  const order = [...groups.keys()].sort((a, b) => (a === 'sbd') - (b === 'sbd'));
  const shift = {};
  for (const g of order) {
    const list = groups.get(g);
    // Bước 1: cả bảng dời chung một độ lệch (bảng mã đề có kẻ ô và số in trong ô, dễ nhầm nếu dò từng ô riêng).
    let gx = 0, gy = 0, ok = false;
    if (g === 'sbd' && shift.made) { [gx, gy] = shift.made; ok = true; } else {
      const all = search(list, -S, S, -S, S, 0.6);
      ok = all.best >= 3 && all.best > all.zero + 0.5;
      if (ok) { gx = all.bdx; gy = all.bdy; shift[g] = [gx, gy]; }
    }
    // Bước 2: từng ô chỉnh thêm một chút theo các ô gần nó (giấy cong làm bảng méo dần).
    const L = g === 'sbd' || g === 'made' ? 0 : Math.max(2, Math.round(r * 0.5));
    for (const b of list) {
      let dx = gx, dy = gy;
      if (L && ok) {
        const nb = list.filter((o) => (o.x - b.x) ** 2 + (o.y - b.y) ** 2 <= R2);
        const x0 = Math.max(-S, gx - L), x1 = Math.min(S, gx + L), y0 = Math.max(-S, gy - L), y1 = Math.min(S, gy + L);
        const loc = search(nb, x0, x1, y0, y1, 0.3);
        dx = loc.bdx; dy = loc.bdy;
      }
      res.set(bkey(b.u, b.v), [dx, dy]);
    }
  }
  // Bảng số báo danh: vòng tròn in mờ và kép nên không dò theo vòng được. Lấy hình các ô trống của bảng mã
  // đề (cùng chữ số in, cùng cỡ) làm mẫu cho từng hàng, rồi dò từng cột số báo danh cho khớp mẫu nhất.
  const md = groups.get('made'), sb = groups.get('sbd');
  if (md && sb && shift.made) {
    const nRow = tpl.made.y.length, nMd = tpl.made.x.length, P = Math.round(r * 1.25), step = 2;
    const offs = [];
    for (let yy = -P; yy <= P; yy += step) for (let xx = -P; xx <= P; xx += step) offs.push([xx, yy]);
    // mẫu hàng k: trung vị theo các cột mã đề (ô học sinh tô chỉ là một trong bốn cột nên bị loại)
    const tplRow = [];
    for (let k = 0; k < nRow; k++) {
      const cells = [];
      for (let c = 0; c < nMd; c++) { const b = md[c * nRow + k]; const o = res.get(bkey(b.u, b.v)); cells.push([b.x + o[0], b.y + o[1]]); }
      tplRow.push(offs.map(([xx, yy]) => median(cells.map(([x, y]) => px(x + xx, y + yy)))));
    }
    const nSb = tpl.sbd.x.length, L2 = Math.max(3, Math.round(r * 0.9));
    for (let c = 0; c < nSb; c++) {
      const col = sb.slice(c * nRow, c * nRow + nRow);
      let best = Infinity, bx = shift.made[0], by = shift.made[1];
      for (let dy = shift.made[1] - L2; dy <= shift.made[1] + L2; dy++) for (let dx = shift.made[0] - L2; dx <= shift.made[0] + L2; dx++) {
        // So từng ô với mẫu cùng hàng (sau khi trừ độ sáng trung bình), lấy trung vị các hàng để ô đã tô không làm lệch.
        const errs = col.map((b, k) => {
          const t = tplRow[k];
          let mv = 0, mt = 0;
          const v = offs.map(([xx, yy], j) => { const q = px(b.x + dx + xx, b.y + dy + yy); mv += q; mt += t[j]; return q; });
          mv /= v.length; mt /= v.length;
          let e = 0;
          for (let j = 0; j < v.length; j++) { const d = (v[j] - mv) - (t[j] - mt); e += d * d; }
          return e / v.length;
        });
        const e = median(errs) + 0.3 * Math.hypot(dx - shift.made[0], dy - shift.made[1]);
        if (e < best) { best = e; bx = dx; by = dy; }
      }
      for (const b of col) res.set(bkey(b.u, b.v), [bx, by]);
    }
  }
  return res;
}

// Độ lệch tại điểm (u, v) bất kỳ: của ô trùng chỗ, hay trung bình các ô gần nhất (cho khung cắt ảnh).
function snapAt(snap, tpl) {
  const bs = allBubbles(tpl);
  return (u, v) => {
    const k = snap.get(bkey(u, v));
    if (k) return k;
    const d = bs.map((b) => ({ b, d: (b.u - u) ** 2 + ((b.v - v) * 1.45) ** 2 })).sort((a, c) => a.d - c.d).slice(0, 4);
    let sw = 0, sx = 0, sy = 0;
    for (const { b, d: dd } of d) { const o = snap.get(bkey(b.u, b.v)) || [0, 0]; const wt = 1 / (dd + 1e-5); sw += wt; sx += o[0] * wt; sy += o[1] * wt; }
    return [sx / sw, sy / sw];
  };
}

// ---------------------------------------------------------------- đo độ đậm

const GLARE_WEIGHT = 2;

// Đo một ô: tìm vị trí tối nhất trong vùng ±0.45r quanh tâm dự kiến, lấy trung bình trong đĩa 0.55r,
// so với nền giấy đo ở vành 1.15r–1.45r. Trả về độ đậm 0..1 (0 = trắng như giấy).
function measureBubble(rimg, cx, cy, r) {
  const { w, h, data } = rimg;
  const px = (x, y) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return 255;
    return data[y * w + x];
  };
  // nền giấy
  const ring = [];
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2;
    for (const rr of [1.2, 1.4]) ring.push(px(cx + Math.cos(a) * r * rr, cy + Math.sin(a) * r * rr));
  }
  ring.sort((a, b) => a - b);
  const paper = Math.max(60, ring[Math.floor(ring.length * 0.8)]);
  // các điểm mẫu trong đĩa
  const disk = [];
  const dr = 0.55 * r;
  const step = Math.max(1, dr / 4);
  for (let y = -dr; y <= dr + 1e-9; y += step) for (let x = -dr; x <= dr + 1e-9; x += step) {
    if (x * x + y * y <= dr * dr) disk.push([x, y]);
  }
  const meanAt = (ox, oy) => {
    let s = 0;
    for (const [x, y] of disk) s += px(cx + ox + x, cy + oy + y);
    return s / disk.length;
  };
  const center = meanAt(0, 0);
  let best = center, bx = 0, by = 0;
  const sr = 0.45 * r, ss = sr / 3;
  for (let oy = -sr; oy <= sr + 1e-9; oy += ss) for (let ox = -sr; ox <= sr + 1e-9; ox += ss) {
    if (ox * ox + oy * oy > sr * sr + 1e-9) continue;
    const m = meanAt(ox, oy);
    if (m < best) { best = m; bx = ox; by = oy; }
  }
  // Vết bút chì tô dày hay bị loá dưới đèn: giữa ô có mảng sáng hơn cả giấy, nên độ tối trung bình
  // thấp dù ô tô rõ. Phần sáng loá được cộng vào độ đậm, nhưng chỉ khi trong ô đã có than chì
  // (độ tối từ khoảng 0,08), vì ô trống trên ảnh nhiễu đôi khi cũng có chấm sáng hơn giấy.
  const gr = 0.7 * r, gs = Math.max(0.5, gr / 7), glareLvl = paper * 1.04;
  let nIn = 0, nGlare = 0;
  const inner = [];
  for (let y = -gr; y <= gr + 1e-9; y += gs) for (let x = -gr; x <= gr + 1e-9; x += gs) {
    if (x * x + y * y > gr * gr) continue;
    nIn++;
    const v = px(cx + x, cy + y);
    inner.push(v);
    if (v > glareLvl) nGlare++;
  }
  // Độ phủ: nửa sáng hơn của lòng ô đậm cỡ nào so với phần đậm nhất. Ô tô kín thì gần đều,
  // ô chỉ tô nửa (◐) thì nửa kia vẫn là giấy trắng.
  inner.sort((a, b) => a - b);
  const dq = (q) => Math.max(0, 1 - inner[Math.min(inner.length - 1, Math.floor(inner.length * q))] / paper);
  const cov = (dq(0.6) + dq(0.7) + dq(0.8) + dq(0.9)) / 4 / Math.max(dq(0.1), 0.02);
  const glare = nIn ? nGlare / nIn : 0;
  const dark = Math.max(0, Math.min(1, 1 - best / paper));
  const hasLead = Math.max(0, Math.min(1, (dark - 0.06) / 0.03));
  const fill = Math.min(1, dark + GLARE_WEIGHT * glare * hasLead);
  const fillCenter = Math.max(0, Math.min(1, 1 - center / paper));
  return { fill, dark, glare, cov, fillCenter, dx: bx / r, dy: by / r };
}

// Ngưỡng Otsu trên các giá trị độ đậm của một phiếu.
function otsu(values) {
  const bins = 100, hist = new Array(bins).fill(0);
  for (const v of values) hist[Math.min(bins - 1, Math.floor(v * bins))]++;
  const total = values.length;
  let sum = 0;
  for (let i = 0; i < bins; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 0.3;
  for (let i = 0; i < bins; i++) {
    wB += hist[i]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = (i + 1) / bins; }
  }
  return thr;
}

function median(a) {
  if (!a.length) return NaN;
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

// ---------------------------------------------------------------- đọc cả phiếu

const P1_LABELS = ['A', 'B', 'C', 'D'];
const P2_LABELS = ['D', 'S'];

// Chọn một phương án trong một nhóm ô (một câu, một ý, một cột số).
// Trả về { value, flag, reason } với value là chỉ số ô được chọn, -1 nếu trống, -2 nếu tô nhiều ô.
function decide(fills, cal) {
  const d = decideRaw(fills, cal);
  if (!d.flag || fills.length < 2) return d;
  // Một ô nổi hẳn so với các ô còn lại: tô nhạt hơn mức chung của phiếu, hay ô kia là vết tẩy còn lem,
  // thì vẫn nhận ô đậm nhất và không bắt thầy xem lại. Chỉ báo khi hai ô gần nhau thật sự.
  const { gap, emptyLvl } = cal;
  const idx = fills.map((f, i) => i).sort((a, b) => fills[b] - fills[a]);
  const f1 = fills[idx[0]], f2 = fills[idx[1]];
  const s1 = (f1 - emptyLvl) / gap, s2 = (f2 - emptyLvl) / gap;
  if (s1 >= 0.5 && s2 <= 0.55 && s1 - s2 >= 0.45 && f1 >= 1.6 * Math.max(f2, emptyLvl)) {
    return { value: idx[0], flag: false };
  }
  return d;
}

// Như decide, nhưng khi hai ô cùng đậm mà một ô chỉ tô một nửa (nửa kia là giấy, không phải loá sáng)
// còn ô kia tô kín và đậm hơn, thì nhận ô tô kín: học sinh thường tô dở một ô rồi đổi ý.
function decideBubbles(bs, cal) {
  const fills = bs.map((b) => b.fill);
  const d = decide(fills, cal);
  if (!d.flag && d.value !== -2) return d;
  const cand = bs.map((b, i) => i).filter((i) => fills[i] > cal.lo);
  if (cand.length !== 2) return d;
  const [a, b] = cand.sort((x, y) => fills[y] - fills[x]);
  const A = bs[a], B = bs[b];
  if (A.fill >= cal.T && A.fill - B.fill >= 0.03 && (A.cov ?? 1) >= 0.45 && (B.cov ?? 1) < 0.35 && B.glare < 0.03) {
    return { value: a, flag: false };
  }
  return d;
}

function decideRaw(fills, cal) {
  const { T, lo, hi, gap } = cal;
  const idx = fills.map((f, i) => i).sort((a, b) => fills[b] - fills[a]);
  const f1 = fills[idx[0]], f2 = idx.length > 1 ? fills[idx[1]] : 0;
  const filled = idx.filter((i) => fills[i] >= hi);
  const mid = idx.filter((i) => fills[i] > lo && fills[i] < hi);
  if (filled.length === 1 && mid.length === 0) return { value: filled[0], flag: false };
  if (filled.length === 1) return { value: filled[0], flag: true, reason: 'Có ô khác tô mờ hoặc tẩy chưa sạch' };
  if (filled.length === 0) {
    if (mid.length === 0) return { value: -1, flag: false };
    if (f1 - f2 >= gap * 0.35 && f1 >= T) return { value: idx[0], flag: true, reason: 'Ô tô nhạt' };
    if (f1 - f2 >= gap * 0.35) return { value: idx[0], flag: true, reason: 'Ô tô rất nhạt, có thể là vết tẩy' };
    return { value: -1, flag: true, reason: 'Có vết mờ, không rõ đã tô ô nào' };
  }
  // tô từ 2 ô trở lên
  if (f1 - f2 >= gap * 0.4) return { value: idx[0], flag: true, reason: 'Có ô khác cũng đậm, có thể tẩy chưa sạch' };
  return { value: -2, flag: true, reason: 'Tô nhiều ô' };
}

// Cột số (SBD, mã đề, Phần III) có 10 ô trở lên: khi ngưỡng chung của phiếu chưa chắc, so từng ô với
// mức chung của chính cột đó (trung vị). Ảnh chụp thật hay tối dần về một phía và vết chì nhạt, loá,
// nên một ô tô rõ có thể chưa vượt ngưỡng chung nhưng vẫn nổi hẳn so với các ô trống cùng cột.
function decideColumn(fills, cal) {
  const d = decide(fills, cal);
  if (!d.flag || d.value === -2 && fills.filter((f) => f >= cal.hi).length > 1) return d;
  const sorted = fills.slice().sort((a, b) => a - b);
  const m = sorted[sorted.length >> 1];
  const idx = fills.map((f, i) => i).sort((a, b) => fills[b] - fills[a]);
  const r1 = fills[idx[0]] - m, r2 = fills[idx[1]] - m;
  const { relHi, relLo } = cal;
  if (r1 >= relHi && r1 - r2 >= relHi * 0.6 && r2 < relLo) return { value: idx[0], flag: false };
  if (r1 < relLo) return { value: -1, flag: false };
  return d;
}

function faintBump(fills, cal) {
  const sorted = fills.slice().sort((a, b) => a - b);
  const m = sorted[sorted.length >> 1];
  const r1 = sorted[sorted.length - 1] - m, r2 = sorted[sorted.length - 2] - m;
  return r1 >= cal.relLo && r1 >= 2 * Math.max(r2, 0.01);
}

// counts: { p1, p2, p3 } số câu từng phần cần đọc (0 = bỏ qua phần đó).
export function readSheet(img, corners, tpl, counts = { p1: 40, p2: 8, p3: 6 }) {
  const rect = rectify(img, corners, tpl, 1200);
  const { toPx, scale } = rect;
  const meas = measureMarkers(rect.img, tpl, toPx, scale);
  const mcorr = makeCorrection(meas);
  const r = tpl.bubbleR * scale;
  const sAt = snapAt(snapBubbles(rect.img, tpl, toPx, mcorr, r), tpl);
  const corr = (u, v) => { const a = mcorr(u, v), b = sAt(u, v); return [a[0] + b[0], a[1] + b[1]]; };
  const pos = (u, v) => {
    const [x, y] = toPx(u, v);
    const [dx, dy] = corr(u, v);
    return [x + dx, y + dy];
  };
  const m = (u, v) => {
    const [x, y] = pos(u, v);
    return { ...measureBubble(rect.img, x, y, r), x, y };
  };

  // Đo tất cả các ô cần dùng
  const sbd = tpl.sbd.x.map((x) => tpl.sbd.y.map((y) => m(x, y)));
  const made = tpl.made.x.map((x) => tpl.made.y.map((y) => m(x, y)));
  const p1 = tpl.p1.slice(0, counts.p1).map((q) => q.x.map((x) => m(x, q.y)));
  const p2 = tpl.p2.slice(0, counts.p2).map((q) => q.map((it) => it.x.map((x) => m(x, it.y))));
  const p3 = tpl.p3.slice(0, counts.p3).map((q) => q.x.map((x, c) => {
    const col = [];
    if (c === 0) col.push(m(q.minus.x, q.minus.y));
    if (c === 1 || c === 2) col.push(m(q.comma.x[c - 1], q.comma.y));
    for (const y of q.digitsY) col.push(m(x, y));
    return col;
  }));

  // Ngưỡng riêng cho phiếu này
  const all = [];
  // Ngưỡng tính trên độ tối thật (không cộng phần loá), để vài ô loá không kéo lệch ngưỡng cả phiếu.
  const push = (b) => all.push(b.dark ?? b.fill);
  sbd.flat().forEach(push); made.flat().forEach(push);
  p1.flat().forEach(push); p2.flat(2).forEach(push); p3.flat(2).forEach(push);
  let T = otsu(all);
  T = Math.min(0.55, Math.max(0.18, T));
  const above = all.filter((v) => v >= T), below = all.filter((v) => v < T);
  let fillLvl = above.length ? median(above) : 0.6;
  const emptyLvl = below.length ? median(below) : 0.05;
  if (fillLvl - emptyLvl < 0.15) fillLvl = emptyLvl + 0.35; // phiếu gần như trống
  T = Math.max(T, emptyLvl + 0.12);
  const gap = Math.max(0.15, fillLvl - emptyLvl);
  const cal = { T, lo: T - gap * 0.22, hi: T + gap * 0.12, gap, fillLvl, emptyLvl };
  cal.lo = Math.max(cal.lo, emptyLvl + 0.06);
  cal.relHi = Math.min(0.15, Math.max(0.06, gap * 0.25));
  cal.relLo = Math.min(0.09, Math.max(0.04, gap * 0.15));

  const flags = [];
  const readDigits = (cols, part) => {
    let s = '';
    cols.forEach((col, ci) => {
      const d = decideColumn(col.map((b) => b.fill), cal);
      if (d.flag) flags.push({ part, col: ci, reason: d.reason });
      s += d.value >= 0 ? String(d.value) : (d.value === -2 ? '*' : '-');
    });
    return s;
  };
  // Ô số báo danh, mã đề của phiếu Bộ có in chữ số bên trong (số 8 đậm hơn số 1), nên ô trống cũng có độ đậm
  // khác nhau theo hàng. So từng ô với mức chung của cùng hàng ở cả 12 cột (gần như luôn trống) rồi chọn trong cột.
  // Mức chung từng hàng lấy theo bảng số báo danh (8 cột, gần như luôn trống, cùng kiểu chữ số in trong ô).
  const rowBaseD = tpl.made.y.map((_, k) => median(sbd.map((c) => c[k].fill)));
  const readDigitsRel = (cols, part) => {
    let s = '';
    cols.forEach((col, ci) => {
      // Số báo danh: trừ thêm mức chung của chính cột (cột sát mép bảng hay tối hơn cả cột).
      const res0 = col.map((b, k) => b.fill - rowBaseD[k]), cm = part === 'sbd' ? median(res0) : 0;
      const res = res0.map((v) => v - cm);
      // Bảng số báo danh in vòng kép mờ, ô trống có khi nhỉnh tới 0,2: chỉ nhận ô tô rõ.
      if (part === 'sbd') {
        const idx = res.map((v, k) => k).sort((a, b) => res[b] - res[a]);
        const r1 = res[idx[0]], r2 = Math.max(res[idx[1]], 0.02);
        if (r1 >= 0.25 && r1 >= 2.5 * r2) s += String(idx[0]);
        else if (r1 >= 0.25) { flags.push({ part, col: ci, reason: 'Tô nhiều ô' }); s += '*'; }
        else s += '-';
        return;
      }
      const idx = res.map((v, k) => k).sort((a, b) => res[b] - res[a]);
      const r1 = res[idx[0]], r2 = Math.max(res[idx[1]], 0.02);
      // Một ô nổi hẳn so với ô thứ hai của cột, hoặc nổi vừa phải mà đậm cỡ nửa nét tô Phần I của chính phiếu này.
      if ((r1 >= 0.1 && r1 >= 2.8 * r2) || (r1 >= 0.45 * cal.gap && r1 >= 1.6 * r2)) { s += String(idx[0]); return; }
      if (r1 < 0.06) { s += '-'; return; }
      flags.push({ part, col: ci, reason: r1 >= 0.18 ? 'Tô nhiều ô' : 'Có vết mờ, không rõ đã tô ô nào' });
      s += r1 >= 0.18 ? '*' : '-';
    });
    return s;
  };
  const nf = flags.length;
  let sbdStr = readDigitsRel(sbd, 'sbd');
  // Học sinh không tô số báo danh (thường gặp khi kiểm tra ở lớp): không báo các vết mờ trong bảng số báo danh.
  if (!/[0-9]/.test(sbdStr)) { flags.length = nf; sbdStr = '-'.repeat(sbd.length); }
  const madeStr = readDigitsRel(made, 'made');

  const ans1 = p1.map((q, i) => {
    const d = decideBubbles(q, cal);
    if (d.flag) flags.push({ part: 'p1', q: i, reason: d.reason });
    return d.value >= 0 ? P1_LABELS[d.value] : (d.value === -2 ? '*' : '');
  });
  const ans2 = p2.map((q, i) => q.map((it, k) => {
    let d = decideBubbles(it, cal);
    // So với chính nét tô của học sinh trong câu này: các ý khác tô đậm cỡ nào. Ô đậm ngang các ý đó
    // còn ô kia nhạt hẳn (vết tẩy, vệt lem) thì nhận ô đậm, kể cả khi bút chì bị loá làm cả câu nhạt đi.
    if (d.flag) {
      const L = median(q.map((x) => Math.max(...x.map((b) => b.fill))));
      const fs = it.map((b) => b.fill), j = fs[0] >= fs[1] ? 0 : 1, f1 = fs[j], f2 = fs[1 - j];
      if (L >= cal.T && f1 >= 0.85 * L && f2 <= 0.65 * L && f1 - f2 >= 0.06) d = { value: j, flag: false };
    }
    if (d.flag) flags.push({ part: 'p2', q: i, item: k, reason: d.reason });
    return d.value >= 0 ? P2_LABELS[d.value] : (d.value === -2 ? '*' : '');
  }));
  // Nền từng hàng của Phần III (ảnh hay tối dần về cuối phiếu): trung vị độ đậm của cùng hàng ở mọi cột.
  const rowKey = (c, k) => (c === 3 ? 'd' + k : k === 0 ? (c === 0 ? 'm' : 'c') : 'd' + (k - 1));
  const rowVals = {};
  p3.forEach((q) => q.forEach((col, c) => col.forEach((b, k) => (rowVals[rowKey(c, k)] ||= []).push(b.fill))));
  const rowBase = Object.fromEntries(Object.entries(rowVals).map(([k, v]) => [k, median(v)]));
  // Một cột có đúng một ô nhỉnh lên so với nền hàng, các ô còn lại sạch như nhau.
  const lone = (col, c) => {
    const res = col.map((b, k) => b.fill - rowBase[rowKey(c, k)]);
    const idx = res.map((v, k) => k).sort((a, b) => res[b] - res[a]);
    const r1 = res[idx[0]], r2 = res[idx[1]];
    return { mark: r1 >= 0.04 && r1 >= 1.8 * Math.max(r2, 0.015), clean: r1 < 0.035, k: idx[0] };
  };
  const digitOf = (c, k) => {
    if (c === 0) return k === 0 ? '-' : String(k - 1);
    if (c === 1 || c === 2) return k === 0 ? ',' : String(k - 1);
    return String(k);
  };

  const p3cols = []; // cột thật của từng kí tự Phần III (khi học sinh bỏ trống cột giữa), để khoanh đúng ô
  const ans3 = p3.map((q, i) => {
    let s = '';
    let gapSeen = false, bad = false;
    const reasons = [];
    const used = []; // cột đã cho ra ký tự, theo thứ tự
    // Cột có một ô nổi riêng (các ô khác trong cột đều trắng như nhau) mà câu đã có chữ số khác đọc chắc:
    // đó là chữ số học sinh tô nhạt hoặc bị loá, không phải vết tẩy, vì vết tẩy hiếm khi đứng một mình
    // mà không kèm ô nào khác nhỉnh lên.
    // Vết tẩy ở cuối đáp số: học sinh tô thêm chữ số rồi tẩy, còn lại vệt xám. Đo bằng độ tối thật
    // (không cộng phần loá): cột cuối nhạt dưới 45% cột đậm nhất của chính câu đó thì bỏ qua, không báo.
    // Bút chì bị loá vẫn tối gần bằng các chữ số bên cạnh nên không bị bỏ.
    const darkStr = q.map((col) => {
      const d = col.map((b) => b.dark ?? b.fill), f = col.map((b) => b.fill);
      const k = f.indexOf(Math.max(...f));
      return d[k] - median(d);
    });
    const maxDark = Math.max(...darkStr);
    const erased = new Set();
    if (maxDark >= 0.05) {
      for (let c = q.length - 1; c > 0 && darkStr[c] < 0.45 * maxDark; c--) erased.add(c);
    }
    const ds = q.map((col, c) => (erased.has(c) ? { value: -1, flag: false } : decideColumn(col.map((b) => b.fill), cal)));
    const hasSure = ds.some((d) => !d.flag && d.value >= 0);
    q.forEach((col, c) => {
      let d = ds[c];
      // Chữ số liền nhau từ trái sang: chỉ nhận ô nhạt khi cột ngay trước đã có chữ số
      // (hay cột đầu mà cột kế bên đọc chắc), để vệt tối cuối phiếu không thành chữ số thừa.
      const nextTo = c === 0 ? (ds[1] && !ds[1].flag && ds[1].value >= 0) : s.length === c;
      if (d.flag && hasSure && nextTo) {
        const fills = col.map((b) => b.fill);
        const sorted = fills.slice().sort((a, b) => a - b);
        const m = sorted[sorted.length >> 1];
        const r1 = sorted[sorted.length - 1] - m, r2 = sorted[sorted.length - 2] - m;
        if (r1 >= cal.relLo && r1 >= 3 * Math.max(r2, 0.015)) d = { value: fills.indexOf(sorted[sorted.length - 1]), flag: false };
      }
      // Nhiều học sinh tô dấu phẩy và chữ số ngay sau nó trong cùng một cột (ô dấu phẩy nằm ngay trên các ô
      // chữ số của cột đó): cột có đúng hai ô đậm là ô dấu phẩy và một ô chữ số thì đọc là "," rồi chữ số.
      let pair = null;
      if ((c === 1 || c === 2) && (d.value === -2 || d.flag)) {
        const fills = col.map((b) => b.fill);
        const on = fills.map((f, k) => k).filter((k) => fills[k] >= cal.T);
        if (on.length === 2 && on[0] === 0) {
          const rest = fills.filter((f, k) => k !== 0 && k !== on[1]);
          if (Math.max(...rest) < cal.lo && Math.min(fills[0], fills[on[1]]) - Math.max(...rest) >= cal.gap * 0.4) pair = on[1] - 1;
        }
      }
      if (pair != null) {
        if (gapSeen) gapSeen = false;
        used.push(c, c);
        s += ',' + pair;
        return;
      }
      if (d.flag) reasons.push(d.reason);
      let ch = '';
      if (d.value === -2) { ch = '*'; bad = true; } else if (d.value >= 0) {
        let k = d.value;
        if (c === 0) { if (k === 0) ch = '-'; else k -= 1; }
        else if (c === 1 || c === 2) { if (k === 0) ch = ','; else k -= 1; }
        if (!ch) ch = String(k);
      }
      // Học sinh bỏ trống một cột giữa các chữ số (tô 1 _ 9 8): vẫn ghép các chữ số theo thứ tự, không báo lỗi.
      if (ch && gapSeen) gapSeen = false;
      if (!ch && s) gapSeen = true;
      if (ch) used.push(c);
      s += ch;
    });
    // Bút chì bị loá đèn làm cả câu nhạt: nếu các cột đầu mỗi cột chỉ có một ô nhỉnh lên, nối liền nhau
    // từ trái sang (ít nhất 2 chữ số), còn các cột sau sạch hẳn, thì đó chính là số học sinh tô.
    if (!s && !bad) {
      const ls = q.map((col, c) => (erased.has(c) ? { mark: false, clean: true, k: 0 } : lone(col, c)));
      let n = 0;
      while (n < ls.length && ls[n].mark) n++;
      if (n >= 2 && ls.slice(n).every((l) => l.clean)) {
        const str = ls.slice(0, n).map((l, c) => digitOf(c, l.k)).join('');
        if (!/^-?,|,.*,|^,/.test(str)) { s = str; reasons.length = 0; }
      }
    }
    // Vẫn trống mà có vết: không để trống. Mỗi cột lấy ô nổi nhất so với nền hàng và nền cột, ghép
    // từ cột đầu sang phải các cột có vết (cột đầu và cột thứ hai được nhạt hơn một chút, các cột sau
    // phải rõ), rồi đánh dấu để thầy xem lại. Hàng cuối hay tối do mép phiếu nên cần nổi rõ hơn.
    if (!s && !bad) {
      const tops = q.map((col, c) => {
        if (erased.has(c)) return { k: 0, kd: 1, r1: 0, r2: 1, last: false };
        const r0 = col.map((b, k) => b.fill - rowBase[rowKey(c, k)]);
        const m = median(r0), r = r0.map((v) => v - m);
        const idx = r.map((v, k) => k).sort((a, b) => r[b] - r[a]);
        const kd = idx.find((k) => !(k === 0 && c <= 2)); // chỉ chữ số, bỏ ô dấu trừ / dấu phẩy
        return { k: idx[0], kd, r1: r[idx[0]], r2: r[idx[1]], last: idx[0] === col.length - 1 };
      });
      const strong = (t) => t && t.r1 >= (t.last ? 0.05 : 0.035) && t.r1 >= 1.8 * Math.max(t.r2, 0.012);
      const weak = (t) => t && (strong(t) || (!t.last && t.r1 >= 0.015 && t.r1 >= 1.3 * Math.max(t.r2, 0.01)));
      let n = 0;
      while (n < tops.length) {
        const t = tops[n];
        if (n < 2 ? weak(t) : strong(t)) { n++; continue; }
        // Cột thứ hai nhạt quá mà hai cột bên cạnh đều rõ: vẫn lấy ô đậm nhất của nó.
        if (n === 1 && strong(tops[0]) && strong(tops[2])) { n = 3; continue; }
        break;
      }
      const run = tops.slice(0, n);
      const ok = (n >= 2 && run.some(strong)) || (n === 1 && strong(run[0]) && (reasons.length || q.some((col) => faintBump(col.map((b) => b.fill), cal))));
      if (ok) {
        let str = run.map((t, c) => digitOf(c, t.k)).join('');
        if (/^-?,|,.*,|,$|^-$/.test(str) || /.-/.test(str)) str = run.map((t, c) => digitOf(c, t.kd)).join('');
        s = str;
        reasons.length = 0;
        reasons.push('Có vết tô rất nhạt hoặc bị loá, máy lấy ô đậm nhất mỗi cột');
      }
    }
    if (bad) reasons.push('Cách tô đáp số không hợp lệ');
    // Đã có chữ số mà cột ngay sau vẫn có một ô nhỉnh lên: có thể là chữ số cuối tô nhạt (hay bị loá),
    // cũng có thể là vết tẩy. Không tự thêm, nhưng báo để thầy nhìn.
    if (s && !bad && !reasons.length && used.length === s.length && used[used.length - 1] + 1 < q.length && !erased.has(used[used.length - 1] + 1) && faintBump(q[used[used.length - 1] + 1].map((b) => b.fill), cal)) {
      reasons.push('Cột sau chữ số cuối có vết nhạt, có thể học sinh tô thêm chữ số');
    }
    // Cả câu đọc ra trống nhưng có cột có một ô nhỉnh hẳn so với cột: có thể học sinh tô rất nhạt
    // hoặc đã tẩy. Báo để thầy nhìn, vì để trống là mất điểm câu đó.
    if (!s && !reasons.length && q.some((col) => faintBump(col.map((b) => b.fill), cal))) {
      reasons.push('Có vết tô rất nhạt hoặc vết tẩy');
    }
    if (reasons.length) flags.push({ part: 'p3', q: i, reason: reasons[0] });
    p3cols[i] = used.length === s.length ? used.slice() : [...s].map((_, c) => c);
    return s;
  });

  if (/[-*]/.test(madeStr)) flags.push({ part: 'made', reason: 'Mã đề chưa đọc đủ' });

  return {
    sbd: sbdStr, made: madeStr,
    answers: { p1: ans1, p2: ans2, p3: ans3 },
    p3cols,
    flags,
    quality: { markersFound: meas.length, markersTotal: tpl.markers.length, threshold: T, fillLevel: fillLvl, emptyLevel: emptyLvl },
    rect, // ảnh đã nắn, để cắt hình các câu cần xem lại
    corr, // độ lệch (px) của các ô so với khuôn, đo từ dấu phụ
    raw: { sbd, made, p1, p2, p3 },
    pos,
  };
}

// Vùng chữ box = [u0, v0, u1, v1] của khuôn, trên ảnh phiếu đã nắn rộng w, cao h.
function boxRegion(box, w, h) {
  const span = 1 + 2 * MARGIN;
  const [U0, V0, U1, V1] = box;
  const x0 = (U0 + MARGIN) / span * w, x1 = (U1 + MARGIN) / span * w;
  const y0 = (V0 + MARGIN) / span * h, y1 = (V1 + MARGIN) / span * h;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// Dòng "4. Họ và tên thí sinh" học sinh viết tay.
export function nameRegion(tpl, w, h) {
  const r = boxRegion(tpl.nameBox, w, h);
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
}

// Chỗ ghi điểm lên ảnh phiếu: phiếu của Bộ không có ô Điểm, nên ghi vào ô chữ ký giám thị 1.
export function scoreRegion(tpl, w, h) {
  return boxRegion(tpl.scoreBox, w, h);
}

// Vùng (theo toạ độ ảnh đã nắn) bao một câu, để cắt ảnh cho màn hình rà soát.
export function regionOf(tpl, rect, part, q, item, corr = null) {
  const pad = tpl.bubbleR * 2.2;
  let us = [], vs = [];
  if (part === 'p1') { us = tpl.p1[q].x; vs = [tpl.p1[q].y]; }
  else if (part === 'p2') {
    const its = item == null ? tpl.p2[q] : [tpl.p2[q][item]];
    for (const it of its) { us.push(...it.x); vs.push(it.y); }
  } else if (part === 'p3') { const t = tpl.p3[q]; us = t.x; vs = [t.minus.y, ...t.digitsY]; }
  else if (part === 'sbd') { us = tpl.sbd.x; vs = tpl.sbd.y; }
  else if (part === 'made') { us = tpl.made.x; vs = tpl.made.y; }
  const u0 = Math.min(...us) - pad * (part === 'p1' || part === 'p2' ? 3 : 1.2), u1 = Math.max(...us) + pad;
  const v0 = Math.min(...vs) - pad * (part === 'made' || part === 'sbd' ? 4 : part === 'p2' ? 2.6 : 1), v1 = Math.max(...vs) + pad;
  const [x0, y0] = rect.toPx(u0, v0 * 1);
  const [x1, y1] = rect.toPx(u1, v1);
  // Giấy cong: dời khung theo độ lệch đo được ở giữa câu, để ảnh cắt đúng hàng của câu đó.
  const [cx, cy] = corr ? corr((Math.min(...us) + Math.max(...us)) / 2, (Math.min(...vs) + Math.max(...vs)) / 2) : [0, 0];
  return { x: Math.max(0, Math.round(x0 + cx)), y: Math.max(0, Math.round(y0 + cy)), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
}

// Toàn bộ quy trình cho một ảnh xám.
export function processImage(img, tpl, counts) {
  const found = findCorners(img, tpl);
  if (!found || !found.corners) {
    return { ok: false, error: 'Không thấy đủ 4 dấu góc của phiếu', detail: found };
  }
  const res = readSheet(img, found.corners, tpl, counts);
  return { ok: true, corners: found.corners, cornerScore: found.score, ...res };
}

// Tâm các ô trên ảnh phiếu đã nắn rộng w, cao h (theo khuôn phiếu), để vẽ khoanh lên ảnh đã lưu.
// corr (nếu có) là độ lệch đo từ dấu phụ trên chính ảnh này (xem sheetCorrection), để vòng khoanh khớp ô
// cả khi giấy cong.
export function bubbleCenters(tpl, w, h, n = { p1: 40, p2: 8, p3: 6 }, corr = null) {
  const span = 1 + 2 * MARGIN;
  const P = (u, v) => {
    const [dx, dy] = corr ? corr(u, v) : [0, 0];
    return [(u + MARGIN) / span * w + dx, (v + MARGIN) / span * h + dy];
  };
  return {
    r: tpl.bubbleR * w / span,
    p1: tpl.p1.slice(0, n.p1).map((q) => q.x.map((x) => P(x, q.y))),
    p2: tpl.p2.slice(0, n.p2).map((q) => q.map((it) => it.x.map((x) => P(x, it.y)))),
    p3: tpl.p3.slice(0, n.p3).map((q) => ({
      minus: P(q.minus.x, q.minus.y),
      comma: q.comma.x.map((x) => P(x, q.comma.y)),
      digits: q.x.map((x) => q.digitsY.map((y) => P(x, y))),
    })),
  };
}

// Độ lệch các ô trên ảnh phiếu đã nắn (ảnh đã lưu), đo lại từ các dấu phụ. Trả về hàm (u, v) -> [dx, dy] px.
export function sheetCorrection(tpl, img) {
  const span = 1 + 2 * MARGIN;
  const toPx = (u, v) => [(u + MARGIN) / span * img.w, (v + MARGIN) / span * img.h];
  const mcorr = makeCorrection(measureMarkers(img, tpl, toPx, img.w / span));
  const sAt = snapAt(snapBubbles(img, tpl, toPx, mcorr, tpl.bubbleR * img.w / span), tpl);
  return (u, v) => { const a = mcorr(u, v), b = sAt(u, v); return [a[0] + b[0], a[1] + b[1]]; };
}
