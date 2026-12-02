# -*- coding: utf-8 -*-
"""📝 개발발의서(.xlsx) · 설계입력기준서(.docx) 원본 양식 만들기 (2026-12-02)

개발의뢰서가 접수되면 PM 이 쓰는 두 문서 — 실제 문서 한 벌씩에서 **값만 비운 양식**을 뽑는다.

  py -3 -I tools/build-dev-docs-templates.py <개발발의서_….xlsx> <설계입력기준서_….docx> [templates]

만드는 것
  templates/개발발의서_양식.xlsx       시트 5장(1. 발의서 · 2. Revision · 3. 추정재료비목표 ·
                                       4, 제품개발투자비용 · 첨부1. 인건비 산출양식) — 서식·병합·수식 그대로, 입력값만 비움
  templates/설계입력기준서_양식.docx   값 자리마다 `{{칸}}` 표식, 그림 4곳은 회색 자리 그림(`slot:<열쇠>`)

원칙 (모델명세서·PRODUCT SPEC 양식과 같다)
  · 모양(병합·테두리·글꼴·수식·머리글·바닥글)은 손대지 않는다 — 값만 비운다.
  · ⚠️ 이 저장소는 GitHub Pages 로 **공개**다. 원본엔 실명·프로젝트 코드·고객·원가·인건비·
    견적서 그림·외부 파일 연결(30개)·이름 붙은 범위(150여 개)·M.C 원가 시트가 들어 있다 →
    M.C 시트(R1·R2…)·숨은 시트·외부 연결·이름 범위·메모·견적서 그림은 **통째로 뺀다**(회사 로고만 남김).
  · 끝에 **민감어 검사** — 원본에서 지운 값이 결과 파일 어디에도 없어야 한다(값은 실행할 때
    원본에서 읽어 대조만 하고 이 스크립트엔 적지 않는다) + 모양 패턴(PN·모델명·고객 약칭).
원본 파일은 저장소에 넣지 않는다.
"""
import copy
import hashlib
import importlib.util
import io
import os
import re
import sys
import zipfile

sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ps_tpl', os.path.join(HERE, 'build-product-spec-template.py'))
ps = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ps)
from docx import Document  # noqa: E402
from docx.oxml.ns import qn  # noqa: E402

# ══ 개발발의서 (.xlsx) ═══════════════════════════════════════════════════════════════════
XLSX_KEEP = ['1. 발의서', '2. Revision', '3. 추정재료비목표', '4, 제품개발투자비용', '첨부1. 인건비 산출양식']
# 비울 칸(입력값) — 수식 칸은 범위 안에 있어도 남긴다(그 줄의 합계·환산이 그대로 돈다)
XLSX_CLEAR = {
    '1. 발의서': ['D8', 'H8', 'D9', 'H9', 'D10', 'D11', 'H11', 'D13:H13', 'I15', 'D17', 'D19:I19', 'D20', 'D21', 'D22'],
    '2. Revision': ['B9:I28'],
    '3. 추정재료비목표': ['F6', 'G8:I40'],
    '4, 제품개발투자비용': ['K8', 'H12:H34', 'L12:L44', 'K12', 'K13', 'K24', 'K28', 'K31', 'I41:I43'],
    '첨부1. 인건비 산출양식': ['J4', 'F8:U8', 'B9:V22'],
}
# 팀별로 세로 병합된 소속 칸은 줄마다 따로 쓰도록 푼다(사람 수가 프로젝트마다 다르다)
XLSX_UNMERGE = {'첨부1. 인건비 산출양식': ['B9:B13', 'B14:B19', 'B20:B22']}


def _cells(ws, ref):
    from openpyxl.utils import range_boundaries
    if ':' not in ref:
        return [ws[ref]]
    c1, r1, c2, r2 = range_boundaries(ref)
    return [ws.cell(row=r, column=c) for r in range(r1, r2 + 1) for c in range(c1, c2 + 1)]


def build_xlsx(src, out):
    import openpyxl
    from openpyxl.cell.cell import MergedCell
    wb = openpyxl.load_workbook(src)
    removed_vals = set()
    for ws in list(wb.worksheets):
        if ws.title not in XLSX_KEEP:
            # M.C 원가 시트·숨은 시트는 통째로 뺀다(검사는 비운 칸 값만 본다 — 그 시트의 'Touch' 같은 머리글이 양식에도 있다)
            wb.remove(ws)
    # 로고만 남긴다 — 1번 시트에 있는 그림(모든 시트 공통 머리 로고)과 같은 바이트만
    logo = None
    first = wb[XLSX_KEEP[0]]
    # ⚠️ 읽어 온 그림은 바이트 스트림이 이미 닫혀 있어(openpyxl) 크기(가로·세로)로 같은 그림을 가린다
    if first._images:
        logo = (first._images[0].width, first._images[0].height)
    for ws in wb.worksheets:
        ws._images = [im for im in ws._images if logo and (im.width, im.height) == logo]
        for name, refs in XLSX_UNMERGE.items():
            if ws.title == name:
                for r in refs:
                    if r in [str(m) for m in ws.merged_cells.ranges]:
                        ws.unmerge_cells(r)
        for ref in XLSX_CLEAR.get(ws.title, []):
            for c in _cells(ws, ref):
                if isinstance(c, MergedCell):
                    continue
                v = c.value
                if isinstance(v, str) and v.startswith('='):
                    continue
                if v not in (None, ''):
                    if isinstance(v, str) and len(v.strip()) >= 2:
                        removed_vals.add(v.strip())
                    c.value = None
        for row in ws.iter_rows():
            for c in row:
                if c.comment is not None:
                    c.comment = None
        try:
            ws.defined_names.clear()
        except Exception:
            pass
    # 외부 연결·이름 붙은 범위 — 전부 다른 사내 파일(네트워크 경로)을 가리킨다
    wb._external_links = []
    try:
        for k in list(wb.defined_names.keys()):
            del wb.defined_names[k]
    except Exception:
        pass
    wb.properties.creator = ''
    wb.properties.lastModifiedBy = ''
    wb.properties.title = ''
    wb.save(out)
    return removed_vals


