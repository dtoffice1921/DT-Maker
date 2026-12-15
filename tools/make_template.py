"""Đo vị trí mọi ô tô trên phiếu trắng TNMaker (Phiếu TLTN 2025 mã đề 4 số) và ghi ra js/phieu/tnmaker2025/template.js.

Cách dùng:  python3 tools/make_template.py <phieu-trang.pdf> js/phieu/tnmaker2025/template.js
Cần: pymupdf, opencv-python, numpy.

Toạ độ được chuẩn hoá: tâm dấu góc trên trái là (0, 0), tâm dấu góc dưới phải là (1, 1).
Các con số vùng tìm kiếm và danh sách dấu đen bên dưới đo ở độ phóng 4 lần (Z = 4).
"""
import sys, json
import numpy as np, cv2, pymupdf

Z = 4
pdf, out = sys.argv[1], sys.argv[2]
pix = pymupdf.open(pdf)[0].get_pixmap(matrix=pymupdf.Matrix(Z, Z), colorspace=pymupdf.csGRAY)
g = np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w).copy()

c = cv2.HoughCircles(cv2.GaussianBlur(g, (5, 5), 1), cv2.HOUGH_GRADIENT, dp=1, minDist=30,
                     param1=120, param2=22, minRadius=14, maxRadius=26)[0]
c = c[(c[:, 2] >= 14) & (c[:, 2] <= 23)]

X0, Y0, X1, Y1 = 72.5, 88.5, 2154.5, 3164.5   # tâm dấu góc trên trái và dưới phải
W, H = X1 - X0, Y1 - Y0
u = lambda x: round((x - X0) / W, 5)
v = lambda y: round((y - Y0) / H, 5)

def clus(vals, tol=12, minn=3):
    vals = sorted(vals); out = [[vals[0]]]
    for a in vals[1:]:
        if a - out[-1][-1] <= tol: out[-1].append(a)
        else: out.append([a])
    return [float(np.median(o)) for o in out if len(o) >= minn]

def reg(x0, x1, y0, y1):
    m = (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1)
    return c[m]

r = reg(1520, 1880, 250, 960); sbdX, sbdY = clus(r[:, 0]), clus(r[:, 1])
r = reg(1930, 2130, 250, 960); mdX, mdY = clus(r[:, 0]), clus(r[:, 1])
r = reg(150, 2150, 1180, 1720); p1X, p1Y = clus(r[:, 0]), clus(r[:, 1])
r = reg(150, 2150, 1880, 2180); p2X, p2Y = clus(r[:, 0]), clus(r[:, 1])
r = reg(150, 2150, 2280, 3060); p3X, p3Y = clus(r[:, 0], minn=8), clus(r[:, 1], minn=5)
assert len(sbdX) == 8 and len(sbdY) == 10 and len(mdX) == 4 and len(p1X) == 16 and len(p1Y) == 10
assert len(p2X) == 16 and len(p2Y) == 4 and len(p3X) == 24 and len(p3Y) == 12

rad = float(np.median(c[:, 2]))
T = {"name": "TNMaker Phiếu TLTN 2025 mã đề 4 số", "aspect": round(W / H, 5), "bubbleR": round(rad / W, 5),
     "cornerSize": round(60 / W, 5),
     "sbd": {"x": [u(x) for x in sbdX], "y": [v(y) for y in sbdY]},
     "made": {"x": [u(x) for x in mdX], "y": [v(y) for y in mdY]},
     "p1": [], "p2": [], "p3": [], "markers": []}
for q in range(40):
    b, rr = divmod(q, 10)
    T["p1"].append({"y": v(p1Y[rr]), "x": [u(x) for x in p1X[b * 4:b * 4 + 4]]})
for q in range(8):
    b, s = divmod(q, 2); xs = p2X[b * 4 + s * 2:b * 4 + s * 2 + 2]
    items = []
    for it in range(4):
        yy = p2Y[it]; near = c[(abs(c[:, 0] - xs[0]) < 15) & (abs(c[:, 1] - yy) < 25)]
        y = float(near[0][1]) if len(near) else yy
        items.append({"y": v(y), "x": [u(xs[0]), u(xs[1])]})
    T["p2"].append(items)
for q in range(6):
    xs = p3X[q * 4:q * 4 + 4]
    T["p3"].append({"x": [u(x) for x in xs], "minus": {"x": u(xs[0]), "y": v(p3Y[0])},
                    "comma": {"x": [u(xs[1]), u(xs[2])], "y": v(p3Y[1])}, "digitsY": [v(y) for y in p3Y[2:]]})
# 31 dấu đen (tâm x, tâm y, cạnh) đo trên phiếu trắng
sq = [(72.5, 88.5, 60), (1481.5, 88.5, 60), (2154.5, 88.5, 60), (1905.5, 611.5, 30), (1905.5, 938.5, 30), (72.5, 999.5, 60), (1471.5, 999.5, 60), (2154.5, 999.5, 60),
      (624.5, 1148.5, 30), (1114, 1148, 30), (1604, 1148, 30), (625, 1732, 30), (1114, 1732, 30), (1604, 1732, 30), (625, 1815.5, 30), (1114, 1815.5, 30), (1604, 1815.5, 30),
      (625, 2159.5, 30), (1114.5, 2159.5, 30), (1604, 2159.5, 30), (486, 2201.5, 30), (800, 2201.5, 30), (1427, 2201.5, 30), (1739.5, 2201.5, 30),
      (486, 3085, 30), (800, 3085, 30), (1112.5, 3085, 30), (1427, 3085, 30), (1739.5, 3085, 30), (72.5, 3164.5, 60), (2154.5, 3164.5, 60)]
T["markers"] = [{"x": u(x), "y": v(y), "s": round(s / W, 5)} for x, y, s in sq]
with open(out, "w", encoding="utf-8") as f:
    f.write("// Tạo bởi tools/make_template.py từ phiếu trắng TNMaker. Không sửa tay.\nexport default ")
    json.dump(T, f, ensure_ascii=False)
    f.write(";\n")
print("Đã ghi", out)
