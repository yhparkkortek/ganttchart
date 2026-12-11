# -*- coding: utf-8 -*-
"""📬 /fetch-mail 새 메일만 받기(sinceUid) 검증 (2026-12-11)

자동수집이 매번 오늘 메일 전체를 본문까지 다시 받던 것(6~21초)을 "지난번 처리 끝 UID 이후만" 받게 했다.
가짜는 **경계 하나** — imaplib.IMAP4_SSL(메일 서버). 라우트·_fetch_mail_imap·_mail_parse_entry 는 진짜 코드가 돈다.

    python -I tests/test_mail_since_uid.py
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kortek_backend as bk   # noqa: E402

PASS, FAIL = [], []
def check(name, cond, detail=''):
    (PASS if cond else FAIL).append(name)
    print(('  ok  ' if cond else '  FAIL') + ' ' + name + (('  — ' + str(detail)) if detail and not cond else ''))

def eml(n, day='11'):
    return ('From: A <a@example.com>\r\nTo: me@example.com\r\nSubject: mail %d\r\n'
            'Date: Thu, %s Dec 2026 10:%02d:00 +0900\r\nMessage-ID: <m%d@example.com>\r\n\r\nbody %d\r\n' % (n, day, n, n, n)).encode()

class FakeImap:
    UV = b'777'
    BOX = {}          # uid -> raw
    FAIL_UIDS = set()
    FETCHED = []
    def __init__(self, host, port, timeout=None): pass
    def login(self, u, p): return ('OK', [b''])
    def select(self, box, readonly=False): return ('OK', [str(len(self.BOX)).encode()])
    def response(self, code):
        return (code, [self.UV]) if code == 'UIDVALIDITY' else (code, [None])
    def uid(self, cmd, *args):
        if cmd == 'SEARCH':
            return ('OK', [b' '.join(str(u).encode() for u in sorted(self.BOX))])
        if cmd == 'FETCH':
            u = int(args[0]); FakeImap.FETCHED.append(u)
            if u in self.FAIL_UIDS: raise RuntimeError('net')
            return ('OK', [(b'1 (BODY[] {n}', self.BOX[u]), b')'])
        raise AssertionError(cmd)
    def close(self): pass
    def logout(self): pass

bk.imaplib.IMAP4_SSL = FakeImap
bk._docstore_mail_stage_dir = lambda: None

def post(extra):
    FakeImap.FETCHED = []
    req = {'mailUser': 'me@example.com', 'mailPw': 'x', 'startDate': '2026-12-11', 'endDate': '2026-12-11'}
    req.update(extra)
    with bk.app.test_client() as c:
        r = c.post('/fetch-mail', json=req)
    return json.loads(r.data.decode('utf-8'))

FakeImap.BOX = {101: eml(1), 102: eml(2), 103: eml(3)}

print('\n[1] 처음(기억 없음) — 오늘 전체, 끝 UID 를 알려 준다')
d = post({})
check('성공', d.get('status') == 'success', d)
check('3통 받음', d.get('count') == 3, d.get('count'))
check('uidValidity 777', d.get('uidValidity') == '777', d.get('uidValidity'))
check('maxUid 103', d.get('maxUid') == 103, d.get('maxUid'))
check('거르지 않았음 표시', d.get('uidFiltered') is False, d.get('uidFiltered'))

print('\n[2] 기억한 UID 이후만')
FakeImap.BOX[104] = eml(4)
d = post({'sinceUid': 103, 'uidValidity': '777'})
check('새 메일 1통만', d.get('count') == 1 and d['data'][0]['subject'] == 'mail 4', [x.get('subject') for x in d.get('data', [])])
check('서버에서 본문도 1통만 받음', FakeImap.FETCHED == [104], FakeImap.FETCHED)
check('maxUid 104', d.get('maxUid') == 104, d.get('maxUid'))
check('거름 표시', d.get('uidFiltered') is True)

print('\n[3] 새 메일 없음 — 0통, maxUid 는 그대로')
d = post({'sinceUid': 104, 'uidValidity': '777'})
check('0통', d.get('count') == 0 and FakeImap.FETCHED == [], (d.get('count'), FakeImap.FETCHED))
check('maxUid 104 유지', d.get('maxUid') == 104, d.get('maxUid'))

print('\n[4] UIDVALIDITY 가 다르면 기억을 안 믿고 전부')
d = post({'sinceUid': 104, 'uidValidity': '555'})
check('4통 전부', d.get('count') == 4, d.get('count'))
check('거르지 않음', d.get('uidFiltered') is False)

print('\n[5] 받다가 실패한 메일이 있으면 그 앞까지만 끝냈다고 한다')
FakeImap.BOX[105] = eml(5); FakeImap.BOX[106] = eml(6); FakeImap.FAIL_UIDS = {105}
d = post({'sinceUid': 104, 'uidValidity': '777'})
check('받은 건 106 하나', [x.get('subject') for x in d.get('data', [])] == ['mail 6'], [x.get('subject') for x in d.get('data', [])])
check('maxUid 104 — 다음에 105부터 다시', d.get('maxUid') == 104, d.get('maxUid'))
check('실패 수 표시', d.get('uidFailed') == 1, d.get('uidFailed'))
FakeImap.FAIL_UIDS = set()

print('\n[6] 옛 프런트(sinceUid 안 보냄)는 예전과 같다')
d = post({'maxCount': 500})
check('6통 전부', d.get('count') == 6, d.get('count'))

print('\n[7] POP3 경로엔 UID 정보를 안 싣는다')
bk._fetch_mail_pop3 = lambda *a, **k: []
d = post({'protocol': 'pop3', 'sinceUid': 104, 'uidValidity': '777'})
check('pop3', d.get('proto') == 'pop3' and 'maxUid' not in d and 'uidValidity' not in d, d)

print('\n%d/%d' % (len(PASS), len(PASS) + len(FAIL)))
sys.exit(1 if FAIL else 0)
