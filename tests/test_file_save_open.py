# -*- coding: utf-8 -*-
"""📂 /file/save-open — 다운로드 폴더에 저장 + 연결 프로그램으로 열기 (2026-11-30)

가짜는 경계 둘뿐: 저장 폴더(_SAVE_OPEN_DIR → 임시 폴더)와 os.startfile(실제로 엑셀이 뜨면 안 된다).
라우트는 진짜 app.test_client() 로 부른다(사용자가 돌리는 5000번 프로세스는 건드리지 않는다).
실행: py -3 tests/test_file_save_open.py
"""
import base64, os, sys, tempfile, shutil
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kortek_backend as kb

ok = fail = 0
def chk(c, label):
    global ok, fail
    if c: ok += 1; print('ok   ' + label)
    else: fail += 1; print('FAIL ' + label)

tmp = tempfile.mkdtemp(prefix='saveopen_')
opened = []
kb._SAVE_OPEN_DIR = tmp
real_startfile = getattr(os, 'startfile', None)
os.startfile = lambda p: opened.append(p)
try:
    c = kb.app.test_client()
    body = b'PK\x03\x04hello'
    r = c.post('/file/save-open', json={'fileName': '보고서.xlsx', 'dataBase64': base64.b64encode(body).decode()})
    j = r.get_json()
    chk(r.status_code == 200 and j['ok'] and j['opened'], '① 저장+열기 200')
    p1 = os.path.join(tmp, '보고서.xlsx')
    chk(os.path.exists(p1) and open(p1, 'rb').read() == body, '② 바이트 그대로 다운로드 폴더에')
    chk(opened == [p1], '③ 그 파일을 연결 프로그램으로')

    r = c.post('/file/save-open', json={'fileName': '보고서.xlsx', 'dataBase64': base64.b64encode(b'2').decode()})
    j = r.get_json()
    chk(j['name'] == '보고서 (1).xlsx' and open(p1, 'rb').read() == body, '④ 같은 이름은 덮어쓰지 않고 (1)')

    r = c.post('/file/save-open', json={'fileName': '..\\..\\evil/x:y.pdf', 'dataBase64': base64.b64encode(b'x').decode()})
    j = r.get_json()
    chk(j['ok'] and os.path.dirname(j['path']) == tmp and '/' not in j['name'] and '\\' not in j['name'] and ':' not in j['name'],
        '⑤ 경로 조각은 못 들어간다 — ' + j['name'])

    r = c.post('/file/save-open', json={'fileName': '', 'dataBase64': ''})
    chk(r.status_code == 400, '⑥ 빈 요청 400')

    def boom(p): raise OSError('no app')
    os.startfile = boom
    r = c.post('/file/save-open', json={'fileName': 'a.pdf', 'dataBase64': base64.b64encode(b'x').decode()})
    j = r.get_json()
    chk(j['ok'] and not j['opened'] and 'no app' in j['openError'], '⑦ 못 열어도 저장은 성공 + 이유')

    r = c.options('/file/save-open', headers={'Origin': 'http://localhost:8934', 'Access-Control-Request-Method': 'POST',
                                               'Access-Control-Request-Headers': 'content-type'})
    chk(r.status_code in (200, 204) and 'POST' in (r.headers.get('Access-Control-Allow-Methods') or ''), '⑧ CORS 프리플라이트')
finally:
    if real_startfile: os.startfile = real_startfile
    shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
