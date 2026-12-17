# -*- coding: utf-8 -*-
"""연호 2.0mm 웨이퍼(SMW200·SMAW200·20017WR) 3D 를 공식 치수 도면대로 만든다 — 제조사가 STEP 을 안 주는 계열 (2026-12-17 사용자 요청).
   실행: python -I tools/make-yeonho-wafer.py <출력 폴더>        필요: OpenCascade(cadquery-ocp)
   x = 핀이 늘어선 방향, 바닥(z=0) = 판에 앉는 면, 옆꽂이는 꽂는 쪽이 −y. 치수는 연호 카탈로그(SMAW200-NN·20017-NN)와 도면 비율에서 — 일반 공차 ±0.3.
   핀 수마다 다른 것(잠금 턱 폭·파인 폭)은 도면의 02P/03P/04P/05–16P 를 따른다."""
import os, sys
from OCP.gp import gp_Pnt, gp_Vec, gp_Trsf, gp_Ax2, gp_Dir
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakePrism
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeFace
from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse, BRepAlgoAPI_Cut
from OCP.ShapeUpgrade import ShapeUpgrade_UnifySameDomain
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool, XCAFDoc_ColorType
from OCP.Quantity import Quantity_Color, Quantity_TOC_RGB
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.TDataStd import TDataStd_Name

P = 2.0
NYLON, TIN = (0.90, 0.88, 0.80), (0.78, 0.78, 0.76)


def box(x0, y0, z0, x1, y1, z1):
    return BRepPrimAPI_MakeBox(gp_Pnt(x0, y0, z0), gp_Pnt(x1, y1, z1)).Shape()


def prism(x0, x1, yz):
    """(y,z) 단면을 x 방향으로"""
    m = BRepBuilderAPI_MakePolygon()
    for y, z in yz:
        m.Add(gp_Pnt(x0, y, z))
    m.Close()
    return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(m.Wire()).Face(), gp_Vec(x1 - x0, 0, 0)).Shape()


def fuse(*s):
    o = s[0]
    for t in s[1:]:
        o = BRepAlgoAPI_Fuse(o, t).Shape()
    return o


def cut(o, *s):
    for t in s:
        o = BRepAlgoAPI_Cut(o, t).Shape()
    return o


def tidy(s):
    u = ShapeUpgrade_UnifySameDomain(s, True, True, False)
    u.Build()
    return u.Shape()


def needle(x, y, z0, z1, w=0.25, tip=0.3, both=True):
    """0.5 각 핀(끝은 뾰족하게) — 세로"""
    t = w * 0.45
    a = [(-w, z0 + tip), (-t, z0), (t, z0), (w, z0 + tip)] if tip else [(-w, z0), (w, z0)]
    b = [(w, z1 - tip), (t, z1), (-t, z1), (-w, z1 - tip)] if both else [(w, z1), (-w, z1)]
    return prism(x - w, x + w, [(y + p, z) for p, z in a + b])


def sm_widths(n):
    """SM 계열 — 옆날개 폭 · 앞뒤 벽이 파인 자리(바깥에서) · 잠금 턱 폭 (도면 02P/03P/04P/05–16P)"""
    ear = 0.97 if n == 2 else 1.65
    gap = {2: 1.15, 3: 1.85}.get(n, 2.3 if n == 4 else 2.47)
    lock = {2: 3.5, 3: 4.0, 4: 5.0}.get(n, 7.73 + 1.31 * (n - 6))
    return ear, gap, lock


