# -*- coding: utf-8 -*-
"""🗂 프로젝트 코드 조회 — 화면이 흐트러지면 한 번 더 열기 + SAP 작업은 한 번에 하나 (2026-12-15)
실행: py -3-32 -X utf8 tests/test_sap_project_code_open.py   ← SAP 없이 돈다(가짜는 COM 세션, 안쪽은 진짜 fetch_project_codes)"""
import os, subprocess, sys, time
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sys.path.insert(0, ROOT)
import sap_bridge_32 as B
R = []
def ok(c, m): R.append(bool(c)); print(('ok   ' if c else 'FAIL ') + m)
MSG = '제어 (비모달) 검색 도움말을 초기화할 수 없습니다.'
class N:
    Type, Changeable, caretPosition, Children = 'GuiCTextField', True, 0, None
    def __init__(s, S, p): s.__dict__.update(S=S, Id=p)
    @property
    def MessageType(s): return s.S.mt
    def __getattr__(s, k):
        if k in ('Text', 'text'): return s.S.text(s.Id)
        raise AttributeError(k)
    def __setattr__(s, k, v):
        if k == 'text': s.S.v[s.Id] = v
        else: s.__dict__[k] = v
    def setFocus(s): pass
    def close(s): s.S.pop = False
    def press(s): s.S.next()
    def sendVKey(s, k): s.S.key(s.Id, k)
class S:
    """bad 번째 진입까지는 초기화면에 메시지만 남긴다. 1건 히트면 목록 없이 값만 넣고 팝업이 닫힌다(실측 동작)."""
    Busy = False
    def __init__(s, bad, mt='S', enter_passes=False): s.bad, s.mt0, s.mt, s.ep = bad, mt, '', enter_passes; s.n = 0; s.scr = 100; s.tc = 'SESSION_MANAGER'; s.pop = False; s.v = {}; s.bar = ''
    @property
    def Info(s):
        class I: pass
        i = I(); i.Transaction, i.ScreenNumber, i.Program = s.tc, s.scr, 'X'; return i
    def findById(s, p):
        if p.startswith('wnd[1]') and not s.pop or p.startswith('wnd[2]') or p.startswith('wnd[3]') or p.startswith('wnd[4]'): raise Exception('x')
        if 'COBL-AUFNR' in p and s.scr != 521: raise Exception('x')
        return N(s, p)
    def text(s, p): return s.bar if p.endswith('sbar') else s.v.get(p, '')
    def next(s):
        s.n += 1
        if s.n <= s.bad: s.bar, s.mt = MSG, s.mt0
        else: s.scr, s.bar = 521, ''
    def key(s, p, k):
        ok_ = s.v.pop('wnd[0]/tbar[0]/okcd', None)
        if ok_: s.tc = ok_[2:] or 'SESSION_MANAGER'; s.scr = 500 if ok_ == '/nMB21' else 100; s.bar = ''; return
        if p == 'wnd[0]' and k == 0 and s.scr == 500 and s.ep: s.scr, s.bar = 521, ''
        if k == 4: s.pop = True
        if p == 'wnd[1]' and k == 0: s.pop = False; s.v['wnd[0]/usr/subBLOCK:SAPLKACB:1002/ctxtCOBL-AUFNR'] = 'G2610OB'
B._sap_searchhelp_field_by_keyword = lambda ses, w: N(ses, 'wnd[1]/fld')
B._find_all_by_id_substring = lambda c, sub, *a, **k: [N(c.S, 'wnd[0]/usr/subBLOCK:SAPLKACB:1002/ctxtCOBL-AUFNR')] if c.S.scr == 521 else []
def run(ses):
    B._get_sap_session = lambda *a, **k: ses
    try: return B.fetch_project_codes('G2610OB')
    except Exception as e: return {'ok': False, 'error': str(e)}
r = run(S(0)); ok(r.get('codes') == ['G2610OB'], '보통 때')
ses = S(1); r = run(ses); ok(r.get('codes') == ['G2610OB'] and ses.n == 2, '첫 진입이 그 메시지로 막혀도 다시 열어 찾는다 %s' % r.get('error', ''))
ses = S(1, enter_passes=True); r = run(ses); ok(r.get('codes') == ['G2610OB'] and ses.n == 1, '안내 메시지는 Enter 로 넘긴다')
ses = S(9, mt='E'); r = run(ses); ok(not r['ok'] and ses.n == 2 and MSG in r['error'] and '화면:' in r['error'] and 'bwart' not in r['error'], '끝내 안 되면 두 번만 하고 상태바·화면을 말한다')
# 잠금 — 진짜 다른 프로세스와(시험 전용 이름이라 실제 SAP 작업과 안 부딪힌다)
B.SAP_LOCK_POLICY['name'] = 'Local\\kortek_sap_bridge_test'
import tempfile; B._sap_busy_file = lambda: os.path.join(tempfile.gettempdir(), 'kortek_busy_test.txt')
code = ("import sys,time;sys.path.insert(0,%r);import sap_bridge_32 as B,os,tempfile;B.SAP_LOCK_POLICY['name']='Local\\\\kortek_sap_bridge_test';"
        "B._sap_busy_file=lambda:os.path.join(tempfile.gettempdir(),'kortek_busy_test.txt');h,e=B._sap_lock_acquire('create_reservation');print('got',flush=True);time.sleep(3)") % ROOT
pr = subprocess.Popen([sys.executable, '-X', 'utf8', '-c', code], stdout=subprocess.PIPE); pr.stdout.readline()
h, e = B._sap_lock_acquire('fetch_project_codes', 0.3); ok(h is None and 'MB21 예약 만들기' in e, '겹치면 무엇이 도는지 말한다: ' + e)
h, e = B._sap_lock_acquire('dump_screen_tree', 0.3); ok(e == '', '덤프는 기다리지 않는다')
h, e = B._sap_lock_acquire('fetch_project_codes', 10); ok(h is not None and not e, '앞 작업이 끝나면 이어서 돈다')
print('PASS %d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