# ══ 설계입력기준서 (.docx) ═══════════════════════════════════════════════════════════════
DOCX_IMAGES = ['img_block', 'img_mech', 'img_bm', 'img_touch']     # 본문 그림 순서대로
DOCX_TIMING_ROWS = 24      # 타이밍 표 줄 수(남는 줄은 채울 때 지운다)
DOCX_ELEC_LINES = 14       # 2.1.2 Electrical Spec 글머리 줄 수(빈 줄은 채울 때 문단째 지운다)


def _scrub_cell(tc):
    for t in tc.iter(ps.W_T):
        t.text = ''


def build_docx(src, out):
    doc = Document(src)
    removed = set()

    def take(tc):
        s = ''.join(t.text or '' for t in tc.iter(ps.W_T)).strip()
        if len(s) >= 2:
            removed.add(s)

    T = doc.tables
    # 표지 — 프로젝트 코드·과제명·팀·작성자
    for r, key in enumerate(['code', 'title', 'team', 'writer']):
        tc = T[0].rows[r].cells[1]._tc
        take(tc)
        ps._mark_cell(tc, '{{%s}}' % key)
    # Revision — 머리글 아래 6줄
    for r in range(1, len(T[1].rows)):
        for c, tc in enumerate([x._tc for x in T[1].rows[r].cells][:4]):
            take(tc)
            ps._mark_cell(tc, '{{rev.r%d.c%d}}' % (r, c))
    # 1.1 제품 요구 사항(Item 은 양식 그대로) · 1.2 규격 인증 · 2.3.2 BM · 2.4.1 Touch
    for ti, pre in ((3, 'req'), (5, 'cmp'), (10, 'bm'), (12, 'tch')):
        tbl = T[ti]
        # 세로로 합친 칸(BM 의 Note 'LCM Spec' 한 칸)은 python-docx 가 줄마다 같은 칸을 준다 — 첫 줄 열쇠 하나만.
        #   ⚠️ id() 로 기억하면 안 된다 — lxml 요소 껍데기는 버려지면 같은 id 가 다른 칸에 다시 쓰인다(실측: 엉뚱한 칸을 건너뜀).
        #      요소를 목록에 붙잡아 두고 `is` 로 본다.
        seen = []
        for r in range(1, len(tbl.rows)):
            cells = [x._tc for x in tbl.rows[r].cells]
            for c in (2, 3):
                if any(e is cells[c] for e in seen):
                    continue
                seen.append(cells[c])
                take(cells[c])
                ps._mark_cell(cells[c], '{{%s.r%d.c%d}}' % (pre, r, c))
            if pre == 'cmp':           # 인증 항목 이름도 프로젝트마다 다르다(CB·CE·FCC·UL…)
                take(cells[1])
                ps._mark_cell(cells[1], '{{%s.r%d.c1}}' % (pre, r))
    # 2.4.2 타이밍 표 — 첫 데이터 줄을 본으로 N 줄
    tbl = T[14]
    rows = list(tbl._tbl.iter(qn('w:tr')))
    proto = copy.deepcopy(rows[1])
    for tr in rows[1:]:
        for tc in tr.iter(qn('w:tc')):
            take(tc)
        tbl._tbl.remove(tr)
    for r in range(1, DOCX_TIMING_ROWS + 1):
        tr = copy.deepcopy(proto)
        for c, tc in enumerate(tr.iter(qn('w:tc'))):
            ps._mark_cell(tc, '{{tim.r%d.c%d}}' % (r, c))
        tbl._tbl.append(tr)
    # 2.1.2 Electrical Spec 글머리 — 첫 줄을 본으로, 빈 줄은 채울 때 문단째 지운다(`{{?…}}`)
    body = list(doc.element.body.iterchildren())
    start = None
    for i, el in enumerate(body):
        # ⚠️ 목차에도 '2.1.2 A/D board Spec' 이 있다 — 본문 제목(Electrical Spec)만
        if el.tag == ps.W_P and re.match(r'2\.1\.2\s*Electrical', ps._para_text(el).strip()):
            start = i
            break
    assert start is not None, '2.1.2 제목을 못 찾았습니다'
    bullets = []
    for el in body[start + 1:]:
        if el.tag != ps.W_P:
            break
        if ps._para_text(el).strip():
            bullets.append(el)
    assert bullets, '2.1.2 글머리가 없습니다'
    for b in bullets:
        removed.add(ps._para_text(b).strip())
    model = copy.deepcopy(bullets[0])
    anchor = bullets[-1]
    for i in range(1, DOCX_ELEC_LINES + 1):
        p = copy.deepcopy(model)
        for t in list(p.iter(ps.W_T)):
            t.text = ''
        first_t = next(p.iter(ps.W_T), None)
        if first_t is None:
            ps._put_text(p, '{{?elec.l%d}}' % i)
        else:
            first_t.text = '{{?elec.l%d}}' % i
            first_t.set(ps.XML_SPACE, 'preserve')
        anchor.addnext(p)
        anchor = p
    for b in bullets:
        b.getparent().remove(b)
    # 그림 4곳 — 회색 자리 그림 + slot 열쇠
    pics = []
    for el in doc.element.body.iterchildren():
        if el.tag == ps.W_P:
            pics.extend(ps._picture_drawings(el))
    assert len(pics) == len(DOCX_IMAGES), ('그림 수가 다릅니다', len(pics))
    for dr, key in zip(pics, DOCX_IMAGES):
        ext = dr.find('.//' + qn('wp:extent'))
        cx, cy = int(ext.get('cx')), int(ext.get('cy'))
        rid, _img = doc.part.get_or_add_image(io.BytesIO(ps._placeholder_png(cx / 9525 / 2, cy / 9525 / 2)))
        dr.find('.//{%s}blip' % ps.A_NS).set('{%s}embed' % ps.R_NS, rid)
        docpr = dr.find('.//' + qn('wp:docPr'))
        docpr.set('descr', 'slot:%s' % key)
        docpr.set('name', 'slot %s' % key)
    ps._finalize(doc)
    doc.save(out)
    return removed


