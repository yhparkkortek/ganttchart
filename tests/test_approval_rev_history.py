"""📜 승인원 표지 2쪽 개정이력(Revision History) — 진짜 라우트로 끝까지.

    python -I -X utf8 tests/test_approval_rev_history.py [이력있는자재코드]

가짜는 경계 셋뿐: SAP 브릿지(`_run_sap_bridge`, 협력사 조회) · `os.startfile`(탐색기 열기) ·
출력 폴더(임시 폴더로). 표지 채우기·이력 읽기·2쪽 붙이기는 진짜 코드다.
이전 이력 읽기(①)는 실제 로컬 사본 `C:\\SAP_DMS\\원자재승인원\\<코드>_*` 을 읽는다 — 인자로 준
자재코드(기본 115581)에 `개정이력` 시트가 없으면 그 항목만 건너뛴다(고객 파일은 저장소에 안 넣는다).
합성 이전 이력(②)은 임시 폴더에 만들어 진짜 파서로 읽힌다.
"""
import io
import os
import sys
import tempfile
import zipfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kortek_backend as kb  # noqa: E402

PASS, FAIL = [], []


def check(name, cond, detail=''):
    (PASS if cond else FAIL).append(name)
    print(('  ✅ ' if cond else '  ❌ ') + name + ('' if cond else f'  — {detail}'))


def fake_bridge(args, timeout, label):
    return {'ok': True, 'vendor': {'name': '테스트협력사', 'address': '주소', 'tel': '000', 'representative': '대표'}}, 200


def generate(code, rev, remark='', is_pre=False, fmt='both'):
    body = {'results': [{'ok': True, 'code': code, 'desc': 'DESC', 'sub': 'SUB', 'matkl': '01', 'group': 'GRP'}],
            'per_material': {code: {'writer': '홍길동', 'leader': '김팀장', 'rev': rev, 'remark': remark,
                                    'format': fmt, 'isPre': is_pre}}}
    with kb.app.test_client() as c:
        return c.post('/sap-approval-generate', json=body).get_json()


def read_xlsx_rev(path):
    import openpyxl
    wb = openpyxl.load_workbook(path)
    names = wb.sheetnames
    rows = kb._approval_rev_rows_from_wb(wb) if '개정이력' in names else []
    cover_c10 = wb['승인원표지']['C10'].value
    return names, rows, cover_c10


def read_docx(path):
    from docx import Document
    d = Document(path)
    tables = d.tables
    heads = [p for p in d.paragraphs if p.text.strip() == 'Revision History']
    rev_tbl = tables[-1] if len(tables) >= 2 else None
    rows = []
    if rev_tbl is not None:
        hdr = [c.text for c in rev_tbl.rows[0].cells]
        for r in rev_tbl.rows[1:]:
            vals = [c.text for c in r.cells]
            if any(vals):
                rows.append(dict(zip(hdr, vals)))
    return len(tables), heads, rows, (rev_tbl and [c.text for c in rev_tbl.rows[0].cells])


_COUNT_JS = r'''
import sys, json, win32com.client
out = {}
for p in sys.argv[1:]:
    pdf = p + '.pdf'
    if p.endswith('.docx'):
        w = win32com.client.DispatchEx('Word.Application'); w.Visible = False
        d = w.Documents.Open(p, ReadOnly=True); d.ExportAsFixedFormat(pdf, 17); d.Close(False); w.Quit()
    else:
        x = win32com.client.DispatchEx('Excel.Application'); x.Visible = False; x.DisplayAlerts = False
        b = x.Workbooks.Open(p, ReadOnly=True); b.ExportAsFixedFormat(0, pdf); b.Close(False); x.Quit()
    out[p.rsplit('.', 1)[1]] = pdf
print(json.dumps(out))
'''


def count_pages(paths):
    """오피스가 실제로 찍는 쪽 수 — python-docx/openpyxl 로는 쪽 나눔을 알 수 없다."""
    import json, subprocess
    try:
        import pymupdf
    except Exception:
        return None
    try:
        r = subprocess.run(['py', '-3-32', '-c', _COUNT_JS] + list(paths), capture_output=True, text=True, timeout=240)
        pdfs = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        return None
    return {k: len(pymupdf.open(v)) for k, v in pdfs.items()}


