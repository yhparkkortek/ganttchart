/* ================================================================
   26-topic-profile.js
   프로젝트 토픽 프로파일 — Gantt 업무 데이터 → Gemini AI 요약 → 맥락 저장
   ================================================================
   · window._generateTopicProfile()         현재 프로젝트의 토픽 프로파일 생성 (AI 호출)
   · window._getTopicProfile(key?)          저장된 프로파일 조회
   · window._topicProfileSnippet(key?)      프롬프트 주입용 단문 요약 반환
   · window._clearTopicProfile(key?)        프로파일 삭제
*/

(function() {
    var _TP_KEY = 'gantt_topic_profile_v1';

    function _getStore() {
        try { return JSON.parse(localStorage.getItem(_TP_KEY)) || {}; } catch(e) { return {}; }
    }
    function _saveStore(store) {
        try { localStorage.setItem(_TP_KEY, JSON.stringify(store)); } catch(e) {}
    }
    function _currentKey() {
        // 💡 [버그 수정] fileName 우선 → fileId 우선으로 변경.
        //    팀 폴더 구조에서 다른 팀의 파일이 같은 이름('project.json')을 가질 수 있어,
        //    fileName을 키로 쓰면 서로 다른 프로젝트가 같은 토픽 프로파일을 공유하는 버그 발생.
        //    fileId는 Drive에서 전역 고유값이므로 항상 안전.
        return window.currentDriveFileId || window.currentDriveFileName || '';
    }

    // ── [2026-09-06 신규] 범용 WBS/개발단계 용어 블록리스트 ─────────────────────
    //    04a-core-app-globals.js의 개발단계 enum(RFI/RFQ/.../EOL) + 담당구분 enum(PM/기구/.../미분류)에
    //    실사용 데이터에서 관찰된 범용 빌드·공정 용어(PROTO, DVR, PRA/PRI, E1~E3, METAL, PLASTIC 등)를
    //    더해 구성. _generateTopicProfile()의 후처리 필터와, 필요 시 다른 곳에서도 재사용 가능하도록 전역 노출.
    var _TP_GENERIC_TERMS = [
        // 개발단계 enum
        'RFI','RFQ','NRE','AWARD','KICK-OFF','KICKOFF','DESIGN','SAMPLE','EVT','ES','DVT','PVT','FAI',
        'PP','SOP','MP','EC','RMA','EOL',
        // 담당구분 enum
        'PM','기구','HW','FW','BLU','TSP','LCM','SLIMMING','CUTTING','TOOLING','영업','CS','FA','미분류',
        // 실사용 관찰된 범용 빌드/공정 용어
        'PROTO','BUILD','DVR','PRA','PRI','E1','E2','E3','P0','P1','P2','METAL','PLASTIC',
        'QUOTE','REVIEW','SUBMIT','SPEC','INITIAL','CONFORMATION','Q&A',
        '신뢰성','인증','견적','발주','계약','샘플','양산','시제품','디자인','승인','검토','요청','회신','회의'
    ];
    function _tpNormalize(s) {
        return String(s || '').toUpperCase().replace(/[^A-Z0-9가-힣&]/g, '');
    }
    var _TP_GENERIC_SET = {};
    _TP_GENERIC_TERMS.forEach(function(t) { _TP_GENERIC_SET[_tpNormalize(t)] = true; });
    /** keyword가 "범용 용어(+순번/알파벳 단독 접미사)"뿐인지 판별 — true면 고유 식별자로 부적합 */
    window._tpIsGenericKeyword = function(kw) {
        var norm = String(kw || '').trim();
        if (!norm) return true;
        // 끝에 붙은 순번/알파벳 단독 접미사(A~E, 1ST/2ND/3RD, 숫자, "N차")를 떼어내고 다시 검사
        var stem = norm.replace(/\s*(1ST|2ND|3RD|[0-9]+(ST|ND|RD)?|[A-E]|\d+차)\s*$/i, '').trim();
        return !!_TP_GENERIC_SET[_tpNormalize(norm)] || (!!stem && !!_TP_GENERIC_SET[_tpNormalize(stem)]);
    };

    // ── [2026-10-29 신규, 사용자 지적 "프로파일에 사람 이름이 들어가면 안 됨 — 오매칭 원흉"] ──────
    //    담당자는 여러 프로젝트를 동시에 맡는다. 이름이 keywords/distinguishers에 들어가면 그 사람이
    //    보낸·받은 메일이 전부 이 프로젝트로 끌려온다. 프롬프트가 오히려 "고객측 담당자명을 keywords
    //    후보로 우선 사용"하라고 시키고 있었다(원흉). → 프롬프트에서 금지 + 저장 직전 결정론 필터.
    //    판정 근거는 **데이터**: 주소록(공유본+이 프로젝트) 이름/영문명 + projectMeta의 담당자·멤버 칸.
    //    주소록에 없는 이름도 "직함/존칭이 붙은 형태"(박용훈 책임, 김철수님, Mr. Smith)면 이름으로 본다.
    //    사람이 뷰어에서 직접 넣은 항목(human.added)은 사람 결정이므로 건드리지 않는다.
    function _tpPersonNameSet(pm) {
        var set = {};
        var put = function(n) {
            n = String(n || '').trim();
            if (n.length >= 2) set[n.toLowerCase().replace(/\s+/g, ' ')] = true;
        };
        var books = [];
        try { if (window.AddressBook && window.AddressBook.load) books.push(window.AddressBook.load()); } catch(e) {}
        books.push((window.tabData && window.tabData.addressBook) || []);
        books.forEach(function(list) {
            (list || []).forEach(function(p) {
                if (!p) return;
                put(p.name);
                if (p.nameEn) {
                    put(p.nameEn);
                    var first = String(p.nameEn).trim().split(/\s+/)[0];
                    if (first && first.length >= 3) put(first);           // 메일엔 이름(first name)만 쓰는 경우가 많다
                }
            });
        });
        pm = pm || window.projectMeta || {};
        Object.keys(pm).forEach(function(k) {
            if (!/담당|멤버|member|PM|owner/i.test(k)) return;
            var v = pm[k];
            var parts = window._addrSplitNames ? window._addrSplitNames(v) : String(v || '').split(/[,\/]/);
            parts.forEach(function(n) { put(window._addrStripTitleSuffix ? window._addrStripTitleSuffix(n) : n); });
        });
        return set;
    }
    // ⚡ [2026-11-30] 밖에서 이름 목록을 한 번 만들어 _tpIsPersonName(kw, nameSet) 에 넘길 수 있게 — js/74 판정이 낱말마다
    //    주소록을 새로 읽던 것(시작 측정: 판정 한 번 8~16초)을 막는다. 만드는 법은 그대로.
    window._tpPersonNameSet = _tpPersonNameSet;
    window._tpIsPersonName = function(kw, nameSet) {
        var s = String(kw || '').trim();
        if (!s) return false;
        nameSet = nameSet || _tpPersonNameSet();
        var low = s.toLowerCase().replace(/\s+/g, ' ');
        if (nameSet[low]) return true;
        var stripped = window._addrStripTitleSuffix ? window._addrStripTitleSuffix(s) : s.replace(/\s*(님|씨)\s*$/, '');
        if (stripped && stripped !== s) {
            if (nameSet[stripped.toLowerCase().replace(/\s+/g, ' ')]) return true;
            // 직함/존칭이 붙어 있었고 남은 게 한글 2~4자 또는 영문 1~2단어면 사람 이름이다
            if (/^[가-힣]{2,4}$/.test(stripped) || /^[A-Za-z][a-z]+( [A-Za-z][a-z]+)?$/.test(stripped)) return true;
        }
        return false;
    };
    /** 배열에서 사람 이름 제거 — keep(사람이 직접 넣은 항목)은 남긴다. { list, dropped } 반환 */
    function _tpDropPersonNames(arr, keep, nameSet) {
        var dropped = [];
        var list = (arr || []).filter(function(x) {
            if (_tpHas(keep, x)) return true;
            if (window._tpIsPersonName(x, nameSet)) { dropped.push(x); return false; }
            return true;
        });
        return { list: list, dropped: dropped };
    }
    /** 프로파일의 keywords·distinguishers에서 사람 이름 제거(제자리 수정) — 지운 개수 반환 */
    window._tpStripPersonNames = function(p, pm) {
        if (!p) return 0;
        var nameSet = _tpPersonNameSet(pm);
        var n = 0;
        // distinguishers는 문장("박용훈 발신 메일")이라 일치가 아니라 **포함**으로 본다 — 주소록·담당자에
        // 있는 이름(3자 이상)만 대상으로 해서 일반 단어가 걸리지 않게 한다.
        var known = Object.keys(nameSet).filter(function(n) { return n.length >= 3; });
        ['keywords', 'distinguishers'].forEach(function(f) {
            if (!Array.isArray(p[f]) || !p[f].length) return;
            var r = _tpDropPersonNames(p[f], _tpAddedOf(p, f), nameSet);
            if (f === 'distinguishers') {
                var keep2 = _tpAddedOf(p, f);
                r.list = r.list.filter(function(x) {
                    var low = String(x || '').toLowerCase();
                    if (_tpHas(keep2, x) || !known.some(function(n) { return low.indexOf(n) !== -1; })) return true;
                    r.dropped.push(x);
                    return false;
                });
            }
            if (r.dropped.length) { p[f] = r.list; n += r.dropped.length; console.info('[토픽 프로파일] 사람 이름 제외(' + f + '):', r.dropped); }
        });
        return n;
    };

    /** 저장된 토픽 프로파일 반환 (없으면 null) */
    window._getTopicProfile = function(key) {
        key = key || _currentKey();
        if (!key) return null;
        return _getStore()[key] || null;
    };

    /** 프롬프트 주입용 단문 요약 ("" = 프로파일 없음) */
    window._topicProfileSnippet = function(key) {
        var profile = window._getTopicProfile(key);
        if (!profile) return '';
        var kw            = (profile.keywords       || []).slice(0, 12).join(', ');
        var topics        = (profile.topics         || []).slice(0,  4).join('; ');
        var distinguish   = (profile.distinguishers || []).slice(0,  5).join('; ');
        var currentPhase  = profile.current_phase   || '';
        var summary       = profile.summary         || '';
        var parts         = [];
        if (summary)       parts.push('📌 ' + summary);
        if (currentPhase)  parts.push('🔄 현재 단계: ' + currentPhase);
        if (kw)            parts.push('🔑 고유 식별 키워드: ' + kw);
        if (distinguish)   parts.push('📧 메일 판별 단서: ' + distinguish);
        if (topics)        parts.push('📂 주요 업무 유형: ' + topics);
        return parts.length ? '[프로젝트 토픽 프로파일]\n' + parts.join('\n') : '';
    };

    /** 프로파일 삭제 */
    window._clearTopicProfile = function(key) {
        key = key || _currentKey();
        if (!key) return;
        var store = _getStore();
        delete store[key];
        _saveStore(store);
    };

    // ── [2026-10-29 신규] 사람 편집 덧씌우기(profile.human) ──────────────────────
    //    사람이 뷰어에서 지우거나 고친 항목을 AI 결과와 **따로** 적어 둔다:
    //      human.removed[field] = 사람이 지운 항목  → 재생성·메일 신호가 다시 넣어도 걸러낸다
    //      human.added[field]   = 사람이 넣은(고친) 항목 → 재생성이 빠뜨려도 다시 붙인다
    //      human.summary        = 사람이 고친 요약(문자열이면 AI 요약보다 우선)
    //      human.editedAt       = 마지막 편집 시각 — Drive 사본과 이 PC 사본 중 무엇을 살릴지 판정
    //    keywords/topics/patterns 배열 자체는 항상 "적용된 결과"로 저장하므로, 프로파일을 읽는
    //    다른 곳(스니펫·매칭 후보·project_index)은 손대지 않아도 사람 편집을 그대로 본다.
    var _TP_EDIT_FIELDS = ['keywords', 'topics', 'patterns'];
    function _tpEq(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
    function _tpHas(arr, v) { return (arr || []).some(function(x) { return _tpEq(x, v); }); }
    function _tpRemovedOf(p, field) { return (p && p.human && p.human.removed && p.human.removed[field]) || []; }
    function _tpAddedOf(p, field)   { return (p && p.human && p.human.added   && p.human.added[field])   || []; }

    /** profile.human을 배열/요약에 적용(멱등) — 같은 객체를 고쳐서 돌려준다 */
    window._tpApplyHuman = function(p) {
        if (!p || !p.human) return p;
        _TP_EDIT_FIELDS.forEach(function(f) {
            var rm = _tpRemovedOf(p, f), add = _tpAddedOf(p, f);
            if (!rm.length && !add.length) return;
            var arr = (p[f] || []).filter(function(x) { return !_tpHas(rm, x); });
            add.forEach(function(x) { if (!_tpHas(arr, x)) arr.push(x); });
            p[f] = arr;
        });
        if (typeof p.human.summary === 'string') p.summary = p.human.summary;
        return p;
    };

    /**
     * 뷰어 편집 진입점. op: 'del' | 'add' | 'edit' | 'unrm'(지운 항목 되살리기) | 'summary'.
     * 반환: 고친 profile (변화 없으면 null). 지금 열린 프로젝트면 다음 저장에 Drive로 실리도록 dirty 표시.
     */
    window._tpEditProfile = function(key, field, op, oldVal, newVal) {
        var store = _getStore();
        var p = store[key];
        if (!p) return null;
        var h = p.human = p.human || {};
        h.removed = h.removed || {};
        h.added   = h.added   || {};
        var nv = String(newVal == null ? '' : newVal).trim();

        if (op === 'summary') {
            if (nv === String(p.summary || '').trim()) return null;
            h.summary = nv;
            p.summary = nv;
        } else {
            if (_TP_EDIT_FIELDS.indexOf(field) === -1) return null;
            var arr = (p[field] || []).slice();
            var rm  = (h.removed[field] || []).slice();
            var add = (h.added[field]   || []).slice();
            var idx = -1;
            if (op === 'edit' && _tpEq(oldVal, nv) && String(oldVal).trim() === nv) return null;
            if (op === 'edit' && !nv) return null;
            if (op === 'del' || op === 'edit') {
                for (var i = 0; i < arr.length; i++) { if (_tpEq(arr[i], oldVal)) { idx = i; break; } }
                if (op === 'del' && idx >= 0) arr.splice(idx, 1);
                // 사람이 넣었던 항목이면 added에서만 빼면 끝 — AI가 낸 항목이면 removed에 적어 둬야
                // 다음 재생성이 같은 걸 또 내도 되살아나지 않는다.
                if (_tpHas(add, oldVal)) add = add.filter(function(x) { return !_tpEq(x, oldVal); });
                else if (!_tpHas(rm, oldVal)) rm.push(String(oldVal).trim());
            }
            if (op === 'add' || op === 'edit') {
                if (!nv) return null;
                rm = rm.filter(function(x) { return !_tpEq(x, nv); });
                if (!_tpHas(add, nv)) add.push(nv);
                if (op === 'edit' && idx >= 0) {
                    var dup = -1;
                    for (var j = 0; j < arr.length; j++) { if (j !== idx && _tpEq(arr[j], nv)) { dup = j; break; } }
                    if (dup >= 0) arr.splice(idx, 1); else arr[idx] = nv;   // 이미 있는 값으로 고치면 하나로 합친다
                } else if (!_tpHas(arr, nv)) {
                    arr.push(nv);
                } else if (op === 'add') {
                    return null;                                            // 이미 있는 항목
                }
            }
            if (op === 'unrm') {
                rm = rm.filter(function(x) { return !_tpEq(x, oldVal); });
                if (!_tpHas(arr, oldVal)) arr.push(String(oldVal).trim());
            }
            p[field] = arr;
            h.removed[field] = rm;
            h.added[field]   = add;
        }
        h.editedAt = new Date().toISOString();
        store[key] = p;
        _saveStore(store);
        // Drive에는 따로 PATCH하지 않는다 — 열린 프로젝트는 다음 저장(saveData.topicProfile)에 실리고,
        // 다른 프로젝트는 그 프로젝트를 열 때 _tpAdoptStoredProfile이 이 PC 편집을 살려 dirty로 올린다
        // (남의 파일을 여기서 덮어쓰면 그 사이 다른 사람이 저장한 업무가 날아갈 수 있다).
        if (key === _currentKey()) {
            if (window._markNonGanttDirty) window._markNonGanttDirty(); else window._nonGanttDirty = true;
            if (window._refreshTopicProfileBadge) window._refreshTopicProfileBadge();
        }
        return p;
    };

    /**
     * Drive JSON/프로젝트 캐시에서 받은 프로파일을 localStorage에 들일 때 반드시 이걸 쓸 것.
     * 이 PC에 **더 최근의 사람 편집**이 있으면(다른 프로젝트를 보면서 고친 경우 등) 그 편집을 살려
     * 받아온 프로파일 위에 다시 적용하고 true를 돌려준다 — 호출부는 그때 dirty를 올려 다음 저장에
     * 실리게 한다. 예전처럼 통째로 덮으면 열지 않은 프로젝트에서 고친 내용이 열자마자 사라진다.
     */
    window._tpAdoptStoredProfile = function(fileId, incoming) {
        if (!fileId || !incoming) return false;
        var store = _getStore();
        var local = store[fileId];
        var inc;
        try { inc = JSON.parse(JSON.stringify(incoming)); } catch(e) { inc = incoming; }
        var lAt = (local && local.human && local.human.editedAt) || '';
        var iAt = (inc.human && inc.human.editedAt) || '';
        var keepLocal = !!lAt && lAt > iAt;
        if (keepLocal) inc.human = local.human;
        window._tpStripPersonNames(inc);   // 예전에 이름이 들어간 채 저장된 프로파일도 열 때 정리된다
        window._tpApplyHuman(inc);
        store[fileId] = inc;
        _saveStore(store);
        if (keepLocal) console.log('[토픽 프로파일] 이 PC의 사람 편집이 더 최근 → 유지하고 다음 저장에 반영:', fileId);
        return keepLocal;
    };

    /**
     * 프로젝트의 Gantt 업무를 AI로 분석하여 토픽 프로파일을 생성·저장.
     * 성공 시 profile 객체를 반환, 실패 시 null.
     * @param {object} [ctx]  생략하면 "지금 열려있는 프로젝트" 기준 — 예전과 100% 동일 동작.
     *   - ctx.key         프로젝트 식별자(Drive fileId). 생략 시 _currentKey().
     *   - ctx.rows        globalData와 동일한 형태의 행 배열. 생략 시 전역 globalData.
     *   - ctx.colIdx      그 rows에 대응하는 colIdx. 생략 시 전역 colIdx.
     *   - ctx.projectMeta 그 프로젝트의 projectMeta(PM/고객사/모델명/인치). 생략 시 전역 window.projectMeta.
     *   - ctx.silent      true면 토스트를 띄우지 않고 "미분류 자동 재분석" 트리거도 건너뜀 — 헤드리스로
     *                     "지금 보고 있지 않은" 다른 프로젝트를 갱신할 때 씀(console 로그는 항상 남음).
     *   💡 [2026-09-14 신규] 메일서버 완전자동/업무보관함 배분/다중배분처럼 "지금 열려있지 않은"
     *   프로젝트에 헤드리스로 업무를 꽂는 경로에서도 프로파일을 갱신할 수 있도록 ctx로 대상을 주입
     *   가능하게 확장 — ctx를 생략한 기존 호출부(수동 재생성 버튼 등)는 변경 없이 그대로 동작한다.
     */
    // 🆕 [2026-11-12, 사용자 제보] 한 프로젝트 파일에 모델이 여러 개(예: LOWER/UPPER/TOPPER)면,
    // 토픽 프로파일 AI 프롬프트의 "모델: pm.모델명" 한 줄은 모델 #1 식별자뿐이다 — keywords가
    // 모델 #1만 담으면, 메일이 모델 #2/#3 얘기만 해도(예: "Stellar Topper") 근거 인용 검증
    // (js/61-mail-evidence.js)이 이 프로젝트를 특정하는 단어를 못 찾아 자동배치가 "중" 신뢰도로
    // 보류된다(실측: LNW>STELLAR32 — 모델#1 1641445-ALT1/LOWER, 모델#3 1647180-13P50/TOPPER).
    // `pm.models`(js/22g `collectTabData`가 채움)가 있으면 각 모델의 고객모델명·명칭을 전부
    // 보여주고 keywords에 다 넣으라고 명시 지시한다. 1개 이하면 빈 문자열(기존 동작 그대로).
    window._tpMultiModelNote = function (pm) {
        var modelsList = ((pm && pm.models) || []).filter(function (m) { return m && (m.고객모델명 || m.프로젝트명칭); });
        if (modelsList.length <= 1) return '';
        var modelLines = modelsList.map(function (m, i) {
            var parts = [];
            if (m.고객모델명) parts.push('고객모델명 ' + m.고객모델명);
            if (m.프로젝트명칭) parts.push('명칭 ' + m.프로젝트명칭);
            if (m.KTKPN) parts.push('KTK PN ' + m.KTKPN);
            return '  모델#' + (i + 1) + ': ' + parts.join(', ');
        });
        return '\n⚠️ 이 프로젝트 파일 하나에 모델이 ' + modelsList.length + '개 있습니다:\n' +
            modelLines.join('\n') + '\n' +
            'keywords에 모델#1 식별자만 넣지 말고, 위 각 모델의 고객모델명과 명칭 끝 구분 단어' +
            '(명칭 맨 뒤 단어, 예: LOWER/UPPER/TOPPER)를 전부 포함해주세요 — 메일이 모델#2나 ' +
            '모델#3 얘기만 해도 이 프로젝트로 확정할 근거가 있어야 합니다.\n';
    };

    window._generateTopicProfile = async function(ctx) {
        ctx = ctx || {};
        var silent  = !!ctx.silent;
        var key     = ctx.key  || _currentKey();
        var rows    = ctx.rows || (typeof globalData !== 'undefined' ? globalData : null);
        var tColIdx = ('colIdx' in ctx) ? ctx.colIdx : (typeof colIdx !== 'undefined' ? colIdx : undefined);
        var pmCtx   = ('projectMeta' in ctx) ? (ctx.projectMeta || {}) : (window.projectMeta || {});

        if (!key) {
            if (!silent && window.showToast) window.showToast(window._t('⚠️ 프로젝트를 먼저 불러오세요.', '⚠️ Please load a project first.'), 'error');
            return null;
        }

        if (!rows || rows.length <= 1) {
            if (!silent && window.showToast) window.showToast(window._t('⚠️ 간트차트에 업무 데이터가 없습니다.', '⚠️ No task data in the Gantt chart.'), 'error');
            return null;
        }

        var apiKey = window.getActiveAiKey && window.getActiveAiKey();
        if (!apiKey) {
            if (!silent && window.showToast) window.showToast(window._t('⚠️ AI API 키를 먼저 설정해주세요.', '⚠️ Please set up the AI API key first.'), 'error');
            return null;
        }

        // ① Gantt 업무명 수집 — 2-레이어 방식
        //    · allTaskNames  : 전체 (최대 120개) — 모델명·고객사 등 고유 식별자 추출용
        //    · recentTaskNames: 최근 90일 이내 종료 또는 현재 진행 중인 업무 — 현재 단계 파악용
        //    두 레이어를 AI 프롬프트에 명확히 분리해서 전달
        var _RECENT_DAYS   = 90;  // 현재 단계로 간주할 최대 업무 기간 (일)
        var _recentCutoff  = Date.now() - _RECENT_DAYS * 24 * 60 * 60 * 1000;
        var seen = {};
        var allTaskNames    = []; // 전체 업무명 (고유 식별자·키워드용)
        var recentTaskNames = []; // 최근 90일 종료/진행 업무 (현재 단계 파악용)
        var _recentSeenInAll = {}; // recentTaskNames가 allTaskNames와 겹치는지 추적

        for (var i = 1; i < rows.length; i++) {
            var row = rows[i];
            if (!row) continue;
            var name = row._origT1 || row._origT2 || row._origT3 || row._origT4 || row._origDev || '';
            name = (name || '').replace(/\s*＊AI📧\s*$/, '').trim();
            // 폴백: _origT* 필드가 없는 구버전 프로젝트 (엑셀 임포트 전 코드로 저장된 파일)
            // tColIdx에서 row._level에 해당하는 열 값을 대신 사용
            if (!name && tColIdx && typeof row._level === 'number') {
                var _fallCols = [tColIdx.wbs, tColIdx.taskType1, tColIdx.taskType2, tColIdx.taskType3, tColIdx.taskType4];
                var _fi = _fallCols[Math.min(row._level, 4)];
                if (_fi !== undefined && _fi >= 0) {
                    name = ((row[_fi] != null ? row[_fi] : '') + '').replace(/\s*＊AI📧\s*$/, '').trim();
                }
            }
            if (!name) continue;

            // 최근 업무 판별: 계획 완료일(_calcPlanTs)이 cutoff 이후 OR 아직 완료일 미설정(진행중)
            var planTs  = row._calcPlanTs  || 0;
            var startTs = row._calcStartTs || 0;
            var isRecent = (planTs >= _recentCutoff)   // 90일 이내에 끝나는/끝난 업무
                        || (startTs >= _recentCutoff)  // 90일 이내에 시작한 업무
                        || (!planTs && !startTs);      // 날짜 미입력(자동계산 대기) → 현재 업무로 간주

            if (!seen[name]) {
                seen[name] = true;
                if (allTaskNames.length < 120) allTaskNames.push(name);
            }
            if (isRecent && !_recentSeenInAll[name] && recentTaskNames.length < 60) {
                _recentSeenInAll[name] = true;
                recentTaskNames.push(name);
            }
        }
        var taskNames = allTaskNames; // 이하 기존 코드 호환성 유지
        if (!taskNames.length) {
            var _rowCount = rows.length - 1;
            var _diagMsg = _rowCount > 0
                ? ('간트차트 행 ' + _rowCount + '개에서 업무명을 추출하지 못했습니다. '
                   + (tColIdx ? '' : '(colIdx 없음) ')
                   + '엑셀로 다시 임포트 후 저장하면 해결될 수 있습니다.')
                : '간트차트에 데이터가 없습니다. 프로젝트를 불러온 뒤 다시 시도하세요.';
            if (!silent && window.showToast) window.showToast('⚠️ ' + _diagMsg, 'error', 6000);
            console.warn('[토픽 프로파일] 업무명 추출 실패',
                { key: key, rowCount: _rowCount, colIdx: tColIdx || '없음',
                  sampleRow: rows[1] || null });
            return null;
        }

        // ② 프로젝트 메타 요약
        // 💡 [버그 수정 2026-09-06] 사용자 제보: "SHUFFLER 3.0"/4.3"가 프로젝트 2개로 분리돼 있는데
        //    토픽 프로파일이 하나로 얘기한다" — 원인 확인 결과 두 가지가 겹쳐 있었음.
        //    ① 필드명 오타: Summary 탭 실제 필드는 pm.고객사인데 여기선 존재한 적 없는 pm.고객사명을
        //      읽고 있어서 고객사 정보가 프롬프트에 아예 빠지고 있었음.
        //    ② 인치가 통째로 누락: pm.인치를 아예 안 읽어서, 모델명이 같고 크기만 다른 형제
        //      프로젝트(SHUFFLER 3.0/4.3 등)를 AI가 구분할 근거가 프로젝트 정보에 전혀 없었음
        //      (project_index.json 실측 결과 SHUFFLER 두 항목 모두 inch가 빈 값이었던 것도 한몫함 —
        //      04c-core-app-mail-pipeline.js의 _inchFromFileName 폴백으로 별도 수정).
        var pm = pmCtx;
        var metaParts = [];
        if (pm.프로젝트담당자) metaParts.push('PM: ' + pm.프로젝트담당자);
        if (pm.고객사)         metaParts.push('고객사: ' + pm.고객사);
        if (pm.모델명)         metaParts.push('모델: ' + pm.모델명);
        if (pm.인치)           metaParts.push('인치: ' + pm.인치);
        var metaLine = metaParts.length ? '프로젝트 정보: ' + metaParts.join(', ') + '\n' : '';
        // 💡 모델명이 같고 인치만 다른 "형제 프로젝트"(SHUFFLER 3.0/4.3 등)를 keywords 자체에서도
        //    구분할 수 있도록 명시 지시 — 프로젝트 정보 줄만으로는 사람이 읽을 땐 충분해도, AI가
        //    "고유 식별 키워드"를 뽑을 때 인치를 안 붙이면 두 형제 프로젝트의 키워드가 사실상 똑같아진다.
        var siblingNote = (pm.모델명 && pm.인치)
            ? ('\n⚠️ 이 프로젝트와 모델명은 같고 인치(크기)만 다른 다른 프로젝트가 있을 수 있습니다. ' +
               'keywords에 모델명만 단독으로 넣지 말고 "' + pm.모델명 + ' ' + pm.인치 + '" 처럼 인치를 ' +
               '붙인 조합도 반드시 포함해서, 크기만 다른 형제 프로젝트와 구분되게 해주세요.\n')
            : '';
        // 🆕 [2026-11-12, 사용자 제보] 한 프로젝트 파일에 모델이 여러 개(예: LOWER/UPPER/TOPPER)면
        //    위 metaLine의 "모델: pm.모델명"은 모델 #1 하나뿐이다 — keywords가 모델 #1 식별자만
        //    담으면, 메일이 모델 #2/#3 얘기만 해도(예: "Stellar Topper") 근거 인용 검증(js/61)이
        //    이 프로젝트를 특정하는 단어를 못 찾아 자동배치가 "중" 신뢰도로 보류된다(실측).
        //    → 각 모델의 고객모델명·명칭을 전부 보여주고 keywords에 다 넣으라고 명시 지시한다.
        var multiModelNote = window._tpMultiModelNote(pm);

        // ③ project_index.json에 누적된 mail 신호 키워드 주입
        //    다른 사용자가 메일 분류 시 기록한 키워드들 — Gantt 업무명만으로 못 잡는 실제 메일 언어 반영
        //    _projectIndexCache(5분 캐시)가 있으면 재사용, 없으면 Drive에서 직접 조회
        var mailSignalLine = '';
        try {
            // 캐시 우선 → 없으면 _msLoadProjectIndex() 호출 (이미 async 함수 안이므로 await 가능)
            var _piAll = (window._projectIndexCache && window._projectIndexCache.data)
                ? window._projectIndexCache.data
                : (window._msLoadProjectIndex ? await window._msLoadProjectIndex() : []);
            var _piEntry = (_piAll || []).find(function(p) { return p.drive_file_id === key; });
            var _piKws = (_piEntry && _piEntry.topicKeywords && _piEntry.topicKeywords.length)
                ? _piEntry.topicKeywords.slice()
                : [];
            // project_index에 신호가 없으면 기존 프로파일 keywords를 참고 (이미 학습된 것 유지)
            if (!_piKws.length) {
                var _oldProf = _getStore()[key];
                _piKws = (_oldProf && _oldProf.keywords) ? _oldProf.keywords.slice() : [];
            }
            // 사람이 지운 키워드·사람 이름은 참고 목록으로도 주지 않는다(AI가 그대로 베껴 되살린다)
            var _rmKw = _tpRemovedOf(_getStore()[key], 'keywords');
            var _nmSet = _tpPersonNameSet(pmCtx);
            _piKws = _piKws.filter(function(k) { return !_tpHas(_rmKw, k) && !window._tpIsPersonName(k, _nmSet); });
            if (_piKws.length) {
                mailSignalLine = '\n\n※ 참고: 실제 수신된 메일에서 이 프로젝트와 연관되어 관찰된 키워드 (mail 신호, Drive 누적):\n' +
                    _piKws.join(', ') + '\n위 키워드를 keywords 생성 시 참고하되, 간트 업무 목록이 우선입니다.';
            }
        } catch(_piE) { console.warn('[토픽 프로파일] mail 신호 조회 실패 (무시):', _piE); }

        // ③-2 [2026-09-06 신규] 실제 메일에서 추출된 "핵심내용" 샘플 수집
        //    사용자 피드백: 이 함수가 업무명(=WBS 단계명, ①에서 만든 taskNames)만 보고 keywords를 뽑다 보니
        //    "PROTO A/B", "TOOLING 2ND", "DVR", "PRA/PRI", "METAL", "PLASTIC", "BLU" 같이 어느 프로젝트에나
        //    있는 간트차트 뼈대(WBS) 용어가 "고유 식별 키워드"로 다수 등록되는 문제가 실제로 관찰됨.
        //    → AI가 이미 등록한 업무의 "상세내용"([핵심내용] 줄, 실제 메일 맥락이 담긴 원문)을 별도로 뽑아
        //    추가 원문으로 제공한다 — WBS 업무명보다 훨씬 구체적인 고객 요청/부품 코드/특이 사양이 들어있음.
        var contentSamples = [];
        (function() {
            var seenC = {};
            var contentIdx = (tColIdx && tColIdx.content >= 0) ? tColIdx.content : -1;
            for (var ci = 1; ci < rows.length && contentIdx >= 0 && contentSamples.length < 40; ci++) {
                var crow = rows[ci];
                if (!crow || !crow._aiRegistered) continue;
                // 💡 globalData 행은 배열 자체에 속성을 붙인 형태(row[colIdx.content])다 — Drive 저장용
                //    직렬화({data:[...]}) 형태가 아니라 04d/04k 등 다른 파일과 동일한 접근 방식을 따른다.
                var m = String(crow[contentIdx] || '').match(/\[핵심내용\]([^\n]+)/);
                if (!m) continue;
                var line = m[1].trim().slice(0, 120);
                if (!line || seenC[line]) continue;
                seenC[line] = true;
                contentSamples.push(line);
            }
        })();
        var contentSampleBlock = contentSamples.length
            ? '\n\n【실제 수신 메일 핵심내용 샘플 — 진짜 고유 식별 정보는 여기서 우선 찾으세요 (' + contentSamples.length + '건)】\n' +
              contentSamples.map(function(s) { return '- ' + s; }).join('\n')
            : '';

        // ③-3 [2026-09-07 신규] AI 학습 로그(gantt_ai_learning_v1) 반영 — 사용자 피드백: "상으로 매칭돼
        //    간트에 꽂힌 업무를 쓰는 건 맞지만, 중/하로 대기 중인 건 확정이 아니니 안 될 것 같고 / 미분류
        //    및 추출사유 등 기타 사용자가 결정한 데이터(=학습 로그)는 프로파일을 풍부하게 하니 포함하면
        //    좋겠다"는 요청 대응. 이 저장소에 실제로 기록되는 항목은 전부 "검토가 끝난" 확정적 판단만
        //    이라 안전하게 포함할 수 있다:
        //      · 긍정 사례(이 프로젝트가 맞다고 확인됨) — AI 분석 근거 문의(rationale_review, 오매칭
        //        지적 아닌 경우)/미분류 재분석 힌트(reanalyze_hint, AI 신뢰도 '상' 확정 시에만 기록됨)
        //      · 부정 사례(이 프로젝트가 아니라고 확인됨) — 오매칭 신고/학습삭제(negative_match)/중복
        //        (duplicate)/불필요(irrelevant)/미분류 근접후보(no_match)/근거문의 중 오매칭으로 판정된 것
        //    긍정 사례는 실제 메일 핵심내용 샘플과 같은 자리에서 keywords 후보로, 부정 사례는 "이런
        //    이유만으로 keywords를 뽑지 말라"는 반례로 프롬프트에 함께 제공한다.
        var learningBlock = '';
        (function() {
            var entries = (window._alGetEntries && window._alGetEntries(key)) || [];
            if (!entries.length) return;
            // 💡 [2026-09-07] "AI 분석 설정 > 학습 로그 반영 범위"에서 사용자가 조절 — 학습 로그가
            //    쌓일수록(200건 캡) 오래된 것도 섞여 들어갈 수 있어, 최근 N일 이내만 쓰도록 기간 제한을
            //    추가하고 건수도 하드코딩(15) 대신 설정값을 따른다.
            var maxDays  = (window.getTopicLearningDays  && window.getTopicLearningDays())  || 45;
            var maxCount = (window.getTopicLearningCount && window.getTopicLearningCount()) || 15;
            var cutoffTs = Date.now() - maxDays * 24 * 60 * 60 * 1000;
            var pos = [], neg = [], seenPos = {}, seenNeg = {};
            entries.forEach(function(e) {
                if (!e) return;
                var ts = e.ts ? new Date(e.ts).getTime() : 0;
                if (ts && ts < cutoffTs) return; // 기간 밖 — 오래된 학습 로그 제외
                if ((e.type === 'rationale_review' && !e.looksMismatch) || e.type === 'reanalyze_hint') {
                    var ptxt = (e.sourceSnippet || e.userHint || e.aiVerdict || '').trim().slice(0, 150);
                    if (ptxt && !seenPos[ptxt] && pos.length < maxCount) { seenPos[ptxt] = true; pos.push(ptxt); }
                } else if (e.type === 'negative_match' || e.type === 'no_match' || e.type === 'duplicate' ||
                           e.type === 'irrelevant' || (e.type === 'rationale_review' && e.looksMismatch)) {
                    var ntxt = (e.taskName || e.matchBasis || e.sourceSnippet || '').trim().slice(0, 100);
                    if (ntxt && !seenNeg[ntxt] && neg.length < maxCount) { seenNeg[ntxt] = true; neg.push(ntxt); }
                }
            });
            if (pos.length) {
                learningBlock += '\n\n【사용자/AI가 실제로 이 프로젝트로 확인한 사례 — keywords 후보로 함께 참고 (' + pos.length + '건)】\n' +
                    pos.map(function(s) { return '- ' + s; }).join('\n');
            }
            if (neg.length) {
                learningBlock += '\n\n【⚠️ 검토 결과 이 프로젝트가 아니었던 것으로 확인된 사례 — 이와 비슷하다는 이유만으로 keywords를 뽑지 마세요 (' + neg.length + '건)】\n' +
                    neg.map(function(s) { return '- ' + s; }).join('\n');
            }
        })();

        // ③-3 [2026-10-29] 사람이 뷰어에서 지운 키워드 — 다시 내지 말라고 알려준다(저장 직전 필터가 최종 방어선)
        var _hrm = _tpRemovedOf(_getStore()[key], 'keywords');
        var humanRemovedLine = _hrm.length
            ? '   → ⛔ 사람이 이 프로젝트에 맞지 않는다고 직접 삭제한 키워드 — 다시 넣지 마세요: ' + _hrm.slice(0, 40).join(', ') + '\n'
            : '';

        // ④ 프롬프트 조립 — 전체 업무(식별자용) + 최근 90일 업무(현 단계용) 분리
        var recentLabel = recentTaskNames.length
            ? '【최근 ' + _RECENT_DAYS + '일 이내 업무 — 현재 단계 파악용 (' + recentTaskNames.length + '개)】\n' +
              recentTaskNames.map(function(n) { return '- ' + n; }).join('\n')
            : '(최근 ' + _RECENT_DAYS + '일 이내 업무 없음 — 전체 목록으로 단계 추정)';

        var prompt = metaLine +
            siblingNote +
            multiModelNote +
            '아래는 제품 개발 프로젝트 간트차트의 업무 목록입니다.\n\n' +
            '⚠️ 중요 지시사항:\n' +
            '① keywords에는 "이 프로젝트를 다른 하드웨어 개발 프로젝트와 구분하는 고유 식별자"만 포함해 주세요.\n' +
            '   → 포함할 것: 모델명(STELLAR32 등), 고객사명, 공급사·협력사명, 프로젝트 전용 코드/약어, 특정 테스트 표준\n' +
            '   → 【전체 업무 목록】은 대부분 어느 프로젝트에나 있는 간트차트 뼈대(WBS 단계명)입니다. 아래처럼\n' +
            '     "일반 용어 + 알파벳/숫자/순번" 조합도 여전히 일반 용어이니 keywords에서 반드시 제외하세요\n' +
            '     (topics/patterns에는 써도 됩니다) — 예: PROTO A/B/C, DVR, PRA, PRI, E1/E2/E3 BUILD, TOOLING 1차/2차,\n' +
            '     METAL, PLASTIC, BLU, TSP, LCM, RFQ, RFI, NRE, AWARD, KICK-OFF, DESIGN, SAMPLE, EVT, DVT, PVT, FAI,\n' +
            '     PP, SOP, MP, EC, RMA, EOL, 신뢰성, 인증, 견적, 검토, 승인, 발주, 회의.\n' +
            '   → 아래 "실제 수신 메일 핵심내용 샘플"이 있다면 거기 등장하는 진짜 고유 명칭(부품 코드, 특이 사양,\n' +
            '     프로젝트 전용 명칭 등)을 keywords 후보로 우선 사용하세요 — 업무 목록(WBS)보다 신뢰도가 높습니다.\n' +
            '   → ⛔ 사람 이름(사내·고객측 담당자, 발신자/수신자, 영문 이름 포함)은 keywords와 distinguishers에\n' +
            '     절대 넣지 마세요 — 한 사람이 여러 프로젝트를 맡기 때문에 이름은 프로젝트를 구분하지 못하고\n' +
            '     다른 프로젝트 메일을 끌어오는 오매칭의 원인이 됩니다.\n' +
            humanRemovedLine +
            '② current_phase는 【최근 ' + _RECENT_DAYS + '일 이내 업무】 섹션을 기준으로 현재 어느 단계인지 서술해 주세요.\n' +
            '③ distinguishers에는 수신 메일에서 이 프로젝트임을 판별하는 구체적 단서를 적어주세요.\n\n' +
            '【전체 업무 목록 — 고유 식별자·키워드 추출용(WBS 단계명 위주라 일반 용어가 많음, ' + taskNames.length + '개)】\n' +
            taskNames.map(function(n, i) { return (i+1) + '. ' + n; }).join('\n') + '\n\n' +
            recentLabel +
            contentSampleBlock +
            learningBlock +
            mailSignalLine + '\n\n' +
            '아래 JSON 형식으로만 반환해 주세요:\n' +
            '{\n' +
            '  "keywords":       ["이 프로젝트 고유 식별자·명칭 (일반 하드웨어 용어 제외) 10~15개"],\n' +
            '  "topics":         ["반복되는 업무 유형·카테고리 4~6가지"],\n' +
            '  "patterns":       ["이 프로젝트의 특이점·패턴 2~3가지"],\n' +
            '  "current_phase":  "현재 개발 단계 한 문장 (최근 ' + _RECENT_DAYS + '일 업무 기준)",\n' +
            '  "distinguishers": ["메일에서 이 프로젝트임을 판별하는 고유 단서 3~5가지"],\n' +
            '  "summary":        "한 문장으로 이 프로젝트를 설명"\n' +
            '}';

        console.info('[토픽 프로파일] 생성 시작', { key: key, silent: silent, allCount: allTaskNames.length, recentCount: recentTaskNames.length });
        if (!silent && window.showToast) window.showToast(window._t('🔍 토픽 프로파일 생성 중... (업무 ' + allTaskNames.length + '건)', '🔍 Generating topic profile... (' + allTaskNames.length + ' tasks)'), 'info', 20000);

        var result = await window.callAiBackend(apiKey, prompt, { isCancelled: function() { return false; } });
        if (!result || !result.ok) {
            // result.error 는 Error 객체 — .message에 실제 메시지가 있음
            var _errDetail = result && result.error
                ? (result.error.message || String(result.error)).slice(0, 120)
                : window._t('응답 없음', 'No response');
            if (!silent && window.showToast) window.showToast(window._t('❌ 토픽 프로파일 생성 실패: ' + _errDetail, '❌ Failed to generate topic profile: ' + _errDetail), 'error', 8000);
            console.warn('[토픽 프로파일] API 실패 상세:', { key: key, result: result, error: result && result.error });
            return null;
        }

        var text = (result.data && result.data.result &&
                    result.data.result.candidates && result.data.result.candidates[0] &&
                    result.data.result.candidates[0].content &&
                    result.data.result.candidates[0].content.parts &&
                    result.data.result.candidates[0].content.parts[0].text) || '';

        var profile = null;
        try {
            var m = text.match(/\{[\s\S]*\}/);
            if (m) profile = JSON.parse(m[0]);
        } catch(e) {}

        if (!profile || !profile.keywords) {
            if (!silent && window.showToast) window.showToast(window._t('❌ AI 응답을 파싱할 수 없습니다', '❌ Could not parse the AI response'), 'error');
            return null;
        }

        // 💡 [안전망 2026-09-06] 위 프롬프트 지시(①)를 AI가 완벽히 지키지 못해 범용 WBS 용어가 그대로
        //    keywords에 섞여 나오는 경우를 대비한 결정론적 후처리. "일반 용어(+순번/알파벳 접미사)"로만
        //    이뤄진 keyword는 저장 직전에 제거한다 — 이 목록이 하이브리드-A(키워드 사전매칭 힌트)/토픽
        //    프로파일 스니펫에 그대로 주입되기 때문에, 여기서 걸러야 오탐 확산을 막을 수 있다.
        var _tpBeforeFilter = profile.keywords.slice();
        if (window._tpIsGenericKeyword) {
            profile.keywords = profile.keywords.filter(function(k) { return !window._tpIsGenericKeyword(k); });
            // 필터링이 과해서 다 날아가면(예: 예외적으로 프로젝트명 자체가 일반 용어와 겹침) 원본 유지
            if (!profile.keywords.length && _tpBeforeFilter.length) profile.keywords = _tpBeforeFilter;
            else if (profile.keywords.length !== _tpBeforeFilter.length) {
                console.info('[토픽 프로파일] 범용 WBS 용어 ' + (_tpBeforeFilter.length - profile.keywords.length) + '개 필터링됨:',
                    _tpBeforeFilter.filter(function(k) { return profile.keywords.indexOf(k) === -1; }));
            }
        }

        profile.ts           = new Date().toISOString();
        profile.taskCount    = taskNames.length;
        // 수집 기간 메타데이터 — 배지·신선도 경고에 사용
        profile.collectedPeriod = {
            recentDays:   _RECENT_DAYS,
            recentCount:  recentTaskNames.length,
            totalCount:   taskNames.length,
            from:         new Date(_recentCutoff).toISOString().slice(0, 10),
            to:           new Date().toISOString().slice(0, 10)
        };

        // 💡 [2026-10-29] 사람 이름 제외(결정론) + 사람 편집 이어받기 — 재생성이 사람이 지운 키워드를
        //    되살리거나 사람이 고친 요약/항목을 덮어쓰지 않게, 직전 프로파일의 human을 새 결과 위에 다시 적용.
        //    (await 이후라 store를 지금 다시 읽는다 — 그 사이 뷰어에서 고쳤을 수 있다)
        var store = _getStore();
        var _prevProf = store[key];
        if (_prevProf && _prevProf.human) profile.human = _prevProf.human;
        window._tpStripPersonNames(profile, pmCtx);
        window._tpApplyHuman(profile);
        store[key] = profile;
        _saveStore(store);

        if (!silent && window.showToast) {
            window.showToast(window._t('✅ 토픽 프로파일 생성 완료 — 키워드 ' + (profile.keywords || []).length + '개', '✅ Topic profile generated — ' + (profile.keywords || []).length + ' keyword(s)'), 'info', 4000);
        }
        console.info('[토픽 프로파일]', { key: key, silent: silent, profile: profile });

        // 💡 [2026-09-04 → 2026-09-07 무료 API 절약] 미분류 메일이 있으면 새 프로파일로 자동 재분석
        //    시작(팝업 없음). 실제로 이 자동 트리거가 토픽 프로파일 재생성마다(+10업무·10분 쿨다운
        //    기준, 하루에도 여러 번 가능) 무조건 미분류 전체를 다시 AI에 태우고 있어서, 미분류가
        //    쌓여있는 상태에서는 API 호출이 기하급수로 낭비되는 게 확인됨(사용자 제보: 무료 한도
        //    초과). 실제 스킵 여부는 _msBulkReanalyzeUnmatched 내부(최근 1시간 내 재시도 이력 있으면
        //    자동 흐름에서 제외)가 판단하므로, 여기 예상 건수/시간 안내는 "최대치" 추정으로 남겨두고
        //    실제 처리 결과 토스트는 그 함수가 별도로 띄운다.
        //    💡 [2026-09-14] silent(헤드리스로 다른 프로젝트를 갱신하는 경우)일 땐 건너뜀 —
        //    window._msResults는 "지금 화면에 보이는" 메일서버 탭 상태라 이 흐름과는 무관하다.
        if (!silent) {
            var unmatchedCount = (window._msResults || []).filter(function(r) { return !r.project; }).length;
            if (unmatchedCount > 0 && typeof window._msBulkReanalyzeUnmatched === 'function') {
                var _estMin = Math.round(unmatchedCount * 4 / 60 * 10) / 10; // 4초/건 기준 예상 분(최대치)
                if (window.showToast) {
                    window.showToast(window._t(
                        '🔄 토픽 갱신 완료 — 미분류 최대 ' + unmatchedCount + '건 자동 재분석 확인 중 (최대 ' + _estMin + '분, 최근 재시도한 건은 건너뜀)...',
                        '🔄 Topic profile updated — checking up to ' + unmatchedCount + ' unclassified mail(s) for auto re-analysis (up to ' + _estMin + ' min, recently-retried ones skipped)...'
                    ), 'info', 5000);
                }
                setTimeout(function() {
                    window._msBulkReanalyzeUnmatched({ noConfirm: true });
                }, 800);
            }
        }

        return profile;
    };

    /** 메일 분석기가 열릴 때 프로파일 배지 갱신 (showMailAnalyzer에서 호출) */
    window._refreshTopicProfileBadge = function() {
        var badge = document.getElementById('topic-profile-badge');
        if (!badge) return;
        var _en = window._currentLang === 'en';
        var profile = window._getTopicProfile();
        if (profile && profile.ts) {
            var d    = new Date(profile.ts);
            var ageMin  = Math.round((Date.now() - d) / 60000);
            var ageDays = Math.round(ageMin / 1440);
            var ageLabel = _en
                ? (ageMin < 60 ? ageMin + 'm ago' : ageMin < 1440 ? Math.round(ageMin / 60) + 'h ago' : ageDays + 'd ago')
                : (ageMin < 60 ? ageMin + '분 전' : ageMin < 1440 ? Math.round(ageMin / 60) + '시간 전' : ageDays + '일 전');

            // 수집 기간 메타 (구버전 프로파일엔 없을 수 있음)
            var cp = profile.collectedPeriod;
            var periodLabel = cp
                ? (_en
                    ? ' · last ' + cp.recentDays + 'd/' + cp.recentCount + ' + total ' + cp.totalCount
                    : ' · 최근 ' + cp.recentDays + '일/' + cp.recentCount + '건 + 전체 ' + cp.totalCount + '건')
                : (profile.taskCount ? (_en ? ' · ' + profile.taskCount + ' task(s)' : ' · ' + profile.taskCount + '개 업무') : '');

            // 신선도 경고: 30일 초과 시 ⚠️
            var stale = ageDays >= 30;
            badge.innerHTML = (stale ? '⚠️ ' : '✅ ') + (_en ? 'Generated ' + ageLabel : ageLabel + '에 생성됨') + periodLabel;
            badge.style.color = stale ? '#a85d0a' : '#1f6a3a';
            badge.title = stale
                ? (_en ? 'The profile is ' + ageDays + ' day(s) old. Regenerating it is recommended.' : '프로파일이 ' + ageDays + '일 지났습니다. 재생성을 권장합니다.')
                : (_en
                    ? 'Generated: ' + d.toLocaleDateString() + (cp ? ' (based on the last ' + cp.recentDays + ' days of tasks)' : '')
                    : '생성: ' + d.toLocaleDateString() + (cp ? ' (최근 ' + cp.recentDays + '일 업무 기준)' : ''));
        } else {
            badge.textContent = _en ? '⚪ No profile' : '⚪ 프로파일 없음';
            badge.style.color = '#aaa';
        }
    };

    // ── 뷰어 내부에서 호출하는 삭제 헬퍼 ────────────────────────────────────────
    window._tpDeleteOne = function(k) {
        window._clearTopicProfile(k);
        window._refreshTopicProfileBadge();
        // 카드만 제거 (모달 유지)
        var safeId = 'tp-card-' + k.replace(/[^a-zA-Z0-9]/g, '_');
        var card = document.getElementById(safeId);
        if (card) card.remove();
        // 남은 카드 없으면 빈 상태 표시
        var body = document.getElementById('tp-viewer-body');
        if (body && !body.querySelector('[id^="tp-card-"]')) {
            body.innerHTML = '<div style="text-align:center;padding:30px;color:#888;font-size:13px;">⚪ ' + window._t('저장된 토픽 프로파일이 없습니다.', 'No saved topic profiles.') + '</div>';
        }
    };
    window._tpClearAll = function() {
        var total = Object.keys(JSON.parse(localStorage.getItem('gantt_topic_profile_v1') || '{}')).length;
        if (!confirm(window._t('저장된 토픽 프로파일 ' + total + '개를 모두 삭제할까요?', 'Delete all ' + total + ' saved topic profile(s)?'))) return;
        localStorage.removeItem('gantt_topic_profile_v1');
        window._refreshTopicProfileBadge();
        var ov = document.getElementById('tp-viewer-overlay');
        if (ov) ov.remove();
        if (window.showToast) window.showToast(window._t('🗑️ 토픽 프로파일 전체 삭제 완료', '🗑️ All topic profiles deleted'), 'info', 3000);
    };

    // 💡 [2026-09-06 신규] 이미 저장돼 있는(구버전 프롬프트로 생성된) 프로파일에서 PROTO/TOOLING/METAL
    //    같은 범용 WBS 용어를 keywords에서 제거 — AI 재호출 없이 로컬에서 즉시 정리. _generateTopicProfile()의
    //    새 프롬프트/후처리 필터는 "새로 생성"할 때만 적용되므로, 기존 프로파일은 이 버튼으로 한 번 정리해야 함.
    window._tpReapplyGenericFilter = function() {
        if (!window._tpIsGenericKeyword) return { changed: 0, removed: 0 };
        var store = _getStore();
        var changedCount = 0, removedCount = 0;
        Object.keys(store).forEach(function(k) {
            var p = store[k];
            if (!p || !p.keywords || !p.keywords.length) return;
            // [2026-10-29] 사람 이름도 함께 정리 — 이 프로젝트 projectMeta는 열려 있을 때만 알 수 있어 주소록 기준
            var _nm = window._tpStripPersonNames(p, k === _currentKey() ? window.projectMeta : {});
            var before = p.keywords.slice();
            var _keep = _tpAddedOf(p, 'keywords');   // 사람이 직접 넣은 건 범용어여도 사람 결정
            var after = before.filter(function(kw) { return _tpHas(_keep, kw) || !window._tpIsGenericKeyword(kw); });
            var _genOk = after.length && after.length !== before.length; // 전부 제거되면 과잉 필터링으로 보고 원본 유지
            if (_genOk) p.keywords = after;
            if (!_genOk && !_nm) return;
            changedCount++;
            removedCount += (_genOk ? before.length - after.length : 0) + _nm;
            if (k === _currentKey() && window._markNonGanttDirty) window._markNonGanttDirty();
        });
        if (changedCount) _saveStore(store);
        return { changed: changedCount, removed: removedCount };
    };

    // 💡 [2026-09-06 신규] 사용자 제보: "토픽 프로파일이 같은 프로젝트를 계속 새로 만드는 것 같다".
    //    _currentKey()가 예전엔 fileName 우선이었다가 fileId 우선으로 고쳐진 이력이 있는데(위 주석
    //    참고), 그 전환 시점 이전에 fileName으로 저장된 구버전 항목이 그대로 남아있으면, 같은 실제
    //    프로젝트가 fileId 키(최신)와 fileName 키(구버전) 두 장의 카드로 각각 보여서 "같은 프로젝트가
    //    중복 생성된다"는 착시를 일으킨다(뷰어의 "⚠️파일명" 배지가 이 구버전 항목을 가리킴). 이미
    //    존재하는 fileId를 project_index에서 찾아 구버전 항목을 병합/정리한다 — fileId 카드가 없으면
    //    구버전 내용을 그 fileId로 옮겨 살리고, 이미 있으면(최신이 이미 생성됨) 구버전은 버린다.
    window._tpMigrateLegacyKeys = async function() {
        var store = _getStore();
        var pi = [];
        try { pi = (window._msLoadProjectIndex ? await window._msLoadProjectIndex() : []) || []; } catch(e) {}
        var byFileName = {};
        pi.forEach(function(p) { if (p && p.file_name) byFileName[p.file_name] = p.drive_file_id; });

        var migrated = 0, dropped = 0, unresolved = 0;
        Object.keys(store).forEach(function(k) {
            if (/^[A-Za-z0-9_\-]{25,}$/.test(k)) return; // 이미 fileId 키 — 정상
            var targetId = byFileName[k];
            if (!targetId) { unresolved++; return; } // project_index에서 못 찾음(삭제된 프로젝트 등) — 그대로 둠
            if (store[targetId]) { dropped++; } else { store[targetId] = store[k]; migrated++; }
            delete store[k];
        });
        if (migrated || dropped) _saveStore(store);
        return { migrated: migrated, dropped: dropped, unresolved: unresolved };
    };

    // ── 토픽 프로파일 뷰어 모달 ─────────────────────────────────────────────────
    window._showTopicProfileViewer = async function() {
        var existing = document.getElementById('tp-viewer-overlay');
        if (existing) { if (!window._modalRaiseIfCovered('tp-viewer-box', 'tp-viewer-overlay')) existing.remove(); return; }
        // 💡 [2026-09-12 i18n] 이 모달은 매번 새로 생성/삭제되는 구조(overlay.remove() 후 재호출)라
        // toggleLang()의 사후 갱신을 탈 필요 없이, 열 때마다 현재 언어를 그대로 반영하면 됨.
        var _en = window._currentLang === 'en';

        var overlay = document.createElement('div');
        overlay.id = 'tp-viewer-overlay';
        // 💡 [버그 수정 2026-09-06] "모달이 열려있어도 배경 조작이 돼야 하는데 안 된다" 제보 — 이
        //    모달은 어두운 backdrop(background:rgba)에 pointer-events:none이 없어서 뒤 화면 전체가
        //    막혀있었음. task-inbox-overlay 등 이 앱의 다른 모달들이 쓰는 표준 패턴(오버레이는
        //    pointer-events:none + 배경 없음, 실제 박스만 pointer-events:all)으로 통일.
        overlay.style.cssText = 'position:fixed;inset:0;z-index:99997;background:none;pointer-events:none;';
        overlay.addEventListener('click', function(e) { if (e.target === overlay) overlay.remove(); });

        var box = document.createElement('div');
        box.style.cssText = 'position:absolute;pointer-events:all;background:#fff;border:1.5px solid #a5c8f0;border-radius:12px;' +
            'box-shadow:0 8px 40px rgba(0,0,0,0.22);width:640px;min-width:320px;min-height:200px;' +
            'max-width:96vw;max-height:88vh;display:flex;flex-direction:column;' +
            'font-family:\'Malgun Gothic\',sans-serif;overflow:hidden;' +
            'left:50%;top:50%;transform:translate(-50%,-50%);';
        overlay.appendChild(box);

        // ── 헤더 (드래그 핸들) ──
        var hdr = document.createElement('div');
        hdr.style.cssText = 'background:#e7f3ff;color:#1971c2;padding:13px 18px;font-size:14px;font-weight:bold;border-bottom:1px solid #a5c8f0;' +
            'border-radius:12px 12px 0 0;display:flex;align-items:center;gap:10px;flex-shrink:0;' +
            'cursor:grab;user-select:none;';
        hdr.innerHTML = '<span style="flex:1;">📊 ' + (_en ? 'Topic Profile Viewer' : '토픽 프로파일 뷰어') + '</span>';
        // 💡 [2026-09-06 신규] AI 재호출 없이 로컬에서 즉시 범용 WBS 용어(PROTO/TOOLING/METAL 등) 제거
        var reFilterBtn = document.createElement('button');
        reFilterBtn.textContent = _en ? '🧹 Clean Generic Terms' : '🧹 범용용어 정리';
        reFilterBtn.title = _en
            ? 'Removes generic WBS terms like PROTO/TOOLING/METAL from keywords in already-saved profiles (no AI call)'
            : '이미 저장된 프로파일에서 PROTO·TOOLING·METAL 같은 범용 WBS 용어를 keywords에서 제거합니다 (AI 재호출 없음)';
        reFilterBtn.style.cssText = 'background:#e7f3ff;border:none;border-radius:6px;font-size:11.5px;cursor:pointer;color:#1971c2;padding:3px 10px;transition:background .15s;';
        reFilterBtn.addEventListener('mouseover', function() { this.style.background = '#cce0ff'; });
        reFilterBtn.addEventListener('mouseout',  function() { this.style.background = '#e7f3ff'; });
        reFilterBtn.onclick = function(e) {
            e.stopPropagation();
            var r = window._tpReapplyGenericFilter();
            if (window.showToast) window.showToast(
                r.changed
                    ? (_en ? ('🧹 Removed ' + r.removed + ' generic keyword(s) from ' + r.changed + ' project(s)') : ('🧹 프로젝트 ' + r.changed + '개에서 범용 키워드 ' + r.removed + '개 제거됨'))
                    : (_en ? 'No generic keywords to remove' : '제거할 범용 키워드가 없습니다'),
                'info', 3500);
            overlay.remove();
            window._showTopicProfileViewer();
        };
        hdr.appendChild(reFilterBtn);
        // 💡 [2026-09-06 신규] "같은 프로젝트가 중복 생성되는 것 같다" 제보 대응 — 구버전 fileName 키를
        //    최신 fileId 키로 병합/정리(AI 재호출 없음). 카드에 "⚠️파일명" 배지가 보이면 이 버튼으로 정리.
        var migrateBtn = document.createElement('button');
        migrateBtn.textContent = _en ? '🔀 Clean Up Duplicates' : '🔀 중복 정리';
        migrateBtn.title = _en
            ? 'Merges or cleans up legacy items marked with a "⚠️filename" badge into the current project (by ID) (no AI call)'
            : '"⚠️파일명" 배지가 붙은 구버전 항목을 최신 프로젝트(ID)로 병합하거나 정리합니다 (AI 재호출 없음)';
        migrateBtn.style.cssText = 'background:#e7f3ff;border:none;border-radius:6px;font-size:11.5px;cursor:pointer;color:#1971c2;padding:3px 10px;transition:background .15s;';
        migrateBtn.addEventListener('mouseover', function() { this.style.background = '#cce0ff'; });
        migrateBtn.addEventListener('mouseout',  function() { this.style.background = '#e7f3ff'; });
        migrateBtn.onclick = async function(e) {
            e.stopPropagation();
            var r = await window._tpMigrateLegacyKeys();
            var msg = (r.migrated || r.dropped)
                ? (_en
                    ? ('🔀 Merged ' + r.migrated + ', removed ' + r.dropped + ' duplicate(s)' + (r.unresolved ? (' · ' + r.unresolved + ' unresolved (project not found)') : ''))
                    : ('🔀 병합 ' + r.migrated + '건, 중복 제거 ' + r.dropped + '건' + (r.unresolved ? (' · 미해결 ' + r.unresolved + '건(프로젝트 못 찾음)') : '')))
                : (_en ? 'No legacy items to clean up' : '정리할 구버전 항목이 없습니다');
            if (window.showToast) window.showToast(msg, 'info', 4000);
            overlay.remove();
            window._showTopicProfileViewer();
        };
        hdr.appendChild(migrateBtn);
        var clearAllBtn = document.createElement('button');
        clearAllBtn.textContent = _en ? '🗑️ Delete All' : '🗑️ 전체 삭제';
        // 💡 [2026-09-04] 헤더와 동일 배경색(#e7f3ff/#1971c2) + hover + 테두리 없음
        clearAllBtn.style.cssText = 'background:#e7f3ff;border:none;border-radius:6px;font-size:11.5px;cursor:pointer;color:#1971c2;padding:3px 10px;transition:background .15s;';
        clearAllBtn.addEventListener('mouseover', function() { this.style.background = '#cce0ff'; });
        clearAllBtn.addEventListener('mouseout',  function() { this.style.background = '#e7f3ff'; });
        clearAllBtn.onclick = function(e) { e.stopPropagation(); window._tpClearAll(); };
        hdr.appendChild(clearAllBtn);
        var closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; padding:0; cursor:pointer; font-size:16px; line-height:1; flex-shrink:0;';
        closeBtn.onclick = function() { overlay.remove(); };
        hdr.appendChild(closeBtn);
        box.appendChild(hdr);

        // ── 이동·크기조절·최소화·맨 앞으로 — 공용 모달 컨벤션(js/19, js/14c) ──
        //    [2026-10-29] 예전엔 이 모달만 자체 드래그/우하단 리사이즈를 따로 들고 있었다(열 때마다
        //    document 리스너가 새로 쌓였다). 공용 함수로 바꿔 8방향 크기조절·최소화도 같이 받는다.
        //    드래그 리스너는 id로 그때그때 찾으므로 한 번만 등록하고, 박스별로 붙는 것만 매번 붙인다.
        box.id = 'tp-viewer-box';
        hdr.id = 'tp-viewer-hdr';
        document.body.appendChild(overlay);
        if (!window._tpViewerDragBound && window._makeDraggable) {
            window._tpViewerDragBound = true;
            window._makeDraggable('tp-viewer-box', 'tp-viewer-hdr');
        } else {
            if (window._makeMinimizable) window._makeMinimizable('tp-viewer-box', 'tp-viewer-hdr');
            if (window._makeResizable)   window._makeResizable('tp-viewer-box', false, 'tp-viewer-hdr');
        }
        if (window._bindClickToFront)  window._bindClickToFront('tp-viewer-overlay');
        if (window.bringModalToFront)  window.bringModalToFront('tp-viewer-overlay');

        // ── 스크롤 영역 ──
        var body = document.createElement('div');
        body.id = 'tp-viewer-body';
        body.style.cssText = 'flex:1;overflow-y:auto;padding:16px 18px;';
        box.appendChild(body);

        // 모든 프로젝트 프로파일 로드
        var store = _getStore();
        var keys = Object.keys(store);

        // project_index에서 이름 매핑 시도
        // 💡 [버그 수정 2026-09-06] _msLoadProjectIndex()는 배열을 그대로 반환하는데(`{projects:[...]}`가
        //    아님) 여기선 pi.projects를 읽고 있어서 nameMap이 항상 빈 채로 있었다 — 그 결과 카드 제목이
        //    전부 원시 키(fileId 또는 구버전 fileName)로만 표시돼서, 사람이 보기엔 "SHUFFLER"인지
        //    구분이 안 되고 다 비슷비슷해 보였을 것("같은 프로젝트가 계속 생성되는 것 같다"는 제보와
        //    관련 가능성). 배열로 바로 순회하도록 고치고, 모델명이 같고 인치만 다른 형제 프로젝트를
        //    카드 제목에서도 구분할 수 있게 인치를 함께 표시한다.
        var nameMap = {};
        try {
            var pi = await window._msLoadProjectIndex();
            (Array.isArray(pi) ? pi : []).forEach(function(p) {
                if (!p || !p.drive_file_id) return;
                var label = p.model || p.customer || p.file_name || p.drive_file_id;
                if (p.inch) label += ' (' + p.inch + '인치)';
                nameMap[p.drive_file_id] = label;
            });
        } catch(e) {}

        if (!keys.length) {
            body.innerHTML = '<div style="text-align:center;padding:30px;color:#888;font-size:13px;">⚪ ' + (_en ? 'No saved topic profiles.' : '저장된 토픽 프로파일이 없습니다.') + '<br><br>' +
                '<button onclick="window._generateTopicProfile && window._generateTopicProfile()" ' +
                'style="padding:8px 18px;background:#eaf7ea;color:#1f6a3a;border:1px solid #a8dab8;border-radius:6px;cursor:pointer;font-size:13px;font-weight:bold;">📊 ' + (_en ? 'Generate profile for current project' : '현재 프로젝트 프로파일 생성') + '</button></div>';
            return;
        }

        var curKey = _currentKey();
        // 현재 프로젝트를 맨 위로
        keys.sort(function(a, b) {
            if (a === curKey) return -1;
            if (b === curKey) return 1;
            return 0;
        });

        _tpViewerCtx = { nameMap: nameMap, curKey: curKey, en: _en };
        body.innerHTML = keys.map(function(k) { return _tpCardHtml(k, store[k]); }).join('');
        _tpBindViewerEditing(body);
    };

    // ── [2026-10-29 신규] 뷰어 카드 — 항목별 × 삭제 / 클릭해서 그 자리 수정 / 섹션별 추가 ──────────
    //    편집은 전부 _tpEditProfile 한 곳으로 — 사람 편집은 profile.human에 따로 적혀 재생성이 못 덮는다.
    var _tpViewerCtx = { nameMap: {}, curKey: '', en: false };
    function _tpEsc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function _tpCardId(k) { return 'tp-card-' + String(k).replace(/[^a-zA-Z0-9]/g, '_'); }
    // 섹션 정의(데이터) — 새 편집 대상 필드는 여기 한 줄 추가(_TP_EDIT_FIELDS에도)
    var _TP_SECTIONS = [
        { f: 'keywords', icon: '🔑', ko: '키워드',    en: 'Keywords',   chip: true  },
        { f: 'topics',   icon: '📂', ko: '업무 유형', en: 'Task Types', chip: false },
        { f: 'patterns', icon: '💡', ko: '패턴',      en: 'Patterns',   chip: false }
    ];

    function _tpCardHtml(k, p) {
        if (!p) return '';
        var _en = _tpViewerCtx.en;
        var isCur = k === _tpViewerCtx.curKey;
        var projName = _tpViewerCtx.nameMap[k] || k;
        var d = p.ts ? new Date(p.ts) : null;
        var ago = d ? (function() {
            var min = Math.round((Date.now() - d) / 60000);
            return _en
                ? (min < 60 ? min + 'm ago' : min < 1440 ? Math.round(min/60) + 'h ago' : Math.round(min/1440) + 'd ago')
                : (min < 60 ? min + '분 전' : min < 1440 ? Math.round(min/60) + '시간 전' : Math.round(min/1440) + '일 전');
        })() : '';
        var kAttr = _tpEsc(k);

        // 키 타입 판별: Google Drive fileId = 33자 이상 영문숫자, 그 외는 fileName
        var _isFileId = /^[A-Za-z0-9_\-]{25,}$/.test(k);
        var _keyBadge = _isFileId
            ? '<span style="font-size:9px;color:#888;background:#e8f0fe;border:1px solid #c5d5f8;border-radius:4px;padding:1px 5px;margin-left:4px;" title="Drive fileId: ' + kAttr + '">ID</span>'
            : '<span style="font-size:9px;color:#a05000;background:#fff3e0;border:1px solid #ffcc80;border-radius:4px;padding:1px 5px;margin-left:4px;" title="' + (_en ? 'Legacy fileName key: ' : '구버전 fileName 키: ') + kAttr + '">' + (_en ? '⚠️filename' : '⚠️파일명') + '</span>';
        var agoText = ago ? (_en ? 'Created ' + ago : ago + ' 생성') : '';
        var taskCountText = p.taskCount ? (_en ? ' · ' + p.taskCount + ' task(s)' : ' · ' + p.taskCount + '개 업무') : '';
        var h = p.human || null;
        var editBadge = (h && h.editedAt)
            ? '<span style="font-size:9.5px;color:#7048e8;background:#f3f0ff;border:1px solid #d0bfff;border-radius:4px;padding:1px 5px;margin-left:4px;" title="' +
              (_en ? 'Edited by a person — auto-regeneration keeps these edits' : '사람이 고친 프로파일 — 자동 재생성이 이 편집을 덮어쓰지 않습니다') + '">✏️ ' + (_en ? 'edited' : '사람 편집') + '</span>'
            : '';

        var html = '<div id="' + _tpCardId(k) + '" data-tp-key="' + kAttr + '" style="border:' + (isCur ? '2px solid #1971c2' : '1px solid #dee2e6') + ';border-radius:10px;padding:12px 14px;margin-bottom:12px;background:' + (isCur ? '#f0f8ff' : '#fafafa') + ';">' +
            '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
              '<span style="font-size:13px;font-weight:bold;color:' + (isCur ? '#1971c2' : '#333') + ';flex:1;">' + (isCur ? '🔵 ' : '') + _tpEsc(projName) + _keyBadge + editBadge + '</span>' +
              '<button data-tp-act="delprofile" title="' + (_en ? 'Delete this profile' : '이 프로파일 삭제') + '" style="padding:2px 8px;font-size:11px;color:#e03131;background:#fff5f5;border:1px solid #f5c6cb;border-radius:6px;cursor:pointer;white-space:nowrap;flex-shrink:0;">🗑️ ' + (_en ? 'Delete' : '삭제') + '</button>' +
              '<span style="font-size:10px;color:#aaa;white-space:nowrap;flex-shrink:0;">' + agoText + taskCountText + '</span>' +
            '</div>';
        if (!isCur) {
            html += '<div style="font-size:10.5px;color:#a05000;margin:-4px 0 6px;">' + (_en
                ? 'ⓘ Not the open project — edits are saved on this PC and go to Drive the next time you open that project.'
                : 'ⓘ 지금 열린 프로젝트가 아님 — 편집은 이 PC에 저장되고, 그 프로젝트를 열면 Drive에 반영됩니다.') + '</div>';
        }
        // 요약 — 클릭해서 수정
        html += '<div data-tp-edit="summary" title="' + (_en ? 'Click to edit' : '클릭해서 수정') + '" style="font-size:12px;color:#2c5f8a;background:#e7f3ff;padding:6px 10px;border-radius:6px;margin-bottom:8px;cursor:text;white-space:pre-wrap;">' +
            (p.summary ? _tpEsc(p.summary) : '<span style="color:#9bb;">' + (_en ? '+ Add a summary' : '+ 요약 추가') + '</span>') + '</div>';

        _TP_SECTIONS.forEach(function(sec) {
            var arr = p[sec.f] || [];
            var added = _tpAddedOf(p, sec.f);
            var removed = _tpRemovedOf(p, sec.f);
            var items = arr.map(function(t, i) {
                var mine = _tpHas(added, t);
                var tip = mine ? (_en ? 'Added/edited by a person — click to edit' : '사람이 추가·수정한 항목 — 클릭해서 수정') : (_en ? 'Click to edit' : '클릭해서 수정');
                var xBtn = '<button data-tp-act="del" data-f="' + sec.f + '" data-i="' + i + '" title="' + (_en ? 'Remove' : '삭제') + '" ' +
                    'style="border:none;background:none;color:#c92a2a;cursor:pointer;font-size:13px;line-height:1;padding:0 0 0 4px;">×</button>';
                var txt = '<span data-tp-edit="' + sec.f + '" data-i="' + i + '" title="' + tip + '" style="cursor:text;">' + _tpEsc(t) + '</span>';
                return sec.chip
                    ? '<span style="display:inline-flex;align-items:center;padding:2px 6px 2px 8px;margin:2px 2px 2px 0;background:' + (mine ? '#f3f0ff' : '#e8f4fd') + ';color:' + (mine ? '#5f3dc4' : '#1a4f7a') + ';border-radius:10px;font-size:11.5px;">' + txt + xBtn + '</span>'
                    : '<div style="display:flex;align-items:flex-start;gap:3px;font-size:' + (sec.f === 'patterns' ? '11.5px;color:#666' : '12px;color:#333') + ';padding:2px 0;">' +
                        '<span style="flex-shrink:0;">' + (sec.f === 'patterns' ? '↳' : '•') + '</span>' +
                        '<span style="flex:1;' + (mine ? 'color:#5f3dc4;' : '') + '">' + txt + '</span>' + xBtn + '</div>';
            }).join('');
            var addInput = '<input data-tp-add="' + sec.f + '" placeholder="' + (_en ? '+ Add (Enter)' : '+ 추가 (Enter)') + '" ' +
                'style="' + (sec.chip ? 'width:110px;margin:2px 0;' : 'width:100%;box-sizing:border-box;margin-top:2px;') + 'font-size:11px;padding:2px 6px;border:1px dashed #b6c8dc;border-radius:8px;background:#fff;outline:none;">';
            var rmLine = removed.length
                ? '<div style="font-size:10.5px;color:#999;margin-top:2px;">🚫 ' + (_en ? "Removed by a person (won't come back on regeneration): " : '사람이 지운 항목(재생성해도 안 돌아옴): ') +
                    removed.map(function(t, i) {
                        return '<span style="text-decoration:line-through;">' + _tpEsc(t) + '</span>' +
                            '<button data-tp-act="unrm" data-f="' + sec.f + '" data-i="' + i + '" title="' + (_en ? 'Restore' : '되살리기') + '" style="border:none;background:none;color:#1971c2;cursor:pointer;font-size:11px;padding:0 4px 0 2px;">↺</button>';
                    }).join(' ') + '</div>'
                : '';
            html += '<div style="margin-bottom:6px;"><div style="font-size:11px;color:#888;margin-bottom:2px;">' + sec.icon + ' ' + (_en ? sec.en : sec.ko) + '</div>' +
                items + (sec.chip ? addInput : '<div>' + addInput + '</div>') + rmLine + '</div>';
        });
        return html + '</div>';
    }

    function _tpRerenderCard(k) {
        var card = document.getElementById(_tpCardId(k));
        var p = window._getTopicProfile(k);
        if (!card || !p) return;
        var tmp = document.createElement('div');
        tmp.innerHTML = _tpCardHtml(k, p);
        card.replaceWith(tmp.firstChild);
    }

    var _tpOtherNoteShown = {};
    function _tpAfterEdit(k, changed) {
        _tpRerenderCard(k);
        if (changed && k !== _currentKey() && !_tpOtherNoteShown[k] && window.showToast) {
            _tpOtherNoteShown[k] = true;
            window.showToast(_tpViewerCtx.en
                ? '✏️ Saved on this PC — it will be sent to Drive when you open that project.'
                : '✏️ 이 PC에 저장됨 — 그 프로젝트를 열면 Drive에 반영됩니다.', 'info', 4000);
        }
    }

    function _tpBindViewerEditing(body) {
        if (body.dataset.tpBound === '1') return;
        body.dataset.tpBound = '1';
        var keyOf = function(el) { var c = el.closest('[data-tp-key]'); return c ? c.getAttribute('data-tp-key') : ''; };

        body.addEventListener('click', function(e) {
            var btn = e.target.closest('[data-tp-act]');
            if (btn) {
                e.stopPropagation();
                var k = keyOf(btn), act = btn.getAttribute('data-tp-act');
                if (act === 'delprofile') { window._tpDeleteOne(k); return; }
                var p = window._getTopicProfile(k);
                if (!p) return;
                var f = btn.getAttribute('data-f'), i = +btn.getAttribute('data-i');
                if (act === 'del')  _tpAfterEdit(k, window._tpEditProfile(k, f, 'del',  (p[f] || [])[i]));
                if (act === 'unrm') _tpAfterEdit(k, window._tpEditProfile(k, f, 'unrm', _tpRemovedOf(p, f)[i]));
                return;
            }
            var ed = e.target.closest('[data-tp-edit]');
            if (ed && !ed.querySelector('input,textarea')) _tpStartInlineEdit(ed, keyOf(ed));
        });
        body.addEventListener('keydown', function(e) {
            var inp = e.target.closest('[data-tp-add]');
            if (!inp) return;
            if (e.key === 'Enter' && !e.isComposing) {
                e.preventDefault();
                var k = keyOf(inp), f = inp.getAttribute('data-tp-add'), v = inp.value.trim();
                if (!v) return;
                var r = window._tpEditProfile(k, f, 'add', null, v);
                if (!r && window.showToast) window.showToast(_tpViewerCtx.en ? 'Already in the list' : '이미 있는 항목입니다', 'info', 2000);
                _tpAfterEdit(k, r);
                // 연달아 추가할 수 있게 같은 섹션 입력란에 다시 커서
                var card = document.getElementById(_tpCardId(k));
                var again = card && card.querySelector('[data-tp-add="' + f + '"]');
                if (again) again.focus();
            } else if (e.key === 'Escape') {
                inp.value = ''; inp.blur();
            }
        });
    }

    /** 항목/요약 그 자리 수정 — Enter 저장 · Esc 취소 · 바깥 클릭(blur) 저장. 요약은 Shift+Enter 줄바꿈. */
    function _tpStartInlineEdit(el, k) {
        var p = window._getTopicProfile(k);
        if (!p) return;
        var f = el.getAttribute('data-tp-edit');
        var isSummary = f === 'summary';
        var i = +el.getAttribute('data-i');
        var oldVal = isSummary ? (p.summary || '') : (p[f] || [])[i];
        if (oldVal == null) return;
        var inp = document.createElement(f === 'keywords' ? 'input' : 'textarea');
        inp.value = oldVal;
        inp.style.cssText = 'font:inherit;color:#222;width:' + (f === 'keywords' ? Math.max(80, String(oldVal).length * 8) + 'px' : '100%') +
            ';box-sizing:border-box;padding:1px 4px;border:1px solid #74c0fc;border-radius:4px;background:#fff;outline:none;resize:vertical;';
        if (inp.tagName === 'TEXTAREA') inp.rows = isSummary ? 3 : 2;
        el.textContent = '';
        el.appendChild(inp);
        inp.focus();
        inp.select();
        var done = false;
        var finish = function(save) {
            if (done) return;
            done = true;
            var v = inp.value.trim();
            var r = null;
            if (save && v !== String(oldVal).trim()) {
                r = isSummary ? window._tpEditProfile(k, 'summary', 'summary', null, v)
                    : (v ? window._tpEditProfile(k, f, 'edit', oldVal, v) : null);  // 비우면 취소(삭제는 × 버튼)
            }
            _tpAfterEdit(k, r);
        };
        inp.addEventListener('keydown', function(e) {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); finish(true); }
            else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        });
        inp.addEventListener('blur', function() { finish(true); });
        inp.addEventListener('click', function(e) { e.stopPropagation(); });
    }


    // ── 메일 매칭 신호 → project_index.json 실시간 갱신 ────────────────────────
    // 메일이 Project X에 배치될 때마다 키워드를 Drive에 기록 → PC꺼도 소멸 없음.
    // 다른 사용자가 project_index 읽으면 즉시 반영 (project_index.json은 공유 Drive 파일).
    var _tpSignalBuffer = {};   // { driveFileId: Set<keyword> }
    var _tpSignalTimer  = null;

    // 메일 업무명·제목에서 의미 있는 단어 추출 (AI 없음, 결정론적)
    function _tpExtractMailKw(task, mailRaw) {
        var kws = [];
        var push = function(str) {
            String(str || '').replace(/[<>【】\[\]\(\)「」『』\/\\|,;:]/g, ' ')
                .split(/\s+/).forEach(function(w) {
                    w = w.trim();
                    // 숫자만·1글자·불용어 제외
                    if (w.length >= 2 && !/^\d+$/.test(w)) kws.push(w);
                });
        };
        push(task && task['업무명']);
        push(mailRaw && mailRaw.subject);
        return Array.from(new Set(kws)).slice(0, 8);
    }

    window._tpAppendMailSignal = function(driveFileId, task, mailRaw) {
        if (!driveFileId) return;
        // 🧭 [2026-11-21] 제목 낱말을 토픽 키워드에 **자동 누적하는 것은 끈다**(`MAIL_ROUTING_POLICY.autoKeywordSignal`).
        //    실측: 불용어 없이 2자 이상 전부가 들어가 범용어를 흡수했고, 15개에서 옛것 우선으로 동결돼 학습도
        //    멈춰 있었다. 이 함수는 **확정 배분의 훅**으로 계속 불린다(48 NAS 이동·61 근거·74 기록이 감싼다) —
        //    그 사슬은 그대로 두고 안쪽 누적만 건너뛴다. 켜려면 정책 값을 true 로.
        if (window.MAIL_ROUTING_POLICY && window.MAIL_ROUTING_POLICY.autoKeywordSignal === false) return;
        var kws = _tpExtractMailKw(task, mailRaw);
        // [2026-10-29] 사람 이름·사람이 지운 키워드는 메일 신호로도 되살리지 않는다
        var _sigProf = _getStore()[driveFileId];
        var _sigRm = _tpRemovedOf(_sigProf, 'keywords');
        var _sigNames = _tpPersonNameSet();
        kws = kws.filter(function(k) { return !_tpHas(_sigRm, k) && !window._tpIsPersonName(k, _sigNames); });
        if (!kws.length) return;
        _tpSignalBuffer[driveFileId] = _tpSignalBuffer[driveFileId] || new Set();
        kws.forEach(function(k) { _tpSignalBuffer[driveFileId].add(k); });
        // localStorage 즉시 갱신 — 현재 세션에서 바로 효과
        try {
            var store = JSON.parse(localStorage.getItem('gantt_topic_profile_v1')) || {};
            if (store[driveFileId]) {
                var m = new Set(store[driveFileId].keywords || []);
                kws.forEach(function(k) { m.add(k); });
                store[driveFileId].keywords = Array.from(m).slice(0, 15);
                window._tpApplyHuman(store[driveFileId]);   // 15개 자르기로 사람이 넣은 키워드가 밀려나지 않게
                localStorage.setItem('gantt_topic_profile_v1', JSON.stringify(store));
            }
        } catch(e) {}
        // Drive 갱신 디바운스 30초 — 메일마다 Drive 호출하지 않고 묶어서 처리
        clearTimeout(_tpSignalTimer);
        _tpSignalTimer = setTimeout(_tpFlushSignals, 30000);
    };

    async function _tpFlushSignals() {
        var buf = _tpSignalBuffer;
        _tpSignalBuffer = {};
        var fids = Object.keys(buf);
        if (!fids.length) return;
        try {
            var tokenObj = gapi.client.getToken && gapi.client.getToken();
            var token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return;
            var indexFileId = await window.findProjectIndexFile(token);
            if (!indexFileId) return;
            var res = await fetch('https://www.googleapis.com/drive/v3/files/' + indexFileId +
                '?alt=media&supportsAllDrives=true', { headers: { 'Authorization': 'Bearer ' + token } });
            var indexData = await res.json();
            if (!indexData || !Array.isArray(indexData.projects)) return;
            var changed = false;
            var _flNames = _tpPersonNameSet();
            fids.forEach(function(fid) {
                var entry = indexData.projects.find(function(p) { return p.drive_file_id === fid; });
                if (!entry) return;
                var merged = new Set(entry.topicKeywords || []);
                buf[fid].forEach(function(k) { merged.add(k); });
                // [2026-10-29] 예전에 쌓인 사람 이름·사람이 지운 키워드도 이 기회에 걷어낸다
                var _fRm = _tpRemovedOf(_getStore()[fid], 'keywords');
                entry.topicKeywords = Array.from(merged).filter(function(k) {
                    return !_tpHas(_fRm, k) && !window._tpIsPersonName(k, _flNames);
                }).slice(0, 15);
                changed = true;
            });
            if (!changed) return;
            await fetch('https://www.googleapis.com/upload/drive/v3/files/' + indexFileId +
                '?uploadType=media&supportsAllDrives=true', {
                method: 'PATCH',
                headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: JSON.stringify(indexData)
            });
            if (window._invalidatePiModalCache) window._invalidatePiModalCache();
            var totalKw = fids.reduce(function(s, f) { return s + buf[f].size; }, 0);
            console.log('[토픽 신호] project_index.json 갱신 완료:', fids.length + '개 프로젝트, ' + totalKw + '개 키워드');
        } catch(e) { console.warn('[토픽 신호] project_index 갱신 실패:', e); }
    }

    // ── A: AI 업무 추가 시 자동 프로파일 갱신 (프로젝트별 독립 추적) ─────────────
    // AI가 등록한 업무가 10개 이상 새로 추가될 때마다 프로파일 백그라운드 재생성
    // 💡 [무료 API 절약] +5→+10으로 기준 상향 + 10분 쿨다운 추가
    //    메일 대량 분석 시 반복 호출 방지 (이전엔 쿨다운 없어서 50건 → 최대 10회 호출)
    // 💡 [2026-09-14 개편] 예전엔 "지금 열려있는 프로젝트"만 추적하는 모듈 전역 변수
    //    (_tpLastRegenCount/_tpLastRegenTs) 하나로 모든 프로젝트의 쿨다운을 공유하고 있어서,
    //    ①프로젝트를 오가면 쿨다운이 서로 오염되고 ②메일서버 완전자동/업무보관함 배분/다중배분처럼
    //    "지금 열려있지 않은" 프로젝트에 헤드리스로 업무가 꽂히는 경로(15b/14d — globalData가 아니라
    //    방금 Drive에서 받아온 rows를 다룸)에는 애초에 걸 수가 없었다. 사용자 요청("헤드리스 경로까지
    //    다 커버, 여러 곳에서 수행돼야 프로파일이 풍부해짐")에 따라 localStorage에 fileId별로
    //    "마지막 재생성 시점의 AI 업무 수·시각"을 저장해서, 임의의 프로젝트(rows/colIdx만 있으면 지금
    //    열려있지 않아도) 각각 독립적으로 +10개·10분 쿨다운을 추적하도록 확장한다.
    var _TP_REGEN_STATE_KEY   = 'gantt_topic_regen_state_v1';
    var _TP_REGEN_COOLDOWN_MS = 10 * 60 * 1000; // 프로젝트별 10분 쿨다운
    var _TP_REGEN_STEP        = 10;             // AI 업무 +10개마다 재생성 후보
    // 💡 [2026-10-21] 신선도 — current_phase가 매칭 근거로 쓰이므로 업무가 안 늘어도 주기적으로 갱신
    var _TP_REGEN_MAX_AGE_MS  = 30 * 24 * 60 * 60 * 1000; // 프로파일이 30일 넘으면 재생성 대상
    var _TP_STALE_RETRY_MS    = 24 * 60 * 60 * 1000;      // 단, 시간 기반 트리거는 프로젝트당 하루 1회

    function _tpGetRegenState() {
        try { return JSON.parse(localStorage.getItem(_TP_REGEN_STATE_KEY)) || {}; } catch(e) { return {}; }
    }
    function _tpSaveRegenState(state) {
        try { localStorage.setItem(_TP_REGEN_STATE_KEY, JSON.stringify(state)); } catch(e) {}
    }
    /** fileId 기준 "지금 재생성해도 되는지" 판정 — 통과 즉시 상태를 갱신해 중복 트리거를 막는다
     *  (동시에 여러 건이 같은 프로젝트로 헤드리스 배분될 때도 AI 호출이 한 번만 나가도록 — 이 함수
     *  자체엔 await가 없어 호출~반환 사이 다른 비동기 작업이 끼어들 틈이 없다). */
    function _tpShouldRegen(fileId, aiCount) {
        if (!fileId) return false;
        var state = _tpGetRegenState();
        var s = state[fileId] || { count: 0, ts: 0, staleTs: 0 };
        if (Date.now() - s.ts < _TP_REGEN_COOLDOWN_MS) return false; // 프로젝트별 쿨다운 중

        var grew = aiCount >= s.count + _TP_REGEN_STEP; // 기존 조건: AI 업무 +10개

        // 💡 [2026-10-21 신규] 시간 기반 재생성 — 기존엔 "+10개" 하나뿐이라 시간 조건이 없었다.
        //    메일이 뜸한 프로젝트는 AI 업무 10개가 쌓이는 데 몇 달이 걸리는데, 그 사이 프로젝트는
        //    EVT→DVT→PP로 실제로 넘어간다. current_phase가 몇 달 전 값으로 남는다는 뜻이다.
        //    예전엔 프로파일이 "열려 있는 프로젝트의 업무 추출 배경지식"으로만 쓰여서 낡아도 큰 해가
        //    없었지만, 지금은 매칭 후보 목록에도 들어가고(js/15c) "단계가 안 맞으면 의심하라"는
        //    지시까지 붙어 있어서 — 낡은 단계가 맞는 프로젝트를 탈락시키는 근거가 될 수 있다.
        //    ⚠️ 재생성이 AI 호출 1회라 실패해도 10분마다 무한 재시도하면 무료 한도를 태운다.
        //    그래서 시간 기반 트리거는 프로젝트당 하루 1회로 따로 제한한다(staleTs).
        var _prof   = _getStore()[fileId];
        var _profTs = (_prof && _prof.ts) ? Date.parse(_prof.ts) : 0;
        var stale = aiCount > 0
                 && (!_profTs || (Date.now() - _profTs) >= _TP_REGEN_MAX_AGE_MS)
                 && (Date.now() - (s.staleTs || 0) >= _TP_STALE_RETRY_MS);

        if (!grew && !stale) return false;
        if (stale && !grew) console.log('[토픽 자동갱신] "' + fileId + '" 프로파일이 오래됨(' +
            (_profTs ? Math.round((Date.now() - _profTs) / 86400000) + '일 전' : '생성시각 없음') + ') → 시간 기반 재생성');
        state[fileId] = { count: aiCount, ts: Date.now(), staleTs: stale ? Date.now() : (s.staleTs || 0) };
        _tpSaveRegenState(state);
        return true;
    }

    /**
     * 임의의 프로젝트(지금 열려있지 않아도 됨)에 대해 "AI 업무가 충분히 늘었으면" 프로파일을
     * 백그라운드로 재생성한다. 메일서버 완전자동(15b)·업무보관함 단일/다중 배분(14d)처럼 헤드리스로
     * Drive에 직접 쓰는 모든 경로가 공통으로 호출 — 판정을 통과해 실제로 재생성했으면 profile 객체를,
     * 아니면(쿨다운/증가폭 미달·API 키 없음·설정으로 꺼짐 등) null을 반환한다.
     * ⚠️ Drive 저장은 이 함수가 직접 하지 않는다 — 헤드리스 호출부가 이미 만들고 있는 saveData에
     *    반환값을 saveData.topicProfile로 얹어 원래 하려던 PATCH 한 번에 같이 실어 보내는 것을
     *    전제로 한다(별도 Drive 왕복을 추가하면 그만큼 저장 충돌 창도 함께 늘어나므로).
     */
    window._tpMaybeAutoRegen = async function(fileId, rows, colIdxArg, projectMeta) {
        if (!fileId || !rows || !window._generateTopicProfile) return null;
        // 사용자가 "토픽 프로파일 자동 생성 끄기"를 체크한 경우 완전 스킵
        if (window.getTopicProfileAutoDisabled && window.getTopicProfileAutoDisabled()) return null;
        var apiKey = window.getActiveAiKey && window.getActiveAiKey();
        if (!apiKey) return null; // 키 없으면 조용히 스킵 — 헤드리스 경로엔 에러를 보여줄 화면이 없음
        var aiCount = rows.filter(function(r) { return r && r._aiRegistered; }).length;
        if (!_tpShouldRegen(fileId, aiCount)) return null;
        try {
            var isCurrent = (fileId === _currentKey());
            console.log('[토픽 자동갱신] "' + fileId + '" AI 업무 ' + aiCount + '개 도달 → 프로파일 재생성' + (isCurrent ? '' : ' (헤드리스)'));
            return await window._generateTopicProfile({
                key: fileId, rows: rows, colIdx: colIdxArg, projectMeta: projectMeta || {},
                silent: !isCurrent
            });
        } catch(e) { console.warn('[토픽 자동갱신] 실패(무시):', fileId, e); return null; }
    };

    /** "지금 열려있는" 프로젝트 전용 진입점(기존 호출부 호환용) — 성공 시 Drive에도 바로 반영한다. */
    window._tpCheckAutoRegen = function() {
        if (!window._generateTopicProfile || !window.globalData) return;
        var fileId = _currentKey();
        if (!fileId) return;
        setTimeout(function() { // 5초 딜레이 (렌더링 먼저 완료 후) — 기존 동작 유지
            window._tpMaybeAutoRegen(fileId, window.globalData, (typeof colIdx !== 'undefined' ? colIdx : undefined), window.projectMeta || {})
                .then(function(profile) {
                    if (profile && window.currentDriveFileId === fileId && window.saveToGoogleDrive) {
                        window.saveToGoogleDrive({ suppressAlert: true });
                    }
                });
        }, 5000);
    };

    // ── 토픽 프로파일을 getSystemPrompt에 자동 주입 ───────────────────────────
    // getSystemPrompt가 이미 정의된 뒤에 래핑 (04a-core-app-globals.js가 먼저 로드됨)
    (function() {
        var _orig = window.getSystemPrompt;
        if (typeof _orig !== 'function') return; // 아직 없으면 스킵 (DOMContentLoaded 후 재시도)
        window.getSystemPrompt = function(assignee, customer, model, inch, mailText, mailDate) {
            var base = _orig.call(this, assignee, customer, model, inch, mailText, mailDate);
            // 🧭 [2026-11-21] **매칭 프롬프트엔 넣지 않는다.** 이 스니펫은 "지금 열려 있는 프로젝트" 것인데
            //    자동수집은 사람이 아무 프로젝트나 열어 둔 채 돈다 — 라벨도 없이 후보 목록 앞에 들어가
            //    AI 가 그 프로젝트로 끌렸다(2026-08-21 에 막았던 "열린 프로젝트 편향"이 이 래퍼로 살아 있었다).
            //    후보 목록이 있는 호출(js/15c msCallGemini)은 플래그로 알려 주고, 직접입력(열린 프로젝트 전용)만 유지.
            if (window._tpSuppressPromptSnippet) return base;
            var snippet = window._topicProfileSnippet ? window._topicProfileSnippet() : '';
            if (!snippet) return base;
            // 💡 [버그 수정] 이전엔 base 맨 끝에 붙여서 메일 본문 이후(97% 위치)에 삽입됐음.
            //    AI가 이미 JSON 형식을 준비한 후 컨텍스트를 보게 되는 문제 발생.
            //    → '\n이메일:' 마커를 찾아 메일 본문 바로 앞(시스템 컨텍스트 구역)에 주입.
            //    마커를 못 찾으면 기존 방식(맨 끝 추가)으로 폴백.
            var marker = '\n이메일:';
            var idx = base.lastIndexOf(marker);
            if (idx === -1) return base + '\n\n' + snippet;
            return base.substring(0, idx) + '\n\n' + snippet + base.substring(idx);
        };
    })();
})();
