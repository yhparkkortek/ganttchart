# -*- coding: utf-8 -*-
"""
🧊 STEP/IGES → 부품배치 3D 저장본(.mesh.gz) 변환기 (2026-12-04 사용자 요청 "백엔드 변환 시험")

왜 있나: 부품배치 창(js/95)은 STEP 을 브라우저 엔진(occt-import-js, 32비트 wasm)으로 읽는데,
  큰 조립품(실측 118MB SOLIDWORKS STEP, 부품 1,058)은 이름만 읽고 형상이 0 이었다.
  같은 OpenCascade 를 **64비트 파이썬**(cadquery-ocp)으로 돌려 삼각형을 만들고,
  앱이 이미 읽는 저장본 형식 그대로 써 둔다 → 앱은 "NAS 저장본" 으로 연다(화면 코드 거의 그대로).

출력 형식(js/95 encodeModel 과 같아야 한다 — 한쪽만 바꾸면 조용히 못 읽는다):
  gzip( [u32 머리길이(4바이트 맞춤 포함)] [머리 JSON utf-8 + 0 채움] [메시마다 pos(f32) · nrm(f32, 없으면 생략) · idx(u32)] )
  머리 = { v: 1, srcSize, ms, root:{name, meshes:[i], children:[...]}, meshes:[{name, color, np, nn, ni}], by:'backend' }

쓰는 법(시험): python step_to_mesh.py <입력.stp> <출력.mesh.gz>
백엔드에선 convert(path) → (bytes, info) 를 부른다.
"""
import gzip
import json
import os
import re
import struct
import sys
import time

CACHE_VER = 1          # js/95 BOMPLACE_3D.cacheVer 와 같게
LIN_DEFL_REL = 0.01    # 부품 크기 대비 선형 편차(상대) — 작을수록 촘촘(느리고 큼)
ANG_DEFL = 0.5         # 각 편차(라디안)


def _ocp():
    from OCP.STEPCAFControl import STEPCAFControl_Reader
    from OCP.IGESCAFControl import IGESCAFControl_Reader
    from OCP.TDocStd import TDocStd_Document
    from OCP.TCollection import TCollection_ExtendedString
    from OCP.XCAFDoc import XCAFDoc_DocumentTool
    from OCP.TDF import TDF_Label
    from OCP.collections import Sequence_TDF_Label as TDF_LabelSequence   # OCP 8: 시퀀스는 collections 에
    from OCP.TDataStd import TDataStd_Name
    from OCP.BRepMesh import BRepMesh_IncrementalMesh
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
    from OCP.BRep import BRep_Tool
    from OCP.TopLoc import TopLoc_Location
    from OCP.TopoDS import TopoDS
    from OCP.IFSelect import IFSelect_RetDone
    return locals()