# ══ 민감어 검사 ══════════════════════════════════════════════════════════════════════════
PATTERNS = [r'\bKT[SK]\d{3}[A-Z]{3}\d{2}\b', r'\bMV\d{3}[A-Z]{3}-', r'\bG2\d{3}[A-Z]{2}\b',
            r'\bLNW\b', r'Light\s*&\s*Wonder', r'\bBOE\b',
            r'\b5\d{5}\b(?! 지급수수료)', r'\b30\d{4}\b']   # 6자리 PN — 회계 계정 코드('551912 지급수수료…')는 양식 글


def _texts_of(path):
    z = zipfile.ZipFile(path)
    out = []
    for n in z.namelist():
        if n.startswith('word/embeddings/') or n.startswith('xl/embeddings/') or n.startswith('xl/externalLinks/'):
            out.append(('LEFT', n))
            continue
        if not (n.endswith('.xml') or n.endswith('.rels')):
            continue
        s = z.read(n).decode('utf-8', 'replace')
        if n.startswith('docProps/'):
            out.append((n, re.sub(r'<[^>]+>', ' ', s)))
        else:
            txt = ' '.join(re.findall(r'<(?:w|a)?:?t(?:\s[^>]*)?>([^<]*)</(?:w|a)?:?t>', s))
            txt += ' ' + ' '.join(re.findall(r'(?:descr|title|name)="([^"]*)"', s))
            txt += ' ' + ' '.join(re.findall(r'<f>([^<]*)</f>', s))
            out.append((n, txt))
    return out


def scan(path, removed):
    import html as _h
    hits = []
    for n, txt in _texts_of(path):
        if n == 'LEFT':
            hits.append(('남은 파일', txt))
            continue
        txt = _h.unescape(txt)
        for pat in PATTERNS:
            for m in re.finditer(pat, txt):
                hits.append((n, m.group(0)))
        for v in removed:
            # 짧은 흔한 말(00·ALL·회로 등)은 양식 글과 겹친다 — 4자 이상 + 숫자·한글 이름처럼 값다운 것만
            short_name = len(v) >= 2 and re.fullmatch(r'[가-힣]{2,4}', v)   # 사람 이름(실명)도 본다
            if (len(v) >= 4 or short_name) and v in txt and not re.fullmatch(r'[\d.\- :/]+', v):
                hits.append((n, v[:40]))
    return hits


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    outdir = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '..', 'templates')
    ox = os.path.join(outdir, '개발발의서_양식.xlsx')
    od = os.path.join(outdir, '설계입력기준서_양식.docx')
    rx = build_xlsx(sys.argv[1], ox)
    rd = build_docx(sys.argv[2], od)
    bad = 0
    for p, rem in ((ox, rx), (od, rd)):
        hits = scan(p, rem)
        print('%s  %dKB  %s' % (os.path.basename(p), os.path.getsize(p) // 1024, 'OK' if not hits else 'SENSITIVE %d' % len(hits)))
        for h in hits[:30]:
            print('   ', h)
        bad += len(hits)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
