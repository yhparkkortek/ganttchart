// ✍️ [2026-12-09 사용자 요청 "고객 사양 페이지도 문서 페이지 스타일로" → 같은 날 "M.C Table 도 같은 스타일로"]
//   표 페이지를 Document 작성 보기처럼 — 책상(회색) 위 종이 한 장 + 문서 제목 + 왼쪽 목차(구역으로 이동).
//   설치기 하나에 페이지마다 설정 한 줄(`PAGE_DESKS`, 데이터) — 고객 사양·재료비(M.C).
//
//   ⚠️ 표·저장 코드는 안 건드린다 — 표·tbody·스크롤 상자의 id 는 그대로, 스크롤 상자를 한 겹 감싸 옆에 목차를 세우고
//      표는 종이 상자(`.pd-paper`) 안으로 옮길 뿐이다. 저장(collectTabData)·엑셀 출력(데이터에서 만든다, js/42)·
//      엑셀 불러오기(데이터에 넣고 다시 그린다, js/42·45)·검색·행 조작은 무관하다.
//   ⚠️ 종이 안은 Document 와 같이 검정·회색(테마색 아님), 목차는 종이 밖이라 팔레트를 따른다(styles.css `pd-desk` 블록).
//   ⚠️ 인쇄는 예전 그대로 — 인쇄 사본엔 목차·종이 제목을 빼고 책상 배경도 없앤다(styles.css).
//   끄기: localStorage `gantt_bs_desk_off=1`(고객 사양) · `gantt_mc_desk_off=1`(재료비)
(function () {
    'use strict';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var esc = function (v) {
        return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    };
    // 📐 [2026-12-09 사용자 지적 "문서 목차는 모달이 붙어 좁아지면 숨는데 재료비는 안 숨는다"] Document(`DOC_DESK`)와 같은 규칙 —
    //   목차를 빼고도 종이 최소 폭(`paperMin`, 페이지 설정)이 남을 때만 목차를 둔다. 수치는 데이터.
    var PD_DESK = { outlineW: 168, marginW: 200, gap: 12, pad: 28 };
    // 👆 넓을 때도 사람이 접고 펼 수 있다 — 페이지마다 이 PC 에 기억(`gantt_pd_outline_fold_v1` = {bs:1, mc:1})
    var FOLD_KEY = 'gantt_pd_outline_fold_v1';
    var foldGet = function (id) { try { return !!(JSON.parse(localStorage.getItem(FOLD_KEY) || '{}')[id]); } catch (e) { return false; } };
    var foldSet = function (id, on) {
        var m = {}; try { m = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { m = {}; }
        if (on) m[id] = 1; else delete m[id];
        try { localStorage.setItem(FOLD_KEY, JSON.stringify(m)); } catch (e) { /* 저장 못 해도 화면은 바뀐다 */ }
    };
    // 다른 목차(Document js/67)도 같은 기억을 쓴다
    window._pdOutlineFoldGet = foldGet;
    window._pdOutlineFoldSet = foldSet;

    /** 종이 제목 아래 한 줄 — 지금 프로젝트·모델 */
    var projectInfo = function () {
        var pm = window.projectMeta || {};
        var unit = String(window.mcActiveUnit || '');
        var card = (Array.isArray(pm.models) ? pm.models : []).find(function (m) { return m && unit && m.unitId === unit; });
        return [
            ['Project', pm.고객사 || pm.프로젝트명 || ''],
            ['Model', unit],
            ['KTK PN', (card && card.KTKPN) || pm.KTKPN || pm.KTK모델명 || '']
        ];
    };

    // ✏️⚠️ [2026-12-09 사용자 요청 "고객 사양·재료비에도 수정·확인 칸"] Document 오른쪽 `수정·확인` 칸과 같은 모양.
    //   사용자 결정: 직접 고친 칸 = **변경 이력에 남은 칸**(지금 값이 이력의 마지막 새 값과 같은 칸 + 아직 사유를 안 물은 변경),
    //   확인할 칸 = **빈 칸**(고객 사양: 값 칸이 빈 줄 · 재료비: ITEM 은 있는데 금액이 하나도 없는 줄). 숨긴 줄은 안 센다.
    //   커서를 둔 칸의 이력은 아래 메모로 보여 준다(Document 의 출처 메모 자리). 읽기만 — 아무것도 쓰지 않는다.
    var normV = function (v) {
        var t = String(v == null ? '' : v).trim();
        var n = t.replace(/[$,\s]/g, '');
        return (n !== '' && !isNaN(+n)) ? String(+n) : t;
    };
    var visibleRow = function (tr) { return tr.style.display !== 'none' && tr.getClientRects().length > 0; };
    var BS_FIELD_LABEL = { type: 'TYPE', sub: 'TYPE2', modelA: 'Description', note: 'Note' };
    var MC_FIELD_LABEL = { type: 'TYPE', item: 'ITEM', group: 'GROUP', pn: 'P/N', spec: 'Specification',
        protoCost: 'PROTO A Cost', protoNre: 'PROTO A NRE', protoBCost: 'PROTO B Cost', protoBNre: 'PROTO B NRE',
        mpCost: 'MP Cost', mpNre: 'MP NRE', note: 'Note' };
    /** 이 칸에 해당하는 이력 줄(가장 최근이 마지막) — 이력에 모델·리비전이 있으면 지금 것만 */
    var bsLogsFor = function (inp) {
        var tr = inp.closest('tr'), f = inp.getAttribute('data-field');
        var t = tr && tr.querySelector('input[data-field="type"]');
        var lab = (t && t.value) ? t.value.trim() : '행';
        var logs = ((window.tabData || {}).bsChangeLog || []).concat(window._bsPendingChanges || []);
        return logs.filter(function (l) { return l && l.field === f && String(l.row != null ? l.row : l.rowLabel) === lab; });
    };
    var mcLogsFor = function (inp) {
        var tr = inp.closest('tr'), f = inp.getAttribute('data-field');
        var ty = tr.querySelector('input[data-field="type"]'), it = tr.querySelector('input[data-field="item"]');
        var lab = (((ty && ty.value) || '') + ' ' + ((it && it.value) || '')).trim() || '행';
        var td = window.tabData || {}, rev = td.mcActiveRevision || 'R1', unit = window.mcActiveUnit || '';
        var fl = MC_FIELD_LABEL[f] || f;
        var logs = (td.mcChangeLog || []).filter(function (l) { return (l.rev || 'R1') === rev && (l.unit || '') === unit; })
            .concat(window._mcPendingChanges || []);
        return logs.filter(function (l) { return l && l.field === fl && String(l.row != null ? l.row : l.rowLabel) === lab; });
    };
    /** 지금 값이 이력의 마지막 새 값과 같으면 '직접 고친 칸' */
    var editedBy = function (logsFor) {
        return function (tb) {
            return Array.prototype.filter.call(tb.querySelectorAll('tr:not(.mc-summary-row) input[data-field]'), function (inp) {
                if (inp.type === 'hidden' || !visibleRow(inp.closest('tr'))) return false;
                var ls = logsFor(inp); if (!ls.length) return false;
                var last = ls[ls.length - 1];
                return normV(last.newVal) === normV(inp.value);
            });
        };
    };

    // 📘 프로젝트 개요 — 이력 줄은 js/22e 와 같은 규칙(`_sumFieldLabel`)으로 짝짓는다
    var SUM_INPUTS = 'input[type="text"], input[type="email"], textarea';
    var sumLogsFor = function (inp) {
        var info = window._sumFieldLabel ? window._sumFieldLabel(inp) : null;
        if (!info) return [];
        return ((window.tabData || {}).sumChangeLog || []).filter(function (l) { return l && l.row === info.row && l.field === info.field; });
    };
    var shown = function (el) { return el.getClientRects().length > 0; };

    window.PAGE_DESKS = window.PAGE_DESKS || [
        {   // 고객 사양 — 구역 제목 줄([General]·[Touch]…, js/43)이 목차, 끝에 고객 도면(js/67)
            id: 'bs', off: 'gantt_bs_desk_off', tab: 'tab-briefspec', scroller: 'briefspec-table-scroll', tbody: 'briefspec-body',
            title: 'CUSTOMER SPECIFICATION', banner: 'ss-banner-brief-spec', paperMin: 860,
            info: projectInfo,
            sections: function (tb) {
                return Array.prototype.filter.call(tb.querySelectorAll('tr.bs-sec-row'), function (tr) { return tr.style.display !== 'none'; })
                    .map(function (tr) { return { el: tr, name: String(tr.textContent || '').replace(/^\s*\[|\]\s*$/g, '').trim() }; });
            },
            extra: function () {
                var cd = document.getElementById('bs-cust-drawing');
                return cd ? [{ el: cd, name: _t('고객 도면 · 파일', 'Customer drawings') }] : [];
            },
            review: {
                edited: editedBy(bsLogsFor), logsFor: bsLogsFor, fieldLabel: BS_FIELD_LABEL,
                blank: function (tb) {
                    return Array.prototype.filter.call(tb.querySelectorAll('tr:not(.bs-sec-row) input[data-field="modelA"]'), function (inp) {
                        return visibleRow(inp.closest('tr')) && !String(inp.value || '').trim();
                    });
                }
            }
        },
        {   // 재료비 — TYPE 묶음(회로·기구·LCM…)의 첫 줄이 목차, 끝에 TOTAL(M.C) 줄
            id: 'mc', off: 'gantt_mc_desk_off', tab: 'tab-mctable', scroller: 'mctable-table-scroll', tbody: 'mctable-body',
            title: 'MATERIAL COST', banner: 'ss-banner-mc-table', paperMin: 860,
            info: function () {
                var td = window.tabData || {};
                return projectInfo().concat([['Revision', td.mcActiveRevision || 'R1']]);
            },
            sections: function (tb) {
                var out = [], last = null;
                Array.prototype.forEach.call(tb.rows, function (tr) {
                    if (tr.style.display === 'none') return;
                    if (tr.classList.contains('mc-summary-row')) {
                        // 묶음이 끝나는 SUBTOTAL 뒤로는 새 묶음 — 같은 TYPE 이 다시 나와도 따로 센다
                        last = null;
                        var lab = String((tr.cells[0] && tr.cells[0].textContent) || '').trim();
                        if (/TOTAL\s*\(\s*M\.?\s*C\s*\)/i.test(lab)) out.push({ el: tr, name: lab, tail: true });
                        return;
                    }
                    var inp = tr.querySelector('input[data-field="type"]');
                    var v = inp ? String(inp.value || '').trim() : '';
                    if (!v || v === last) return;
                    last = v;
                    out.push({ el: tr, name: v });
                });
                return out;
            },
            extra: function () { return []; },
            review: {
                edited: editedBy(mcLogsFor), logsFor: mcLogsFor, fieldLabel: MC_FIELD_LABEL,
                // ⚠️ 재료비의 '접기' 는 금액 없는 줄을 저절로 숨긴다 — 그래서 숨은 줄도 센다. 누르면 펼친 뒤 그 줄로 간다(expand).
                expand: function () {
                    if (window._bmExpanded && window._bmExpanded.mc) return false;
                    if (typeof window.bmToggleHidden !== 'function') return false;
                    window.bmToggleHidden('mc', document.getElementById('mc-toggle-hidden-btn'));
                    return true;
                },
                blank: function (tb) {
                    var out = [];
                    Array.prototype.forEach.call(tb.rows, function (tr) {
                        if (tr.classList.contains('mc-summary-row')) return;
                        var it = tr.querySelector('input[data-field="item"]');
                        var item = it ? String(it.value || '').trim() : '';
                        if (!item || /^etc\.?$/i.test(item)) return;
                        var costs = tr.querySelectorAll('input[data-field="protoCost"], input[data-field="protoBCost"], input[data-field="mpCost"]');
                        var any = Array.prototype.some.call(costs, function (c) { return normV(c.value) !== '' && normV(c.value) !== '0'; });
                        if (!any) out.push(costs[0] || it);
                    });
                    return out;
                }
            }
        },
        {   // 📘 프로젝트 개요(2026-12-09 사용자 요청 "같은 스타일로") — 표 하나가 아니라 여러 구역이라 스크롤 상자 내용을 통째로 종이에 담는다
            //   목차 = 개발 일정 표 + 구역 제목(h3) · 확인할 칸 = 빈 필수 칸(* 표시, .req-field)
            id: 'sum', off: 'gantt_sum_desk_off', tab: 'tab-summary', scroller: 'sum-content-scroll', wrapAll: true,
            title: 'PROJECT SUMMARY', paperMin: 860,
            info: projectInfo,
            sections: function (root) {
                var out = [];
                var ms = root.querySelector('table.concept-table');
                if (ms && shown(ms)) out.push({ el: ms, name: _t('개발 일정', 'Schedule') });
                Array.prototype.forEach.call(root.querySelectorAll('.concept-section h3'), function (h) {
                    if (!shown(h)) return;
                    var sp = h.querySelector('span');
                    var name = String((sp ? sp.textContent : h.textContent) || '').trim();
                    if (name) out.push({ el: h, name: name });
                });
                return out;
            },
            extra: function () { return []; },
            review: {
                match: SUM_INPUTS,
                edited: function (root) {
                    return Array.prototype.filter.call(root.querySelectorAll(SUM_INPUTS), function (inp) {
                        if (!shown(inp)) return false;
                        var ls = sumLogsFor(inp); if (!ls.length) return false;
                        return normV(ls[ls.length - 1].newVal) === normV(inp.value);
                    });
                },
                logsFor: sumLogsFor,
                fieldLabel: {},
                memoTitle: function (inp) { var i = window._sumFieldLabel ? window._sumFieldLabel(inp) : null; return i ? (i.row + ' · ' + i.field) : ''; },
                blankLabel: ['확인할 칸(빈 필수 칸)', 'Empty required'],
                blank: function (root) {
                    return Array.prototype.filter.call(root.querySelectorAll('.req-field'), function (inp) {
                        return shown(inp) && !String(inp.value || '').trim();
                    });
                }
            }
        }
    ];

    // 🧩 [2026-12-09 사용자 요청 "주요부품 페이지도 같은 스타일로"] 주요부품은 구분(PANEL·AD BD·…)마다 비교표가 따로 있고
    //   구분 화면은 실행 중에 늘어난다(js/50 이 AD BD 화면을 복제) — 그래서 설정을 화면에서 만들어 쓴다(구분마다 종이 하나).
    //   비교표 칸은 라이브러리 값이라 사람이 고치는 칸은 Note 뿐 → 직접 고친 칸 = Note 이력, 확인할 칸 = 값이 빈('-') 칸.
    var _partsCfgs = {};
    var partsLabel = function (type) {
        if (type === 'panel') return 'PANEL';
        var t = (window.ELEC_PART_TYPES || {})[type];
        return (t && t.label) || String(type).toUpperCase();
    };
    var partsConfigs = function () {
        var out = [];
        Array.prototype.forEach.call(document.querySelectorAll('#tab-elecparts .elec-spec-view'), function (view) {
            var type = String(view.id || '').replace(/^elec-view-/, '');
            if (!type || type === 'bom') return;
            var pre = type === 'panel' ? 'pc' : 'ep-' + type;
            if (!document.getElementById(pre + '-table-scroll') || !document.getElementById(pre + '-tbody')) return;
            if (!_partsCfgs[type]) {
                var logsOf = function () {
                    var td = window.tabData || {};
                    return type === 'panel' ? (td.panelCompareChangeLog || []) : (((td.elecCompareChangeLog || {})[type]) || []);
                };
                var rowLabelOf = function (el) {
                    var tr = el.closest('tr'), c = tr && tr.cells[0];
                    return c ? String(c.textContent || '').trim() : '';
                };
                var noteLogs = function (inp) {
                    var lab = rowLabelOf(inp);
                    return logsOf().filter(function (l) { return l && l.field === 'Note' && String(l.row) === lab; });
                };
                _partsCfgs[type] = {
                    id: 'pp-' + type, group: 'parts', off: 'gantt_parts_desk_off', tab: 'tab-elecparts',
                    scroller: pre + '-table-scroll', tbody: pre + '-tbody', title: 'PARTS COMPARISON', paperMin: 860,
                    info: function () { return projectInfo().concat([['Part', partsLabel(type)]]); },
                    sections: function (tb) {
                        return Array.prototype.filter.call(tb.querySelectorAll('tr.pc-section-row, tr.ep-section-row'), shown)
                            .map(function (tr) { return { el: tr, name: String(tr.textContent || '').replace(/^\s*\[|\]\s*$/g, '').trim() }; });
                    },
                    extra: function () { return []; },
                    review: {
                        match: 'input',
                        edited: function (tb) {
                            return Array.prototype.filter.call(tb.querySelectorAll('input'), function (inp) {
                                if (!shown(inp)) return false;
                                var ls = noteLogs(inp); if (!ls.length) return false;
                                return normV(ls[ls.length - 1].newVal) === normV(inp.value);
                            });
                        },
                        logsFor: noteLogs,
                        fieldLabel: {},
                        memoTitle: function (inp) { return rowLabelOf(inp) + ' · Note'; },
                        blankLabel: ['확인할 칸(빈 값 -)', 'Empty values (-)'],
                        blank: function (tb) {
                            var out2 = [];
                            Array.prototype.forEach.call(tb.rows, function (tr) {
                                if (tr.classList.contains('pc-section-row') || tr.classList.contains('ep-section-row') || !shown(tr)) return;
                                for (var i = 1; i < tr.cells.length; i++) {
                                    var c = tr.cells[i];
                                    if (!c.querySelector('input,img') && String(c.textContent || '').trim() === '-') out2.push(c);
                                }
                            });
                            return out2;
                        }
                    }
                };
            }
            out.push(_partsCfgs[type]);
        });
        return out;
    };

    var _states = {};
    var install = function (cfg) {
        if (localStorage.getItem(cfg.off) === '1') return null;
        var st = _states[cfg.id];
        if (st && st.built) return st;
        var tab = document.getElementById(cfg.tab);
        var scroller = document.getElementById(cfg.scroller);
        var tb = cfg.tbody ? document.getElementById(cfg.tbody) : null;
        var table = tb && tb.closest('table');
        if (!tab || !scroller || (!table && !cfg.wrapAll)) return null;
        st = _states[cfg.id] = { cfg: cfg, built: true, items: [] };
        tab.classList.add('pd-desk', 'pd-desk-' + cfg.id);
        if (cfg.group) tab.classList.add('pd-desk-' + cfg.group);
        // ① 스크롤 상자를 한 줄(목차 | 스크롤)로 감싼다
        var row = document.createElement('div');
        row.className = 'pd-row';
        row.id = cfg.id + '-desk-row';
        scroller.parentNode.insertBefore(row, scroller);
        var nav = document.createElement('nav');
        nav.className = 'pd-outline';
        nav.id = cfg.id + '-outline';
        // 접힌 목차를 다시 펴는 좁은 띠 — 🗂 [2026-12-09 사용자 요청 "문서로 이동 배치"] 책상이 아니라 종이 왼쪽 위(제목 줄 안)에 둔다
        var opener = document.createElement('button');
        opener.type = 'button';
        opener.className = 'pd-ol-open';
        opener.title = _t('목차 펼치기', 'Show contents');
        opener.textContent = _t('목차', 'Contents') + ' ▸';
        opener.addEventListener('click', function () { foldSet(cfg.id, false); fit(st); });
        row.appendChild(nav);
        row.appendChild(scroller);
        // ④ 오른쪽 `수정·확인` 칸 + 접었을 때 펴는 칩(종이 제목 줄 오른쪽)
        var margin = null, mgOpener = null;
        if (cfg.review) {
            margin = document.createElement('aside');
            margin.className = 'pd-margin';
            margin.id = cfg.id + '-margin';
            margin.innerHTML = '<div class="pd-mg-sum"></div><div class="pd-mg-memo"></div>';
            row.appendChild(margin);
            mgOpener = document.createElement('button');
            mgOpener.type = 'button';
            mgOpener.className = 'pd-mg-open';
            mgOpener.title = _t('수정·확인(직접 고친 칸·확인할 칸·칸 이력) 펼치기', 'Show review panel');
            mgOpener.textContent = '◂ ' + _t('수정·확인', 'Review');
            mgOpener.addEventListener('click', function () { foldSet(cfg.id + 'memo', false); fit(st); });
        }
        // ② 표를 종이 상자로 — '처음 쓰는 화면' 띠(js/98)가 이미 표 앞에 있으면 같이 옮긴다
        var paper = document.createElement('div');
        paper.className = 'pd-paper';
        paper.id = cfg.id + '-paper';
        var head = document.createElement('div');
        head.className = 'pd-paper-head';
        paper.appendChild(head);
        var banner = cfg.banner && document.getElementById(cfg.banner);
        if (cfg.wrapAll) {
            // 구역이 여럿인 페이지 — 스크롤 상자 안 내용을 통째로 종이로(요소는 그대로 옮긴다, id·이벤트 유지)
            while (scroller.firstChild) paper.appendChild(scroller.firstChild);
            paper.insertBefore(head, paper.firstChild);
            scroller.appendChild(paper);
            tb = paper;
        } else {
            table.parentNode.insertBefore(paper, table);
            if (banner && banner.parentNode === scroller) paper.appendChild(banner);
            paper.appendChild(table);
        }
        st.opener = opener; st.margin = margin; st.mgOpener = mgOpener; st.jump = { own: -1, warn: -1 };
        st.row = row; st.nav = nav; st.head = head; st.scroller = scroller; st.tb = tb; st.table = table;
        // ③ 다시 그릴 때
        scroller.addEventListener('scroll', function () {
            if (st.actRaf) return;
            st.actRaf = requestAnimationFrame(function () { st.actRaf = 0; markActive(st); });
        }, { passive: true });
        new MutationObserver(function () { schedOutline(st); })
            .observe(tb, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
        if (window.ResizeObserver) new ResizeObserver(function () { fit(st); }).observe(row);
        nav.addEventListener('click', function (e) {
            if (e.target && e.target.closest && e.target.closest('.pd-ol-fold')) {
                e.preventDefault(); foldSet(cfg.id, true); fit(st); return;
            }
            var a = e.target && e.target.closest && e.target.closest('a[data-pd-go]');
            if (!a) return;
            e.preventDefault();
            var it = st.items[+a.getAttribute('data-pd-go')];
            if (!it || !it.el || !it.el.isConnected) return;
            var off = (tb.contains(it.el) && it.el.tagName === 'TR') ? (theadH(st) + 2) : 8;
            var top = it.el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - off;
            scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        });
        if (margin) {
            margin.addEventListener('click', function (e) {
                if (e.target.closest && e.target.closest('.pd-mg-hide')) { e.preventDefault(); foldSet(cfg.id + 'memo', true); fit(st); return; }
                var j = e.target.closest && e.target.closest('[data-pd-jump]');
                if (!j) return;
                e.preventDefault();
                var kind = j.getAttribute('data-pd-jump');
                var pick = function () {
                    var list = kind === 'own' ? cfg.review.edited(tb) : cfg.review.blank(tb);
                    if (!list.length) return null;
                    st.jump[kind] = (st.jump[kind] + 1) % list.length;
                    return list[st.jump[kind]];
                };
                var el = pick();
                if (!el) return;
                // 숨은 줄이면 펼친 뒤 다시 찾는다(다시 그리면 칸이 새로 만들어진다)
                if (!visibleRow(el.closest('tr')) && cfg.review.expand && cfg.review.expand()) {
                    st.jump[kind] -= 1;
                    el = pick();
                    if (!el) return;
                }
                var top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
                    - theadH(st) - 40;
                scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                try { el.focus({ preventScroll: true }); } catch (e2) { /* 칸이 아니면 그냥 둔다 */ }
                var cell = el.closest('td') || el;
                cell.classList.remove('pd-flash'); void cell.offsetWidth; cell.classList.add('pd-flash');
                setTimeout(function () { cell.classList.remove('pd-flash'); }, 1500);
            });
            tb.addEventListener('focusin', function (e) { if (e.target.matches && e.target.matches(cfg.review.match || 'input[data-field]')) renderMemo(st, e.target); });
            tb.addEventListener('input', function () { schedSummary(st); });
            tb.addEventListener('change', function () { schedSummary(st); });
        }
        fit(st);
        renderHead(st);
        renderOutline(st);
        renderSummary(st);
        return st;
    };

    /** 붙박이 표 머리글 높이 — 목차·이동이 그 아래로 맞춘다(표가 없는 페이지는 0) */
    var theadH = function (st) {
        var th = st.table && st.table.tHead;
        return th ? th.getBoundingClientRect().height : 0;
    };
    var renderHead = function (st) {
        var info = [];
        try { info = (st.cfg.info() || []).filter(function (x) { return String(x[1]).trim(); }); } catch (e) { info = []; }
        st.head.innerHTML = '<div class="pd-ph-title">' + esc(st.cfg.title) + '</div>'
            + (info.length ? '<div class="pd-ph-info">' + info.map(function (x) {
                return '<span><b>' + esc(x[0]) + '</b> ' + esc(x[1]) + '</span>';
            }).join('') + '</div>' : '');
        if (st.opener) st.head.insertBefore(st.opener, st.head.firstChild);   // innerHTML 로 지워지므로 매번 다시 붙인다
        if (st.mgOpener) st.head.appendChild(st.mgOpener);
    };
    var schedOutline = function (st) {
        clearTimeout(st.olTimer);
        st.olTimer = setTimeout(function () { renderOutline(st); renderSummary(st); }, 120);
    };
    var schedSummary = function (st) { clearTimeout(st.smTimer); st.smTimer = setTimeout(function () { renderSummary(st); }, 250); };
    var renderSummary = function (st) {
        if (!st.margin) return;
        // 메모가 가리키던 칸이 다시 그려져 사라졌으면 메모도 비운다(남의 칸 이력이 남아 보이지 않게)
        if (st.memoEl && !st.memoEl.isConnected) { st.memoEl = null; st.margin.querySelector('.pd-mg-memo').innerHTML = ''; }
        var no = 0, nw = 0;
        try { no = st.cfg.review.edited(st.tb).length; nw = st.cfg.review.blank(st.tb).length; } catch (e) { console.warn('[page-desk review]', e); }
        var tip = esc(_t('누를 때마다 다음 칸으로', 'Next on each click'));
        st.margin.querySelector('.pd-mg-sum').innerHTML =
            '<button type="button" class="pd-mg-hide" title="' + esc(_t('수정·확인 접기', 'Hide review panel')) + '">▸</button>'
            + '<a href="#" data-pd-jump="own"' + (no ? '' : ' class="off"') + ' title="' + tip + '">✏️ '
            + esc(_t('직접 고친 칸', 'Edited')) + ' <b>' + no + '</b></a>'
            + '<a href="#" data-pd-jump="warn"' + (nw ? '' : ' class="off"') + ' title="' + tip + '">⚠️ '
            + esc(st.cfg.review.blankLabel ? _t(st.cfg.review.blankLabel[0], st.cfg.review.blankLabel[1]) : _t('확인할 칸(빈 칸)', 'Blank cells')) + ' <b>' + nw + '</b></a>';
    };
    /** 커서를 둔 칸의 이력 — 최근 3건 */
    var renderMemo = function (st, inp) {
        var box = st.margin && st.margin.querySelector('.pd-mg-memo');
        if (!box) return;
        st.memoEl = inp;
        var ls = [];
        try { ls = st.cfg.review.logsFor(inp) || []; } catch (e) { ls = []; }
        var f = inp.getAttribute('data-field');
        var ttl = st.cfg.review.memoTitle ? st.cfg.review.memoTitle(inp) : (st.cfg.review.fieldLabel[f] || f);
        var head = '<div class="pd-mm-head">' + esc(ttl) + '</div>';
        if (!ls.length) { box.innerHTML = head + '<div class="pd-mm-none">' + esc(_t('이 칸의 변경 이력이 없습니다', 'No history for this cell')) + '</div>'; return; }
        box.innerHTML = head + ls.slice(-3).reverse().map(function (l) {
            var who = l.time ? (esc(l.time) + (l.userName ? ' · ' + esc(l.userName) : '')) : esc(_t('저장 전 변경', 'Unsaved change'));
            return '<div class="pd-mm-item"><div class="pd-mm-who">' + who + '</div>'
                + '<div><span class="pd-mm-old">' + esc(l.oldVal || '-') + '</span> → <span class="pd-mm-new">' + esc(l.newVal || '-') + '</span></div>'
                + (l.reason ? '<div class="pd-mm-why">' + esc(l.reason) + '</div>' : '') + '</div>';
        }).join('') + (ls.length > 3 ? '<div class="pd-mm-none">' + esc(_t('외 ' + (ls.length - 3) + '건 — 아래 변경 이력에서', '+' + (ls.length - 3) + ' more in history')) + '</div>' : '');
    };
    var renderOutline = function (st) {
        var items = [];
        try { items = (st.cfg.sections(st.tb) || []).concat(st.cfg.extra() || []); } catch (e) { console.warn('[page-desk ' + st.cfg.id + ']', e); }
        items = items.filter(function (x) { return x && x.el && x.name; });
        st.items = items;
        st.nav.innerHTML = '<div class="pd-ol-head"><span>' + esc(_t('목차', 'Contents')) + '</span>'
            + '<button type="button" class="pd-ol-fold" title="' + esc(_t('목차 접기', 'Hide contents')) + '">◂</button></div>'
            + (items.length ? items.map(function (x, i) {
                var sep = (!st.tb.contains(x.el) || x.tail) ? ' pd-ol-tail' : '';
                return '<a href="#" class="pd-ol-item' + sep + '" data-pd-go="' + i + '" title="' + esc(x.name) + '">' + esc(x.name) + '</a>';
            }).join('') : '<div class="pd-ol-empty">' + esc(_t('구역이 없습니다', 'No sections')) + '</div>');
        markActive(st);
    };
    /** 지금 보는 구역 표시 — 머리글 바로 아래를 지난 마지막 구역 */
    var markActive = function (st) {
        var line = st.scroller.getBoundingClientRect().top + theadH(st) + 6;
        var cur = st.items.length ? 0 : -1;
        st.items.forEach(function (x, i) { if (x.el.isConnected && x.el.getBoundingClientRect().top <= line) cur = i; });
        Array.prototype.forEach.call(st.nav.querySelectorAll('a[data-pd-go]'), function (a) {
            a.classList.toggle('active', +a.getAttribute('data-pd-go') === cur);
        });
    };
    var fit = function (st) {
        var rw = st.row.getBoundingClientRect().width;
        var pmin = st.cfg.paperMin || 860;
        var base = rw - PD_DESK.pad;
        // 수정·확인 칸이 먼저(Document 와 같은 순서) — 그 칸이 들어갈 자리가 있을 때만, 사람이 접었으면 그 자리는 목차에 준다
        var mgRoom = !!st.margin && base >= pmin + PD_DESK.gap + PD_DESK.marginW;
        var mgFold = mgRoom && foldGet(st.cfg.id + 'memo');
        var mg = mgRoom && !mgFold;
        var room = base - (mg ? PD_DESK.gap + PD_DESK.marginW : 0) - PD_DESK.outlineW - PD_DESK.gap;
        var narrow = room < pmin;
        var folded = !narrow && foldGet(st.cfg.id);
        st.row.classList.toggle('pd-no-outline', narrow);       // 좁음 — 목차·펴기 띠 둘 다 숨김(Document 처럼)
        st.row.classList.toggle('pd-ol-folded', folded);        // 사람이 접음 — 펴기 띠만 남김
        st.row.classList.toggle('pd-has-margin', mg);
        st.row.classList.toggle('pd-mg-folded', mgFold);
        // 종이가 창보다 넓을 때(M.C) 제목은 보이는 폭 안 가운데 — 스크롤 상자 안쪽 폭 − 종이 좌우 여백
        var paper = st.head.parentNode, cs = getComputedStyle(paper), ss = getComputedStyle(st.scroller);
        var w = st.scroller.clientWidth - parseFloat(ss.paddingLeft) - parseFloat(ss.paddingRight)
            - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
        if (w > 0) paper.style.setProperty('--pd-view-w', w + 'px');
    };

    var refreshAll = function () {
        (window.PAGE_DESKS || []).concat(partsConfigs()).forEach(function (cfg) {
            try { var st = install(cfg); if (st) { renderHead(st); schedOutline(st); } } catch (e) { console.warn('[page-desk ' + cfg.id + ']', e); }
        });
    };
    // 다시 그릴 자리: 데이터 → 화면 · 모델/리비전 바꾸기 · 탭 들어오기
    var wrap = function (name) {
        var o = window[name];
        if (typeof o !== 'function' || o._pdWrapped) return;
        window[name] = function () {
            var r = o.apply(this, arguments);
            refreshAll();
            return r;
        };
        window[name]._pdWrapped = true;
    };
    var start = function () {
        refreshAll();
        ['populateTabData', 'mcSwitchUnit', 'mcSwitchRevision', 'switchTab', '_switchElecView', 'renderElecCompareTab', 'renderPanelCompareTab'].forEach(wrap);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window._pageDeskRefresh = function () {
        refreshAll();
        Object.keys(_states).forEach(function (k) { var st = _states[k]; renderOutline(st); fit(st); });
    };
    window._bsDeskRefresh = window._pageDeskRefresh;   // 옛 이름
})();
