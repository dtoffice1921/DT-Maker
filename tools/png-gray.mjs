// Đọc ảnh PNG xám 8 bit (không xen kẽ) thành { w, h, data } để chạy bộ phiếu kiểm tra trong Node.
// Chỉ dùng cho công cụ kiểm tra, không chạy trong trang.
import zlib from 'node:zlib';

export function readGrayPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('Không phải tệp PNG');
  let p = 8, w = 0, h = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8);
    const body = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = body.readUInt32BE(0); h = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 0 || body[12] !== 0) throw new Error('Chỉ đọc PNG xám 8 bit, không xen kẽ');
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(w * h);
  let prev = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)], src = raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1));
    const row = out.subarray(y * w, (y + 1) * w);
    for (let x = 0; x < w; x++) {
      const a = x ? row[x - 1] : 0, b = prev[x], c = x ? prev[x - 1] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[x] = v & 255;
    }
    prev = row;
  }
  return { w, h, data: out };
}
