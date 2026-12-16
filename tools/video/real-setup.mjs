// 실제 자료 장면(3-6 ~ 3-11)이 같이 쓰는 준비. 이름·코드는 video-out/real.json 에서만 온다
import { sleep } from './studio.mjs';
import { REAL } from './real.mjs';
export const A = k => `#bomplace-overlay [data-bp-act="${k}"]`, B = k => `#bomplace-overlay [data-b3="${k}"]`, item = c => `#bp-list [data-bp-item="${c}"] .bp-desc`;
// 모델이 없는 아래쪽 빈 곳을 끈다 — 모델 위에서 끌면 그 부품이 골라져 초록이 된다
export const spin = async (S, dx, dy, sec) => { const r = await S.rect('#bp-right canvas'), y = r.y + r.h * .9 - Math.max(0, dy); await S.dragXY(r.x + r.w * .5 - dx / 2, y, r.x + r.w * .5 + dx / 2, y + dy, sec); };
// 3D 확대(휠) — 한 번에 튀지 않게 나눠서
export const wheel = async (S, dy, sec = .8) => { const r = await S.rect('#bp-right canvas'); await S.move(r.x + r.w / 2, r.y + r.h * .55, .4); const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { await S.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: r.x + r.w / 2, y: r.y + r.h * .55, deltaX: 0, deltaY: dy / n }); await S.frame(); } };
export const slider = async (S, from, to, sec = 1.5) => { const sel = '#bomplace-overlay [data-b3ex]'; await S.point(sel); const n = Math.round(sec * 30); for (let i = 1; i <= n; i++) { await S.ev(`(() => { const e = __find(${JSON.stringify(sel)}); e.value = ${from + (to - from) * i / n}; e.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.frame(); } };
/** 화면에 나올 때까지 기다린다(찍지 않는 시간) */
export const until = async (S, js, ms = 120000) => { const t = Date.now() + ms; while (Date.now() < t) { if (await S.ev(`!!(${js})`).catch(() => false)) return; await sleep(400); } throw new Error('기다려도 안 나온다: ' + js.slice(0, 80)); };
// 한 번에 안 커질 때가 있다(닫기 전에 전체 크기였던 창) → 커질 때까지 최대 세 번
export const maximize = async S => { for (let i = 0; i < 3 && !await S.ev(`document.getElementById('bomplace-box').offsetWidth > innerWidth * .9`); i++) { await S.ev(`document.getElementById('bomplace-max').click(); void 0`); await sleep(500); } };
/** 부품배치(기구) 창을 제품 3D 로 연다 */
export async function openMech(S, key = 'mech') {
    const R = REAL(key); await S.ev(`mcSwitchUnit(${JSON.stringify(R.unit)}); switchTab('bom'); void 0`); await sleep(2500);
    await S.ev(`document.getElementById('bom-place-btn').click(); void 0`); await until(S, `document.querySelector('#bp-right canvas') && /부품 \\d+개/.test(document.getElementById('bp-right').innerText)`); await sleep(1500); await maximize(S); await sleep(2500); return R;
}
/** 회로뷰어를 그 보드로 연다 */
export async function openBoard(S, key) {
    const R = REAL(key); await S.ev(`mcSwitchUnit(${JSON.stringify(R.unit)}); switchTab('elecparts'); _switchElecView(${JSON.stringify(R.type)}); void 0`); await sleep(3000);
    await S.ev(`bomPlacementOpenPart(${JSON.stringify({ type: R.type, model: R.part, code: R.code })}); void 0`); await sleep(2500); await maximize(S);
    await until(S, `document.querySelector('#bp-canvas img') && /설치지점 \\d+/.test(document.getElementById('bp-right').innerText)`); await sleep(2500); return R;
}
export const wait3d = S => until(S, `/부품 \\d+개/.test(document.getElementById('bp-right').innerText) && document.querySelector('#bp-right canvas')`).then(() => sleep(+process.env.W3D || 20000));
/** STEP 을 실제로 만들고 그 파일을 잡아 둔다. 앱의 완료 안내는 진짜 그대로(오래 보이게만) */
export async function exportStep(S, click) {
    await S.ev(`(() => { window.__step = null; const f = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { if (/step/.test(b.type)) window.__step = b; return f(b); }; window.showToast = (m, ...a) => { if (!/STEP/.test(m)) return; const st = window.setTimeout; window.setTimeout = (g, ms, ...x) => st(g, ms > 900 ? ms * 6 : ms, ...x); try { window.__toast0(m, ...a); } finally { window.setTimeout = st; } }; })(); void 0`);
    await click(); await until(S, 'window.__step');
}
export const stepBytes = async S => Buffer.from(await S.ev(`(async () => { const u = new Uint8Array(await window.__step.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); })()`), 'base64');
