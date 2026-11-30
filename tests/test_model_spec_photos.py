# -*- coding: utf-8 -*-
"""📘🖼 모델명세서 원본저장(.xlsx)에 사진 칸 그림이 들어가는지 (2026-11-30).

진짜 라우트(`/doc/model-spec-xlsx`)를 `app.test_client()` 로 부르고, 돌려받은 파일을 openpyxl 로
다시 열어 그림이 **그 구역의 빈 자리 안에** 놓였는지 본다. 가짜 0개 — 그림은 Pillow 로 직접 만든다.
실행: python -I tests/test_model_spec_photos.py   (⚠️ `py -3` 엔 Pillow 가 없다)
"""
import base64, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from PIL import Image
import openpyxl
from openpyxl.utils import coordinate_to_tuple
import kortek_backend as kb

ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✅', name)
    else: fail += 1; print('  ❌', name, extra)

def png(w, h, color):
    b = io.BytesIO(); Image.new('RGB', (w, h), color).save(b, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

def jpg(w, h, color):
    b = io.BytesIO(); Image.new('RGB', (w, h), color).save(b, 'JPEG', quality=85)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()

client = kb.app.test_client()

def call(photos):
    r = client.post('/doc/model-spec-xlsx', json={'name': 't', 'fields': {'partNumber': 'PN1'}, 'photos': photos})
    return r, (openpyxl.load_workbook(io.BytesIO(r.data)) if r.status_code == 200 else None)

print('1) 그림 없음 — 예전과 같다')
r, wb = call({})
check('200', r.status_code == 200)
check('그림 0장', wb and len(wb.worksheets[0]._images) == 0)
check('메모 헤더 없음', 'X-Doc-Photo-Note' not in r.headers)
check('그림 없으면 줄 높이 그대로', (wb.worksheets[0].row_dimensions[193].height or 15) == 15)

print('2) 구역마다 그림 — 자리 안에 놓인다')
photos = {
    'att_pic_sample': [png(800, 600, 'red')],
    'att_pic_packing': [jpg(1600, 900, 'green'), png(900, 1600, 'blue')],
    'att_pic_pallet': [png(500, 500, 'yellow')],
    'att_pic_container': [png(1200, 800, 'purple')] * 5,
    'att_pic_2d': [png(1600, 1100, 'black')],
}
r, wb = call(photos)
ws = wb.worksheets[0]
check('200', r.status_code == 200)
check('10장 전부', len(ws._images) == 10, len(ws._images))
check('헤더 10/10', r.headers.get('X-Doc-Photo-Note') == '10/10', r.headers.get('X-Doc-Photo-Note'))
check('셀 값 그대로', ws['E19'].value == 'PN1')
check('SAMPLE 상자 줄 높이가 커졌다(그림 있음)', (ws.row_dimensions[193].height or 15) >= 60, ws.row_dimensions[193].height)
# 각 그림의 시작 칸이 그 구역 안인지
areas = kb._MODEL_SPEC_PHOTO_AREAS
want = []
for k in ['att_pic_sample', 'att_pic_packing', 'att_pic_pallet', 'att_pic_container', 'att_pic_2d']:
    want += [k] * len(photos[k])
inside = True
for im, k in zip(ws._images, want):
    a = im.anchor._from
    r1, c1 = coordinate_to_tuple(areas[k][0]); r2, c2 = coordinate_to_tuple(areas[k][1])
    if not (r1 - 1 <= a.row <= r2 - 1 and c1 - 1 <= a.col <= c2 - 1):
        inside = False; print('     밖:', k, a.row + 1, a.col + 1)
check('모든 그림이 제 구역 안에서 시작', inside)
# 비율 유지
ratios = [(round(im.width / float(im.height), 2)) for im in ws._images]
check('비율 유지(800x600 → 1.33)', abs(ratios[0] - 1.33) < 0.03, ratios[0])
check('세로 사진 비율(900x1600 → 0.56)', abs(ratios[2] - 0.56) < 0.03, ratios[2])

print('3) 깨진 그림은 건너뛰고 수로 알린다')
r, wb = call({'att_pic_2d': ['data:image/png;base64,AAAA', png(100, 100, 'white')]})
check('200', r.status_code == 200)
check('1장만', len(wb.worksheets[0]._images) == 1)
check('헤더 1/2', r.headers.get('X-Doc-Photo-Note') == '1/2', r.headers.get('X-Doc-Photo-Note'))

print('4) CORS 가 메모 헤더를 내보낸다')
r = client.open('/doc/model-spec-xlsx', method='OPTIONS', headers={'Origin': 'http://localhost:8934', 'Access-Control-Request-Method': 'POST'})
check('Expose-Headers 에 X-Doc-Photo-Note', 'X-Doc-Photo-Note' in (r.headers.get('Access-Control-Expose-Headers') or ''), r.headers.get('Access-Control-Expose-Headers'))

print('\n%d/%d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
