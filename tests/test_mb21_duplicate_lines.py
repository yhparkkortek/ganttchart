# -*- coding: utf-8 -*-
"""🧺 MB21 예약 생성 — 같은 자재 여러 줄·지난 번호를 새 번호로 알던 것 (2026-12-15)
실행: py -3-32 -X utf8 tests/test_mb21_duplicate_lines.py   ← SAP 없이 돈다. 가짜는 SAP COM 세션 하나, 안쪽은 진짜 create_reservation."""
import os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import sap_bridge_32 as B
R = []
def ok(c, m): R.append(bool(c)); print(('ok   ' if c else 'FAIL ') + m)
tmp = tempfile.mkdtemp()
B._MB21_LAST_RSNUM_FILE = os.path.join(tmp, 'known.json'); B._RSV_PDF_OUT_DIR = os.path.join(tmp, 'pdf'); os.makedirs(B._RSV_PDF_OUT_DIR)

class Node:
    def __init__(s, sess, path): s.__dict__.update(_s=sess, Id=path, Type='GuiCTextField', Changeable=True, caretPosition=0, MessageType='', Children=None)
    def __getattr__(s, k):
        if k in ('text', 'Text'): return s._s.get(s.Id)
        raise AttributeError(k)
    def __setattr__(s, k, v):
        if k in ('text', 'Text'): s._s.put(s.Id, v)
        else: s.__dict__[k] = v
    def findById(s, p): return s._s.findById(s.Id + '/' + p)
    def setFocus(s): pass
    def press(s): s._s.press(s.Id)
    def sendVKey(s, k): s._s.vkey(s.Id, k)
    def close(s): s._s.popup = False

class SAP:
    """MB21 흉내: 500 → 521 → 저장하면 사유 없는 줄의 510 을 보여 주고, 다 차면 저장하고 500 으로."""
    Busy = False
    def __init__(s, fail_save=False, hijack=False, qty_fmt='%s.000', order=None):
        s.scr, s.tc, s.popup, s.v, s.rows, s.cur, s.saved = '100', 'SESSION_MANAGER', False, {}, [], None, None
        s.fail, s.hijack, s.fmt, s.order, s.last, s.saves = fail_save, hijack, qty_fmt, order, '3003854', 0
    @property
    def Info(s):
        class I: pass
        i = I(); i.Transaction, i.ScreenNumber, i.Program = s.tc, int(s.scr), 'X'; return i
    def has(s, p):
        if p in ('wnd[0]', 'wnd[0]/sbar', 'wnd[0]/tbar[0]/okcd'): return True
        if p.startswith('wnd[1]'): return s.popup
        if p.startswith('wnd['): return p.startswith('wnd[0]')
        if 'RKPF-WEMPF' in p or 'subBLOCK' in p or 'sub:SAPMM07R' in p: return s.scr == '521'
        if 'usr/txtRESB' in p or 'usr/ctxtRESB' in p: return s.scr == '510'
        if 'RM07M-' in p: return s.scr == '500'
        return 'tbar' in p
    def findById(s, p):
        if not s.has(p): raise Exception('not found ' + p)
        return Node(s, p)
    def get(s, p):
        if p.endswith('sbar') or p == 'wnd[0]': return ''
        if p.endswith('RM07M-RSNUM'): return s.last if s.tc == 'MB23' else ''
        if s.scr == '510':
            r = s.rows[s.cur]
            if 'MATNR' in p: return r['m'].zfill(18)
            if 'ERFMG' in p: return s.fmt % r['q']
            if 'SGTXT' in p: return r.get('t', '')
        return s.v.get(p, '')
    def put(s, p, v):
        if 'SGTXT' in p: s.rows[s.cur]['t'] = v
        s.v[p] = v
    def press(s, p):
        if p.endswith('tbar[1]/btn[7]'): s.scr = '521'
        if 'COBL_MORE' in p: s.popup = True
        if p.startswith('wnd[1]'): s.popup = False
    def vkey(s, p, k):
        if k == 0 and s.v.get('wnd[0]/tbar[0]/okcd'):
            s.tc = s.v.pop('wnd[0]/tbar[0]/okcd')[2:]; s.scr = '500'; return
        if k == 0 and s.scr == '521' and not s.rows:
            i = 0
            while ('wnd[0]/usr/sub:SAPMM07R:0521/ctxtRESB-MATNR[%d,7]' % i) in s.v:
                b = 'wnd[0]/usr/sub:SAPMM07R:0521/'
                s.rows.append({'m': s.v[b + 'ctxtRESB-MATNR[%d,7]' % i], 'q': s.v[b + 'txtRESB-ERFMG[%d,26]' % i]}); i += 1
        if k == 11:
            s.saves += 1
            if s.hijack: s.tc = 'ZMM019'; s.scr = '1000'; return
            idx = s.order or range(len(s.rows))
            todo = [i for i in idx if not s.rows[i].get('t')]
            if todo: s.cur = todo[0]; s.scr = '510'; return
            s.scr = '500'
            if not s.fail: s.saved = [dict(r) for r in s.rows]; s.last = '3003860'

