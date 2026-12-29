# 그룹웨어 메일 목록 — 낱말 검색에서 같은 쪽이 되풀이될 때 겹치지 않는가 (가짜는 그룹웨어 왕복 _mail_post 하나)
# 실행: py -3 tests/test_gw_mail_paging.py
import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import gw_bridge as gw  # noqa: E402

ok = bad = 0
NOW = datetime.datetime.now(datetime.timezone.utc)


def check(name, cond):
    global ok, bad
    ok, bad = (ok + 1, bad) if cond else (ok, bad + 1)
    print(('  ok   ' if cond else '  FAIL ') + name)


def mail(i, days=1):
    return {'id': i, 'subject': 'm%s' % i, 'folderName': 'Inbox',
            'dateUtc': (NOW - datetime.timedelta(days=days)).strftime('%Y-%m-%dT%H:%M:%S')}


def run(pages, **kw):
    calls = []

    def fake(path, body, timeout=60):
        calls.append(body['page'])
        return {'data': {'total': 99, 'messageList': pages(body['page'])}}
    gw._mail_post = fake
    since = (NOW - datetime.timedelta(days=30)).strftime('%Y-%m-%d')
    return gw.mail_recent(date_from=since, **kw), calls


r, c = run(lambda p: [mail(1), mail(2)], keyword='x', limit=30)
check('한 쪽뿐인 검색 결과는 2통 그대로', r['count'] == 2)
check('같은 쪽이 오면 거기서 멈춘다(왕복 2번)', c == [1, 2])

r, c = run(lambda p: [mail(p * 10 + k) for k in range(5)] if p <= 3 else [], limit=80)
check('여러 쪽은 모두 받는다(15통)', r['count'] == 15 and len({m['id'] for m in r['mails']}) == 15)

r, c = run(lambda p: [mail(1), mail(2), mail(2 + p)] if p <= 4 else [], limit=80)
check('쪽마다 조금 겹쳐도 새 것은 받는다(6통)', r['count'] == 6)

r, c = run(lambda p: [mail(p, days=1 if p < 3 else 60)], limit=80)
check('기간 밖이 나오면 멈춘다', r['count'] == 2 and c == [1, 2, 3])

check('끝까지 봤으면 잘렸다고 하지 않는다', r['truncated'] is False)

r, c = run(lambda p: [mail(p * 100 + k) for k in range(80)], limit=99999)
check('상한에서 멈추면 잘렸다고 알린다(40쪽)', r['truncated'] is True and len(c) == 40)

r, c = run(lambda p: [mail(p * 100 + k, days=p) for k in range(80)] if p <= 20 else [], limit=99999)
check('1,200통보다 앞도 받는다', r['count'] == 1600 and r['truncated'] is False)

print('%d/%d' % (ok, ok + bad))
sys.exit(1 if bad else 0)
