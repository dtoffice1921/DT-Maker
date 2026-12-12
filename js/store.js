// Lưu dữ liệu ngay trên máy (IndexedDB). Không gửi đi đâu.
const DB = 'dt-maker', VER = 1;
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('exams')) db.createObjectStore('exams', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('sheets')) {
        const s = db.createObjectStore('sheets', { keyPath: 'id' });
        s.createIndex('exam', 'examId');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const exams = {
  all: () => tx('exams', 'readonly', (s) => s.getAll()).then((a) => a.sort((x, y) => y.created - x.created)),
  get: (id) => tx('exams', 'readonly', (s) => s.get(id)),
  put: (e) => tx('exams', 'readwrite', (s) => { s.put(e); }),
  del: async (id) => {
    const ids = await sheets.ids(id);
    await tx('sheets', 'readwrite', (s) => { for (const k of ids) s.delete(k); });
    await tx('exams', 'readwrite', (s) => { s.delete(id); });
  },
};

// Ảnh phiếu cất dưới dạng mảng byte, không cất Blob. Trên iPhone (Safari), Blob lấy ra từ kho rồi
// cất lại vào chính kho đó có thể trỏ tới tệp đã bị xoá khi ghi đè, làm ảnh phiếu trắng hoặc mất hẳn.
// Mảng byte được chép nguyên vào kho nên không bị như vậy.
const fromDb = (x) => {
  if (x && x.img instanceof ArrayBuffer) x.img = new Blob([x.img], { type: x.imgType || 'image/jpeg' });
  return x;
};
const rawGet = (id) => tx('sheets', 'readonly', (s) => s.get(id));
async function imgBytes(x) {
  if (x.img instanceof ArrayBuffer) return x.img;
  if (x.img) { try { const b = await x.img.arrayBuffer(); if (b.byteLength) return b; } catch {} }
  // Blob trong bộ nhớ đã hỏng: đọc lại bản đang cất trong kho.
  const o = await rawGet(x.id).catch(() => null);
  if (o && o.img instanceof ArrayBuffer && o.img.byteLength) return o.img;
  if (o && o.img && !(o.img instanceof ArrayBuffer)) { try { const b = await o.img.arrayBuffer(); if (b.byteLength) return b; } catch {} }
  return null;
}

export const sheets = {
  byExam: (examId) => tx('sheets', 'readonly', (s) => s.index('exam').getAll(examId)).then((a) => a.map(fromDb).sort((x, y) => x.time - y.time)),
  ids: (examId) => tx('sheets', 'readonly', (s) => s.index('exam').getAllKeys(examId)),
  get: (id) => rawGet(id).then(fromDb),
  put: async (x) => {
    const type = (x.img && x.img.type) || x.imgType || 'image/jpeg';
    const buf = await imgBytes(x);
    const rec = { ...x, img: buf, imgType: type };
    delete rec.imgLost;
    if (!buf) {
      // Không đọc được ảnh lúc này: giữ nguyên ảnh đang cất (nếu có), không xoá mất.
      const o = await rawGet(x.id).catch(() => null);
      rec.img = (o && o.img) || null;
    }
    await tx('sheets', 'readwrite', (s) => { s.put(rec); });
    // Bản trong bộ nhớ cũng dùng ảnh mới, không còn trỏ vào tệp cũ của kho.
    x.img = buf ? new Blob([buf], { type }) : (rec.img ? fromDb({ ...rec }).img : null);
    x.imgType = type;
  },
  del: (id) => tx('sheets', 'readwrite', (s) => { s.delete(id); }),
};

// Xin trình duyệt giữ dữ liệu lâu dài (không tự xoá khi máy đầy).
export function persist() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