def run(sap, items):
    B._get_sap_session = lambda *a, **k: sap
    try: return B.create_reservation(items, bwart='907', order_number='G2610OB', cost_center='1008E030', wempf='x', purpose='P01', rsdat='20261216')
    except Exception as e: return {'ok': False, 'error': str(e)}
it = lambda m, q, t: {'matnr': m, 'qty': q, 'unit': 'EA', 'sgtxt': t}
DUP = [it('502572', '4', 'USA'), it('502572', '2', 'KOREA'), it('111111', '1', 'ETC')]

s = SAP(); r = run(s, DUP)
ok(r.get('ok') and r.get('rsnum') == '3003860', '같은 자재 두 줄 + 다른 자재 → 새 예약번호 %s' % (r.get('rsnum') or r.get('error')))
ok([(x['m'], x['q'], x['t']) for x in s.saved or []] == [('502572', '4', 'USA'), ('502572', '2', 'KOREA'), ('111111', '1', 'ETC')], '줄마다 제 사유가 들어갔다')
ok(not r.get('textWarning') and not r.get('purposeWarning') and r.get('timing'), '경고 없음 · 구간 시간 있음 %s' % r.get('timing'))
os.remove(B._MB21_LAST_RSNUM_FILE)
s = SAP(order=[2, 1, 0]); r = run(s, DUP)
ok(r.get('ok') and {(x['q'], x['t']) for x in s.saved} == {('4', 'USA'), ('2', 'KOREA'), ('1', 'ETC')}, 'SAP 이 거꾸로 물어도 수량으로 짝을 찾는다')
os.remove(B._MB21_LAST_RSNUM_FILE)
s = SAP(); r = run(s, [it('502572', '4', 'A'), it('502572', '4', 'B')])
ok(r.get('ok') and sorted(x['t'] for x in s.saved) == ['A', 'B'], '수량까지 같아도 사유 둘이 하나씩')
os.remove(B._MB21_LAST_RSNUM_FILE)
s = SAP(qty_fmt='??%s'); r = run(s, DUP)
ok(r.get('ok') and '502572' in r.get('textWarning', ''), '수량을 못 읽으면 순서대로 넣고 알린다')
os.remove(B._MB21_LAST_RSNUM_FILE)
open(os.path.join(B._RSV_PDF_OUT_DIR, '3003854.pdf'), 'w').close()
r = run(SAP(fail_save=True), DUP)
ok(not r.get('ok') and '지난 예약번호' in r.get('error', ''), '저장이 안 됐는데 지난 번호만 나오면 실패로 말한다')
s = SAP(hijack=True); r = run(s, DUP)
ok(not r.get('ok') and 'ZMM019' in r.get('error', '') and s.saves == 1, '다른 작업이 화면을 옮기면 거기에 저장을 더 보내지 않는다')
print('PASS %d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