def convert(path, src_size=None, log=None):
    """STEP/IGES 파일 → (gzip 바이트, 정보 dict). 실패하면 예외."""
    O = _ocp()
    t0 = time.time()
    say = log or (lambda m: None)
    doc = O['TDocStd_Document'](O['TCollection_ExtendedString']('bp'))
    iges = path.lower().endswith(('.igs', '.iges'))
    rd = O['IGESCAFControl_Reader']() if iges else O['STEPCAFControl_Reader']()
    rd.SetNameMode(True)
    rd.SetColorMode(False)
    st = rd.ReadFile(path)
    if st != O['IFSelect_RetDone']:
        raise RuntimeError('파일을 읽지 못했습니다(STEP/IGES 형식 오류)')
    if not rd.Transfer(doc):
        raise RuntimeError('형상 변환(Transfer) 실패')
    say('read %.1fs' % (time.time() - t0))
    tool = O['XCAFDoc_DocumentTool'].ShapeTool_s(doc.Main())

    def name_of(lab):
        a = O['TDataStd_Name']()
        if lab.FindAttribute(O['TDataStd_Name'].GetID_s(), a):
            try:
                return a.Get().ToExtString()
            except Exception:
                return ''
        return ''

    meshed = set()          # 이미 삼각형화한 원형(TShape) — 같은 나사 100개를 100번 하지 않게
    meshes = []             # [{name, pos(bytes), idx(bytes), np, ni}]
    stats = {'tris': 0, 'parts': 0}

    def mesh_shape(shape, name):
        key = shape.TShape().__hash__() if hasattr(shape, 'TShape') else id(shape)
        if key not in meshed:
            O['BRepMesh_IncrementalMesh'](shape, LIN_DEFL_REL, True, ANG_DEFL, True)
            meshed.add(key)
        pos, idx = [], []
        exp = O['TopExp_Explorer'](shape, O['TopAbs_FACE'])
        while exp.More():
            face = (getattr(O['TopoDS'], 'Face_s', None) or O['TopoDS'].Face)(exp.Current())   # OCP 8 은 Face, 7 은 Face_s
            loc = O['TopLoc_Location']()
            tri = O['BRep_Tool'].Triangulation_s(face, loc)
            if tri is not None:
                tr = loc.Transformation()
                base = len(pos) // 3
                for i in range(1, tri.NbNodes() + 1):
                    p = tri.Node(i).Transformed(tr)
                    pos.extend((p.X(), p.Y(), p.Z()))
                rev = face.Orientation() == O['TopAbs_REVERSED']
                for i in range(1, tri.NbTriangles() + 1):
                    a, b, c = tri.Triangle(i).Get()
                    if rev:
                        b, c = c, b
                    idx.extend((base + a - 1, base + b - 1, base + c - 1))
            exp.Next()
        stats['tris'] += len(idx) // 3
        stats['parts'] += 1
        meshes.append({'name': name, 'pos': struct.pack('<%df' % len(pos), *pos),
                       'idx': struct.pack('<%dI' % len(idx), *idx), 'np': len(pos), 'ni': len(idx)})
        return len(meshes) - 1

    def walk(lab, loc, inst_name):
        ref = lab
        if tool.IsReference_s(lab):
            ref = O['TDF_Label']()
            tool.GetReferredShape_s(lab, ref)
            loc = loc.Multiplied(tool.GetLocation_s(lab))
        # 인스턴스 이름이 STEP 기본값(NAUO12 같은 것)이면 부품 이름을 쓴다 — 코드(6자리)는 부품 이름에 있다
        if inst_name and re.match(r'^(NAUO|SOLID|COMPOUND)\d*$', inst_name.strip(), re.I):
            inst_name = ''
        nm = inst_name or name_of(ref) or name_of(lab)
        node = {'name': nm, 'meshes': [], 'children': []}
        if tool.IsAssembly_s(ref):
            comps = O['TDF_LabelSequence']()
            tool.GetComponents_s(ref, comps)
            for i in range(1, comps.Length() + 1):
                c = comps.Value(i)
                node['children'].append(walk(c, loc, name_of(c) or ''))
        else:
            shape = tool.GetShape_s(ref)
            if not shape.IsNull():
                pname = name_of(ref) or nm
                node['meshes'].append(mesh_shape(shape.Moved(loc), pname))
        return node

    roots = O['TDF_LabelSequence']()
    tool.GetFreeShapes(roots)
    top = [walk(roots.Value(i), O['TopLoc_Location'](), name_of(roots.Value(i))) for i in range(1, roots.Length() + 1)]
    root = top[0] if len(top) == 1 else {'name': os.path.basename(path), 'meshes': [], 'children': top}
    ms = int((time.time() - t0) * 1000)
    say('mesh %.1fs parts=%d tris=%d' % (time.time() - t0, stats['parts'], stats['tris']))

    head = {'v': CACHE_VER, 'srcSize': src_size if src_size is not None else os.path.getsize(path), 'ms': ms,
            'by': 'backend', 'root': root,
            'meshes': [{'name': m['name'], 'color': None, 'np': m['np'], 'nn': 0, 'ni': m['ni']} for m in meshes]}
    hb = json.dumps(head, ensure_ascii=False).encode('utf-8')
    pad = (4 - len(hb) % 4) % 4
    raw = [struct.pack('<I', len(hb) + pad), hb, b'\x00' * pad]
    for m in meshes:
        raw.append(m['pos'])
        raw.append(m['idx'])
    out = gzip.compress(b''.join(raw), compresslevel=6)
    return out, {'ms': ms, 'parts': stats['parts'], 'tris': stats['tris'], 'bytes': len(out)}


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    data, info = convert(src, log=lambda m: print(m, flush=True))
    with open(dst, 'wb') as f:
        f.write(data)
    print(json.dumps(info))
