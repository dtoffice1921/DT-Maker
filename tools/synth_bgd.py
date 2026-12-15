"""Tạo ảnh phiếu Bộ GD&ĐT (CV 1239) đã tô giả lập để thử bộ đọc js/phieu/bgd1239 khi chưa có phiếu thật.

Cách dùng:  python3 -I tools/synth_bgd.py <phieu-trang.pdf> <thu-muc-ra> [so-phieu]
Tô ngẫu nhiên theo khuôn js/phieu/bgd1239/template.js trên phiếu trắng in màu, đổi sang ảnh xám đúng công
thức của trang, rồi làm méo như ảnh chụp điện thoại (nghiêng, phối cảnh, sáng không đều, mờ, nhiễu, nén JPEG,
nền bàn tối). Nửa số phiếu khó: tô lệch, tô nhạt, vết tẩy. Mỗi phiếu ra NNN.png (xám) và NNN.json (đáp án thật).
Ảnh giả lập không thay được phiếu thật: dùng để bắt lỗi khuôn và lỗi lớn, chưa đủ để tin độ chính xác.
Cần: numpy, Pillow, pdftoppm (poppler).
"""
import io, json, os, random, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pdf, out = sys.argv[1], sys.argv[2]
count = int(sys.argv[3]) if len(sys.argv) > 3 else 20
os.makedirs(out, exist_ok=True)
src = open(os.path.join(ROOT, 'js', 'phieu', 'bgd1239', 'template.js'), encoding='utf-8').read()
T = json.loads(re.search(r'export default (\{.*\});', src, re.S).group(1))

DPI = 160
tmp = os.path.join(out, '_blank')
subprocess.run(['pdftoppm', '-r', str(DPI), '-f', '1', '-l', '1', '-png', '-singlefile', pdf, tmp], check=True)
rgb = np.asarray(Image.open(tmp + '.png').convert('RGB')).astype(np.uint32)
os.remove(tmp + '.png')
base = ((rgb[..., 0] * 77 + rgb[..., 1] * 150 + rgb[..., 2] * 29) >> 8).astype(np.uint8)
Z = DPI / 72
C = [(35.98, 25.15), (562.07, 24.85), (562.23, 784.55), (35.88, 784.57)]  # tâm 4 dấu góc (điểm PDF)

def homog(src, dst):
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y, -u], [0, 0, 0, x, y, 1, -v * x, -v * y, -v]]
    m = np.linalg.svd(np.array(A, float))[2][-1].reshape(3, 3); return m / m[2, 2]

Hm = homog([(0, 0), (1, 0), (1, 1), (0, 1)], [(x * Z, y * Z) for x, y in C])
def P(u, v):
    p = Hm @ [u, v, 1]; return p[0] / p[2], p[1] / p[2]
R = T['bubbleR'] * (C[1][0] - C[0][0]) * Z
rnd = random.Random(11)

def fill(d, u, v, k, hard):
    x, y = P(u, v)
    lvl = rnd.randint(35, 95)
    rr = R * rnd.uniform(0.85, 1.1)
    if hard and rnd.random() < 0.25:
        x += rnd.uniform(-0.35, 0.35) * R; y += rnd.uniform(-0.35, 0.35) * R
    if hard and rnd.random() < 0.12:
        lvl = rnd.randint(120, 150)  # tô nhạt
    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=lvl)

def smudge(d, u, v):
    x, y = P(u, v); rr = R * 0.9
    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=rnd.randint(195, 215))

