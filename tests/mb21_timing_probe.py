# -*- coding: utf-8 -*-
"""⏱ 계정대체(MB21 → ZMM019) 구간별 시간 재기 — **저장·출력은 하지 않는다**(2026-12-15).
실행: py -3-32 -X utf8 tests/mb21_timing_probe.py <오더> <코스트센터> [예약번호]
SAP 이 **첫 화면(Easy Access)** 이고 앱의 SAP 작업이 안 돌 때만 돈다 —
2026-12-15 에 MB21 에서도 돌게 했다가 사용자의 예약 생성과 부딪혀 그 예약을 날렸다. 끝나면 /n 으로 빠진다."""
import os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import sap_bridge_32 as B

def bridge_running():
    import subprocess
    o = subprocess.run(['powershell', '-NoProfile', '-c', "(Get-CimInstance Win32_Process | ? { $_.Name -match '^(py|python)' -and $_.CommandLine -match 'sap_bridge_32.py' }).Count"],
                       capture_output=True, text=True).stdout.strip()
    return o not in ('', '0')

order, kostl = sys.argv[1], sys.argv[2]
rs = sys.argv[3] if len(sys.argv) > 3 else ''
s = B._get_sap_session()
tc = str(s.Info.Transaction)
print('지금 화면:', B._sap_screen_info(s))
if tc not in ('SESSION_MANAGER', 'S000') or bridge_running() or B._sap_open_popups(s):
    print('사람이 쓰는 중일 수 있어 그만둡니다'); sys.exit(1)

def T(name, fn):
    t = time.time()
    try: r = fn()
    except Exception as e: r = 'ERR %s' % str(e)[:120]
    print('%-34s %7.0f ms  %s' % (name, (time.time() - t) * 1000, r if isinstance(r, (str, int, bool)) else ''))
    return r

def go(tcode):
    s.findById('wnd[0]/tbar[0]/okcd').text = '/n' + tcode
    s.findById('wnd[0]').sendVKey(0)
    return B._sap_screen_no(s)

try:
    T('MB21 이동(반환 직후 화면)', lambda: go('MB21'))
    w = s.findById('wnd[0]')
    T('500 트리 훑기 RSDAT', lambda: len(B._find_all_by_id_substring(w, 'RM07M-RSDAT')))
    for f, v in (('RM07M-RSDAT', time.strftime('%Y%m%d')), ('RM07M-BWART', '907'), ('RM07M-WERKS', '1000')):
        def _d(f=f, v=v): s.findById('wnd[0]/usr/ctxt' + f).text = v; return 'ok'
        T('500 바로 ' + f, _d)
    def nxt(): s.findById('wnd[0]/tbar[1]/btn[7]').press(); return B._sap_screen_no(s)
    T('btn7 → 521(반환 직후 화면)', nxt)
    w = s.findById('wnd[0]')
    T('521 트리 훑기 COBL-KOSTL', lambda: len(B._find_all_by_id_substring(w, 'COBL-KOSTL')))
    T('521 트리 훑기 WEMPF', lambda: len(B._find_all_by_id_substring(w, 'WEMPF')))
    T('521 트리 첫 매치 COBL_MORE', lambda: bool(B._find_by_id_substring(w, 'btnCOBL_MORE')))
    blk = 'wnd[0]/usr/subBLOCK:SAPLKACB:1002/'
    def k(): s.findById(blk + 'ctxtCOBL-KOSTL').text = kostl; s.findById(blk + 'ctxtCOBL-AUFNR').text = order; return 'ok'
    T('521 바로 코스트센터·오더', k)
    def wf(): return str(s.findById('wnd[0]/usr/txtRKPF-WEMPF').Type)
    T('521 바로 수령인 칸', wf)
    def ent(): s.findById('wnd[0]').sendVKey(0); return B._sap_screen_no(s) + ' / ' + B._sap_status_text(s)
    T('521 Enter(반환 직후)', ent)
    def more(): s.findById(blk + 'btnCOBL_MORE').press(); return str(B._sap_open_popups(s))
    T('기타 버튼 → 팝업(반환 직후)', more)
    def pv(): s.findById('wnd[1]/usr/subBLOCK1:SAPLKACB:9999/ctxtCOBL-YYDEVTYPE').text = 'P01'; s.findById('wnd[1]/tbar[0]/btn[0]').press(); return str(B._sap_open_popups(s))
    T('목적 입력 + ✓(반환 직후)', pv)
    def rowf(): return str(s.findById('wnd[0]/usr/sub:SAPMM07R:0521/ctxtRESB-MATNR[0,7]').Type)
    T('품목 첫 칸', rowf)
    T('521 트리 첫 매치 txtRESB-SGTXT', lambda: str(B._find_by_id_substring(s.findById('wnd[0]'), 'txtRESB-SGTXT') is not None))
    T('MB23 이동(저장 없이 빠짐)', lambda: go('MB23'))
    if rs:
        T('ZMM019 이동', lambda: go('ZMM019'))
        def q():
            s.findById('wnd[0]/usr/txtRSNUM-LOW').text = rs
            s.findById('wnd[0]/usr/ctxtRSDAT-LOW').text = ''
            s.findById('wnd[0]/usr/radR_ALL').select()
            s.findById('wnd[0]/tbar[1]/btn[8]').press()
            return B._sap_screen_no(s)
        T('ZMM019 F8(반환 직후)', q)
        g = T('그리드 찾기', lambda: B._sap_find_grid(s.findById('wnd[0]')))
        T('행 수', lambda: int(g.RowCount))
        T('표 통째 읽기', lambda: str(B._sap_dump_grid(g))[:700])
finally:
    try: B._sap_close_stray_popups(s)
    except Exception: pass
    go('')
    print('끝 화면:', B._sap_screen_info(s))
