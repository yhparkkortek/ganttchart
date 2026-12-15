# -*- coding: utf-8 -*-
"""문서번호로 결재 문서 찾기 — 조회 실패를 '문서 없음' 으로 말하지 않는지 (2026-12-16).
  python -I -X utf8 tests/test_gw_find_doc.py
진짜 gw_bridge._find_doc_by_num·approval_read·approval_doclist 와 /gw/approval/copy 라우트. 가짜는 그룹웨어 왕복(gw_get) 하나.
그룹웨어에 요청 0건."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import gw_bridge as g
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('✗', m)
g.time.sleep = lambda s: None
calls = []
def fake(script):
    calls.clear()
    def _get(path, timeout=45):
        calls.append(path)
        n = (len(calls) - 1) // len(g._APPR_BOXES)          # 몇 번째 전체 조회인가
        r = script[min(n, len(script) - 1)]
        if isinstance(r, Exception): raise r
        box = path.split('/doclist/')[1].split('/')[0]
        return {'data': r if box == 'draft' else [], 'page': {'total': 0}}
    g.gw_get = _get
D = lambda n, i: {'documentId': i, 'docNum': n, 'title': 't', 'formName': 'f'}
def msg(num):
    try: return g._find_doc_by_num(num)
    except RuntimeError as e: return str(e)
N = len(g._APPR_BOXES); down = RuntimeError('HTTP 401')
fake([[D('RD3-2610-039', 7)]]); ok(msg('RD3-2610-039')['id'] == 7 and len(calls) == N, '있는 문서 — 조회 한 번')
fake([down, [D('RD3-2610-039', 7)]]); r = msg('RD3-2610-039'); ok(isinstance(r, dict) and r['id'] == 7, '한 번 실패해도 다시 조회해 찾는다')
fake([down]); r = msg('RD3-2610-039'); ok('조회가 실패' in r and '찾지 못했습니다' not in r and '401' in r, '계속 실패하면 조회 실패라고: %s' % r); ok(len(calls) == 2 * N, '다시 조회는 한 번만')
fake([[]]); r = msg('RD3-2610-039'); ok('찾지 못했습니다' in r and len(calls) == N, '정말 없으면 없다고(다시 조회 안 함)')
fake([[D('RD3-2610-0391', 8), D('RD3-2610-039', 7)]]); ok(msg('rd3-2610-039')['id'] == 7, '번호가 같은 것을 고른다(첫 줄 아님)')
fake([[D('RD3-2610-039', 7)]]); ok(msg('2610-039')['id'] == 7, '일부만 적어도 하나뿐이면')
fake([[D('RD3-2610-039', 7), D('RD2-2610-039', 8)]]); ok('찾지 못했습니다' in str(msg('2610-039')), '일부만 적었고 둘이면 집지 않는다')
# 사람이 지나는 길: 확인 버튼 → POST /gw/approval/copy
import kortek_backend as kb
fake([down]); j = kb.app.test_client().post('/gw/approval/copy', json={'docNum': 'RD3-2610-039'}).get_json()
ok(j and not j.get('ok') and '조회가 실패' in str(j.get('message')), '복사 라우트 답: %s' % j)
print('%d/%d' % (P, P + F)); sys.exit(1 if F else 0)