def smw200(n):
    """세움. 단면: 앞벽 y=0 → 뒤(잠금) y=5.09, 높이 7.73"""
    L, H = 2 * n + 1.98, 7.73
    ear, gap, lock = sm_widths(n)
    fr = max(gap, 2.25) if n < 4 else gap
    b = fuse(box(0, 0, 0, L, 4.30, H), box(0, 4.30, 1.17, ear, 5.09, H), box(L - ear, 4.30, 1.17, L, 5.09, H))
    b = cut(b, box(0.61, 0.59, 1.72, L - 0.61, 3.70, H + 1), box(0.61, 3.6, 1.72, ear - 0.25, 4.58, H + 1), box(L - ear + 0.25, 3.6, 1.72, L - 0.61, 4.58, H + 1),
            box(fr, -1, 6.59, L - fr, 1, H + 1), box(gap, 3.5, 4.69, L - gap, 6, H + 1))
    b = fuse(b, prism((L - lock) / 2, (L + lock) / 2, [(4.2, 4.69), (4.30, 4.69), (5.02, 3.37), (5.02, 2.97), (4.30, 3.08), (4.2, 3.08)]))
    xs = [1.99 + P * i for i in range(n)]
    b = cut(b, *[box(x - 0.36, -1, -1, x + 0.36, 5.5, 0.35) for x in xs])           # 납땜 홈(바닥)
    pins = [needle(x, 2.22, -3.22, 4.80) for x in xs]
    b = cut(b, *[box(x - 0.25, 1.97, -1, x + 0.25, 2.47, 1.73) for x in xs])
    return b, pins, (L / 2, 2.22)


def smaw200(n):
    """옆꽂이. d = 꽂는 쪽 입구에서 잰 깊이(y), z = 판에서 높이 5.04"""
    L = 2 * n + 1.98
    ear, gap, lock = sm_widths(n)
    fr = max(gap, 2.25)
    b = fuse(box(0, 0, 0, L, 7.67, 4.24), box(0, 0, 0, ear, 6.44, 5.04), box(L - ear, 0, 0, L, 6.44, 5.04))
    for x0 in (0, L - 1.0):
        b = fuse(b, prism(x0, x0 + 1.0, [(7.0, 0), (9.15, 0), (9.15, 0.47), (7.67, 1.45), (7.0, 1.45)]))
    b = cut(b, box(0.61, -1, 0.59, L - 0.61, 5.97, 3.64), box(0.61, -1, 3.5, ear - 0.25, 5.97, 4.53), box(L - ear + 0.25, -1, 3.5, L - 0.61, 5.97, 4.53),
            box(fr, -1, -1, L - fr, 1.14, 1), box(gap, -1, 3.3, L - gap, 2.92, 6))
    b = fuse(b, prism((L - lock) / 2, (L + lock) / 2, [(3.1, 4.1), (3.1, 4.24), (4.36, 5.04), (4.75, 4.92), (4.62, 4.24), (4.62, 4.1)]))
    xs = [1.99 + P * i for i in range(n)]
    for x in xs:                                                                    # 핀마다 뒤가 파인 자리
        b = cut(b, prism(x - 0.4, x + 0.4, [(6.44, 4.5), (6.44, 4.24), (7.46, 2.97), (7.46, 1.48), (6.44, 0.47), (6.44, -0.5), (9, -0.5), (9, 4.5)]))
    b = cut(b, *[box(x - 0.25, 5.5, 1.91, x + 0.25, 9, 2.41) for x in xs])
    pins = []
    for x in xs:
        t = 0.11
        pins.append(prism(x - 0.25, x + 0.25, [(3.22, 2.16 + t), (3.52, 2.41), (7.75, 2.41), (8.05, 2.11), (8.05, -2.9), (7.8 + t, -3.2), (7.8 - t, -3.2), (7.55, -2.9), (7.55, 1.91), (3.52, 1.91), (3.22, 2.16 - t)]))
    return b, pins, (L / 2, 7.8)


