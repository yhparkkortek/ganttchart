# -*- coding: utf-8 -*-
"""🔬 Sample Report 원본저장(.docx) — 광학 측정 이력 표 + 체크시트 시제품 칸 (2026-12-07)

돌리는 법:  python -I -X utf8 tests/test_sample_report_optical_docx.py
  · 진짜 라우트(`/doc/sample-report-docx`)를 `app.test_client()` 로 부르고, 돌려받은 .docx 를 python-docx 로 다시 연다.
  · 가짜 0개 — 백엔드 프로세스(5000번)는 건드리지 않는다. 데이터는 합성(앱의 `_docOpticalAoa` 와 같은 모양).
  · 화면 모양은 이 검사로 못 본다 — Word 로 열어 PDF 로 찍어 눈으로 본 것은 세션 기록에.
"""
import io
import os
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, REPO)
os.chdir(REPO)

import kortek_backend as kb  # noqa: E402
from docx import Document  # noqa: E402

OK = FAIL = 0


def ok(name, cond, extra=''):
    global OK, FAIL
    if cond:
        OK += 1
        print('  ✅ ' + name)
    else:
        FAIL += 1
        print('  ❌ ' + name + ('  → ' + str(extra) if extra != '' else ''))


HEAD = ['NO', 'R', 'G', 'B', 'Dim', 'X', 'Y', 'Lv', '등급', '구분', 'Aging\n(min)', '라벨', '',
        'R', 'G', 'B', 'Unif.', 'Gamut', 'PQ']