def main():
    code_real = sys.argv[1] if len(sys.argv) > 1 else '115581'
    out = tempfile.mkdtemp(prefix='aprev_')
    docs = tempfile.mkdtemp(prefix='aprev_docs_')
    kb._APPROVAL_OUT_DIR = out
    kb._run_sap_bridge = fake_bridge
    kb.os.startfile = lambda p: None
    real_folder_path = kb.sap_folder_path

    print('① 이전 이력 없음 · Rev00 → First Release 한 줄')
    kb.sap_folder_path = lambda key, create=False: docs if key == 'docs_P01' else real_folder_path(key, create)
    j = generate('999001', '00')
    check('응답 ok', j and j.get('ok'), j)
    check('만든 파일 2개(xlsx+docx)', len(j.get('made', [])) == 2, j.get('made'))
    check('메시지에 개정이력 안내', '2쪽 개정이력' in (j.get('message') or ''), j.get('message'))
    xl = [p for p in j['made'] if p.endswith('.xlsx')][0]
    names, rows, c10 = read_xlsx_rev(xl)
    check('엑셀 시트 = 승인원표지, 개정이력', names == ['승인원표지', '개정이력'], names)
    check('표지 C10 = 자재코드(표지는 그대로)', c10 == '999001', c10)
    check('이력 1줄 · Revision 0 · First Release · 담당 홍길동',
          len(rows) == 1 and rows[0].get('Revision') == '0' and rows[0].get('Revision History') == 'First Release'
          and rows[0].get('In Charge') == '홍길동', rows)
    dx = [p for p in j['made'] if p.endswith('.docx')][0]
    nt, heads, drows, hdr = read_docx(dx)
    check('워드 표 2개(표지 큰 표 + 이력 표)', nt == 2, nt)
    check('워드 제목 "Revision History" + 쪽 나눔', len(heads) == 1 and heads[0].paragraph_format.page_break_before, heads)
    check('워드 머리글 6열', hdr == kb._APPROVAL_REV_POLICY['cols'], hdr)
    check('워드 이력 1줄 First Release', len(drows) == 1 and drows[0].get('Revision History') == 'First Release', drows)

    print('② 합성 이전 승인원(zip 속 xlsx) → 그 줄 + 이번 줄, 이번 Rev 이상은 버림')
    import openpyxl
    wb = openpyxl.Workbook(); wb.active.title = '승인원표지'
    ws = wb.create_sheet('개정이력')
    for i, h in enumerate(['Revision', 'Step', 'Date', 'In Charge', 'Revision History', 'Approval']):
        ws.cell(11, 4 + i, h)
    for k, (rv, dt, txt) in enumerate([(0, '2020.01.02', 'First Release'), (1, '2021.03.04', 'BM 변경'), (2, '2022.05.06', '나중 것')]):
        ws.cell(12 + k, 4, rv); ws.cell(12 + k, 6, dt); ws.cell(12 + k, 8, txt)
    bio = io.BytesIO(); wb.save(bio)
    os.makedirs(os.path.join(docs, '999002_P01202200001'))
    with zipfile.ZipFile(os.path.join(docs, '999002_P01202200001', '승인원_999002_REV01.ZIP'), 'w') as z:
        z.writestr('inner.xlsx', bio.getvalue())
    j = generate('999002', '02', remark='공급업체 변경', is_pre=True)
    names, rows, _ = read_xlsx_rev([p for p in j['made'] if p.endswith('.xlsx')][0])
    check('이전 2줄(0·1) + 이번 2 = 3줄', [r.get('Revision') for r in rows] == ['0', '1', '2'], rows)
    check('이전 줄 내용 그대로', rows and rows[1].get('Revision History') == 'BM 변경' and rows[1].get('Date') == '2021.03.04', rows)
    check('이번 줄 = Remark 원문(가승인원 표시 안 붙음) · Step 가승인원',
          rows and rows[-1].get('Revision History') == '공급업체 변경' and rows[-1].get('Step') == '가승인원', rows[-1:])
    check('메시지에 출처 파일 이름', '승인원_999002_REV01.ZIP' in (j.get('message') or ''), j.get('message'))
    _, _, drows, _ = read_docx([p for p in j['made'] if p.endswith('.docx')][0])
    check('워드도 같은 3줄', [r.get('Revision') for r in drows] == ['0', '1', '2'], drows)

    print('②-b 실제 쪽 수 — Word·Excel 로 PDF 를 만들어 센다(오피스·py -3-32 pywin32 없으면 건너뜀)')
    pages = count_pages(j['made'])
    if pages is None:
        print('  ⏭ 오피스 COM 을 못 불러 건너뜀')
    else:
        check('워드 2쪽(표지 1 + 이력 1)', pages.get('docx') == 2, pages)
        check('엑셀 2쪽 — 표지가 빈 쪽 없이 1쪽', pages.get('xlsx') == 2, pages)

    print('③ 이전 이력 없음 · Rev01 → 내용은 지어내지 않고 비움')
    j = generate('999003', '01')
    _, rows, _ = read_xlsx_rev([p for p in j['made'] if p.endswith('.xlsx')][0])
    check('1줄 · 내용 칸 빈칸', len(rows) == 1 and not rows[0].get('Revision History'), rows)
    check('메시지가 "내용 칸은 비움" 을 말함', '비움' in (j.get('message') or ''), j.get('message'))

    print(f'④ 실제 로컬 사본({code_real}) 에서 읽기')
    kb.sap_folder_path = real_folder_path
    prior, src = kb._approval_prior_rev_rows(code_real)
    if not prior:
        print(f'  ⏭ {code_real} 의 개정이력을 로컬에서 못 찾아 건너뜀')
    else:
        check(f'실제 파일 {src} 에서 {len(prior)}줄', len(prior) >= 1 and all('Revision History' in r for r in prior), prior)

    print(f'\n결과: {len(PASS)} 통과 / {len(FAIL)} 실패 (출력 폴더 {out})')
    return 1 if FAIL else 0


if __name__ == '__main__':
    sys.exit(main())
