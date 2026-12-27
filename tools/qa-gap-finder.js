// 🔎 AI 문답 학습 빈틈 찾기 (2026-12-27) — 쌓인 질문끼리 글자 모양을 견줘 "비슷한 말은 앱이 바로 답하는데 이것만 AI 로 가는" 질문을 뽑는다.
//    생각은 오픈소스 semantic-router(예시 질문과의 유사도로 길 고르기)에서, 계산은 글자 2~3개 묶음 TF-IDF 로(내려받는 모델 0, AI 0회).
//    ⚠️ 판정에 쓰지 말 것 — 실측에서 유사도 0.8 이상도 같은 길일 확률이 80% 였다. 사람이 보고 고칠 후보 목록이다.
//    사용: node tools/qa-gap-finder.js <질문목록.txt(한 줄에 하나)> [프로젝트색인.json] [기준 0.65]
//    질문 목록·색인엔 실제 이름이 들어 있으니 저장소 밖에 둘 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
const [, , qf, ixf, thArg] = process.argv, TH = parseFloat(thArg || (/^[\d.]+$/.test(ixf || '') ? ixf : '') || '0.65');
if (!qf) { console.log('사용: node tools/qa-gap-finder.js 질문목록.txt [project_index.json] [0.65]'); process.exit(1); }
const noop = function () {}, el = new Proxy(noop, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'style' ? {} : el, apply: () => null });
const IX = ixf && fs.existsSync(ixf) ? (JSON.parse(fs.readFileSync(ixf, 'utf8')).projects || []) : [], store = {};
const w = { addEventListener: noop, removeEventListener: noop, setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop, requestAnimationFrame: noop, console: { log: noop, warn: noop, info: noop, error: noop },
    localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }, removeItem: noop },
    document: { addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => el, body: el, head: el, documentElement: el },
    location: { search: '', href: '' }, navigator: { userAgent: '' }, fetch: () => Promise.reject(new Error('no net')), _t: k => k, _ganttQaHistory: [], sendGanttQaMessage: noop, _projectIndexCache: { data: { projects: IX } } };
w.window = w; w.globalThis = w; w.self = w; vm.createContext(w);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '109-qa-followup.js'), 'utf8'), w);
const route = q => { try { const r = w._qaFollowupResolve(q); return r && r.direct || ''; } catch (e) { return ''; } };
// 이름·숫자는 같은 것으로 본다 — 프로젝트 이름은 색인에서, 그 밖의 영문 낱말도 이름 취급
const names = new Set(); IX.forEach(p => String(p.file_name || '').replace(/\.json$/, '').split(/[^A-Za-z가-힣]+/).forEach(x => { if (x.length > 2) names.add(x.toLowerCase()); }));
const norm = q => q.toLowerCase().split(/\s+/).map(x => /^[a-z][a-z0-9\-]{2,}$/.test(x) && !/^(jira|bom|eco|sap|spec|pm|proto|dvr|pra)$/.test(x) || names.has(x) ? '§' : x).join(' ').replace(/\d+/g, '0').replace(/[^\p{L}§0]+/gu, ' ').replace(/(§[ 0]*)+/g, '§ ').trim();
const feat = s => { const f = {}; s.split(' ').forEach(x => { const t = '_' + x + '_'; for (let n = 2; n <= 3; n++) for (let i = 0; i + n <= t.length; i++) { const g = t.substr(i, n); f[g] = (f[g] || 0) + 1; } }); return f; };
const seen = new Set(), D = [];
fs.readFileSync(qf, 'utf8').split(/\r?\n/).map(x => x.trim()).filter(Boolean).forEach(q => { const n = norm(q); if (!n || seen.has(n)) return; seen.add(n); D.push({ q, n, r: route(q) }); });
const df = {}; D.forEach(x => { x.f = feat(x.n); for (const g in x.f) df[g] = (df[g] || 0) + 1; });
D.forEach(x => { let s = 0; for (const g in x.f) { x.f[g] *= Math.log(1 + D.length / df[g]); s += x.f[g] ** 2; } s = Math.sqrt(s) || 1; for (const g in x.f) x.f[g] /= s; });
const yes = D.filter(x => x.r), no = D.filter(x => !x.r && !/(^|\s)(그|그거|이거|저거|거기|위)\s|^(그|이)\S?\s/.test(x.q));
const near = no.map(x => { let b = null, bs = 0; yes.forEach(y => { let s = 0; for (const g in x.f) if (y.f[g]) s += x.f[g] * y.f[g]; if (s > bs) { bs = s; b = y; } }); return { x, b, s: bs }; }).filter(z => z.s >= TH).sort((a, b) => b.s - a.s);
console.log('서로 다른 질문 ' + D.length + ' · 바로 답함 ' + yes.length + ' · AI 로 감 ' + (D.length - yes.length) + ' · 빈틈 후보(유사도 ' + TH + ' 이상) ' + near.length);
near.forEach(z => console.log(z.s.toFixed(2) + ' ' + z.b.r + ' | ' + z.x.q + ' → ' + z.b.q));