def sample_rows(no, remark, pts):
    return [
        ['SPL.%d\n자동 작성\nT00%d' % (no, no), '231.50', '247.50', '255.00', '169', 305.5, 335, 337.5,
         '', '', '60', '', 'X', '0.6794', '0.2605', '0.1428', '79%', '95.11%', 'PASS'],
        ['', '', '', '', '', '', '', '', '', '', '', '', 'Y', '0.3156', '0.6783', '0.0618', '', '', ''],
        ['', remark, '', '', '', '', '', '', '', '9P', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
        ['', '', '', '', '', '', '', '', '', 'Lv'] + pts,
    ]


def merges_for(r0):
    m = [{'s': {'r': r0, 'c': 0}, 'e': {'r': r0 + 3, 'c': 0}}]
    m += [{'s': {'r': r0, 'c': c}, 'e': {'r': r0 + 1, 'c': c}} for c in range(1, 12)]
    m += [{'s': {'r': r0, 'c': c}, 'e': {'r': r0 + 1, 'c': c}} for c in range(16, 19)]
    m.append({'s': {'r': r0 + 2, 'c': 1}, 'e': {'r': r0 + 3, 'c': 8}})
    return m


rows = [HEAD, ['SPEC\nAuto calibration 후 값', '', '', '', '', '305\n±0.015', '335\n±0.015', '330-340']]
merges = [{'s': {'r': 1, 'c': 0}, 'e': {'r': 1, 'c': 4}}, {'s': {'r': 1, 'c': 8}, 'e': {'r': 1, 'c': 18}}]
rows += sample_rows(1, '휘도 낮음 재측정', ['255', '282', '282', '255', '322', '275', '258', '298', '271'])
merges += merges_for(2)
rows += sample_rows(2, '', [''] * 9)
merges += merges_for(6)

payload = {
    'name': 't.docx', 'fields': {'customer': 'TEST'},
    'checksheets': {
        'SAMPLE CHECK SHEET(하드웨어) 1': [
            {'res': False, 'text': 'a', 'marks': {'dev': [], 'qa': ['불합격'], 'proto': ['합격']}, 'note': ''},
            {'res': False, 'text': 'b', 'marks': {'dev': [], 'qa': ['합격']}, 'note': ''},   # 옛 앱(proto 없음)
        ]
    },
    'attachments': {},
    'optical': {'title': '🔬 광학 측정 이력 — PROTO A', 'rows': rows, 'merges': merges,
                'hdrCells': [{'r': 4, 'c': c} for c in range(9, 19)] + [{'r': 5, 'c': 9}]},
}

print('🔬 Sample Report 원본저장 — 광학 측정 이력 표')
c = kb.app.test_client()
r = c.post('/doc/sample-report-docx', json=payload)
ok('라우트 200', r.status_code == 200, r.status_code)
doc = Document(io.BytesIO(r.data))
tb = None
for t in doc.tables:
    try:
        cells = [x.text for x in t.rows[0].cells]
    except Exception:
        continue
    if 'Dim' in cells and 'PQ' in cells:
        tb = t
        break
ok('광학 표가 들어갔다', tb is not None)
if tb is not None:
    ok('19열 · 머리글+SPEC+샘플 2개×4줄 = 10줄', len(tb.columns) == 19 and len(tb.rows) == 10, (len(tb.columns), len(tb.rows)))
    ok('머리글 = 화면과 같은 짧은 이름', [x.text for x in tb.rows[0].cells][16:19] == ['Unif.', 'Gamut', 'PQ'], [x.text for x in tb.rows[0].cells])
    r2 = [x.text for x in tb.rows[2].cells]
    ok('SPL.1 첫 줄 값', r2[0].startswith('SPL.1') and r2[1] == '231.50' and r2[12] == 'X' and r2[13] == '0.6794', r2)
    ok('Aging 값', r2[10] == '60', r2[10])
    r4 = [x.text for x in tb.rows[4].cells]
    ok('비고는 R~등급 병합(같은 칸)', r4[1] == '휘도 낮음 재측정' and r4[8] == '휘도 낮음 재측정' and r4[9] == '9P', r4)
    ok('NO 칸 4줄 병합', tb.rows[5].cells[0]._tc is tb.rows[2].cells[0]._tc)
    r5 = [x.text for x in tb.rows[5].cells]
    ok('Lv 9칸', r5[9:] == ['Lv', '255', '282', '282', '255', '322', '275', '258', '298', '271'], r5[9:])
    ws = [round(x.width / 914400.0, 3) for x in tb.rows[5].cells[9:19]]
    ok('오른쪽 10열(9P 자리) 같은 폭', len(set(ws)) == 1, ws)
    prev = tb._tbl.getprevious()
    title = ''.join(x.text or '' for x in prev.iter() if x.tag.endswith('}t'))
    ok('표 위 제목 줄', '광학 측정 이력' in title, title)

    # 🔄 [2026-12-23] 광학 표만 가로 쪽 — 앞뒤 구역은 양식 그대로
    from docx.oxml.ns import qn  # noqa: E402
    seq, cur = [], []
    for el in doc.element.body:
        cur.append(el)
        sp = el if el.tag == qn('w:sectPr') else el.find('.//' + qn('w:sectPr'))
        if sp is not None:
            seq.append((sp.find(qn('w:pgSz')).get(qn('w:orient')) or 'portrait', cur))
            cur = []
    ok('구역 5개 — 세로·가로(양식)·세로·가로(광학)·세로', [s[0] for s in seq] == ['portrait', 'landscape', 'portrait', 'landscape', 'portrait'], [s[0] for s in seq])
    ok('가로 구역엔 제목·광학 표만', len(seq) == 5 and [e.tag.split('}')[1] for e in seq[3][1]] == ['p', 'tbl', 'p'] and seq[3][1][1] is tb._tbl)
    ok('표 폭이 가로 본문 폭(10.6in) 안', 10.0 < sum(x.width for x in tb.rows[0].cells) / 914400.0 <= 10.7)
    ok('머리글 줄은 쪽마다 되풀이', tb.rows[0]._tr.find('.//' + qn('w:tblHeader')) is not None)

# 체크시트 시제품 칸 — proto 가 오면 그것, 없으면(옛 앱) 보증 값
t12 = doc.tables[13]   # 광학 표가 표6 뒤에 끼어 체크시트 첫 장(원래 12번)이 13번
ok('시제품 합격(4) = proto', t12.cell(3, 4).text == 'O' and t12.cell(3, 5).text != 'O', [t12.cell(3, c).text for c in range(2, 10)])
ok('보증 불합격(8) = qa', t12.cell(3, 8).text == 'O', [t12.cell(3, c).text for c in range(2, 10)])
ok('옛 앱(proto 없음) — 시제품 칸에 보증 값', t12.cell(4, 4).text == 'O', [t12.cell(4, c).text for c in range(2, 10)])   # 항목 줄은 3·4·5… 이어진다(_sr_fill_check_table)

# 광학 이력이 없으면 표를 안 넣는다
r = c.post('/doc/sample-report-docx', json=dict(payload, optical=None))
doc2 = Document(io.BytesIO(r.data))
ok('광학 이력이 없으면 표 없음', not any('Dim' in [x.text for x in t.rows[0].cells] for t in doc2.tables if len(t.rows)))

ok('광학 이력이 없으면 구역도 양식 그대로(3개)', len(doc2.sections) == 3, len(doc2.sections))

print('📎 디버깅 내역 — 세 칸의 참고 자료')
from PIL import Image  # noqa: E402
import base64  # noqa: E402


def png(w, h):
    b = io.BytesIO()
    Image.new('RGB', (w, h), '#1971c2').save(b, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode('ascii')


r3 = c.post('/doc/sample-report-docx', json={
    'name': 't3.docx', 'fields': {'customer': 'TEST', '문제 발생': '깜박임\n재현됨', '해결 방법': '저항 변경'}, 'checksheets': {}, 'attachments': {},
    'cellFiles': {'att_dbg_problem': {'photos': [png(400, 900), 'data:image/png;base64,깨짐'], 'pct': [100, 100], 'names': ['a.png', 'log.zip']},
                  'att_dbg_cause': {'photos': [png(600, 300)], 'pct': [50], 'names': ['b.png']}}})
t18 = Document(io.BytesIO(r3.data)).tables[18]
ext = lambda cell: [(int(e.get('cx')) / 914400.0, int(e.get('cy')) / 914400.0) for e in cell._tc.iter('{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}extent')]
c4, c6, c8 = t18.cell(4, 0), t18.cell(6, 0), t18.cell(8, 0)
ok('글이 먼저, 그 아래 첨부 이름', c4.text.startswith('깜박임') and '첨부: a.png, log.zip' in c4.text, c4.text)
ok('세로로 긴 그림은 한 쪽 절반 높이 안(비율 유지), 깨진 그림은 건너뜀', len(ext(c4)) == 1 and ext(c4)[0][1] <= 4.81 and abs(ext(c4)[0][1] / ext(c4)[0][0] - 2.25) < 0.02, ext(c4))
ok('50% 그림은 칸 폭의 절반', len(ext(c6)) == 1 and abs(ext(c6)[0][0] - 3.45) < 0.02, ext(c6))
ok('첨부 없는 칸은 글만', c8.text == '저항 변경' and not ext(c8), c8.text)

print('결과: %d 통과 / %d 실패' % (OK, FAIL))
sys.exit(1 if FAIL else 0)
