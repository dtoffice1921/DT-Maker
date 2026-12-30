// Xuất "bộ kiểm tra": một tệp PDF chứa đúng ảnh phiếu đã lưu trong máy (ảnh đã nắn, không nén lại) và
// kết quả máy đọc từng phiếu, để thêm vào bộ phiếu kiểm tra (tools/kiem-tra-phieu.mjs). Mỗi phiếu một
// trang; dữ liệu đọc nằm trong một đối tượng /DTMakerData của tệp PDF.
// Không chạm vào cách đọc phiếu.
import { VERSION } from './version.js';
import { formOf } from './phieu/index.js';

const enc = new TextEncoder();

// Kích thước và số kênh màu của ảnh JPEG (đọc khung SOF).
function jpegInfo(b) {
  let p = 2;
  while (p + 9 < b.length) {
    if (b[p] !== 0xff) { p++; continue; }
    const m = b[p + 1];
    const len = (b[p + 2] << 8) | b[p + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { h: (b[p + 5] << 8) | b[p + 6], w: (b[p + 7] << 8) | b[p + 8], n: b[p + 9] };
    }
    p += 2 + len;
  }
  return null;
}

// Chữ trên trang chỉ dùng kí tự ASCII (phông chuẩn của PDF không có dấu tiếng Việt).
const ascii = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, ' ');

// opt.render(x): nếu có thì trang PDF là ảnh do hàm này vẽ (ảnh đã khoanh), không phải ảnh gốc; khi đó tệp
// không mang dữ liệu /DTMakerData, để công cụ nhập bộ kiểm tra không lấy nhầm ảnh đã khoanh làm ảnh gốc.
export async function buildTestSetPdf(e, list, opt = {}) {
  const objs = []; // mỗi phần tử: mảng các đoạn byte
  const add = (parts) => { objs.push(parts); return objs.length; };
  const pageIds = [];
  const data = [];
  const fontId = add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']);
  const pagesId = objs.length + 1; objs.push(null); // điền sau
  for (const [i, x] of list.entries()) {
    let bytes = null, src = x.img;
    try {
      if (opt.render) src = x.img ? await opt.render(x) : null;
      bytes = src ? new Uint8Array(await src.arrayBuffer()) : null;
    } catch {}
    const info = bytes && jpegInfo(bytes);
    data.push({
      stt: i + 1, trang: info ? pageIds.length + 1 : null, time: x.time,
      made: x.made, readMade: x.readMade, sbd: x.sbd, readSbd: x.readSbd,
      read: x.read, answers: x.answers, p3cols: x.p3cols, flags: x.flags,
      reviewed: !!x.reviewed, status: x.status, score: x.score, sharp: x.sharp, cam: x.cam, shots: x.shots, ms: x.ms,
      img: info ? { w: info.w, h: info.h, type: src.type || 'image/jpeg', bytes: bytes.length } : null,
    });
    if (!info) continue;
    const imgId = add([`<< /Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace ${info.n === 1 ? '/DeviceGray' : '/DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream']);
    const W = 595, H = Math.round(W * info.h / info.w), top = 30;
    const label = ascii(`DT Maker - ${opt.render ? 'bai da cham' : 'bo kiem tra'} - phieu ${i + 1}/${list.length} - ma de ${x.made} - diem ${x.score ? x.score.total : '?'}`);
    const content = `BT /F1 11 Tf 20 ${H + 10} Td (${label}) Tj ET\nq ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    const cId = add([`<< /Length ${enc.encode(content).length} >>\nstream\n${content}\nendstream`]);
    const pId = add([`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H + top}] /Resources << /Font << /F1 ${fontId} 0 R >> /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cId} 0 R >>`]);
    pageIds.push(pId);
  }
  objs[pagesId - 1] = [`<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(' ')}] /Count ${pageIds.length} >>`];
  const form = formOf(e);
  const json = enc.encode(JSON.stringify({
    app: 'DT Maker', kind: 'bo-kiem-tra', version: VERSION, exported: new Date().toISOString(), may: navigator.userAgent,
    exam: { name: e.name, form: form.id, settings: e.settings, keys: e.keys },
    sheets: data,
  }));
  const dataId = opt.render ? 0 : add([`<< /Length ${json.length} >>\nstream\n`, json, '\nendstream']);
  const catId = add([`<< /Type /Catalog /Pages ${pagesId} 0 R${dataId ? ` /DTMakerData ${dataId} 0 R` : ''} >>`]);

  // Ghép tệp và bảng vị trí đối tượng.
  const chunks = [enc.encode('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')];
  let off = chunks[0].length;
  const offsets = [];
  objs.forEach((parts, k) => {
    offsets.push(off);
    for (const p of [`${k + 1} 0 obj\n`, ...parts, '\nendobj\n']) {
      const b = typeof p === 'string' ? enc.encode(p) : p;
      chunks.push(b); off += b.length;
    }
  });
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catId} 0 R >>\nstartxref\n${off}\n%%EOF\n`;
  chunks.push(enc.encode(xref));
  return { blob: new Blob(chunks, { type: 'application/pdf' }), pages: pageIds.length, missing: list.length - pageIds.length };
}

export async function exportTestSet(e, list) {
  return download(await buildTestSetPdf(e, list), `Bo kiem tra - ${e.name}`);
}

// Xuất các bài đã chấm, mỗi trang là ảnh cả phiếu có khoanh đúng/sai và điểm (như ở trang phiếu).
// render(x) trả về ảnh JPEG đã khoanh của phiếu x.
export async function exportMarked(e, list, render) {
  return download(await buildTestSetPdf(e, list, { render }), `Bai da cham - ${e.name}`);
}

function download({ blob, pages, missing }, base) {
  const name = base.replace(/[\\/:*?"<>|]/g, '_') + '.pdf';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return { pages, missing };
}
