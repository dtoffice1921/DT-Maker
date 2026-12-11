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

export const sheets = {
  byExam: (examId) => tx('sheets', 'readonly', (s) => s.index('exam').getAll(examId)).then((a) => a.sort((x, y) => x.time - y.time)),
  ids: (examId) => tx('sheets', 'readonly', (s) => s.index('exam').getAllKeys(examId)),
  get: (id) => tx('sheets', 'readonly', (s) => s.get(id)),
  put: (x) => tx('sheets', 'readwrite', (s) => { s.put(x); }),
  del: (id) => tx('sheets', 'readwrite', (s) => { s.delete(id); }),
};

// Xin trình duyệt giữ dữ liệu lâu dài (không tự xoá khi máy đầy).
export function persist() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
