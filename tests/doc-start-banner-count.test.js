// '처음 쓰는 문서' 띠 판정(_docCopyCount)이 그리기만 해도 생기는 빈 틀을 값으로 세지 않는지 (2026-12-07)
// 실행: node tests/doc-start-banner-count.test.js
// js/67 의 진짜 소스(DOC_COPY_SKIP_KEYS·_docCopyEmpty·_docCopyCount)를 잘라 돌린다.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '67-document-page.js'), 'utf8');
const a = src.indexOf('var DOC_COPY_SKIP_KEYS');
const b = src.indexOf('// 어느 프로젝트의 documents 에서');
if (a < 0 || b < 0) { console.error('소스에서 구간을 못 찾음'); process.exit(1); }
const body = src.slice(a, b);
const fn = new Function('window', body + '; return { count: _docCopyCount };');
const { count } = fn({});
let pass = 0, fail = 0;
const t = (name, got, want) => { if (got === want) { pass++; } else { fail++; console.log('FAIL', name, 'got', got, 'want', want); } };

// 화면을 한 번 그린 뒤의 빈 라벨사양서 리비전(실제 _docData·_docLabelAttachData·labelCerts 가 만드는 모양)
const views = () => ({ all: { img: null, folder: null, marks: [] }, front: { img: null, folder: null, marks: [] } });
const blank = {
    fields: {}, att: {}, labelItems: [],
    labelCerts: { certs: [], ratings: [] },
    labelAttach: { product: { view: 'all', views: views(), viewSel: { all: true } }, box: { view: 'all', views: views(), viewSel: { all: true } } },
    savedAt: '2026-12-07T00:00:00Z',
};
t('그린 뒤 빈 문서 = 0', count(blank), 0);
t('＋만 누른 행(자동 메모) = 0', count(Object.assign({}, blank, { labelItems: [{ size: '', code: '', position: '', note: '제조지: VN' }] })), 0);
t('코드 적힌 행 = 1', count(Object.assign({}, blank, { labelItems: [{ size: '', code: '124291', position: '', note: 'x' }] })), 1);
const withImg = JSON.parse(JSON.stringify(blank)); withImg.labelAttach.product.views.all.img = 'a.png';
t('도면 그림 있음 = 1', count(withImg), 1);
const withMark = JSON.parse(JSON.stringify(blank)); withMark.labelAttach.box.views.front.marks = [{ x: 1 }];
t('표시 있음 = 1', count(withMark), 1);
t('칸 하나 적음 = 1', count(Object.assign({}, blank, { fields: { BUYER: 'LNW' } })), 1);
// 다른 서식(일반 fields) 동작 그대로
t('일반 서식 빈 것 = 0', count({ fields: {}, att: {} }), 0);
t('일반 서식 칸 2 = 2', count({ fields: { a: '1', b: '2' }, att: {} }), 2);

console.log((fail ? '❌' : '✅') + ' ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
