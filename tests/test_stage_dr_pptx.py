# -*- coding: utf-8 -*-
"""📊 DR/DVR 발표자료 원본저장(.pptx) — 표지·헤더·표 채우기·SPEC 여러 장 분기 (2026-12-04).

진짜 라우트(`/doc/stage-dr-pptx`)를 `app.test_client()` 로 불러 응답 바이트를 python-pptx 로
다시 연다. 가짜 0개. 실행: python -I tests/test_stage_dr_pptx.py (⚠️ `py -3` 엔 python-pptx 가
없을 수 있다 — 이 세션에서 `py -3 -m pip install python-pptx` 로 설치했다).
"""
import io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from pptx import Presentation
import kortek_backend as kb

ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✅', name)
    else: fail += 1; print('  ❌', name, extra)

client = kb.app.test_client()

def call(fields):
    r = client.post('/doc/stage-dr-pptx', json={'name': 't', 'fields': fields})
    return r, (Presentation(io.BytesIO(r.data)) if r.status_code == 200 else None)

def text_of(shape):
    return shape.text_frame.text if shape.has_text_frame else ''

def table_of(slide):
    return next(s.table for s in slide.shapes if s.has_table)

base_fields = {
    'titleLine': 'KORTEK Project X', 'subLine': 'Confidential', 'stageName': 'Kickoff & Proto DR',
    'dateStr': '2026-12-04',
    'summary': ['CustomerCo', 'MODEL-X', '32"', 'Proto A', '2026-12-31'],
    'overview': ['first line', 'second line'],
    'members': [{'role': 'PM', 'name': 'Kim'}, {'role': 'FW', 'name': 'Lee'}],
    'milestoneHeader': ['Kickoff', 'Proto', 'PP', 'MP'],
    'milestonePlan': ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'],
    'milestoneActual': ['2026-01-02', '', '', ''],
    'materials': [{'cat': 'Panel', 'pn': 'PN-1', 'desc': 'LCM panel'}, {'cat': 'Touch', 'pn': 'PN-2', 'desc': 'TSP'}],
}

print('1) 표지(슬라이드0) — 제목·단계명·부제·날짜')
spec1 = [{'no': i, 'label': 'Item%d' % i, 'value': 'V%d' % i, 'note': ''} for i in range(1, 11)]   # 10줄 — 1장짜리
r, prs = call(dict(base_fields, spec=spec1))
check('200', r.status_code == 200, r.data[:200] if r.status_code != 200 else '')
cover = prs.slides[0] if prs else None
check('표지 제목+단계명', cover and 'KORTEK Project X' in text_of(cover.shapes[1]) and 'Kickoff & Proto DR' in text_of(cover.shapes[1]))
check('표지 부제', cover and text_of(cover.shapes[2]) == 'Confidential')
check('표지 날짜+회사명', cover and '2026-12-04' in text_of(cover.shapes[3]) and 'KORTEK CORPORATION' in text_of(cover.shapes[3]))

print('2) 슬라이드1~6 머리(제목·단계명·부제)가 전부 같다')
hdr_ok = True
for i in range(1, 7):
    shapes = list(prs.slides[i].shapes)
    if text_of(shapes[0]) != 'KORTEK Project X' or text_of(shapes[1]) != 'Kickoff & Proto DR' or text_of(shapes[3]) != 'Confidential':
        hdr_ok = False
        print('     어긋남: 슬라이드', i, text_of(shapes[0]), text_of(shapes[1]), text_of(shapes[3]))
check('슬라이드1~6 머리 일치', hdr_ok)

print('3) 슬라이드1 — SUMMARY 표 + 개요 문단')
tbl1 = table_of(prs.slides[1])
check('SUMMARY 1행 5칸', [tbl1.rows[1].cells[i].text for i in range(5)] == base_fields['summary'])
s1_shapes_chk = list(prs.slides[1].shapes)
check('개요 문단(두 줄)', 'first line' in text_of(s1_shapes_chk[6]) and 'second line' in text_of(s1_shapes_chk[6]))

print('4) 슬라이드2 — 조직도 표(행 수가 멤버 수에 맞춰진다)')
tbl2 = table_of(prs.slides[2])
check('조직도 데이터 행 = 멤버 2명', len(tbl2.rows) - 1 == 2, len(tbl2.rows) - 1)
check('조직도 1행', [tbl2.rows[1].cells[0].text, tbl2.rows[1].cells[1].text] == ['PM', 'Kim'])
check('조직도 2행', [tbl2.rows[2].cells[0].text, tbl2.rows[2].cells[1].text] == ['FW', 'Lee'])

