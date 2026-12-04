"""원본저장 8종 최종 점검 (2026-12-04) — 앱이 보낸 요청을 지금 백엔드 코드로 다시 돌리고 Office 로 PDF·한눈에 보기 그림을 만든다.

쓰는 법:
  1) 앱(또는 tests/model-spec-revhist-sign.html)에서 각 문서 💾 원본저장을 누르며 백엔드로 가는 요청 본문을 모아
     [{"id":"model-spec","r":{"url":"/doc/model-spec-xlsx","body":"{...}"}}, ...] 모양 JSON 파일로 둔다
     (javascript_tool 결과 파일처럼 [{"type":"text","text":"<위 JSON 문자열>"}] 로 감싸져 있어도 된다).
  2) python -I tests/doc_original_render.py <요청.json> <출력폴더>
  3) 출력폴더의 *_sheet.png 를 눈으로 본다(쪽 나뉨·잘린 줄·테두리).
⚠️ Word·Excel·PowerPoint 가 깔린 Windows PC 에서만(COM). 백엔드는 app.test_client() 로 — 5000번 프로세스를 안 건드린다.
찾은 것: 라벨사양서 가로 3쪽 쪼개짐 · 첨부1 인건비 2×2쪽 · 모델명세서 그림이 오른쪽 테두리 덮음(열 폭 공식) ·
DR SPEC 16줄 중 14~16 잘림(18pt) · 의뢰서 빈 값 칸이 제목으로.
"""
import sys, os, json, io
sys.path.insert(0, os.getcwd())
src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
arr = json.load(open(src, encoding='utf-8'))
if isinstance(arr, list) and arr and isinstance(arr[0], dict) and 'type' in arr[0]: arr = json.loads(arr[0]['text'])
if isinstance(arr, str): arr = json.loads(arr)
import kortek_backend as kb
c = kb.app.test_client()
ext = {'/doc/docx':'docx','/doc/sample-report-docx':'docx','/doc/stage-dr-pptx':'pptx','/doc/label-spec-xlsx':'xlsx','/doc/model-spec-xlsx':'xlsx','/doc/product-spec-docx':'docx','/doc/xlsx-fill':'xlsx','/doc/docx-fill':'docx'}
for x in arr:
    r = x['r']
    if not r: print(x['id'], 'NO BODY'); continue
    resp = c.post(r['url'], data=r['body'], content_type='application/json')
    fn = os.path.join(outdir, x['id'] + '.' + ext[r['url']])
    open(fn, 'wb').write(resp.data)
    print(x['id'], resp.status_code, len(resp.data), {k:v for k,v in resp.headers.items() if k.startswith('X-')})

# ── PDF·한눈에 보기 ──
import glob
import win32com.client, pythoncom, pymupdf
from PIL import Image
d = outdir
pythoncom.CoInitialize()
res = {}
for f in sorted(glob.glob(os.path.join(d, '*.*'))):
    if not f.lower().endswith(('.docx','.xlsx','.pptx')): continue
    f = os.path.abspath(f); pdf = f.rsplit('.',1)[0] + '.pdf'
    try:
        if f.endswith('.docx'):
            a = win32com.client.DispatchEx('Word.Application'); a.Visible=False; a.DisplayAlerts=0
            doc = a.Documents.Open(f, ReadOnly=True); doc.ExportAsFixedFormat(pdf, 17); doc.Close(False); a.Quit()
        elif f.endswith('.xlsx'):
            a = win32com.client.DispatchEx('Excel.Application'); a.DisplayAlerts=False
            wb = a.Workbooks.Open(f, 0, True); wb.ExportAsFixedFormat(0, pdf); wb.Close(False); a.Quit()
        else:
            a = win32com.client.DispatchEx('PowerPoint.Application')
            p = a.Presentations.Open(f, True, False, False); p.SaveAs(pdf, 32); p.Close(); a.Quit()
    except Exception as e:
        print(os.path.basename(f), 'FAIL', e); continue
    doc = pymupdf.open(pdf); n = doc.page_count
    ims = [Image.frombytes('RGB', (pm.width, pm.height), pm.samples) for pm in (doc[i].get_pixmap(dpi=28) for i in range(n))]
    cols = min(n, 6); rows = (n + cols - 1)//cols
    W = max(i.width for i in ims); H = max(i.height for i in ims)
    sheet = Image.new('RGB', (cols*W + (cols+1)*6, rows*H + (rows+1)*6), (120,120,120))
    for i, im in enumerate(ims): sheet.paste(im, (6 + (i%cols)*(W+6), 6 + (i//cols)*(H+6)))
    sheet.save(f.rsplit('.',1)[0] + '_sheet.png'); print(os.path.basename(f), 'pages', n)
