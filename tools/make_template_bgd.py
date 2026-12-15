"""Đo vị trí mọi ô tô trên phiếu trắng Bộ GD&ĐT (Phiếu THPT, mã đề 4 số theo CV 1239) và ghi ra
js/phieu/bgd1239/template.js.

Cách dùng:  python3 -I tools/make_template_bgd.py <phieu-trang.pdf> js/phieu/bgd1239/template.js
Cần: numpy và pdftocairo (poppler). Phiếu của Bộ là hình vẽ (không phải ảnh), nên đọc thẳng toạ độ các
vòng tròn và ô vuông đen từ tệp PDF, không phải dò trên ảnh.

Toạ độ chuẩn hoá: tâm dấu góc trên trái là (0, 0), tâm dấu góc dưới phải là (1, 1) (đổi bằng phép chiếu
qua tâm 4 dấu góc, vì 4 dấu góc trên tệp của Bộ không thẳng hàng tuyệt đối).
"""
import json, re, subprocess, sys
import numpy as np

pdf, out = sys.argv[1], sys.argv[2]
svg = subprocess.run(['pdftocairo', '-svg', '-f', '1', '-l', '1', pdf, '-'], capture_output=True, check=True).stdout.decode()
body = svg[svg.index('</defs>'):]

RED = 'rgb(92'
circles, squares, rects = [], [], []
for a in re.findall(r'<path ([^>]*)/>', body):
    m = re.search(r' d="([^"]*)"', a)
    if not m: continue
    d = m.group(1)
    nums = list(map(float, re.findall(r'-?\d+\.?\d*', d)))
    t = re.search(r'transform="([^"]*)"', a)
    M = list(map(float, re.findall(r'-?\d+\.?\d*', t.group(1)))) if t else [1, 0, 0, 1, 0, 0]
    P = [(M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]) for x, y in zip(nums[0::2], nums[1::2])]
    X, Y = [p[0] for p in P], [p[1] for p in P]
    w, h = max(X) - min(X), max(Y) - min(Y)
    cx, cy = (max(X) + min(X)) / 2, (max(Y) + min(Y)) / 2
    fill = (re.search(r'fill="([^"]*)"', a) or [None, ''])[1]
    stroke = (re.search(r'stroke="([^"]*)"', a) or [None, ''])[1]
    if 'C' in d and stroke.startswith(RED) and abs(w - h) < 0.5 and 6 < w < 12:
        circles.append((cx, cy, w / 2))
    elif fill.startswith('rgb(13') and 'C' not in d and abs(w - h) < 0.5 and w > 8:
        squares.append((cx, cy, w))
    elif 'C' not in d and stroke.startswith(RED):
        rects.append((min(X), min(Y), max(X), max(Y)))

# 4 dấu góc: các ô vuông đen lớn ở 4 góc
sq = np.array(squares)
tl = sq[np.argmin(sq[:, 0] + sq[:, 1])]; br = sq[np.argmax(sq[:, 0] + sq[:, 1])]
tr = sq[np.argmax(sq[:, 0] - sq[:, 1])]; bl = sq[np.argmin(sq[:, 0] - sq[:, 1])]

def homography(src, dst):
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y, -u], [0, 0, 0, x, y, 1, -v * x, -v * y, -v]]
    _, _, vt = np.linalg.svd(np.array(A))
    Hm = vt[-1].reshape(3, 3)
    return Hm / Hm[2, 2]

Hm = homography([tl[:2], tr[:2], br[:2], bl[:2]], [(0, 0), (1, 0), (1, 1), (0, 1)])
def uv(x, y):
    p = Hm @ np.array([x, y, 1.0]); return round(float(p[0] / p[2]), 5), round(float(p[1] / p[2]), 5)
W = (np.hypot(*(tr[:2] - tl[:2])) + np.hypot(*(br[:2] - bl[:2]))) / 2
H = (np.hypot(*(bl[:2] - tl[:2])) + np.hypot(*(br[:2] - tr[:2]))) / 2

def clus(vals, tol=1.5):
    vals = sorted(vals); o = [[vals[0]]]
    for a in vals[1:]:
        (o[-1].append(a) if a - o[-1][-1] <= tol else o.append([a]))
    return [sum(g) / len(g) for g in o]

C = np.array(circles)
def reg(x0, x1, y0, y1):
    return C[(C[:, 0] > x0) & (C[:, 0] < x1) & (C[:, 1] > y0) & (C[:, 1] < y1)]

def near(x, y):
    """Vòng tròn gần (x, y) nhất trên phiếu: lấy đúng toạ độ của từng ô, không lấy toạ độ trung bình của hàng."""
    i = np.argmin(np.hypot(C[:, 0] - x, C[:, 1] - y)); assert np.hypot(C[i, 0] - x, C[i, 1] - y) < 1.5
    return uv(C[i, 0], C[i, 1])

