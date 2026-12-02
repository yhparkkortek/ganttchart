# -*- coding: utf-8 -*-
"""📝 개발발의서(.xlsx)·설계입력기준서(.docx) 원본 양식 채우기 — 백엔드 하네스 (2026-12-02)

  python -I tests/test_dev_docs_fill.py [결과를 남길 폴더]

진짜 라우트(`/doc/xlsx-fill`·`/doc/docx-fill`)를 `app.test_client()` 로 부르고, 돌려받은 파일을
openpyxl·python-docx 로 **다시 열어** 칸·수식·표식·그림을 본다. 가짜 0개(NAS 그림 대신 b64 그림을 보낸다).
보내는 값은 프런트(js/91 `_devProposalCells`·`_designInputPayload`)가 실제로 만드는 모양 그대로(합성 값).
"""
import base64
import io
import os
import sys
from datetime import datetime

sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
os.chdir(ROOT)
sys.path.insert(0, ROOT)
import kortek_backend as kb  # noqa: E402

OK = FAIL = 0


def ok(name, cond, extra=''):
    global OK, FAIL
    if cond:
        OK += 1
        print('  ✅', name)
    else:
        FAIL += 1
        print('  ❌', name, ('→ ' + str(extra)) if extra != '' else '')


C = kb.app.test_client()
OUT = sys.argv[1] if len(sys.argv) > 1 else None

# ── 1. 개발발의서 ──────────────────────────────────────────────────────────────────
print('── 개발발의서 (/doc/xlsx-fill) ──')
S1, S2, S3, S5 = '1. 발의서', '2. Revision', '3. 추정재료비목표', '첨부1. 인건비 산출양식'
cells = [
    {'s': S1, 'r': 'D8', 'v': '총괄자'}, {'s': S1, 'r': 'H8', 'v': '2026-12-02'}, {'s': S1, 'r': 'D9', 'v': 'G0000TT'},
    {'s': S1, 'r': 'D11', 'v': 'TVD>KTTEST01,TB'}, {'s': S1, 'r': 'D13', 'v': '2026-01-05'}, {'s': S1, 'r': 'G13', 'v': '2027-04-30'},
    {'s': S1, 'r': 'I15', 'v': '20K씩'}, {'s': S1, 'r': 'D20', 'v': ' - 프로젝트명: TESTBUYER>TP32>UPPER\n - 적용 목적: 시험'},
    {'s': S1, 'r': 'D22', 'v': '=1+1 은 글'}, {'s': S1, 'r': 'E11', 'v': '병합칸'},   # D11:E11 병합 — 왼쪽 위(D11)에 들어가야
    {'s': S2, 'r': 'B9', 'v': '2026-12-02'}, {'s': S2, 'r': 'C9', 'v': '00'}, {'s': S2, 'r': 'E9', 'v': 'First Release'},
    {'s': S3, 'r': 'F6', 'v': '1450'}, {'s': S3, 'r': 'G8', 'v': '26'}, {'s': S3, 'r': 'G33', 'v': '269'},
    {'s': S5, 'r': 'F8', 'v': '26년 1월'}, {'s': S5, 'r': 'C9', 'v': '총괄자'}, {'s': S5, 'r': 'F9', 'v': '0.05'},
    {'s': '없는 시트', 'r': 'A1', 'v': 'x'}, {'s': S1, 'r': 'ZZZZ1', 'v': 'x'},
]
r = C.post('/doc/xlsx-fill', json={'template': 'dev-proposal', 'name': '개발발의서_시험', 'cells': cells})
ok('200', r.status_code == 200, r.status_code)
ok('받는 이름 .xlsx', '.xlsx' in (r.headers.get('Content-Disposition') or ''), r.headers.get('Content-Disposition'))
ok('건너뛴 칸 2개를 알린다', r.headers.get('X-Doc-Skipped') == '2', r.headers.get('X-Doc-Skipped'))
import openpyxl  # noqa: E402
wb = openpyxl.load_workbook(io.BytesIO(r.data))
ok('시트 5장 그대로', wb.sheetnames == [S1, S2, S3, '4, 제품개발투자비용', S5], wb.sheetnames)
ok('외부 연결 없음', not wb._external_links)
w1 = wb[S1]
ok('D8 글', w1['D8'].value == '총괄자', w1['D8'].value)
ok('H8 날짜는 날짜로(서식이 먹게)', isinstance(w1['H8'].value, datetime), repr(w1['H8'].value))
ok('D13 날짜', isinstance(w1['D13'].value, datetime) and w1['D13'].value.year == 2026, repr(w1['D13'].value))
ok('I13 개발기간 수식은 그대로', w1['I13'].value == '=G13-D13', w1['I13'].value)
ok('G14 수식(3번 시트 합계 참조) 그대로', str(w1['G14'].value).startswith("='3. 추정재료비목표'!"), w1['G14'].value)
ok('D20 여러 줄 · 앞 " - " 그대로', w1['D20'].value.startswith(' - 프로젝트명') and '\n' in w1['D20'].value, repr(w1['D20'].value))
ok("'=' 로 시작하는 글은 수식이 안 된다", w1['D22'].value == '=1+1 은 글' and w1['D22'].data_type == 's', (w1['D22'].value, w1['D22'].data_type))
ok('병합 칸(E11)은 왼쪽 위(D11)에', w1['D11'].value == '병합칸', w1['D11'].value)
w3 = wb[S3]
ok('G33 영업판가 숫자', w3['G33'].value == 269, repr(w3['G33'].value))
ok('G8 숫자', w3['G8'].value == 26, repr(w3['G8'].value))
ok('F33 환산 수식 그대로', w3['F33'].value == '=G33*$F$6', w3['F33'].value)
w5 = wb[S5]
ok('첨부1 F9 참여율 숫자 0.05', w5['F9'].value == 0.05, repr(w5['F9'].value))
ok('첨부1 F24 합계 수식 그대로', w5['F24'].value == '=SUM(F9:F23)', w5['F24'].value)
r2 = C.post('/doc/xlsx-fill', json={'template': '../kortek_backend', 'cells': []})
ok('모르는 양식은 400', r2.status_code == 400, r2.status_code)
if OUT:
    open(os.path.join(OUT, 'dev-proposal_test.xlsx'), 'wb').write(r.data)

