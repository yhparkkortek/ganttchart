import { runScene } from './studio.mjs';
import { phone } from './slides.mjs';
// 답장의 모양은 kortek_backend.py(_brief_text_for · _daily_summary_text · _tg_ai 접수 문구)를 따른다 — 내용은 지어낸 것.
const d = new Date(), p2 = n => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const BRIEF = `☀️ <b>${p2(d.getMonth() + 1)}/${p2(d.getDate())} 아침 브리핑</b> — 김데모<br><br><b>📔 어제 적은 해야 할 일</b> 1건<br>• AD 보드 2차 제작 — 커넥터 입고 확인<br><br><b>📨 새로 들어온 메일 업무</b> 1건<br>• 포장 사양 검토 요청 <i>[SAMPLE 32]</i><br><br><b>📆 이번 주 마감</b><br>• AD 보드 2차 제작<br>• 신뢰성 시험 계획 승인`;
const NOTE = ['AD 보드 2차 제작', '한일: 부품 입고 확인', '할일: 조립 일정 정리'];
const SAVED = `📔 <b>${day}</b> 일일보고<br><br>• <b>AD 보드 2차 제작</b><br>&nbsp;&nbsp;&nbsp;한 일: 부품 입고 확인<br>&nbsp;&nbsp;&nbsp;해야 할 일: 조립 일정 정리<br><br>(지금 저장된 내용입니다 — 더 보내면 이어 붙습니다)`;
const ANS = `<b>이번 주 마감 업무 3건</b><br>• 커넥터 공급 일정 확인 — 막힌 일<br>• AD 보드 2차 제작 — 할 일<br>• 신뢰성 시험 계획 승인 — 결정·요청`;
const on = async (S, i) => { await S.ev(`document.getElementById('v-m${i}').style.display = 'block'; void 0`); await S.hold(.2); };
const type = async (S, t, sec) => { const n = [...t].length; for (let i = 1; i <= n; i++) { await S.ev(`document.getElementById('v-in').textContent = ${JSON.stringify([...t].slice(0, i).join(''))}; void 0`); await S.hold(sec / n); } };
const send = (S, i) => S.ev(`document.getElementById('v-in').innerHTML = '<span style="color:#a0a8ae;">메시지</span>'; document.getElementById('v-m${i}').style.display = 'block'; void 0`);
await runScene({
    no: '5-7',
    setup: S => S.slide(phone('출근 전에 먼저', '근무일 아침 8시 30분(기본)<br>내 업무 브리핑이 도착합니다', [['bot', BRIEF, '08:30']])),
    acts: [
        [[.25, S => on(S, 0)]],
        [[.0, S => S.slide(phone('적어 보내면<br>일일 노트로', '업무 이름<br>한일: … &nbsp;할일: …', [['me', NOTE.join('<br>'), '17:40'], ['bot', SAVED, '17:40']]))], [.04, S => type(S, NOTE.join('\n'), 2.6)], [.6, async S => { await send(S, 0); await S.hold(.6); await on(S, 1); }]],
        [[.0, S => S.slide(phone('/ai 로 질문', '답은 내 컴퓨터에 켜 둔 앱이 만듭니다<br>앱이 열려 있어야 합니다', [['me', '/ai 이번 주 마감 업무', '17:52'], ['bot', '🤖 접수했습니다 — PC 앱이 답을 만드는 중입니다. (보통 10~60초)', '17:52'], ['bot', ANS, '17:52']]))], [.03, S => type(S, '/ai 이번 주 마감 업무', 1.6)], [.28, async S => { await send(S, 0); await S.hold(.5); await on(S, 1); }], [.6, S => on(S, 2)]]
    ], rest: { 1: 1, 2: 1.2, 3: 1 }
});