md = reg(495, 550, 90, 260); mdX, mdY = clus(md[:, 0]), clus(md[:, 1])
p1 = reg(40, 560, 290, 440); p1X, p1Y = clus(p1[:, 0]), clus(p1[:, 1])
p2 = reg(40, 560, 480, 545); p2X, p2Y = clus(p2[:, 0]), clus(p2[:, 1])
p3 = reg(40, 560, 585, 770); p3X, p3Y = clus([x for x, y, r in p3 if y > 620]), clus(p3[:, 1])
assert len(mdX) == 4 and len(mdY) == 10 and len(p1X) == 16 and len(p1Y) == 10, (len(mdX), len(mdY), len(p1X), len(p1Y))
assert len(p2X) == 16 and len(p2Y) == 4 and len(p3X) == 24 and len(p3Y) == 12, (len(p2X), len(p2Y), len(p3X), len(p3Y))

# Số báo danh: các ô có số in bên trong là chữ, không phải hình vẽ. Lấy cột theo các ô kẻ ghi số phía trên,
# hàng theo hàng của mã đề thi (cùng một bảng).
heads = sorted({round((r[0] + r[2]) / 2, 2) for r in rects if 92 < r[1] < 96 and 9 < r[2] - r[0] < 12 and r[0] < 495})
assert len(heads) == 8, heads

rad = float(np.median(C[:, 2]))
T = {"name": "Bộ GD&ĐT Phiếu THPT mã đề 4 số (CV 1239)", "aspect": round(W / H, 5), "bubbleR": round(rad / W, 5),
     "corners": "centers of 4 big corner squares, order TL TR BR BL",
     "cornerSize": round(float(np.median(sq[:, 2])) / W, 5),
     "sbd": {"x": [uv(x, mdY[0])[0] for x in heads], "y": [uv(heads[0], y)[1] for y in mdY]},
     "made": {"x": [uv(x, mdY[0])[0] for x in mdX], "y": [uv(mdX[0], y)[1] for y in mdY]},
     "p1": [], "p2": [], "p3": [], "markers": []}
for q in range(40):
    b, rr = divmod(q, 10)
    pts = [near(x, p1Y[rr]) for x in p1X[b * 4:b * 4 + 4]]
    T["p1"].append({"y": round(sum(p[1] for p in pts) / 4, 5), "x": [p[0] for p in pts]})
for q in range(8):
    b, s = divmod(q, 2); xs = p2X[b * 4 + s * 2:b * 4 + s * 2 + 2]
    items = []
    for it in range(4):
        pts = [near(x, p2Y[it]) for x in xs]
        items.append({"y": round((pts[0][1] + pts[1][1]) / 2, 5), "x": [pts[0][0], pts[1][0]]})
    T["p2"].append(items)
for q in range(6):
    xs = p3X[q * 4:q * 4 + 4]
    mi = near(xs[0], p3Y[0]); co = [near(xs[1], p3Y[1]), near(xs[2], p3Y[1])]
    T["p3"].append({"x": [uv(x, p3Y[2])[0] for x in xs], "minus": {"x": mi[0], "y": mi[1]},
                    "comma": {"x": [co[0][0], co[1][0]], "y": round((co[0][1] + co[1][1]) / 2, 5)},
                    "digitsY": [uv(xs[0], y)[1] for y in p3Y[2:]]})
# Dấu đen vuông lớn: 4 góc và 2 bên mép ở đầu Phần I, Phần II, Phần III (vạch ngắn bên phải bảng số báo
# danh không vuông nên bộ tìm dấu bỏ qua, không đưa vào).
for x, y, s in sorted(squares, key=lambda t: (t[1], t[0])):
    u, v = uv(x, y)
    T["markers"].append({"x": u, "y": v, "s": round(s / W, 5)})
# Vùng chữ (u0, v0, u1, v1): dòng "4. Họ và tên thí sinh" và ô chữ ký giám thị 1 (để ghi điểm lên ảnh).
def box(x0, y0, x1, y1):
    a, b = uv(x0, y0); c, d = uv(x1, y1); return [a, b, c, d]
T["nameBox"] = box(172, 166, 389, 200)
T["scoreBox"] = box(44, 108, 160, 158)
with open(out, "w", encoding="utf-8") as f:
    f.write("// Tạo bởi tools/make_template_bgd.py từ phiếu trắng của Bộ GD&ĐT (CV 1239). Không sửa tay.\nexport default ")
    json.dump(T, f, ensure_ascii=False)
    f.write(";\n")
print("Đã ghi", out, "dấu:", len(T["markers"]), "aspect", T["aspect"], "r", T["bubbleR"])