def warp(img):
    w, h = img.size
    S = 1.25; W, H = int(w * S), int(h * S)
    bg = Image.fromarray(np.clip(np.random.default_rng(rnd.randint(0, 9999)).normal(rnd.randint(50, 110), 12, (H, W)), 0, 255).astype(np.uint8))
    ox, oy = (W - w) // 2, (H - h) // 2
    j = lambda: rnd.uniform(-0.04, 0.04) * w
    dst = [(ox + j(), oy + j()), (ox + w + j(), oy + j()), (ox + w + j(), oy + h + j()), (ox + j(), oy + h + j())]
    srcq = [(0, 0), (w, 0), (w, h), (0, h)]
    m = homog(dst, srcq)  # ảnh ra -> ảnh vào
    coeffs = (m / m[2, 2]).flatten()[:8]
    mask = Image.new('L', (w, h), 255)
    pw = img.transform((W, H), Image.PERSPECTIVE, coeffs, Image.BILINEAR, fillcolor=0)
    pm = mask.transform((W, H), Image.PERSPECTIVE, coeffs, Image.NEAREST, fillcolor=0)
    bg.paste(pw, (0, 0), pm)
    a = np.asarray(bg).astype(np.float32)
    gx = np.linspace(rnd.uniform(0.7, 1.0), rnd.uniform(0.85, 1.05), W)[None, :]
    gy = np.linspace(rnd.uniform(0.75, 1.0), rnd.uniform(0.85, 1.05), H)[:, None]
    a = a * gx * gy + np.random.default_rng(rnd.randint(0, 9999)).normal(0, 4, a.shape)
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rnd.uniform(0.4, 1.2)))
    im = im.resize((int(W * 0.8), int(H * 0.8)), Image.BILINEAR)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=rnd.randint(60, 85)); buf.seek(0)
    return Image.open(buf).convert('L')

for k in range(count):
    hard = k % 2 == 1
    img = Image.fromarray(base.copy()); d = ImageDraw.Draw(img)
    truth = {'p1': [], 'p2': [], 'p3': [], 'made': '', 'sbd': ''}
    for q in T['p1']:
        c = rnd.choice('ABCD' if rnd.random() > 0.08 else ['']) or ''
        truth['p1'].append(c)
        if c: fill(d, q['x']['ABCD'.index(c)], q['y'], k, hard)
        if hard and rnd.random() < 0.05:
            other = [i for i in range(4) if not c or i != 'ABCD'.index(c)]
            smudge(d, q['x'][rnd.choice(other)], q['y'])
    for q in T['p2']:
        row = []
        for it in q:
            c = rnd.choice('DS'); row.append(c); fill(d, it['x']['DS'.index(c)], it['y'], k, hard)
        truth['p2'].append(row)
    for q in T['p3']:
        kind = rnd.random()
        if kind < 0.3: s = str(rnd.randint(0, 9999))
        elif kind < 0.55: s = f"{rnd.randint(0, 9)},{rnd.randint(0, 99)}"
        elif kind < 0.75: s = f"{rnd.randint(10, 99)},{rnd.randint(0, 9)}"
        elif kind < 0.9: s = f"-{rnd.randint(0, 9)},{rnd.randint(0, 9)}"
        else: s = f"-{rnd.randint(1, 999)}"
        s = s[:4]
        if s.endswith(','): s = s[:-1]
        truth['p3'].append(s)
        for col, ch in enumerate(s):
            if ch == '-': fill(d, q['minus']['x'], q['minus']['y'], k, hard)
            elif ch == ',': fill(d, q['comma']['x'][col - 1], q['comma']['y'], k, hard)
            else: fill(d, q['x'][col], q['digitsY'][int(ch)], k, hard)
    made = ''.join(str(rnd.randint(0, 9)) for _ in range(4)); truth['made'] = made
    for i, ch in enumerate(made): fill(d, T['made']['x'][i], T['made']['y'][int(ch)], k, hard)
    if k % 3 == 0:
        sbd = ''.join(str(rnd.randint(0, 9)) for _ in range(8)); truth['sbd'] = sbd
        for i, ch in enumerate(sbd): fill(d, T['sbd']['x'][i], T['sbd']['y'][int(ch)], k, hard)
    else:
        truth['sbd'] = '--------'
    # chữ viết tay giả ở dòng họ tên
    a, b, c2, e = T['nameBox']; x0, y0 = P(a + 0.12, (b + e) / 2)
    for i in range(14):
        xx = x0 + i * R * 1.6; d.line([xx, y0 - R, xx + R, y0 + R * 0.8], fill=60, width=2)
    warp(img).save(os.path.join(out, f'{k:03d}.png'))
    json.dump({'truth': truth, 'hard': hard}, open(os.path.join(out, f'{k:03d}.json'), 'w'))
print('Đã tạo', count, 'phiếu giả lập ở', out)