print('5) 슬라이드3 — SCHEDULE 표(머리글·계획·실적, 빈 실적은 "-")')
tbl3 = table_of(prs.slides[3])
check('머리글 4칸', [tbl3.rows[0].cells[i + 1].text for i in range(4)] == base_fields['milestoneHeader'])
check('계획 4칸', [tbl3.rows[1].cells[i + 1].text for i in range(4)] == base_fields['milestonePlan'])
check('빈 실적은 "-"', tbl3.rows[2].cells[2].text == '-' and tbl3.rows[2].cells[3].text == '-')

print('6) SPEC 1장(10줄) — 슬라이드4 에만 채워지고 슬라이드5(2쪽째)는 빈 줄 1개로 줄어든다')
tbl4 = table_of(prs.slides[4])
check('슬라이드4 데이터 행 = 10', len(tbl4.rows) - 1 == 10, len(tbl4.rows) - 1)
check('슬라이드4 1행 값', [tbl4.rows[1].cells[i].text for i in range(4)] == ['1', 'Item1', 'V1', '-'])
tbl5_1 = table_of(prs.slides[5])
check('슬라이드5(SPEC 2쪽) 는 빈 줄 1개로 줄었다', len(tbl5_1.rows) - 1 == 1, len(tbl5_1.rows) - 1)
check('전체 슬라이드 수 = 7(복제 없음)', len(prs.slides) == 7, len(prs.slides))
tbl6_1 = table_of(prs.slides[6])
check('주요자재는 슬라이드6(안 밀림)', len(tbl6_1.rows) - 1 == 2 and tbl6_1.rows[1].cells[0].text == 'Panel')

print('7) SPEC 16줄(정확히 1장 꽉 참) — 슬라이드5 는 그대로 빈 줄 1개')
spec16 = [{'no': i, 'label': 'L%d' % i, 'value': 'v', 'note': ''} for i in range(1, 17)]
r7, prs7 = call(dict(base_fields, spec=spec16))
check('200', r7.status_code == 200)
tbl4_7 = table_of(prs7.slides[4])
check('슬라이드4 데이터 행 = 16', len(tbl4_7.rows) - 1 == 16, len(tbl4_7.rows) - 1)
check('전체 슬라이드 수 = 7', len(prs7.slides) == 7, len(prs7.slides))

print('8) SPEC 30줄(16+14, 딱 2장) — 슬라이드5 에 14줄, 복제 없음')
spec30 = [{'no': i, 'label': 'L%d' % i, 'value': 'v', 'note': ''} for i in range(1, 31)]
r8, prs8 = call(dict(base_fields, spec=spec30))
check('200', r8.status_code == 200)
tbl4_8 = table_of(prs8.slides[4])
tbl5_8 = table_of(prs8.slides[5])
check('슬라이드4 16줄', len(tbl4_8.rows) - 1 == 16, len(tbl4_8.rows) - 1)
check('슬라이드5 14줄(30-16)', len(tbl5_8.rows) - 1 == 14, len(tbl5_8.rows) - 1)
check('전체 슬라이드 수 = 7(복제 없음)', len(prs8.slides) == 7, len(prs8.slides))
check('마지막 줄(30번) 값', tbl5_8.rows[14].cells[0].text == '30')

print('9) SPEC 40줄(16+16+8, 3장) — 슬라이드가 복제되어 8장이 되고 주요자재가 뒤로 밀린다')
spec40 = [{'no': i, 'label': 'L%d' % i, 'value': 'v', 'note': ''} for i in range(1, 41)]
r9, prs9 = call(dict(base_fields, spec=spec40))
check('200', r9.status_code == 200)
check('전체 슬라이드 수 = 8(복제 1장)', len(prs9.slides) == 8, len(prs9.slides))
tbl4_9 = table_of(prs9.slides[4])
tbl5_9 = table_of(prs9.slides[5])
tbl6_9 = table_of(prs9.slides[6])   # 복제된 3번째 SPEC 슬라이드
check('슬라이드4 16줄', len(tbl4_9.rows) - 1 == 16)
check('슬라이드5 16줄', len(tbl5_9.rows) - 1 == 16)
check('복제 슬라이드(6) 8줄(40-32)', len(tbl6_9.rows) - 1 == 8, len(tbl6_9.rows) - 1)
check('복제 슬라이드 머리도 채워졌다', 'SPECIFICATION (3)' in text_of(list(prs9.slides[6].shapes)[4]))
tbl7_9 = table_of(prs9.slides[7])   # 주요자재가 7번으로 밀림
check('주요자재가 뒤로 밀려 슬라이드7', tbl7_9.rows[1].cells[0].text == 'Panel')

print('\n%d / %d' % (ok, ok + fail))
sys.exit(1 if fail else 0)
