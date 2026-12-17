# -*- coding: utf-8 -*-
"""연호 FFC/FPC 커넥터 3D 를 공식 치수 도면(05002HR-HNNCE.pdf …)대로 만든다 — 제조사가 STEP 을 안 주는 계열 (2026-12-17 사용자 요청).
   실행: python -I tools/make-yeonho-ffc.py <출력 폴더> [품번에 든 글자]        필요: OpenCascade(cadquery-ocp)
   x = 핀이 늘어선 방향(가운데 0), z=0 = 판에 앉는 면, 옆꽂이는 케이블이 −y 에서 들어가고 납땜 다리가 +y. 잠금대(액추에이터)는 닫힌 모습.
   폭·깊이·높이·다리 폭은 도면 치수표, 안쪽 모양은 도면 단면 비율(일반 공차 ±0.3). 핀 수는 치수표에 있는 것만.
   HDGC 0.5K-AS-nPWB(서랍형)도 같은 방식으로 — 그 회사 도면(LCSC C2911772).
   05002HR-H89T6 은 전원 단자가 섞인 특수형이라 만들지 않는다."""
import os, sys, importlib.util
_s = importlib.util.spec_from_file_location('wafer', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-yeonho-wafer.py'))
W = importlib.util.module_from_spec(_s)
_s.loader.exec_module(W)
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS_Compound
from OCP.BRep import BRep_Builder
box, prism, fuse, cut, tidy = W.box, W.prism, W.fuse, W.cut, W.tidy
NAT, BROWN, BLACK, WHITE, ACT, GOLD, TIN = (.90, .88, .80), (.42, .30, .20), (.13, .13, .14), (.94, .94, .92), (.16, .16, .17), (.83, .68, .30), (.78, .78, .76)
CE = [6, 8, 10, 12, 14, 16, 18, 20, 24, 26, 28, 30, 32, 34, 36, 40, 44, 50, 54, 56, 60]
G = [4, 6, 8, 10, 14, 16, 20, 22, 24, 30, 32, 34, 36, 40, 41, 46, 50, 51, 60, 68, 74, 80, 96]


_pins = {}


def pin(x, w, pts, bar=None):
    """핀 하나 — 같은 모양은 한 번만 만들고 자리만 옮긴다(파일이 핀 수만큼 커지지 않게). bar = 이어 붙일 막대 (y0, z0, y1, z1)"""
    k = (w, tuple(pts), bar)
    if k not in _pins:
        s = prism(-w / 2, w / 2, pts)
        _pins[k] = W.TopExp_Explorer(tidy(fuse(s, box(-w / 2, bar[0], bar[1], w / 2, bar[2], bar[3])) if bar else s), W.TopAbs_SOLID).Current()
    t = W.gp_Trsf()
    t.SetTranslation(W.gp_Vec(x, 0, 0))
    return _pins[k].Moved(TopLoc_Location(t))


def sides(a, hx, hw, y0, y1, z1=0.35):
    """고정 쇠(양쪽)"""
    return [(box(s * (a / 2 + hx) - hw / 2, y0, 0, s * (a / 2 + hx) + hw / 2, y1, z1), TIN, 'HOOK') for s in (-1, 1)]


def zif(n, dd, bb, H, f0, r1, T, act, lip, roof, fl, tw, hook, post=None, gold=.5):
    """옆꽂이 ZIF. dd·bb = 외형·케이블 폭 − A, f0 몸체 앞, r1 몸체 뒤, T 다리 끝, act 잠금대 (앞, 뒤, 밑), lip 앞으로 나온 손잡이 두께, roof 지붕이 시작하는 자리, fl 바닥 두께"""
    P = .5
    a, rt = P * (n - 1), min(.25, H * .15)
    D, o = a + dd, (a + bb + .5) / 2
    b = box(-D / 2, f0, 0, D / 2, r1, H)
    b = cut(b, box(-o, f0 - 1, fl, o, r1 - .4, H - rt), box(-o, f0 - 1, fl, o, roof, H + 1))
    y0, y1, zl = act
    k = [box(-o + .03, max(y0, f0), zl, o - .03, y1, H - .02)]
    if y0 < f0:
        w = min(D / 2 - .15, o + .5)
        k.append(box(-w, y0, H - lip, w, f0 + .001 if w > o else f0 + .2, H - .02))
        if w > o:
            k.append(box(-o + .03, f0 - .001, H - lip, o - .03, f0 + .2, H - .02))
    out = [(b, NAT, None), (fuse(*k), ACT, 'ACTUATOR')]
    ub, ut = H - rt - .30, H - rt - .06
    for i in range(n):
        x = -a / 2 + P * i
        pts = [(T, 0), (T, .12), (T - .25, .16), (r1 + .01, min(H * .4, .6)), (r1 + .01, ut), (y1 + .06, ut), (y1 + .06, ub), (r1 - .75, ub), (r1 - .75, fl + .24), (f0 + .7, fl + .3), (f0 + .7, fl + .12), (r1 - .5, fl + .03), (r1 - .1, 0)]
        out.append((pin(x, tw, pts), GOLD, 'PIN'))
    if post:                                                                            # 판 구멍에 박히는 다리(G4)
        out += [(box(s * (a / 2 + post[0]) - .12, post[1], -.9, s * (a / 2 + post[0]) + .12, post[2], H * .5), TIN, 'HOOK') for s in (-1, 1)]
    else:
        out += sides(a, *hook, z1=min(.3, fl))
    return out


def backflip(n):
    """05002HR-HNNP — 뒤에서 눌러 잠근다"""
    a, H, r1, T = .5 * (n - 1), 1.0, 3.2, 3.9
    o = (a + 1.05) / 2 + .2
    b = cut(box(-(a + 2.7) / 2, 0, 0, (a + 2.7) / 2, r1, H), box(-o, -1, .25, o, r1 - .3, .70), box(-o, 1.5, .25, o, r1 + 1, H + 1))
    out = [(b, NAT, None), (box(-o + .03, 1.55, .66, o - .03, 3.72, H - .02), ACT, 'ACTUATOR')]
    for i in range(n):
        x = -a / 2 + .5 * i
        out.append((pin(x, .15, [(T, 0), (T, .06), (3.2, .5), (1.0, .5), (1.0, .4), (2.6, .34), (2.6, .26), (3.21, .26), (3.21, .1)]), GOLD, 'PIN'))
    return out + sides(a, 1.09, .46, 0, .95, .25)


def nonzif(n, P, dd, bb, H, r1, T, slot, tw, hook, col, top=False):
    """잠금대 없는 옆꽂이. top = 다리가 뒤 위에서 바깥으로 내려온다(10008HR)"""
    a = P * (n - 1)
    D, B, e = a + dd, a + bb, min(.35, H * .12)
    b = box(-D / 2, 0, 0, D / 2, r1, H)
    b = cut(b, box(-B / 2, -1, slot[0], B / 2, r1 - .6, slot[1]), prism(-B / 2, B / 2, [(-.01, slot[1] - .01), (e, slot[1] - .01), (-.01, slot[1] + e)]), prism(-B / 2, B / 2, [(-.01, slot[0] + .01), (-.01, slot[0] - e * .7), (e, slot[0] + .01)]))
    out = []
    t = .2 if P == 1 else .15
    for i in range(n):
        x = -a / 2 + P * i
        if top:
            z = slot[1]
            pts = [(T, 0), (T, t), (5.1, t), (5.1, z + .05), (4.95, z + t), (.9, z + t), (.55, z - .1), (.55, slot[0] + .5), (.9, slot[0] + .2), (2.4, slot[0] + .3), (2.4, slot[0] + .45), (1.0, slot[0] + .42), (.75, slot[0] + .6), (.75, z - .2), (1.0, z), (4.9, z), (4.9, 0)]
        else:
            z = slot[0]
            pts = [(T, 0), (T, t), (r1 + .12, t), (r1 - .05, z + t), (1.0, z + t), (.75, z + t + .15), (1.0, z + t + .35), (r1 - 1.9, slot[1] - .45 * (slot[1] - z)), (r1 - 1.9, slot[1] - .45 * (slot[1] - z) + t), (.9, z + t + .5), (.5, z + t + .2), (.8, z), (r1 - .2, z), (r1 - .1, 0)]
        out.append((pin(x, tw, pts), GOLD if P == .5 else TIN, 'PIN'))
    return [(b, col, None)] + out + sides(a, *hook)


def f10022(n):
    """10022HS — 세움, 다리가 앞뒤로 번갈아"""
    a = float(n - 1)
    D, B, H = a + 4, a + 2.1, 5.05
    b = cut(box(-D / 2, 0, .12, D / 2, 3.0, H), box(-D / 2 - 1, -1, H - .55, D / 2 + 1, .45, H + 1), box(-B / 2, 1.25, .9, B / 2, 2.2, H + 1),
            prism(-B / 2, B / 2, [(1.26, H - .7), (1.26, H + .01), (.75, H + .01)]))
    out = []
    for i in range(n):
        x = -a / 2 + i
        z = .18
        if i % 2 == (n - 1) % 2:
            pts = [(3.7, 0), (3.7, z), (2.35, z), (2.35, 4.3), (1.9, 3.6), (2.0, 3.4), (2.15, 3.6), (2.15, 0)]
        else:
            pts = [(-.7, 0), (2.35, 0), (2.35, 4.3), (1.9, 3.6), (2.0, 3.4), (2.15, 3.6), (2.15, z), (-.7, z)]
            b = cut(b, box(x - .25, -1, .6, x + .25, .35, 3.2))
        out.append((pin(x, .4, pts), TIN, 'PIN'))
    return [(b, BLACK, None)] + out


def f12511(n):
    """12511HR-NNRSK — 관통형 옆꽂이, 다리 두 줄 어긋남(2.5)"""
    a = 1.25 * (n - 1)
    D, B = a + 4.5, a + 2.6
    b = cut(box(-D / 2, 0, 0, D / 2, 7.4, 4.4), box(-B / 2, -1, 1.5, B / 2, 5.4, 2.6), prism(-B / 2, B / 2, [(-.01, 2.59), (.7, 2.59), (-.01, 3.2)]), prism(-B / 2, B / 2, [(-.01, 1.51), (-.01, 1.0), (.6, 1.51)]),
            box(-D / 2 + 1.2, 6.7, 2.7, D / 2 - 1.2, 8, 3.5))
    out = []
    for i in range(n):
        x = -a / 2 + 1.25 * i
        y, s = (6.8, -1) if i % 2 == (n - 1) % 2 else (4.3, 1)
        k = .5 * s
        pts = [(y - .12, -3), (y + .12, -3), (y + .12, -2), (y + k + .12, -1), (y + .12, 0), (y + .12, 1.5), (y - .12, 1.5), (y - .12, 0), (y + k - .12, -1), (y - .12, -2)]
        out += [(pin(x, .5, pts, (.9, 1.5, 7.0, 1.7)), TIN, 'PIN')]
    return [(b, WHITE, None)] + out


def vzif(n, P, dd, bb, base, mid, tower, act, hx, tw):
    """세움 ZIF. base·mid·tower = (앞, 뒤, 윗면 높이), 다리는 −y 쪽"""
    a = P * (n - 1)
    D, B = a + dd, a + bb
    b = fuse(box(-D / 2, base[0], .12, D / 2, base[1], base[2]), box(-D / 2, mid[0], .12, D / 2, mid[1], mid[2]), box(-D / 2 + .4, tower[0], .12, D / 2 - .4, tower[1], tower[2]))
    s0, s1, zb = tower[0] + .55, tower[0] + 1.3, 1.2
    o = B / 2 + .3
    b = cut(b, box(-B / 2, s0, zb, B / 2, s1, tower[2] + 1), box(-o, s1 - .01, act[2], o, 9, tower[2] + 1))
    out = [(box(-o + .03, s1 + .03, act[2] + .03, o - .03, act[1], act[3]), ACT, 'ACTUATOR')]
    if act[3] > tower[2] - .5 and act[1] > mid[1]:
        out = [(fuse(out[0][0], box(-D / 2 + .2, tower[1] + .03, act[2] + .6, D / 2 - .2, act[1], act[3])), ACT, 'ACTUATOR')] if tower[1] < act[1] - .1 else out
    for i in range(n):
        x = -a / 2 + P * i
        pts = [(0, 0), (s1, 0), (s1, act[2] - .1), (s1 - .22, act[2] - .1), (s1 - .22, .15), (0, .15)]
        out.append((pin(x, tw, pts), GOLD, 'PIN'))
    hooks = [(box(s * (a / 2 + hx) - .5, y0, 0, s * (a / 2 + hx) + .5, y1, .12), TIN, 'HOOK') for s in (-1, 1) for y0, y1 in ((.25, 1.3), (2.75, base[1] - .05))]
    return [(b, NAT, None)] + out + hooks


def drawer(n):
    """HDGC 0.5K-AS-nPWB — 앞의 서랍을 밀어 잠그는 옆꽂이. 서랍 깊이 1.3 · 몸체까지 4.4 · 다리 끝 5.2 · 높이 2.0"""
    a = .5 * (n - 1)
    B, C, D, H = a + 1.1, a + 4.85, a + 6.15, 2.0
    m = B + .5                                                                          # 가운데 몸체 폭, 양옆은 서랍 팔이 물린 자리
    b = fuse(box(-m / 2, 1.33, .05, m / 2, 3.8, H), box(-C / 2 + .25, 1.33, .05, C / 2 - .25, 4.2, 1.6))
    b = cut(b, box(-B / 2, 0, .85, B / 2, 3.3, 1.7))
    k = fuse(box(-D / 2, 0, 0, D / 2, 1.3, H), *[box(*sorted((s * (m / 2 + .03), s * C / 2))[:1], 1.2, z, sorted((s * (m / 2 + .03), s * C / 2))[1], 3.9, z + .42) for s in (-1, 1) for z in (.1, .78, 1.5)])
    k = cut(k, box(-B / 2, -1, .85, B / 2, 2, 1.7), prism(-B / 2, B / 2, [(-.01, 1.69), (.2, 1.69), (-.01, 1.88)]), prism(-B / 2, B / 2, [(-.01, .86), (-.01, .66), (.2, .86)]))
    b = cut(b, *[box(min(s * (m / 2 + .03), s * 99), 1.3, z - .03, max(s * (m / 2 + .03), s * 99), 3.93, z + .45) for s in (-1, 1) for z in (.1, .78, 1.5)])
    out = [(b, NAT, None), (k, ACT, 'ACTUATOR')]
    for i in range(n):
        out.append((pin(-a / 2 + .5 * i, .2, [(5.2, 0), (5.2, .15), (4.5, .2), (3.95, .75), (3.95, 1.68), (1.7, 1.68), (1.5, 1.45), (1.75, 1.36), (2.0, 1.52), (3.75, 1.52), (3.75, .6), (4.4, 0)]), GOLD, 'PIN'))
    return out + sides(a, 1.54, 1.2, 1.5, 3.7, .05)


# 품번 꼴 → (간격, 옆꽂이, 핀 수 목록, 만드는 함수)
SERIES = {
    '05002HR-H%02dCE': (.5, 1, CE, lambda n: zif(n, 4.2, 1, 1.3, .3, 4.0, 4.3, (0, 1.36, .6), .32, 2.25, .24, .2, (1.75, .6, .5, 1.7))),
    '05002HR-H%02dG4': (.5, 1, G, lambda n: zif(n, 5.4, 2.4, 2.2, 1.07, 8.95, 9.4, (0, 5.3, .95), .45, 6.3, .4, .2, None, post=(2.15, 1.1, 1.95))),
    '05002HR-H%02dG5': (.5, 1, G, lambda n: zif(n, 5.4, 2.4, 2.1, 1.0, 8.9, 9.4, (0, 5.2, .9), .42, 6.2, .38, .2, (2.4, .6, 1.02, 2.6))),
    '05002HR-H%02dJ05': (.5, 1, [8, 10, 12, 14, 16, 18, 20, 24, 26, 30, 32, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 60], lambda n: zif(n, 4.6, 1, 2.05, 1.04, 5.6, 6.4, (0, 2.15, .95), 1.1, 3.3, .33, .2, (2.05, .8, 2.4, 3.5))),
    '05002HR-H%02dVE': (.5, 1, G, lambda n: zif(n, 6.6, 2.4, 1.5, 1.0, 5.9, 6.15, (0, 2.9, .65), .35, 3.8, .28, .18, (2.95, .6, 1.1, 2.5))),
    '05002HR-H%02dP': (.5, 1, [6, 9], backflip),
    '05010HR-H%02dC': (.5, 1, [5, 6, 7, 10, 15, 16, 18, 20, 24], lambda n: nonzif(n, .5, 3.6, 1.1, 1.2, 4.0, 4.5, (.3, .95), .2, (1.5, .55, .7, 2.2, .3), NAT)),
    '10003HR-%02dL': (1., 1, [4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 24, 26, 28, 30, 32], lambda n: nonzif(n, 1., 5, 2.1, 3.1, 4.4, 5.8, (.75, 2.35), .4, (1.9, 1., .3, 2.8), BROWN)),
    '10008HR-%02dL': (1., 1, list(range(4, 31, 2)), lambda n: nonzif(n, 1., 5, 2.1, 3.1, 4.4, 5.8, (.8, 2.35), .4, (1.8, 1., .5, 2.7), NAT, True)),
    '10022HS-%02dC': (1., 0, list(range(4, 41, 2)), f10022),
    '12511HR-%02dRSK': (1.25, 1, [4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 26, 27, 30, 36, 40], f12511),
    '05005HS-H%02dJ1': (.5, 0, [8, 9, 12, 14, 16, 18, 24, 30, 40, 45, 50, 60], lambda n: vzif(n, .5, 5.6, 2, (0, 3.83, 1.0), (.12, 3.35, 3.65), (.4, 1.8, 5.2), (1.8, 4.0, 3.65, 5.5), 2.2, .15)),
    '05005HS-H%02dL': (.5, 0, [24], lambda n: vzif(n, .5, 6, 2.4, (0, 4.43, 1.7), (.36, 3.45, 3.7), (.36, 2.3, 7.45), (2.3, 3.4, 3.7, 7.3), 2.6, .15)),
    '0.5K-AS-%02dPWB': (.5, 1, list(range(4, 61)), drawer),
    '10005HS-H%02dJ1': (1., 0, [6, 10, 14, 24, 26, 30, 32, 34, 36, 38, 40], lambda n: vzif(n, 1., 7, 3.4, (0, 4.4, 1.5), (.4, 3.6, 3.7), (.4, 2.7, 7.45), (2.7, 4.3, 3.7, 5.2), 2.8, .15)),
}


def save(path, name, parts):
    d = W.TDocStd_Document(W.TCollection_ExtendedString('XmlXCAF'))
    st, ct = W.XCAFDoc_DocumentTool.ShapeTool_s(d.Main()), W.XCAFDoc_DocumentTool.ColorTool_s(d.Main())
    bb, cmp, col_of = BRep_Builder(), TopoDS_Compound(), []
    bb.MakeCompound(cmp)
    for s, col, nm in parts:
        s = s if nm == 'PIN' else W.TopExp_Explorer(tidy(s), W.TopAbs_SOLID).Current()          # 합친 결과는 묶음으로 감싸여 색이 안 먹는다
        one = s.Located(TopLoc_Location())
        g = W.GProp_GProps()
        W.BRepGProp.VolumeProperties_s(one, g)
        assert W.BRepCheck_Analyzer(one).IsValid() and g.Mass() > 0 and W.count(one) == 1, f'{name} {nm or "몸체"} 덩어리 {W.count(one)}'
        bb.Add(cmp, s)
        if not any(o.IsPartner(one) for o, _, _ in col_of):
            col_of.append((one, col, nm or name))
    W.TDataStd_Name.Set_s(st.AddShape(cmp, True), W.TCollection_ExtendedString(name))
    for one, col, nm in col_of:
        lb = st.FindShape(one, False)
        ct.SetColor(lb, W.Quantity_Color(*col, W.Quantity_TOC_RGB), W.XCAFDoc_ColorType.XCAFDoc_ColorGen)
        W.TDataStd_Name.Set_s(lb, W.TCollection_ExtendedString(nm))
    w = W.STEPCAFControl_Writer()
    w.SetColorMode(True)
    w.Transfer(d)
    w.Write(path)


if __name__ == '__main__':
    out, only = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''
    os.makedirs(out, exist_ok=True)
    for k, (p, right, ns, f) in SERIES.items():
        for n in ns:
            nm = k % n
            if only in nm:
                save(os.path.join(out, nm + '.step'), nm, f(n))
                print(nm)