# ── 2. 설계입력기준서 ────────────────────────────────────────────────────────────────
print('── 설계입력기준서 (/doc/docx-fill) ──')
vals = {'code': 'G0000TT', 'title': 'TESTBUYER>TP32>UPPER', 'team': '개발3팀', 'writer': '총괄자 책임매니저',
        'rev.r1.c0': '2026-12-02', 'rev.r1.c1': '00', 'rev.r1.c2': 'ALL', 'rev.r1.c3': 'Initial Data',
        'req.r1.c2': '32"', 'req.r2.c2': '2560 X 1440', 'req.r9.c2': 'DP',
        'cmp.r1.c1': 'CB safety', 'cmp.r1.c2': 'CB IEC62368-1',
        'bm.r1.c2': '300 ~ 350 nits', 'bm.r1.c3': 'LCM Spec', 'tch.r2.c2': 'PCAP',
        'tim.r1.c0': '"1920x1080"', 'tim.r1.c1': '148.5', 'tim.r2.c0': '"1280x1024"',
        'elec.l1': 'ADB : TESTBD-4CH', 'elec.l2': 'Input Signal : DP', 'elec.l3': 'Panel : TESTPANEL-01'}
# 아주 작은 PNG(2×2) — 블록 다이어그램 자리 하나만 채운다
from PIL import Image  # noqa: E402
bio = io.BytesIO()
Image.new('RGB', (40, 30), (200, 30, 30)).save(bio, 'PNG')
png_b64 = base64.b64encode(bio.getvalue()).decode()
r = C.post('/doc/docx-fill', json={'template': 'design-input', 'name': '설계입력기준서_시험', 'values': vals,
                                    'images': {'img_block': [{'b64': png_b64}]}, 'trim': {'tim': 2}})
ok('200', r.status_code == 200, r.status_code)
ok('그림 1/4 채움 알림', r.headers.get('X-Doc-Photo-Note') == '1/4', r.headers.get('X-Doc-Photo-Note'))
import docx  # noqa: E402
d = docx.Document(io.BytesIO(r.data))
T = d.tables
ok('표지 code', T[0].rows[0].cells[1].text == 'G0000TT', T[0].rows[0].cells[1].text)
ok('표지 writer', T[0].rows[3].cells[1].text == '총괄자 책임매니저', T[0].rows[3].cells[1].text)
ok('Revision 첫 줄', [c.text for c in T[1].rows[1].cells][:4] == ['2026-12-02', '00', 'ALL', 'Initial Data'], [c.text for c in T[1].rows[1].cells])
ok('Revision 빈 줄은 빈 칸(표식 남지 않음)', T[1].rows[2].cells[0].text == '', T[1].rows[2].cells[0].text)
ok('요구사항 Screen Size', T[3].rows[1].cells[2].text == '32"', T[3].rows[1].cells[2].text)
ok('요구사항 Item 글자는 양식 그대로', T[3].rows[1].cells[1].text == 'Screen Size', T[3].rows[1].cells[1].text)
ok('BM Note 합친 칸 한 번', T[10].rows[1].cells[3].text == 'LCM Spec' and T[10].rows[4].cells[3].text == 'LCM Spec', T[10].rows[4].cells[3].text)
ok('타이밍 표 = 머리글 + 2줄', len(T[14].rows) == 3, len(T[14].rows))
ok('타이밍 첫 줄', T[14].rows[1].cells[0].text == '"1920x1080"' and T[14].rows[1].cells[1].text == '148.5', [c.text for c in T[14].rows[1].cells][:2])
paras = [p.text for p in d.paragraphs]
ok('Electrical Spec 3줄(빈 줄은 문단째 빠짐)', [t for t in paras if t.startswith(('ADB :', 'Input Signal :', 'Panel :'))] == ['ADB : TESTBD-4CH', 'Input Signal : DP', 'Panel : TESTPANEL-01'],
   [t for t in paras if ':' in t][:5])
