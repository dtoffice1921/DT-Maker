// Các luồng đọc phiếu. Luồng chính vừa dò phiếu trong khung xem trước vừa đọc phiếu; khi mở camera thì mở thêm vài
// luồng nữa, để lúc thầy bấm chụp không phải chờ lần dò đang dở, và khi phải đọc vài khung của cùng phiếu
// (ảnh nhiễu, ảnh mờ) thì đọc cùng lúc. Luồng thêm nào chưa nạp xong hay bị lỗi thì không dùng tới, máy chạy như cũ.

// Số luồng mở thêm theo số nhân của máy. memory: GB bộ nhớ (chỉ Chrome cho biết).
export function extraReaders(cores, memory) {
  if (memory && memory <= 2) return 1;
  return cores >= 8 ? 3 : cores >= 4 ? 2 : 1;
}

export class Readers {
  constructor(main, make, extra) {
    this.main = { w: main, load: 0, jobs: 0, reads: 0, wait: new Map() };
    this.make = make;
    this.extra = extra;
    this.more = [];
    this.warmed = false;
    this.seq = 1e6;
  }

  // Số khung đọc được cùng lúc.
  get lanes() { return 1 + this.more.length; }

  warm() {
    if (this.warmed) return;
    this.warmed = true;
    for (let i = 0; i < this.extra; i++) {
      try {
        const l = { w: this.make(), load: 0, jobs: 0, reads: 0, wait: new Map() };
        const drop = () => {
          this.more = this.more.filter((x) => x !== l);
          for (const rej of l.wait.values()) rej(new Error('Bộ đọc phiếu bị dừng giữa chừng, thầy chụp lại phiếu này.'));
          l.wait.clear();
          l.w.terminate();
        };
        l.w.addEventListener('error', drop);
        this.send(l, { type: 'ping' }).then(() => { this.more.push(l); }, () => {});
      } catch { return; }
    }
  }

  send(l, msg, transfer) {
    return new Promise((res, rej) => {
      const id = ++this.seq;
      const done = () => { l.w.removeEventListener('message', h); l.wait.delete(id); l.load--; };
      const h = (e) => { if (e.data.id === id) { done(); res(e.data); } };
      l.w.addEventListener('message', h);
      l.wait.set(id, rej);
      l.load++; l.jobs++;
      if (msg.type !== 'ping' && msg.type !== 'detect') l.reads++;
      l.w.postMessage({ ...msg, id }, transfer);
    });
  }

  // Giao cho luồng đang ít việc nhất. Trình duyệt chạy một đoạn mã lần đầu rất chậm, chạy nhiều lần rồi mới nhanh, nên
  // việc dò phiếu xoay vòng cho luồng nào cũng quen việc, còn việc đọc phiếu ưu tiên luồng đã đọc nhiều hơn.
  ask(msg, transfer) {
    const better = msg.type === 'detect' ? (a, b) => b.jobs < a.jobs : (a, b) => b.reads > a.reads;
    return this.send([this.main, ...this.more].reduce((a, b) => (b.load < a.load || (b.load === a.load && better(a, b)) ? b : a)), msg, transfer);
  }

  // Cho các luồng chưa đọc phiếu nào đọc thử ảnh phiếu vừa chấm (bỏ kết quả), trong lúc thầy đang xem bài.
  train(msg) {
    for (const l of [this.main, ...this.more]) if (l.reads < 2) for (let i = l.reads; i < 2; i++) this.send(l, { ...msg, data: msg.data.slice() }).catch(() => {});
  }
}
