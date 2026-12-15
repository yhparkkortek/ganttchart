# 📏 회로 3D → STEP(js/122) 이 CAD 엔진에서 진짜 읽히는지 — python -I -X utf8 tests/test_pcb_step.py [파일.step]
#   OpenCascade(cadquery-ocp, 3D 변환 도구)가 있는 파이썬이 필요하다. 인자가 없으면 합성 보드를 만들어 본다(가짜 없음).
import math, os, subprocess, sys, tempfile
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID

here = os.path.dirname(os.path.abspath(__file__))
given = len(sys.argv) > 1
path = sys.argv[1] if given else os.path.join(tempfile.mkdtemp(), 'b.step')
if not given:
    print(subprocess.run(['node', os.path.join(here, 'pcb-dims.test.js'), path], capture_output=True, text=True, encoding='utf8').stdout.strip())
r = STEPControl_Reader()
assert int(r.ReadFile(path)) == 1, 'STEP 을 읽지 못함'
r.TransferRoots()
shape = r.OneShape()
ex, rows = TopExp_Explorer(shape, TopAbs_SOLID), []
while ex.More():
    s = ex.Current(); g = GProp_GProps(); BRepGProp.VolumeProperties_s(s, g); b = Bnd_Box(); BRepBndLib.AddOptimal_s(s, b, False, False)
    rows.append((BRepCheck_Analyzer(s).IsValid(), g.Mass(), [f(c) for c in (b.CornerMin(), b.CornerMax()) for f in (lambda q: q.X(), lambda q: q.Y(), lambda q: q.Z())])); ex.Next()
bad = [x for x in rows if not x[0] or x[1] <= 0]
print('solids', len(rows), 'invalid', len(bad), [tuple(round(v, 2) for v in x[2]) for x in rows[:4]])
ok = bool(rows) and not bad
if not given:
    hole = math.pi * 1.75 ** 2 * 1.6
    want = [50 * 30 * 1.6 - 2 * hole, 15 * 15 * 8, math.pi * 16 * 11.5, 1 * 0.5 * 0.4]
    for w, x in zip(want, rows):
        hit = abs(w - x[1]) < max(1e-3, w * 1e-4); ok = ok and hit
        print('OK  ' if hit else 'FAIL', '부피', round(x[1], 3), '=', round(w, 3))
    ok = ok and len(rows) == 4
print('PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
