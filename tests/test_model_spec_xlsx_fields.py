# -*- coding: utf-8 -*-
"""📘 모델명세서 원본저장(.xlsx) — 칸 매핑·리비전 표·인증 체크·서명·고객 도면 추가쪽 (2026-12-04).

`test_model_spec_photos.py`가 이미 사진 칸(att_pic_*)을 다루므로, 여기선 그 나머지 —
`_MODEL_SPEC_CELLS` 값 채우기·DRAFTER 두 줄 병합·NOWRAP 줄바꿈 금지·CERTIFICATION
체크(○)·REVISION HISTORY(새 revRows 목록 + 옛 한 줄 방식 둘 다)·승인란 서명 그림·
고객 도면이 있을 때만 생기는 11쪽(Customer Drawing)을 진짜 라우트(`/doc/model-spec-xlsx`)
로 확인한다. 가짜 0개 — 응답 바이트를 openpyxl 로 다시 연다.
실행: python -I tests/test_model_spec_xlsx_fields.py
"""
import base64, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from PIL import Image
import openpyxl
import kortek_backend as kb

ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✅', name)
    else: fail += 1; print('  ❌', name, extra)

def png(w, h, color):
    b = io.BytesIO(); Image.new('RGB', (w, h), color).save(b, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

client = kb.app.test_client()

def call(payload):
    r = client.post('/doc/model-spec-xlsx', json=payload)
    return r, (openpyxl.load_workbook(io.BytesIO(r.data)) if r.status_code == 200 else None)


print('1) 기본 칸 매핑 — _MODEL_SPEC_CELLS 전부')
fields = {k: ('V_' + k) for k in kb._MODEL_SPEC_CELLS}
r, wb = call({'name': 't', 'fields': fields})
ws = wb.worksheets[0] if wb else None
check('200', r.status_code == 200)
# ⚠️ mdDesign(AB106)은 예외 — DRAFTER 병합 블록이 '한 칸에 세 사람'을 위해 일부러 지운다.
#    기구담당자 이름은 이미 mdDrafterHwFw(AB105, members: 훅)가 PM/FW/ME 전부를 합쳐서
#    들고 있어서, AB106 을 따로 남기면 같은 이름이 두 번 찍힌다 — 지우는 쪽이 맞다.
known_exceptions = {'mdDesign'}
missed = [k for k, addr in kb._MODEL_SPEC_CELLS.items()
          if k not in known_exceptions and ws and ws[addr].value != 'V_' + k]
check('칸 %d개 전부 그 자리에 들어갔다(mdDesign 제외)' % (len(kb._MODEL_SPEC_CELLS) - len(known_exceptions)), ws and not missed, missed)
check('mdDesign(AB106)은 DRAFTER 병합이 일부러 지운다(중복 방지, 버그 아님)', ws and ws['AB106'].value in (None, ''), ws['AB106'].value if ws else None)

print('2) 빈 값은 양식 원래 글을 건드리지 않는다')
r2, wb2 = call({'name': 't', 'fields': {}})
ws2 = wb2.worksheets[0] if wb2 else None
orig_note = ws2['AB145'].value if ws2 else None
check('200', r2.status_code == 200)
check('빈 값이면 CERTIFICATION Note 칸이 그대로(양식 글)', orig_note not in (None, ''), orig_note)

print('3) DRAFTER 두 줄(W105/W106, AB105/AB106)이 한 칸으로 합쳐진다')
merged = [str(m) for m in ws.merged_cells.ranges] if ws else []
check('W105:AA106 병합', 'W105:AA106' in merged, merged[:5])
check('AB105:AF106 병합', 'AB105:AF106' in merged, merged[:5])
check('W106 는 비웠다(합친 칸의 둘째 줄)', ws['W106'].value in (None, ''))

print('4) NOWRAP 칸은 wrap_text 꺼짐 + shrink_to_fit')
# ⚠️ openpyxl 은 wrap_text=False(기본값)를 저장 후 다시 읽으면 None 으로 돌려준다 — 둘 다
#    "줄바꿈 안 함" 이므로 같이 받아준다(처음에 `is False` 로만 재서 가짜 실패가 났었다).
bad_nowrap = [addr for addr in kb._MODEL_SPEC_NOWRAP
              if not (ws[addr].alignment.wrap_text in (None, False) and ws[addr].alignment.shrink_to_fit)] if ws else list(kb._MODEL_SPEC_NOWRAP)
check('%d개 칸 전부 줄바꿈 꺼짐+줄임' % len(kb._MODEL_SPEC_NOWRAP), not bad_nowrap, bad_nowrap)

print('5) CERTIFICATION 체크(○) — 글자에 있는 것만')
r3, wb3 = call({'name': 't', 'fields': {'elecCert': 'CE, UL, RoHS'}})
ws3 = wb3.worksheets[0] if wb3 else None
check('200', r3.status_code == 200)
check('CE 체크', ws3['J146'].value == '○')
check('UL 체크', ws3['N146'].value == '○')
check('ROHS 체크(RoHS 글자가 대문자 비교로 걸림)', ws3['R146'].value == '○')
check('CB 는 안 걸림(없는 글자)', ws3['L146'].value != '○', ws3['L146'].value)
check('FCC·SABS 도 안 걸림', ws3['P146'].value != '○' and ws3['T146'].value != '○')

print('6) REVISION HISTORY — 새 revRows 목록(R1~R3)')
rev_rows = [
    {'rev': 'R1', 'date': '2026-01-01', 'page': 'ALL', 'desc': 'First release', 'eco': 'ECO-1', 'who': 'Kim'},
    {'rev': 'R2', 'date': '2026-02-01', 'page': '3', 'desc': 'Fix typo', 'eco': 'ECO-2', 'who': 'Lee'},
    {'rev': 'R3', 'date': '2026-03-01', 'page': '5', 'desc': 'Update spec', 'eco': '', 'who': 'Park'},
]
r4, wb4 = call({'name': 't', 'fields': {'revRows': rev_rows}})
ws4 = wb4.worksheets[0] if wb4 else None
r0 = kb._MODEL_SPEC_REV_ROWS[0]
check('200', r4.status_code == 200)
check('첫 줄 Rev', ws4['B%d' % r0].value == 'R1')
check('첫 줄 Date', ws4['C%d' % r0].value == '2026-01-01')
check('둘째 줄 Desc', ws4['I%d' % (r0 + 1)].value == 'Fix typo')
check('셋째 줄 Who', ws4['AD%d' % (r0 + 2)].value == 'Park')
check('셋째 줄 빈 ECO 는 안 썼다(칸 비어 있거나 None)', ws4['Z%d' % (r0 + 2)].value in (None, ''), ws4['Z%d' % (r0 + 2)].value)
check('넷째 줄(안 보낸 자리)은 양식 예시 글이 지워졌다', ws4['B%d' % (r0 + 3)].value in (None, ''), ws4['B%d' % (r0 + 3)].value)

print('7) REVISION HISTORY — 옛 한 줄 방식(revDate 등)도 받는다')
r5, wb5 = call({'name': 't', 'fields': {'revDate': '2026-05-01', 'revPage': 'ALL', 'revDesc': 'legacy row', 'revEco': 'E9', 'revIncharge': 'Choi'}})
ws5 = wb5.worksheets[0] if wb5 else None
check('200', r5.status_code == 200)
check('첫 줄에 옛 한 줄 값이 들어간다', ws5['I%d' % r0].value == 'legacy row', ws5['I%d' % r0].value)

print('8) 승인란 서명 그림 — Q31:V34 자리 안에 1장')
r6, wb6 = call({'name': 't', 'fields': {}, 'signs': {'apv1': png(300, 120, 'blue')}})
ws6 = wb6.worksheets[0] if wb6 else None
check('200', r6.status_code == 200)
check('서명 그림 1장', ws6 and len(ws6._images) == 1, ws6._images if ws6 else None)

print('9) 고객 도면이 있을 때만 11쪽(Customer Drawing)이 생긴다')
r7, wb7 = call({'name': 't', 'fields': {}})
ws7 = wb7.worksheets[0] if wb7 else None
check('도면 없으면 451행 서식 없음(양식 그대로, 10쪽까지)', ws7 and not ws7['B451'].has_style or ws7['B451'].value in (None, ''))
r8, wb8 = call({'name': 't', 'fields': {}, 'photos': {'att_cust_drawing': [png(1600, 1100, 'gray')]}})
ws8 = wb8.worksheets[0] if wb8 else None
check('200', r8.status_code == 200)
check('11쪽 제목이 B452(title_off 1)에 생긴다', ws8 and ws8['B452'].value == '11. Customer Drawing', ws8['B452'].value if ws8 else None)
# 그 그림이 401~450 이 아니라 밀린 자리(451~500)에 있는지만 확인(정확한 좌표는 2차 로직이라 범위만)
in_extra = any(451 <= (im.anchor._from.row + 1) <= 500 for im in ws8._images) if ws8 else False
check('그림이 11쪽(451~500) 범위 안에', in_extra)

print('\n%d / %d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
