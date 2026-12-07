# -*- coding: utf-8 -*-
"""⏳ 결재 대기함(box=todo/todoreception/todoviewer/upcoming) — 진짜 /gw/approval/doclist 라우트로 (2026-12-07)

    python tests/test_approval_wait_boxes.py          # 가짜 그룹웨어(gw_get 경계 하나)로
    python tests/test_approval_wait_boxes.py --live   # 로그인된 그룹웨어로 읽기만(조회 4회)

가짜는 gw_bridge.gw_get 하나뿐 — 경로·인자 조립, 모양(_appr_shape)·myTurn, 라우트는 진짜.
⚠️ 백엔드 5000 프로세스는 건드리지 않는다(app.test_client()).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

import gw_bridge
import kortek_backend

ok = bad = 0


def chk(cond, msg):
    global ok, bad
    if cond:
        ok += 1
    else:
        bad += 1
        print('FAIL', msg)


live = '--live' in sys.argv
calls = []
if not live:
    def fake_gw_get(path, timeout=60):
        calls.append(path)
        if 'property=' in path:
            raise RuntimeError('HTTP 500 (property 금지)')
        doc = {'documentId': 9001, 'docNum': 'RD3-2612-001', 'formName': 'E.C.O', 'title': '[ECO] 합성 문서',
               'docStatusName': '진행중', 'drafterName': '홍길동', 'currentActivityUsers': '박용훈'}
        return {'data': [doc], 'page': {'total': 1}}
    gw_bridge.gw_get = fake_gw_get

c = kortek_backend.app.test_client()
for box, name in [('todo', '결재 대기함'), ('todoreception', '수신 대기함'),
                  ('todoviewer', '참조/열람 대기함'), ('upcoming', '결재 예정함')]:
    r = c.get('/gw/approval/doclist?box=%s&limit=5' % box).get_json()
    chk(r.get('ok') is True, '%s ok — %s' % (box, r.get('message')))
    chk(r.get('boxName') == name, '%s boxName %r' % (box, r.get('boxName')))
    chk(isinstance(r.get('docs'), list), '%s docs list' % box)
    for d in r.get('docs') or []:
        chk(d.get('myTurn') is (box != 'upcoming'), '%s myTurn %r' % (box, d.get('myTurn')))
        chk(bool(d.get('url', '').endswith('/%s' % d.get('id'))), '%s url' % box)
    print('  %s: %s건 (total %s)' % (box, r.get('count'), r.get('total')))

if not live:
    chk(len(calls) == 4, 'gw 호출 4회 (%d)' % len(calls))
    chk(any(p.startswith('/api/approval/todo/all?') for p in calls), 'todo 경로')
    chk(any(p.startswith('/api/approval/upcoming?') for p in calls), 'upcoming 경로(/all 없음)')
    chk(all('offset=5' in p for p in calls), 'limit → offset')
    # 기존 문서함은 그대로
    calls.clear()
    r = c.get('/gw/approval/doclist?box=approve&limit=3').get_json()
    chk(r.get('ok') is False and calls and 'doclist/approve' in calls[0], '기존 approve 경로 그대로(가짜가 property 로 500)')
    r = c.get('/gw/approval/doclist?box=nope').get_json()
    chk(r.get('ok') is False and 'todo' in (r.get('message') or ''), '모르는 box 안내에 대기함 이름')

print('%d/%d' % (ok, ok + bad))
sys.exit(1 if bad else 0)
