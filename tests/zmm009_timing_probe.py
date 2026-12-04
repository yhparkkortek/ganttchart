# ⏱ ZMM009 보강 한 번(resolve_materials_via_zmm009)이 어디서 시간을 쓰는지 잰다 — 앱 코드 변경 없음, 읽기 전용.
# 사용: py -3-32 tests/zmm009_timing_probe.py <저장소 폴더> <코드파일(쉼표구분)> <개수> [시작위치]
#   예) py -3-32 tests/zmm009_timing_probe.py . codes.txt 40 0 > p40.json
# time.sleep 을 감싸 요청한 만큼 그대로 자되 위치·잔 시간을 기록하고(그 사이 = SAP/COM 작업),
# 주요 함수도 바깥에서 감싸 잰다. 결과 JSON 의 diag.rows 가 개수보다 크면 **자재 조건이 빠진 것**이다.
# ⚠️ 그 경우 저장위치 1000 전체(실측 33,858건)를 조회해 F8 하나가 몇 분(실측 392초) 걸린다 — SAP 세션이 그동안 묶인다.
# 측정 기록 → docs/sap-lookup.md "ZMM009 보강 — 묶음 크기별 실측 (2026-12-04)"
import sys, time, json, os
t_proc0 = time.perf_counter()
sys.path.insert(0, sys.argv[1])
import sap_bridge_32 as B
t_import = time.perf_counter() - t_proc0

events = []
_real_sleep = time.sleep
_last = [time.perf_counter()]

def _sleep(s):
    f = sys._getframe(1)
    now = time.perf_counter()
    events.append({'line': f.f_lineno, 'func': f.f_code.co_name, 'work_before': round(now - _last[0], 3), 'sleep': s})
    _real_sleep(s)
    _last[0] = time.perf_counter()
B.time.sleep = _sleep

timers = {}
def wrap(name):
    fn = getattr(B, name)
    def w(*a, **k):
        t = time.perf_counter()
        r = None
        try:
            r = fn(*a, **k); return r
        finally:
            if name == '_sap_select_alv_layout': timers.setdefault('layout_ret', []).append(repr(r)[:300])
            timers.setdefault(name, []).append(round(time.perf_counter() - t, 3))
    setattr(B, name, w)
for n in ('_get_sap_session', '_settle_tcode', '_find_by_id_substring', '_sap_select_alv_layout',
          '_zmm009_read_grid_rows', '_sap_find_grid', '_sap_close_stray_popups',
          '_set_windows_clipboard_text', '_clear_windows_clipboard'):
    wrap(n)

_off = int(sys.argv[4]) if len(sys.argv) > 4 else 0
codes = [c for c in open(sys.argv[2]).read().split(',') if c][_off:_off + int(sys.argv[3])]
t0 = time.perf_counter()
_last[0] = t0
rows = B.resolve_materials_via_zmm009(codes)
total = time.perf_counter() - t0
tail = round(time.perf_counter() - _last[0], 3)
print(json.dumps({'n': len(codes), 'rows': len(rows), 'import': round(t_import, 3), 'total': round(total, 3),
                  'sleep_sum': round(sum(e['sleep'] for e in events), 3),
                  'tail_after_last_sleep': tail, 'events': events, 'timers': timers,
                  'diag': {k: v for k, v in B._ZMM009_LAST_GRID_DIAG.items() if k != 'columns'}},
                 ensure_ascii=False))