xml = d.element.xml
ok('남은 표식 없음', '{{' not in ''.join(t.text or '' for t in d.element.body.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')))
# 채운 그림은 `slot:` 표시를 지운다(`_ps_fill_images`) — 그래서 본문 그림 수로 센다
draws = len(list(d.element.body.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}drawing')))
ok('그림 자리 — 채운 1곳만 남고 나머지 3곳은 지움', draws == 1, draws)
# 타이밍 표 꽉 채움(지원 해상도에서 24줄) — 양식 줄 수 그대로, 마지막 줄까지 값
full = {}
for i in range(1, 25):
    full['tim.r%d.c0' % i] = '"%dx%d"' % (640 + i * 10, 480)
    full['tim.r%d.c10' % i] = '60'
r4 = C.post('/doc/docx-fill', json={'template': 'design-input', 'values': full, 'trim': {'tim': 24}})
T4 = docx.Document(io.BytesIO(r4.data)).tables
ok('타이밍 24줄 = 머리글 + 24줄', len(T4[14].rows) == 25, len(T4[14].rows))
ok('타이밍 24번째 줄 값', T4[14].rows[24].cells[0].text == '"880x480"' and T4[14].rows[24].cells[10].text == '60',
   [c.text for c in T4[14].rows[24].cells])
# ── 3. 📂 기존 기준서 읽기(/doc/docx-fill-parse) — 채운 문서를 다시 읽으면 같은 값 ──────────
print('── 설계입력기준서 읽기 (/doc/docx-fill-parse) ──')
def parse(blob):
    rr = C.post('/doc/docx-fill-parse', data={'template': 'design-input', 'file': (io.BytesIO(blob), 'x.docx')},
                content_type='multipart/form-data')
    return rr.status_code, rr.get_json() or {}
st, pj = parse(r.data)
pv = pj.get('values') or {}
ok('200 · 못 찾은 표 없음', st == 200 and not pj.get('missing'), (st, pj.get('missing'), pj.get('error')))
diff = [k for k, want in vals.items() if (pv.get(k) or '') != want]
ok('채운 값을 그대로 읽는다(%d칸)' % len(vals), not diff, [(k, vals[k], pv.get(k)) for k in diff[:5]])
ok('타이밍은 남긴 줄만(2줄)', 'tim.r2.c0' in pv and 'tim.r3.c0' not in pv, sorted(k for k in pv if k.endswith('.c0') and k.startswith('tim'))[:4])
ok('글머리는 채운 3줄만', [pv.get('elec.l%d' % i) for i in (1, 2, 3, 4)][:3] == ['ADB : TESTBD-4CH', 'Input Signal : DP', 'Panel : TESTPANEL-01'] and 'elec.l4' not in pv,
   [pv.get('elec.l%d' % i) for i in (1, 2, 3, 4)])
st4, pj4 = parse(r4.data)
ok('24줄 타이밍 끝 줄까지', (pj4.get('values') or {}).get('tim.r24.c0') == '"880x480"', (pj4.get('values') or {}).get('tim.r24.c0'))
ok('docx 가 아니면 400', C.post('/doc/docx-fill-parse', data={'template': 'design-input', 'file': (io.BytesIO(b'xx'), 'a.docx')},
                                content_type='multipart/form-data').status_code == 400)
ok('엑셀 양식으로 부르면 400', C.post('/doc/docx-fill-parse', data={'template': 'dev-proposal', 'file': (io.BytesIO(r.data), 'a.docx')},
                                  content_type='multipart/form-data').status_code == 400)
# 실제 기준서는 저장소에 없다 — 인자로 주면 읽어 본다: python -I tests/test_dev_docs_fill.py [outdir] [실제기준서.docx …]
for real in sys.argv[2:]:
    st5, pj5 = parse(open(real, 'rb').read())
    v5 = pj5.get('values') or {}
    ok('실제 문서 %s — 표 다 찾음·표지·타이밍' % os.path.basename(real)[:24],
       st5 == 200 and not pj5.get('missing') and v5.get('code') and v5.get('tim.r1.c0') and v5.get('elec.l1'),
       (st5, pj5.get('missing'), v5.get('code'), len(v5)))

r3 = C.post('/doc/docx-fill', json={'template': 'dev-proposal', 'values': {}})
ok('엑셀 양식을 docx 로 부르면 400', r3.status_code == 400, r3.status_code)
if OUT:
    open(os.path.join(OUT, 'design-input_test.docx'), 'wb').write(r.data)

print()
print(('✅' if not FAIL else '❌'), '%d/%d 통과' % (OK, OK + FAIL))
sys.exit(1 if FAIL else 0)
