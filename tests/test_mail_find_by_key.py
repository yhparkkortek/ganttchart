# -*- coding: utf-8 -*-
"""📧 이름이 겹친 메일 원본을 열쇠로 정확히 여는지 — `python -I -X utf8 tests/test_mail_find_by_key.py`
가짜는 보관 폴더 위치 하나(임시 폴더), 라우트는 진짜(app.test_client). 돌고 있는 백엔드는 안 건드린다."""
import os, sys, tempfile, time, hashlib
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kortek_backend as kb
P = [0, 0]
def ok(c, m):
    P[0 if c else 1] += 1; print(('✅ ' if c else '❌ ') + m)
root = tempfile.mkdtemp(prefix='mailkey_'); stage = os.path.join(root, kb.DOCSTORE_MAIL_STAGE); proj = os.path.join(root, 'PROJ')
os.makedirs(stage); os.makedirs(proj)
kb._docstore_load = lambda: {}; kb._docstore_mail_root = lambda cfg: root; kb._docstore_mail_stage_dir = lambda cfg: stage
K = lambda mid: hashlib.sha1(('mid|' + mid).encode()).hexdigest()[:16]
FN = '20261201_Re: Re: 샘플 일정 문의드립.eml'; T0 = time.time() - 9000
def put(folder, i, tail=True):
    mid = '<m%d@example.com>' % i
    raw = ('Message-ID: %s\r\nFrom: a%d@example.com\r\nSubject: s\r\nDate: Tue, 01 Dec 2026 0%d:0%d:00 +0900\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="b"\r\n\r\n'
           '--b\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nbody-%d\r\n--b\r\nContent-Type: text/plain; name="f%d.txt"\r\nContent-Disposition: attachment; filename="f%d.txt"\r\n\r\nfile-%d\r\n--b--\r\n' % (mid, i, i, i, i, i, i, i)).encode()
    n = '%s__%08x%s.eml' % (kb._mail_stage_key(FN), i, '__k' + K(mid)[:8] if tail else '')
    p = os.path.join(folder, n); open(p, 'wb').write(raw); os.utime(p, (T0 + i * 100,) * 2); return K(mid), n
k1, n1 = put(proj, 1); k2, n2 = put(stage, 2); k3, n3 = put(proj, 3, tail=False); k4, n4 = put(proj, 4)
c = kb.app.test_client(); get = lambda u, **q: c.get(u, query_string=dict(fileName=FN, **q))
for i, k in ((1, k1), (2, k2), (3, k3), (4, k4)):
    j = get('/doc/mail-parse', key=k).get_json(); ok(j.get('ok') and 'body-%d' % i in j['body'], '%d번 메일은 제 글로 열림' % i + (' (꼬리 없는 옛 보관본)' if i == 3 else ''))
ok(b'file-1' in get('/doc/mail-attach', key=k1, idx=0).data, '첨부도 그 메일 것')
ok(b'body-2' in get('/doc/mail-open', key=k2).data, '원본 받기도 그 메일 것')
r = get('/doc/mail-parse', key='0' * 16); ok(r.status_code == 404, '맞는 원본이 없으면 다른 메일을 주지 않고 없다고 답함')
ok('body-4' in get('/doc/mail-parse').get_json()['body'], '열쇠를 안 보내는 옛 화면은 예전처럼 최신 하나')
a = c.post('/doc/mail-assign', json={'fileName': FN, 'key': 'f' * 16, 'project': 'OTHER'}).get_json(); ok(a.get('reason') == 'not_staged' and os.path.exists(os.path.join(stage, n2)), '열쇠가 다른 메일은 프로젝트로 옮기지 않음')
a = c.post('/doc/mail-assign', json={'fileName': FN, 'key': k2, 'project': 'OTHER'}).get_json(); ok(a.get('moved') and a['name'] == n2, '열쇠가 맞으면 그 메일을 옮김')
k5, n5 = put(stage, 5, tail=False); a = c.post('/doc/mail-assign', json={'fileName': FN, 'key': k5, 'project': 'OTHER'}).get_json(); ok(a.get('moved') and a['name'] == n5, '꼬리 없는 옛 보관본도 확인하고 옮김')
import shutil; shutil.rmtree(root)
print('%d/%d' % (P[0], sum(P))); sys.stdout.flush(); os._exit(1 if P[1] else 0)
