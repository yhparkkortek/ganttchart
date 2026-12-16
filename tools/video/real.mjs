// 📂 실제 저장된 자료로 찍기 — **읽기만** 진짜 백엔드에서 받아 온다(받은 것은 video-out/real-cache 에 두고 다시 쓴다).
//    쓰기는 촬영기의 가짜 저장소(메모리)가 받으므로 사내 저장소는 한 글자도 안 바뀐다.
//    ⚠️ 이 저장소는 공개다 — 어느 프로젝트·보드·파일을 쓰는지는 video-out/real.json(저장소 밖)에만 적고 코드·대본엔 이름을 쓰지 않는다.
//    단가·담당자 이름·메일은 받자마자 버린다(화면에 나올 길이 없게).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
// real.json = { mech: {project, unit}, board: {project, unit, type, part, code}, led: {…} } — 장면은 이 열쇠만 안다
export const REAL = k => JSON.parse(fs.readFileSync('video-out/real.json', 'utf8'))[k];
const DIR = 'video-out/real-cache', ORIGIN = 'http://127.0.0.1:5000';
// fetch(undici)는 큰 파일에서 중간에 죽었다(ERR_ASSERTION) → http
const get = url => new Promise((ok, no) => http.get(url, r => { const c = []; r.on('data', d => c.push(d)); r.on('end', () => ok({ ok: r.statusCode === 200, status: r.statusCode, type: r.headers['content-type'] || 'application/octet-stream', b: Buffer.concat(c) })); r.on('error', no); }).on('error', no));
const PRICE = /^(FERTH|STPRS\d?|PEINH\d?|NETPR|WAERS)$|price|cost|단가|가격/i;
const strip = o => { if (Array.isArray(o)) o.forEach(strip); else if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (PRICE.test(k)) o[k] = ''; else strip(o[k]); } return o; };
// 프로젝트 파일: 부품·BOM·배치만 남긴다. 간트 업무(메일)·담당자·재료비는 버린다
function trim(buf) {
    const d = JSON.parse(buf.toString('utf8')), t = d.tabData || {}, keep = {};
    for (const k of ['bomByUnit', 'elecBomByType', 'elecCompare', 'bomPlacementByUnit', 'mcUnits', 'mcActiveUnit', 'themeColor', 'projectModels', 'briefSpecByUnit']) if (t[k] !== undefined) keep[k] = strip(t[k]);
    const g = d.globalData, meta = {}; for (const k of ['고객사', '모델명', '고객모델명', 'KTK모델명', 'KTKPN', '인치', '팀', '개발팀', 'models']) if (d.projectMeta && d.projectMeta[k] !== undefined) meta[k] = d.projectMeta[k];
    // 아는 칸만 새로 담는다(버릴 것을 고르면 메일 글이 다른 칸에 남는다)
    const o = { tabData: { ...keep, summary: {} }, projectMeta: meta, globalData: Array.isArray(g) ? g.slice(0, 2) : g && Array.isArray(g.rows) ? { ...g, rows: g.rows.slice(0, 2) } : g };
    if (d.colIdx) o.colIdx = d.colIdx;
    return Buffer.from(JSON.stringify(o));
}
/** 가짜 저장소가 모르는 읽기 요청을 진짜에서 받아 온다. 허용한 읽기 경로만, 나머지는 null */
export async function readReal(u, key) {
    const r = u.pathname, q = u.searchParams, rel = q.get('rel') || '', P = REAL(key).project;
    const ok = (r === '/nas/app/get' && (rel === P || /^App_Config\/(ElecPartLib_\w+|PanelSpecLibrary_Shared|PcbPartDims)\.json$/.test(rel)))
        || (r === '/doc/get' && /^(PARTS|DOCUMENT)\//.test(q.get('folder') || '')) || (r === '/doc/list' && /^(PARTS|DOCUMENT)(\/|$)/.test(q.get('folder') || ''));
    // 라벨 승인원: 찾기·그림 읽기만. 승인원에는 사람 서명 그림도 섞여 있어 정해 둔 도안 그림 말고는 화면에 못 나가게 한다
    const L = REAL(key).label, sap = L && /^\/sap-label-(search|images|image-bytes)$/.test(r) && (r !== '/sap-label-search' || q.get('code') === L.code) && (r !== '/sap-label-image-bytes' || L.members.includes(q.get('member')));
    if (!ok && !sap) return null;
    const x = new URLSearchParams(); for (const k of ['rel', 'folder', 'name', 'q', ...(sap ? ['code', 'path', 'inner', 'member'] : [])]) if (q.get(k)) x.set(k, q.get(k)); if (r === '/doc/list') x.set('nocreate', '1');
    const url = ORIGIN + r + '?' + x, f = path.join(DIR, createHash('sha1').update(url).digest('hex'));
    if (!fs.existsSync(f + '.json')) {
        const a = await get(url); let b = a.b;
        if (a.ok && rel === P) b = trim(b); else if (a.ok && r === '/sap-label-images') { const o = JSON.parse(b.toString('utf8')); o.images = o.images.filter(i => L.members.includes(i.member)); b = Buffer.from(JSON.stringify(o)); } else if (a.ok && r === '/nas/app/get') b = Buffer.from(JSON.stringify(strip(JSON.parse(b.toString('utf8')))));
        fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, b); fs.writeFileSync(f + '.json', JSON.stringify({ s: a.status, t: a.type, url }));
    }
    const m = JSON.parse(fs.readFileSync(f + '.json', 'utf8')); return { s: m.s, t: m.t, b: fs.readFileSync(f) };
}
/** 앱이 폴더 목록에서 찾는 파일(프로젝트·부품 라이브러리)은 시작할 때 미리 받아 둔다 → {경로: 글} */
export async function realFiles(key) {
    const out = {}, read = async (r, q) => readReal(new URL(ORIGIN + r + '?' + new URLSearchParams(q)), key);
    const names = ['ADBD', 'CAT_LED_PCBA', 'CONVBD', 'TOUCHCTRL', 'TSPGLASS'].map(n => `App_Config/ElecPartLib_${n}_Shared.json`).concat('App_Config/PanelSpecLibrary_Shared.json', 'App_Config/PcbPartDims.json', REAL(key).project);
    for (const rel of names) { const a = await read('/nas/app/get', { rel }); if (a && a.s === 200) out[rel] = a.b.toString('utf8'); else console.log('못 받음', rel); }
    return out;
}
export const realId = rel => 'nas_f_' + Buffer.from(rel).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// 화면 구석에 어떤 자료인지 밝혀 둔다
export const BADGE = `(() => { const d = document.createElement('div'); d.id = 'real-badge'; d.textContent = '실제 저장 자료 · 사내용'; d.style.cssText = 'position:fixed;left:1180px;top:15px;z-index:2147483500;pointer-events:none;background:#1f6f43;color:#fff;font:700 17px "Malgun Gothic",sans-serif;padding:5px 16px;border-radius:16px;'; document.documentElement.appendChild(d); })(); void 0`;
