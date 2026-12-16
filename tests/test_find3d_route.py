# -*- coding: utf-8 -*-
"""🧲 /doc/dl3d (방금 받은 3D) · /doc/find3d (사내 3D 찾기) 검증 — 2026-12-16
가짜는 경계 둘: 다운로드 폴더·자료실 자리를 임시 폴더로. 쓰는 법: python -I -X utf8 tests/test_find3d_route.py
"""
import os, sys, tempfile, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import kortek_backend as kb  # noqa: E402

real_dl = kb._downloads_dir()
tmp = tempfile.mkdtemp(prefix='find3d_')
dl, nas = os.path.join(tmp, 'dl'), os.path.join(tmp, 'nas')
kb._downloads_dir = lambda: dl
kb._m3d_roots = lambda: [('nas', nas)]
cli, ok, bad = kb.app.test_client(), 0, 0


def t(name, cond, extra=''):
    global ok, bad
    ok, bad = ok + bool(cond), bad + (not cond)
    print(('PASS ' if cond else 'FAIL ') + name, extra)


def put(*seg):
    p = os.path.join(tmp, *seg)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'wb') as f:
        f.write(b'ISO-10303-21;')


t('다운로드 폴더를 찾음', os.path.isdir(real_dl))
put('dl', 'old.step')
time.sleep(1.2)
since = time.time()
time.sleep(0.1)
for n in ('SMAW200-03.stp', 'x.zip', 'secret.xlsx', 'a.step.crdownload'):
    put('dl', n)
r = cli.get('/doc/dl3d', query_string={'since': since}).get_json()
t('누른 뒤의 STEP·zip 만 보임', sorted(f['name'] for f in r['files']) == ['SMAW200-03.stp', 'x.zip'], r['files'])
t('받기', cli.get('/doc/dl3d', query_string={'since': since, 'name': 'SMAW200-03.stp'}).data == b'ISO-10303-21;')
for n in ('old.step', 'secret.xlsx', '../nas/x.step', os.path.join(tmp, 'dl', 'x.zip')):
    t('막음 ' + os.path.basename(n), cli.get('/doc/dl3d', query_string={'since': since, 'name': n}).status_code == 404)
for p in (('PARTS', 'CON', 'YH_SMAW200-03P_3D.STEP'), ('DOCUMENT', 'P', 'SMAW200-12.stp'), ('PARTS', '3D MODEL', 'SMAW200-03.stp'),
          ('A', '123456_JACK.igs'), ('A', 'SMAW200-03.pdf')):
    put('nas', *p)
r = cli.get('/doc/find3d', query_string={'keys': 'SMAW200-03,SMAW200-1,123456'}).get_json()
t('품번·자재코드로 찾음(이미 등록된 폴더는 빼고)', [h['name'] for h in r['hits'].get('SMAW20003', [])] == ['YH_SMAW200-03P_3D.STEP'] and '123456' in r['hits'], r['hits'])
t('SMAW200-1 이 SMAW200-12 에 안 걸림', 'SMAW2001' not in r['hits'])
h = r['hits']['SMAW20003'][0]
t('그 파일 받기', cli.get('/doc/find3d', query_string={'root': h['root'], 'rel': h['rel']}).status_code == 200)
for rel in ('../dl/old.step', os.path.join(tmp, 'dl', 'old.step'), 'A/SMAW200-03.pdf'):
    t('막음 ' + os.path.basename(rel), cli.get('/doc/find3d', query_string={'root': 'nas', 'rel': rel}).status_code == 404)
t('짧은 글자는 거절', cli.get('/doc/find3d', query_string={'keys': 'J1,AB'}).status_code == 400)
print(f'{ok}/{ok + bad}')
sys.exit(bool(bad))