def w20017r(n):
    """20017WR 옆꽂이. 몸체 깊이 6.05 + 뒷발 1.75, 높이 4.6. 납땜 다리는 꽂는 핀에서 0.55 옆"""
    L = 2.0 * n + 2
    b = box(0, 0, 0, L, 6.05, 4.6)
    xs = [2.0 + P * i for i in range(n)]
    ts = [x + 0.55 for x in xs]
    cav = cut(box(0.45, -1, 0.65, L - 0.45, 4.15, 4.1), prism_x(0.45, 0.65, 0.62, 0.8, 1), prism_x(L - 0.45, 0.65, -0.62, 0.8, 1))
    b = cut(b, cav, box(-1, -1, 2.36, L + 1, 1.05, 3.38))
    if n >= 4:
        b = cut(b, *[box(x, 1.64, 3.5, x + 1.43, 3.16, 6) for x in (2.3, L - 2.3 - 1.43)])
    for x in ts:
        b = fuse(b, prism(max(0, x - 0.55), min(L, x + 0.55), [(5.9, 0), (7.8, 0), (7.8, 1.0), (6.5, 1.6), (5.9, 1.6)]))
    b = cut(b, *[box(x - 0.31, 5.97, -1, x + 0.31, 6.24, 1.3) for x in ts], *[box(x - 0.15, 4.0, 2.13, x + 0.15, 5.0, 3.08) for x in xs])
    pins = []
    for x, t in zip(xs, ts):
        pins.append(prism(x - 0.15, x + 0.15, [(1.27, 2.75), (1.45, 2.4), (2.6, 2.13), (5.0, 2.13), (5.0, 3.08), (1.5, 3.08), (1.27, 2.95)]))
        pins.append(prism(t - 0.3, t + 0.3, [(5.97, 1.3), (6.24, 1.3), (6.24, -3.5), (5.97, -3.5), (5.97, -2.55), (5.3, -1.4), (5.3, -1.1), (5.97, -0.45)]))
    return b, pins, (L / 2 + 0.55, 6.1)


def prism_x(x, z, dx, dz, _):
    """아래 모서리를 비스듬히 — 공동의 모따기"""
    m = BRepBuilderAPI_MakePolygon()
    for a, c in ((x - dx * 0.01, z - 0.01), (x + dx, z - 0.01), (x - dx * 0.01, z + dz)):
        m.Add(gp_Pnt(a, -2, c))
    m.Close()
    return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(m.Wire()).Face(), gp_Vec(0, 8, 0)).Shape()


def count(s):
    e, k = TopExp_Explorer(s, TopAbs_SOLID), 0
    while e.More():
        k += 1
        e.Next()
    return k


def save(path, name, body, pins, org):
    from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
    t = gp_Trsf()
    t.SetTranslation(gp_Vec(-org[0], -org[1], 0))
    doc = TDocStd_Document(TCollection_ExtendedString('XmlXCAF'))
    st, ct = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main()), XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
    vol = 0
    for s, col, nm in [(tidy(body), NYLON, name)] + [(p, TIN, 'PIN') for p in pins]:
        s = BRepBuilderAPI_Transform(s, t, True).Shape()
        assert BRepCheck_Analyzer(s).IsValid(), name + ' 모양이 올바르지 않다'
        g = GProp_GProps()
        BRepGProp.VolumeProperties_s(s, g)
        vol += g.Mass()
        assert g.Mass() > 0 and count(s) == 1, f'{name} {nm} 덩어리 {count(s)}'
        lb = st.AddShape(s, False)
        ct.SetColor(lb, Quantity_Color(*col, Quantity_TOC_RGB), XCAFDoc_ColorType.XCAFDoc_ColorGen)
        TDataStd_Name.Set_s(lb, TCollection_ExtendedString(nm))
    w = STEPCAFControl_Writer()
    w.SetColorMode(True)
    w.Transfer(doc)
    w.Write(path)
    return round(vol, 1)


SERIES = {'SMW200': smw200, 'SMAW200': smaw200, '20017WR': w20017r}
if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for k, f in SERIES.items():
        for n in range(2, 17):
            nm = f'{k}-{n:02d}'
            print(nm, save(os.path.join(out, nm + '.step'), nm, *f(n)))
