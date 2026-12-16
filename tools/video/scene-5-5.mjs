import { runScene } from './studio.mjs';
import { flow, cases } from './slides.mjs';
import { ask, openQa, top, M } from './qa-setup.mjs';
// 왼쪽 점검표는 앱 화면이 아니라 설명용으로 얹은 것이다. 대조 결과는 장면이 돌 때 답 글과 원본 자료를 실제로 맞춰 본 값
const Q = ['이번 주 시작 업무', '#G10 자세히', '#G10 메일 원문 요약', 'DEMO-12 지금 상태'];
const panel = `(() => { const r = document.querySelector('#gantt-qa-modal .modal-box, #gantt-qa-box') || document.querySelector('${M}'); const d = document.createElement('div'); d.id = 'sim'; d.style.cssText = 'position:fixed;left:236px;top:120px;width:818px;height:912px;box-sizing:border-box;z-index:2147480000;background:#23292f;color:#e9edf0;border-radius:12px;padding:26px 30px;font:500 22px/1.5 "Malgun Gothic",sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden;'; d.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><b style="font-size:28px;">점검하는 쪽 — 개발 AI · 자동 점검 도구</b><span style="font-size:17px;color:#9fb0bb;">설명용 화면</span></div><div style="margin-top:16px;padding:14px 18px;border-radius:10px;background:#2f3840;font-size:20px;line-height:1.75;"><b style="color:#9fd0ff;">이어 묻는 규칙</b><br>업무 번호가 나오면 → 자세히 · 메일 · 담당<br>JIRA 번호가 나오면 → 상태 · 댓글 · 원인<br>표가 나오면 → 그 중 첫 번째 · 제일 급한 것</div><div id="sim-b" style="margin-top:10px;"></div>'; document.body.appendChild(d);
  window.__sim = h => { const b = document.getElementById('sim-b'); b.insertAdjacentHTML('beforeend', h); }; })(); void 0`;
const line = (S, h) => S.ev(`__sim(${JSON.stringify(h)}); void 0`).then(() => S.frame());
const askLine = (S, n, why) => line(S, `<div style="margin-top:14px;"><span style="color:#ffb066;font-weight:800;">질문 ${n}</span>&nbsp; ${Q[n - 1]}<div style="font-size:18px;color:#9fb0bb;">${why}</div></div>`);
// 답 글에 그 값이 있는지와 원본 값을 같이 본다
const check = async (S, what, origin, js) => { const [ok, v] = JSON.parse(await S.ev(`(async () => { const t = document.querySelector('${M}').innerText; const v = String(await (${js})); return JSON.stringify([t.includes(v), v]); })()`)); if (!ok) console.log('대조 안 맞음', what, v); await line(S, `<div style="display:flex;gap:14px;margin-top:8px;font-size:21px;"><b style="color:${ok ? '#7fdc9a' : '#ff8a7a'};">${ok ? '✓ 같음' : '✕ 다름'}</b><span>${what} <b>${v}</b> = ${origin}</span></div>`); };
const ROW = `globalData.find(r => r && r._mailRaw && /커넥터 변경 검토/.test(r._mailRaw.subject))`;
const CASE = [['"내년 설 연휴 며칠이야"', '앱 자료에 없다고 답함', '공지 본문을 열어 날짜로 답함'], ['"○○ 님 열린 이슈 보여줘"', '20건 있는데 0건', '전체 프로젝트에서 20건'], ['없는 이슈 번호를 물음', '내용을 지어냄', '그런 번호는 없다고 답함'], ['"그 중 첫 번째 자세히"', '열려 있던 다른 프로젝트로 답함', '앞 답의 그 프로젝트에서 답함']];
const list = n => cases('점검에서 걸러 내 고친 사례', CASE, n);
await runScene({
    no: '5-5',
    setup: async S => { await openQa(S); await S.ev(panel); const cap = S.cap; S.cap = t => cap(t, /대조|오른쪽|다음/.test(t) ? 33 : 50); },
    acts: [
        [[.12, S => S.box('#sim')], [.3, S => S.box(M)], [.5, async S => { await S.box(); await askLine(S, 1, '첫 질문 — 실무에서 나올 만한 말'); await ask(S, Q[0]); }]],
        [[.0, async S => { await askLine(S, 2, '앞 답에 #G10 이 나왔다 → 그 번호로 이어 묻기'); await ask(S, Q[1]); }], [.45, async S => { await askLine(S, 3, '메일에서 온 업무다 → 시작된 메일을 묻기'); await ask(S, Q[2]); }]],
        [[.0, async S => { await line(S, '<div style="margin-top:20px;border-top:1px solid #4a545c;padding-top:12px;color:#ffb066;font-weight:800;">원본과 대조</div>'); await check(S, '마감', '간트차트', `(d => +d.slice(5, 7) + '/' + +d.slice(8, 10))(String(${ROW}[3]))`); }], [.3, S => check(S, '보낸 사람', '메일 원문', `${ROW}._mailRaw.sender.split(' <')[0]`)], [.5, async S => { await askLine(S, 4, '메일에 커넥터 이야기 → 관련 JIRA 이슈 묻기'); await ask(S, Q[3]); await check(S, '상태', 'JIRA', `fetch('http://127.0.0.1:5000/jira/issue/DEMO-12').then(r => r.json()).then(d => (d.issue || d).status)`); }]],
        [[.0, S => S.slide(list(0))], [.14, S => S.slide(list(1))], [.38, S => S.slide(list(2))], [.55, S => S.slide(list(3))], [.74, S => S.slide(list(4))]],
        [[.0, S => S.slide(flow('한 바퀴가 끝나면 다시 처음으로', [['🧪', '묻기', '답을 따라 이어서'], ['📋', '대조', '원본과 같은지'], ['🔧', '고치기', '찾는 방법을 보강'], ['🔁', '다시 묻기', '같은 질문으로 확인']], { on: [3], note: '물어본 질문은 적어 두고, 새로운 질문으로 넓혀 갑니다' }))]]
    ], rest: { 1: 1, 2: 1, 3: 1.2, 4: 1.5, 5: 1 }
});
