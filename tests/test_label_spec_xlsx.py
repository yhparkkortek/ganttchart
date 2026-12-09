# -*- coding: utf-8 -*-
"""🏷 라벨사양서 원본저장(.xlsx) — 머리 칸·라벨 블록·인증 표·숨긴 블록·도안 그림 (2026-12-04).

진짜 라우트(`/doc/label-spec-xlsx`)를 `app.test_client()` 로 불러 응답 바이트를 openpyxl 로
다시 연다. 도안은 라이브러리(NAS)를 거치지 않고 프런트가 보내는 그대로의 `art`(data URL)
경로로만 확인한다(가짜 0개, NAS 불필요 — 라이브러리 폴백은 NAS 가 있는 PC 에서만 가능).
실행: python -I tests/test_label_spec_xlsx.py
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
N, HDR, BH = kb._LABEL_SPEC_N, kb._LABEL_SPEC_HEADER_ROWS, kb._LABEL_SPEC_BLOCK_H

def r0_of(i):
    return HDR + 1 + BH * (i - 1)

def call(payload):
    r = client.post('/doc/label-spec-xlsx', json=payload)
    return r, (openpyxl.load_workbook(io.BytesIO(r.data)) if r.status_code == 200 else None)


print('1) 머리 칸 — 날짜·Rev·BUYER·모델·품목코드')
r, wb = call({'name': 't', 'fields': {'date': '2026-12-04', 'rev': 'R2', 'buyer': 'LNW', 'model': 'STELLAR32', 'itemCode': '123456'}})
ws = wb.worksheets[0] if wb else None
check('200', r.status_code == 200)
check('T1 날짜', ws['T1'].value == '2026-12-04')
check('T3 Rev', ws['T3'].value == 'R2')
check('D5 BUYER', ws['D5'].value == 'LNW')
check('L5 모델', ws['L5'].value == 'STELLAR32')
check('T5 품목코드', ws['T5'].value == '123456')

print('2) 라벨 2개 — 규격·코드·부착위치가 블록 자리에 들어간다')
items = [
    {'size': '75x70', 'code': '111111', 'position': 'Rear top', 'art': png(200, 100, 'red')},
    {'size': '30x20', 'code': '222222', 'position': 'Front bottom'},
]
r2, wb2 = call({'name': 't', 'fields': {}, 'items': items})
ws2 = wb2.worksheets[0] if wb2 else None
check('200', r2.status_code == 200)
r0_1, r0_2 = r0_of(1), r0_of(2)
check('1번 규격(O)', ws2.cell(row=r0_1, column=15).value == '75x70')
check('1번 코드(R)', ws2.cell(row=r0_1, column=18).value == '111111')
check('1번 위치(V)', ws2.cell(row=r0_1, column=22).value == 'Rear top')
check('2번 규격(O)', ws2.cell(row=r0_2, column=15).value == '30x20')
check('2번 코드(R)', ws2.cell(row=r0_2, column=18).value == '222222')
check('1번 도안 그림 1장(프런트가 보낸 art)', len(ws2._images) == 1, len(ws2._images))

print('3) 인증 표는 1번 블록 안에만(코드 전달 art 유무와 무관)')
certs = [{'name': 'CE', 'value': 'EN62368-1'}, {'name': 'UL', 'value': 'UL62368-1'}]
r3, wb3 = call({'name': 't', 'fields': {}, 'items': items, 'certs': certs})
ws3 = wb3.worksheets[0] if wb3 else None
check('200', r3.status_code == 200)
check('1번째 인증 이름(Z, r0+1)', ws3.cell(row=r0_1 + 1, column=26).value == 'CE')
check('1번째 인증 값(AB, r0+1)', ws3.cell(row=r0_1 + 1, column=28).value == 'EN62368-1')
check('2번째 인증 이름(Z, r0+2)', ws3.cell(row=r0_1 + 2, column=26).value == 'UL')
check('2번 블록엔 인증 안 들어간다(i==1 일 때만)', ws3.cell(row=r0_2 + 1, column=26).value in (None, ''), ws3.cell(row=r0_2 + 1, column=26).value)

print('4) 라벨이 N개보다 적으면 남는 블록은 숨긴다')
r4, wb4 = call({'name': 't', 'fields': {}, 'items': items})   # 2개만 보냄 — 3~8번 블록은 숨어야 한다
ws4 = wb4.worksheets[0] if wb4 else None
check('200', r4.status_code == 200)
check('1번 블록은 숨지 않는다', ws4.row_dimensions[r0_of(1)].hidden is not True)
check('2번 블록은 숨지 않는다', ws4.row_dimensions[r0_of(2)].hidden is not True)
hidden_ok = all(ws4.row_dimensions[rr].hidden for i in range(3, N + 1) for rr in range(r0_of(i), r0_of(i) + BH))
check('3~%d번 블록은 전부 숨었다' % N, hidden_ok)

print('5) 라벨 0개 — 전부 숨고 머리만 남는다')
r5, wb5 = call({'name': 't', 'fields': {'buyer': 'X'}})
ws5 = wb5.worksheets[0] if wb5 else None
check('200', r5.status_code == 200)
check('D5 는 그대로 채워진다', ws5['D5'].value == 'X')
hidden_all = all(ws5.row_dimensions[rr].hidden for i in range(1, N + 1) for rr in range(r0_of(i), r0_of(i) + BH))
check('1~%d번 블록 전부 숨었다' % N, hidden_all)

print('6) N개(8개)를 꽉 채워도 전부 들어간다 — 더 보내면 N개로 자른다')
full_items = [{'size': 's%d' % i, 'code': 'c%d' % i, 'position': 'p%d' % i} for i in range(1, N + 3)]   # N+2개 보냄
r6, wb6 = call({'name': 't', 'fields': {}, 'items': full_items})
ws6 = wb6.worksheets[0] if wb6 else None
check('200', r6.status_code == 200)
check('마지막(N번째) 블록까지 채워졌다', ws6.cell(row=r0_of(N), column=15).value == 's%d' % N)
all_visible = all(ws6.row_dimensions[r0_of(i)].hidden is not True for i in range(1, N + 1))
check('N개를 꽉 채우면 하나도 안 숨는다', all_visible)

print('7) [2026-12-09] 도안은 칸 안에 / 인증 없으면 Y~AB 숨김 / 있으면 값 칸 넓힘')
from openpyxl.utils.units import EMU_to_pixels
r7, wb7 = call({'name': 't', 'fields': {}, 'items': [{'size': 'a', 'code': '1', 'position': 'p', 'art': png(400, 800, 'blue')}]})
ws7 = wb7.worksheets[0]
im7 = ws7._images[0] if ws7._images else None
blk_px = sum(int(round((ws7.row_dimensions[rr].height or 15) * 4 / 3)) for rr in range(r0_of(1), r0_of(1) + BH))
h7 = EMU_to_pixels(im7.anchor.ext.height) if im7 is not None else 9999
check('세로로 긴 도안이 블록 높이 안 (%d <= %d px)' % (h7, blk_px), h7 <= blk_px)
check('인증 없음 → Z~AB 숨김', ws7.column_dimensions['Z'].hidden and ws7.column_dimensions['AB'].hidden)
r7b, wb7b = call({'name': 't', 'fields': {}, 'items': [{'size': 'a', 'code': '1', 'position': 'p'}],
                  'certs': [{'name': 'Set Rating SPEC', 'value': 'DC 24V 2A'}]})
ws7b = wb7b.worksheets[0]
check('인증 있음 → 보이고 AB 넓음', not ws7b.column_dimensions['Z'].hidden and (ws7b.column_dimensions['AB'].width or 0) >= 14)

print('8) [2026-12-09] 부착 위치 도면 — 표 아래 제목 줄 + 그림, 두 장씩 쪽 나눔')
att = [{'title': '부착 위치 (제품 도면) — 전체', 'img': png(1000, 600, 'green')},
       {'title': '부착 위치 (포장 박스) — 전면', 'img': png(800, 800, 'gray')},
       {'title': '부착 위치 (포장 박스) — 후면', 'img': png(800, 800, 'white')},
       {'title': '그림 아님', 'img': 'not-an-image'}]
r8, wb8 = call({'name': 't', 'fields': {}, 'items': [{'size': 'a', 'code': '1', 'position': 'p'}], 'attach': att})
ws8 = wb8.worksheets[0]
start = HDR + N * BH + 2
titles = [ws8.cell(row=rr, column=1).value for rr in range(start, ws8.max_row + 1) if ws8.cell(row=rr, column=1).value]
check('제목 3줄(그림 아닌 것은 뺌)', titles == [a['title'] for a in att[:3]], titles)
check('그림 3장', len(ws8._images) == 3, len(ws8._images))
brk = [b.id for b in ws8.row_breaks.brk]
check('쪽 나눔 = 첫 도면 앞·셋째 도면 앞', brk == [start - 1, start - 1 + 2 * (kb._LABEL_SPEC_ATTACH_ROWS + 2)], brk)
r8b, wb8b = call({'name': 't', 'fields': {}, 'items': []})
check('attach 없으면 그림·쪽 나눔 없음', not wb8b.worksheets[0]._images and not wb8b.worksheets[0].row_breaks.brk)

print('\n%d / %d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
