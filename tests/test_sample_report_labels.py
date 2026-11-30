# -*- coding: utf-8 -*-
"""📑🔖 Sample Report 원본저장(.docx)에 라벨 표가 들어가는지 (2026-11-30).

진짜 라우트(`/doc/sample-report-docx`)를 `app.test_client()` 로 부르고 돌려받은 .docx 를 python-docx 로
다시 열어 '시제품 라벨 사양' 칸 안의 표를 본다. 가짜는 경계 하나 — 라벨 도안 찾기(`_label_spec_art_path`)를
임시 PNG 로 돌린다(NAS 없이 돈다).
실행: python -I -X utf8 tests/test_sample_report_labels.py   (⚠️ `py -3` 엔 Pillow 가 없다)
"""
import io, os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from PIL import Image
from docx import Document
import kortek_backend as kb

ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✅', name)
    else: fail += 1; print('  ❌', name, extra)

tmp = tempfile.mkdtemp()
art = os.path.join(tmp, '111111.png')
Image.new('RGB', (300, 200), 'orange').save(art)
kb._label_spec_art_path = lambda code: art if str(code) == '111111' else None

client = kb.app.test_client()
def call(payload):
    r = client.post('/doc/sample-report-docx', json=payload)
    return r, (Document(io.BytesIO(r.data)) if r.status_code == 200 else None)

print('1) 라벨 표')
labels = [{'size': '75X70', 'code': '111111', 'position': '후면', 'note': ''},
          {'size': '100X50', 'code': '222222', 'position': '박스', 'note': '비고1'}]
r, d = call({'name': 't', 'fields': {'라벨 인쇄 사양': '1) 75X70 · 111111', '부착 위치': '1) 후면'},
             'labels': labels, 'labelsRef': 'PROTO A · R2'})
check('200', r.status_code == 200, r.data[:200])
cell = d.tables[3].cell(2, 0)
inner = cell.tables
check('칸 안에 표 하나', len(inner) == 1, len(inner))
tb = inner[0]
check('머리글 + 2줄', len(tb.rows) == 3, len(tb.rows))
check('머리글', [c.text for c in tb.rows[0].cells] == ['No', '도안', '라벨규격', '라벨품목코드', '부착위치', '비고'])
check('1줄 값', [tb.cell(1, i).text for i in (0, 2, 3, 4)] == ['1', '75X70', '111111', '후면'])
check('2줄 비고', tb.cell(2, 5).text == '비고1')
pics1 = tb.cell(1, 1)._tc.xpath('.//pic:pic')
pics2 = tb.cell(2, 1)._tc.xpath('.//pic:pic')
check('도안 있는 라벨엔 그림', len(pics1) == 1, len(pics1))
check('도안 없는 라벨은 빈 칸', len(pics2) == 0)
check('회차·리비전 표시', 'PROTO A · R2' in cell.paragraphs[0].text, cell.paragraphs[0].text)
check('글 한 줄은 다른 라벨 칸에 겹쳐 넣지 않는다', d.tables[4].cell(2, 0).text.strip() == '')

print('2) 라벨 없으면 예전처럼 글 한 줄')
r, d = call({'name': 't', 'fields': {'라벨 인쇄 사양': 'A', '부착 위치': 'B'}})
check('200', r.status_code == 200)
check('표 없음', len(d.tables[3].cell(2, 0).tables) == 0)
check('글 한 줄', d.tables[3].cell(2, 0).text == 'A / B', d.tables[3].cell(2, 0).text)

print('\n%d/%d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
