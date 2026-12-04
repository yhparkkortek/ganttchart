# -*- coding: utf-8 -*-
"""
🧊 /doc/step-mesh (STEP → 3D 저장본 백엔드 변환) 검증 — 2026-12-04

가짜는 경계 하나: `_docstore_dir`(NAS 공유 대신 임시 폴더). 변환은 진짜 `step_to_mesh.py` 를 진짜 별도 프로세스로 돌린다.
변환 도구(cadquery-ocp)가 시스템 파이썬에 없으면 그걸 가진 파이썬을 환경변수 STEP_PY 로 준다(그 파이썬으로 변환만 돈다).

쓰는 법:
  python tests/test_step_mesh_route.py <작은.stp> [큰.stp]
  (고객 STEP 은 저장소에 넣지 않는다 — 경로로만 준다)
"""
import gzip
import json
import os
import shutil
import struct
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import kortek_backend as kb  # noqa: E402

ok = fail = 0


def check(name, cond, extra=''):
    global ok, fail
    if cond:
        ok += 1
        print('  ✅', name)
    else:
        fail += 1
        print('  ❌', name, extra)


def read_cache(p):
    raw = gzip.decompress(open(p, 'rb').read())
    hl = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + hl].rstrip(b'\x00').decode('utf-8'))
    body = 0
    for m in head['meshes']:
        body += (m['np'] + m['nn'] + m['ni']) * 4
    return head, len(raw) - 4 - hl, body


def wait(c, job, limit):
    t0 = time.time()
    while time.time() - t0 < limit:
        s = c.get('/doc/step-mesh/status?job=' + job).get_json()
        if s.get('state') != 'running':
            return s, time.time() - t0
        time.sleep(1)
    return {'state': 'timeout'}, time.time() - t0


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    files = sys.argv[1:]
    tmp = tempfile.mkdtemp(prefix='stepmesh_')
    for f in files:
        shutil.copy(f, os.path.join(tmp, os.path.basename(f)))
    open(os.path.join(tmp, 'note.txt'), 'w').write('x')
    kb._docstore_dir = lambda folder, cfg=None: (tmp, None)
    kb._docstore_load = lambda: {}
    if os.environ.get('STEP_PY'):
        kb.sys.executable = os.environ['STEP_PY']   # 변환 도구를 가진 파이썬 (시험용)
    c = kb.app.test_client()

    print('① 입력 검사')
    r = c.post('/doc/step-mesh', json={'folder': 'X', 'name': 'note.txt'})
    check('STEP 아닌 파일은 400', r.status_code == 400, r.status_code)
    r = c.post('/doc/step-mesh', json={'folder': 'X', 'name': 'none.stp'})
    check('없는 파일은 404', r.status_code == 404, r.status_code)
    r = c.get('/doc/step-mesh/status?job=nope')
    check('모르는 작업은 404', r.status_code == 404)

    print('② 도구 없음 → need:install (자동 설치 안 함)')
    real = kb._step_ocp_ok
    kb._step_ocp_ok = lambda force=False: False
    j = c.post('/doc/step-mesh', json={'folder': 'X', 'name': os.path.basename(files[0])}).get_json()
    check('need=install', j.get('need') == 'install', j)
    check('작업이 안 생김', not any(k != 'install' for k in kb._STEP_JOBS))
    kb._step_ocp_ok = real

    if not kb._step_ocp_ok(force=True):
        print('⚠️ 변환 도구가 없어 ③ 은 건너뜀 (STEP_PY 로 cadquery-ocp 가 있는 파이썬을 주면 돈다)')
    else:
        for f in files:
            name = os.path.basename(f)
            print('③ 진짜 변환:', name, '(%.1fMB)' % (os.path.getsize(f) / 1048576))
            j = c.post('/doc/step-mesh', json={'folder': 'X', 'name': name}).get_json()
            check('작업 시작', j.get('ok') and j.get('job'), j)
            j2 = c.post('/doc/step-mesh', json={'folder': 'X', 'name': name}).get_json()
            check('같은 파일 두 번 누르면 같은 작업', j2.get('job') == j.get('job') and j2.get('reused'), j2)
            s, took = wait(c, j['job'], 1800)
            check('끝남(done) %.0f초' % took, s.get('state') == 'done', s)
            out = os.path.join(tmp, name + '.mesh.gz')
            check('원본 옆에 저장본', os.path.isfile(out))
            check('임시 파일(.part) 안 남음', not os.path.exists(out + '.part'))
            if os.path.isfile(out):
                head, got, want = read_cache(out)
                check('형식 버전 1', head.get('v') == 1)
                check('원본 크기 기록', head.get('srcSize') == os.path.getsize(f), head.get('srcSize'))
                check('몸통 길이 = 머리 합계', got == want, (got, want))
                tris = sum(m['ni'] for m in head['meshes']) // 3
                check('삼각형 > 0 (%d개 · 부품 %d)' % (tris, len(head['meshes'])), tris > 0)
                check('NAUO 같은 기본 이름이 노드 이름에 안 남음',
                      'NAUO' not in json.dumps(head['root'], ensure_ascii=False))
                print('     저장본 %.1fMB · info %s' % (os.path.getsize(out) / 1048576, s.get('info')))

    shutil.rmtree(tmp, ignore_errors=True)
    print('\n결과 %d/%d' % (ok, ok + fail))
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
