# 기안 복사 — 여러 줄 표·체크박스 그대로 (2026-12-10 사용자 신고 "행 추가 안된 것 같은데")
# 사용: py -3.11 -X utf8 tests/test_approval_copy_rows.py
# 가짜는 경계만: eval_in_gw(페이지 JS)·click_in_gw(진짜 마우스)·gw_window_state. HTML 은 합성(실제 문서를 저장소에 넣지 않는다).
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import gw_bridge as g

ok = fail = 0
def check(cond, msg):
    global ok, fail
    if cond: ok += 1
    else:
        fail += 1; print('✗', msg)

HTML = '''
<table class="detailSection" id="dynamic_table1"><tbody>
<tr><td><a id="plus1">행추가</a><a id="minus1">행삭제</a></td></tr>
<tr><td class="subjectColumn">Item Code</td></tr>
<tr class="copyRow1"><td><span data-type="text" data-id="editorForm_22" data-value="111111"></span></td>
  <td><span data-type="checkbox" data-id="editorForm_28_정식승인" style="display: none;">정식승인</span>
      <span data-type="checkbox" data-id="editorForm_29_가승인" data-select-option="true">가승인</span></td></tr>
<tr class="copiedRow"><td><span data-type="text" data-id="1_2" data-value="222222"></span></td>
  <td><span data-type="checkbox" data-id="1_8_정식승인" style="display: none;">정식승인</span>
      <span data-type="checkbox" data-id="1_9_가승인">가승인</span></td>
  <td><span data-type="select" data-id="1_13" data-value="R8"></span></td></tr>
<tr class="copiedRow"><td><span data-type="text" data-id="2_2" data-value="333333"></span></td>
  <td><span data-type="checkbox" data-id="2_8_정식승인">정식승인</span>
      <span data-type="checkbox" data-id="2_9_가승인" style="display:none">가승인</span></td></tr>
</tbody></table>
<table class="detailSection" id="dynamic_table2"><tbody>
<tr class="copyRow2"><td><span data-type="text" data-id="editorForm_40" data-value=""></span></td></tr>
</tbody></table>
'''

# ① 읽기
ck, rp = g._apv_rows_checks(HTML)
check(ck == {'editorForm_28_정식승인': False, 'editorForm_29_가승인': True}, '첫 줄 체크 상태(꺼진 것은 display:none) %r' % ck)
check(len(rp) == 1 and rp[0]['table'] == 'dynamic_table1' and rp[0]['plus'] == 'plus1', '둘째 줄이 있는 표만 %r' % rp)
rows = rp[0]['rows'] if rp else []
check(len(rows) == 2, '둘째 줄부터 2줄')
check(rows and rows[0] == {'2': '222222', '8_정식승인': False, '9_가승인': True, '13': 'R8'}, '줄 1 칸 %r' % (rows[:1],))
check(len(rows) > 1 and rows[1] == {'2': '333333', '8_정식승인': True, '9_가승인': False}, '줄 2 칸 %r' % (rows[1:2],))
check(g._apv_rows_checks('') == ({}, []), '빈 HTML')
fv = g._apv_first_row_vals(HTML)
check(fv == {'editorForm_22': '111111', 'editorForm_40': ''}, '여러 줄 표 첫 줄 값은 id 로 %r' % fv)

# ② [행추가] — 누를 때마다 줄이 하나 느는 가짜 페이지
state = {'rows': 0, 'clicks': 0, 'grow': True}
def fake_eval(js, timeout=30):
    if 'copiedRow' in js:
        return state['rows']
    if 'getBoundingClientRect' in js:
        return {'x': 10, 'y': 20}
    return None
def fake_click(x, y, timeout=30):
    state['clicks'] += 1
    if state['grow']:
        state['rows'] += 1
g.eval_in_gw, g.click_in_gw, g.gw_window_state = fake_eval, fake_click, (lambda *a, **k: None)

r = g._gw_add_rows('dynamic_table1', 'plus1', 3)
check(r['ok'] and state['rows'] == 3 and state['clicks'] == 3, '3줄 만들기 %r %r' % (r, state))
r = g._gw_add_rows('dynamic_table1', 'plus1', 3)
check(r['ok'] and state['clicks'] == 3, '이미 있으면 안 누름 %r' % (state,))
state.update(rows=0, clicks=0, grow=False)
r = g._gw_add_rows('dynamic_table1', 'plus1', 3)
check((not r['ok']) and state['clicks'] == 2, '안 늘면 두 번에서 멈춤 %r %r' % (r, state))

# ③ 작성 화면이 늦게 그려져도(처음 두 번은 표 없음) 기다렸다가 누른다
state.update(rows=0, clicks=0, grow=True, late=2)
def fake_eval2(js, timeout=30):
    if 'copiedRow' in js:
        if state['late'] > 0:
            state['late'] -= 1; return -1
        return state['rows']
    if 'getBoundingClientRect' in js:
        return {'x': 10, 'y': 20}
g.eval_in_gw = fake_eval2
g.time.sleep = lambda *_: None
r = g._gw_add_rows('dynamic_table1', 'plus1', 2)
check(r['ok'] and state['rows'] == 2, '늦게 그려지는 표도 기다림 %r %r' % (r, state))
print('%d/%d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
