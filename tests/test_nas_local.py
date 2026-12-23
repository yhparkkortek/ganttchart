# -*- coding: utf-8 -*-
"""🏠 NAS 에 못 닿을 때 이 PC 사본으로 (nas_local.py) — py -3 -X utf8 tests/test_nas_local.py
가짜는 셋: 설정 읽기·연결 확인(_reachable)·사본 자리(임시 폴더). 라우트는 진짜(app.test_client). NAS 엔 한 번도 안 나간다."""
import json, os, shutil, sys, tempfile, threading
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import nas_dsm, nas_local
import kortek_backend as kb

T = tempfile.mkdtemp(prefix='naslocal_'); M = os.path.join(T, 'KORTEK_PM')
os.makedirs(os.path.join(M, '개발3팀')); os.makedirs(os.path.join(M, 'App_Config')); os.makedirs(os.path.join(M, '개발자료실', 'PARTS', 'PANEL'))
open(os.path.join(M, '개발3팀', 'a.json'), 'wb').write(b'{"v":1}')
open(os.path.join(M, '개발자료실', 'PARTS', 'PANEL', 'P1.pdf'), 'wb').write(b'%PDF-x')
nas_dsm.load_config = lambda: {'host': '192.0.2.1', 'port': 5001, 'https': True, 'user': 'tester', 'pw_dpapi': '', 'root': '/s/KORTEK_PM', 'team_root': ''}
calls = []
def nocall(*a, **k): calls.append(a[1:3]); raise RuntimeError('NAS 로 나가려 했다')
nas_dsm._call = nocall
nas_local.CONFIG_FILE = os.path.join(T, 'nas_offline.json')
dc = os.path.join(T, 'docstore.json'); json.dump({'root': r'\\192.0.2.1\x\개발자료실', 'folders': ['PARTS']}, open(dc, 'w', encoding='utf-8')); kb.DOCSTORE_CONFIG_FILE = dc
net = {'up': False}; nas_local._reachable = lambda: net['up']
def setcfg(**k): json.dump(dict({'mirror': M}, **k), open(nas_local.CONFIG_FILE, 'w', encoding='utf-8'))
def reset(): nas_local._S.update(mode=None, at=0.0, downSince=0.0)
c = kb.app.test_client(); ok = bad = 0
def t(name, v):
    global ok, bad
    ok, bad = (ok + 1, bad) if v else (ok, bad + 1); print(('  ok ' if v else '  XX ') + name)

with kb.app.test_request_context('/nas/app/list'): plain = kb._nas() is nas_dsm
t('설정 파일이 없으면 예전 그대로(진짜 NAS 모듈)', plain and not nas_local.is_local() and c.get('/nas/app/list?rel=').status_code == 403)
setcfg(); reset(); calls[:] = []
s = c.get('/nas/status').get_json(); t('못 닿으면 status 가 ok + offline', s['ok'] and s['offline'] and s['user'] == 'tester')
r = c.get('/nas/app/list?rel=').get_json(); t('루트 목록', {x['name'] for x in r['items']} >= {'개발3팀', 'App_Config'})
r = c.get('/nas/app/list?rel=개발3팀').get_json()['items'][0]; t('항목 모양(이름·NAS 경로·크기·시각)', r['path'] == '/s/KORTEK_PM/개발3팀/a.json' and r['size'] == 7 and r['mtime'] > 0)
t('읽기', c.get('/nas/app/get?rel=개발3팀/a.json').data == b'{"v":1}')
t('없는 파일은 404', c.get('/nas/app/get?rel=개발3팀/none.json').status_code == 404)
import base64, inspect
src = inspect.getsource(kb.nas_app_put)
def put(rel, body, q='?_src=local'):
    p = {'rel': rel}
    p['b64' if "'b64'" in src else 'text'] = base64.b64encode(body).decode() if "'b64'" in src else body.decode()
    return c.post('/nas/app/put' + q, json=p)
r = put('개발3팀/b.json', b'{"v":2}'); t('쓰기', r.status_code == 200 and open(os.path.join(M, '개발3팀', 'b.json'), 'rb').read() == b'{"v":2}')
side = M + '_변경분'; J = [json.loads(x) for x in open(os.path.join(side, 'changes.jsonl'), encoding='utf-8')]
t('바뀐 것을 옆에 한 벌', J[-1]['rel'] == '개발3팀/b.json' and any('b.json' in f for _, _, f in os.walk(side)))
r = c.post('/nas/app/rename?_src=local', json={'rel': '개발3팀/b.json', 'name': 'c.json', 'newName': 'c.json', 'new_name': 'c.json'}); t('이름 바꾸기', os.path.exists(os.path.join(M, '개발3팀', 'c.json')))
r = c.post('/nas/app/delete?_src=local', json={'rel': '개발3팀/c.json'}); t('지우기', r.status_code == 200 and not os.path.exists(os.path.join(M, '개발3팀', 'c.json')))
t('상위 폴더로 못 나간다', c.get('/nas/app/get?rel=../docstore.json').status_code == 400)
t('드라이브 글자로 못 나간다', c.get('/nas/app/get?rel=C:/Windows/win.ini').status_code != 200)
r = c.get('/doc/list?folder=PARTS/PANEL&nocreate=1').get_json(); t('자료실도 사본에서', 'P1.pdf' in json.dumps(r, ensure_ascii=False))
t('다른 계정 로그인 거절', not c.post('/nas/login', json={'user': 'x', 'password': 'y'}).get_json()['ok'])
t('여기까지 NAS 로 나간 호출 0', not calls)
got = []; th = threading.Thread(target=lambda: got.append(kb._nas())); th.start(); th.join(); t('배경 스레드는 진짜 NAS 모듈(알림이 사본으로 안 나감)', got[0] is nas_dsm)
# 복귀
net['up'] = True; nas_local._S['at'] = 0
t('NAS 가 다시 닿으면 사본을 안 쓴다', not nas_local.is_local())
r = put('개발3팀/a.json', b'{"old":1}'); t('집에서 연 화면의 쓰기는 409', r.status_code == 409 and r.get_json()['reason'] == 'nas-switched' and not calls)
net['up'] = False; nas_local._S['at'] = 0; a = nas_local.is_local(); nas_local._S['at'] = 0; nas_local._S['downSince'] -= 100; b = nas_local.is_local()
t('쓰던 중 잠깐 끊긴 건 안 넘어가고, 계속 끊기면 넘어간다', not a and b)
t('회사에서 연 화면도 사본엔 안 쓴다', put('개발3팀/a.json', b'{}', '?_src=nas').status_code == 409)
t('표시 없는 옛 화면도 사본엔 안 쓴다', put('개발3팀/a.json', b'{}', '').status_code == 409)
net['up'] = True; setcfg(force=True); t('force 면 닿아도 사본', nas_local.is_local())
shutil.rmtree(T, ignore_errors=True)
print('%d/%d' % (ok, ok + bad)); sys.exit(1 if bad else 0)
