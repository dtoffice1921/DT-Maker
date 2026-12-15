"""Đưa tệp PDF "Xuất bộ kiểm tra" (thẻ Kết quả của DT Maker) vào bộ phiếu kiểm tra.

Cách dùng:  python3 -I tools/nhap_bo_kiem_tra.py <tệp.pdf> <tên-ngắn> [thư-mục-bộ-kiểm-tra]
  tên-ngắn: tiền tố tên ảnh, ví dụ 12a2-1512 (chỉ chữ thường, số, gạch ngang).
  Thư mục mặc định: /mnt/project-files/kiem-tra-phieu

Mỗi phiếu thành anh/<tên-ngắn>-<stt>.png (ảnh xám, đúng công thức đổi xám của trang) và một mục trong
bo-kiem-tra.json ghi kết quả máy đọc trên điện thoại và kết quả thầy đã xác nhận. Sau đó chạy
  node tools/kiem-tra-phieu.mjs --ghi
để khoá kết quả cho các ảnh mới. Ảnh có tên học sinh: không đưa vào kho mã.
Cần: pypdf, Pillow, numpy.
"""
import io, json, os, re, sys
import numpy as np
from PIL import Image
from pypdf import PdfReader

pdf, short = sys.argv[1], sys.argv[2]
root = sys.argv[3] if len(sys.argv) > 3 else '/mnt/project-files/kiem-tra-phieu'
if not re.fullmatch(r'[a-z0-9-]+', short):
    sys.exit('tên-ngắn chỉ gồm chữ thường, số, gạch ngang')
r = PdfReader(pdf)
cat = r.trailer['/Root']
if '/DTMakerData' not in cat:
    sys.exit('Tệp này không phải tệp "Xuất bộ kiểm tra" của DT Maker')
data = json.loads(cat['/DTMakerData'].get_object().get_data().decode('utf-8'))
os.makedirs(os.path.join(root, 'anh'), exist_ok=True)
mpath = os.path.join(root, 'bo-kiem-tra.json')
man = json.load(open(mpath, encoding='utf-8')) if os.path.exists(mpath) else {'phieu': {}}
exam = data['exam']
added = 0
for s in data['sheets']:
    if not s.get('trang'):
        print(f"phiếu {s['stt']}: không có ảnh, bỏ qua")
        continue
    page = r.pages[s['trang'] - 1]
    raw = page['/Resources']['/XObject']['/Im0'].get_object()._data
    rgb = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB')).astype(np.uint32)
    gray = ((rgb[..., 0] * 77 + rgb[..., 1] * 150 + rgb[..., 2] * 29) >> 8).astype(np.uint8)
    name = f"{short}-{s['stt']:02d}"
    out = os.path.join(root, 'anh', name + '.png')
    if os.path.exists(out):
        print(f'{name}: đã có, giữ nguyên'); continue
    Image.fromarray(gray, 'L').save(out)
    man['phieu'][name] = {
        'loai': exam.get('form') or 'tnmaker2025',
        'nguon': f"Xuất bộ kiểm tra, bản {data.get('version')}, {data.get('exported')}, phiếu {s['stt']}",
        'anhGoc': True,
        'dienThoaiDoc': {'made': s.get('readMade'), 'sbd': s.get('readSbd'), 'answers': s.get('read')},
        'thayXacNhan': {'made': s.get('made'), 'sbd': s.get('sbd'), 'answers': s.get('answers'), 'reviewed': s.get('reviewed')},
        'diem': (s.get('score') or {}).get('total'),
    }
    added += 1
    print(f"{name}: mã đề {s.get('made')}, điểm {(s.get('score') or {}).get('total')}")
json.dump(man, open(mpath, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'Đã thêm {added} ảnh. Chạy tiếp: node tools/kiem-tra-phieu.mjs --ghi')
