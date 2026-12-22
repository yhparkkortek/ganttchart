// 🔝 이미 열려 있는 창을 다시 열면(다른 내용으로) 맨 앞에 나오는가 — 창마다 열기 → 다른 창으로 덮기 → 다시 열기 → 화면 점 검사(elementFromPoint).
//    진짜 앱·가상 자료(촬영기 studio, 바깥으로 안 나간다). 실행: node tests/modal-reopen-front.cdp.mjs [창 이름 일부]
//    창을 새로 만들면 아래 WINS 에 한 줄 — [상자 id, 여는 식, (다르면) 다시 여는 식, (있으면) 먼저 할 식]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const MAIL = "{subject:'시험',body2000:'본문'}";
const WINS = [
    ['gantt-qa-box', 'openGanttQaModal()'], ['task-inbox-modal', 'openTaskInbox()'], ['mail-analyzer-modal', 'showMailAnalyzer()'], ['matcart-box', '_mcOpen()'],
    ['saplogin-box', 'openSapLoginSettings()'], ['color-palette-modal', 'openColorPaletteModal()'], ['ai-tools-settings-box', 'openAiToolsSettingsModal()'],
    ['mail-auto-config-box', 'openMailAutoConfigModal()'], ['issue-rpt-box', 'openIssueReportModal()'], ['issue-report-box', '_issueOpenReport()'], ['my-team-box', 'openMyTeamModal()'],
    ['ovc-box', 'openOverdueCleanup()'], ['holiday-modal-box', 'openHolidayManager()'], ['rm-box', 'openReportMatchSetting()'], ['ds-cfg-box', '_dsOpenSettings()'], ['ds-pick-box', '_dsOpenPicker({folder:"SUMMARY"})'],
    ['prompt-edit-modal-box', 'editPrompt()'], ['prompt-log-box', 'showPromptLogs()'], ['gantt-qa-prompt-box', 'openGanttQaPromptModal()'], ['gantt-qa-prompt-log-box', 'showQaPromptLogs()'], ['ai-summary-prompt-box', 'openProjectSummaryPromptModal()'], ['ps-prompt-log-box', 'showPsPromptLogs()'],
    ['tp-viewer-box', '_showTopicProfileViewer()'], ['npw-box', '_npwOpen()'], ['bc-box', '_bcOpenModal()'], ['inbox-mailraw-box', `showMailRawModal(${MAIL})`], ['ai-mail-view-box', '_showAiTaskMailModal(__mailRow)'],
    ['cal-day-popup-modal', "calShowDayPopup('2026-12-17')", "calShowDayPopup('2026-12-18')", "switchTab('calendar')"], ['cal-add-box', "calAddEventOpen('2026-12-17')", '', "switchTab('calendar')"], ['cal-sync-help-modal', 'openCalSyncHelp()', '', "switchTab('calendar')"],
    ['daily-box', "dailyOpenModal('2026-12-17')", "dailyOpenModal('2026-12-18')", "switchTab('daily')"], ['daily-view-box', "dailyOpenView(_dailyMyKey(),'2026-12-17')", "dailyOpenView(_dailyMyKey(),'2026-12-18')", "switchTab('daily')"], ['daily-roster-box', 'dailyToggleRoster()', '', "switchTab('daily')"], ['daily-notify-box', 'dailyToggleNotify()', '', "switchTab('daily')"], ['daily-xlsx-box', 'dailyToggleExport()', '', "switchTab('daily')"],
    ['wb-box', 'wbOpen()', '', "switchTab('planner')"], ['pjd-box', '__pjd(0)', '__pjd(1)', "switchTab('planner')"], ['wr-pv-box', '_wrShowAiPreviewModal({},[])', '', "switchTab('weekly')"],
    ['jira-issue-box', "_jiraOpenIssueModal('ABC-1')", "_jiraOpenIssueModal('ABC-2')", "switchTab('jira')"], ['jira-search-box', '_jiraOpenSearchModal()', '', "switchTab('jira')"], ['jira-link-box', '_jiraOpenLinkSettings()', '', "switchTab('jira')"], ['jira-create-box', '_jiraOpenCreateModal()', '', "switchTab('jira')"],
    ['alarm-modal', 'openAlarmModal(0)', 'openAlarmModal(1)', "switchTab('alarm')"], ['alarm-schedule-modal', 'openAlarmScheduleModal(1)', 'openAlarmScheduleModal(2)', "switchTab('alarm')"], ['notice-modal', 'openNoticeModal()', '', "switchTab('alarm')"],
    ['bomplace-box', 'bomPlacementOpen()', '', "switchTab('bom')"], ['elec-bom-box', '_elecBomOpen()', '', "switchTab('elecparts')"], ['pc-add-box', 'panelCompareOpenAddModal()', '', "switchTab('elecparts')"], ['ep-add-box', "elecCompareOpenAddModal('adbd')", "elecCompareOpenAddModal('convbd')", "switchTab('elecparts')"],
    ['pc-spec-box', "showPanelSpecModal('A','111111')", "showPanelSpecModal('B','222222')", "switchTab('elecparts')"], ['ep-spec-box', "showElecPartSpecModal('adbd','A','111111')", "showElecPartSpecModal('adbd','B','222222')", "switchTab('elecparts')"], ['ep-pinmap-box', "showElecPinMapModal('adbd','A')", "showElecPinMapModal('adbd','B')", "switchTab('elecparts')"], ['ep-lightbox-box', '_openImageLightbox([__png],0,"가")', '_openImageLightbox([__png],0,"나")'],
    ['pp-pick-box', '_ppOpenPicker(function(){})'], ['mnb-box', "_mnbOpen('sum-ktk-model')", '', "switchTab('summary')"], ['mc-imp-box', '_mcOpenImportPicker([{file:"가.xlsx",sheet:"R1",title:"가",rows:[]}])', '', "switchTab('mctable')"], ['sap-pn-find-box', "_sapPnFind(document.createElement('input'),'A')"],
    ['respick-box', 'resOpenPicker()', '', "switchTab('briefspec')"], ['ledbar-box', 'ledBarSpecOpen()', '', "switchTab('briefspec')"], ['docgw-box', '_docGwOpen({docs:[],forms:[],title:"시험",onChoose(){}})', '', "switchTab('document')"], ['docrevvs-box', "__revs(),_docRevVsOpen('label-spec')", '', "switchTab('document')"], ['doccopy-box', "_ssOpen('doc')", '', "switchTab('document')"], ['doccie-box', "_docOpticalShowCIE('sample-report',0)", '', "switchTab('document')"], ['doclabelart-box', "_docLabelArtModalOpen('111111')", "_docLabelArtModalOpen('222222')", "switchTab('document')"],
    ['pcb3dlib-box', 'pcb3dLibOpen()'], ['apvlearn-box', '_apvLearnOpen({})'], ['ms-queue-box', "_msRenderQueueModal('unmatched')"], ['ms-kwsuggest-box', '_msShowKeywordSuggestModal()'], ['ms-addrsuggest-box', '_msShowAddressSuggestModal()'], ['gantt-organize-wizard-box', '_renderGanttOrganizeWizard()', '', "switchTab('gantt')"],
    ['improve-comment-box', 'openImproveCommentModal()'], ['prompt-improve-box', "showImprovePreviewModal('a','b',[],'c')"], ['gantt-qa-improve-box', "showQaImprovePreviewModal('a','b',[],'c')"], ['gantt-qa-improve-comment-box', "openQaImproveCommentModal('x')"], ['ps-improve-comment-box', 'openPsImproveCommentModal()'], ['ps-improve-box', "showPsImprovePreviewModal('a','b',[],'c')"],
    ['drive-file-modal', 'loadFromGoogleDrive()'], ['mc-add-unit-overlay', 'mcAddUnit()', '', "switchTab('mctable')"], ['inbox-ai-chat-box', "_ibOpenAiChatModal('x')"], ['npw-devplan-box', '_npwDevPlanOpen()'], ['ms-reanalyze-box', "(_msResults=[{fileName:'x',subject:'시험',body:'본문'}],_msOpenReanalyzeHintModal('x'))"], ['apv-box', "apvComposeFrom('D-1')"]
].filter((w) => !process.argv[2] || w[0].includes(process.argv[2]));
const N = Math.min(4, WINS.length), res = [];
const wait = (p, ms) => Promise.race([p, sleep(ms).then(() => '__늦음')]);
async function run(k) {
    const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'reopen-')) });
    await S.load(); await S.openDemo(); await sleep(1500);
    await S.ev(`(()=>{window.confirm=()=>true;window.prompt=()=>null;window.verifyAdminPassword=()=>true;for(const k of ['gantt_prompt_logs','gantt_qa_prompt_logs','gantt_project_summary_prompt_logs'])localStorage.setItem(k,JSON.stringify([{time:'2026-12-01',userName:'가',oldPrompt:'가',newPrompt:'나'}]));window.__revs=()=>{window._docRevisionHasData=()=>true;window._docRevisions=()=>['R1','R2']};window.alert=(m)=>{window.__al=String(m).slice(0,60)};
      window.__png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      window.__mailRow=globalData.findIndex((r,i)=>i&&r._mailRaw);
      window.__pjd=(i)=>_pboardTask([...document.querySelectorAll('#tab-planner [onclick*="_pboardTask("]')].map(e=>+/_pboardTask\\((\\d+)/.exec(e.getAttribute('onclick'))[1])[i]);
      const c=document.createElement('div');c.id='zz-cover';window._modalDragIds.add("zz-cover");c.style.cssText='display:none;position:fixed;inset:0;background:#0002';document.body.appendChild(c);
      window.__cover=(on)=>{c.style.display=on?'block':'none';if(on)c.style.zIndex=String(++window._topModalZ)};
      window.__top=(id)=>{let b=document.getElementById(id);if(b&&b.classList.contains('modal-overlay')&&b.firstElementChild)b=b.firstElementChild;if(!b||!b.offsetWidth)return '안 열림';const r=b.getBoundingClientRect(),y=Math.min(innerHeight-5,Math.max(5,r.top+18));
        const h=document.elementFromPoint(Math.min(innerWidth-5,Math.max(5,r.left+60)),y);return h&&b.contains(h)?'앞':h&&h.id==='zz-cover'?'뒤':'다른 창 아래:'+(h?(h.closest('[id]')||{}).id:'')};
      window.__shut=()=>{__cover(0);document.querySelectorAll('body > *').forEach(e=>{if(getComputedStyle(e).position==='fixed'&&e.querySelector&&e.offsetWidth&&/modal|overlay|popup|gate/.test(e.id)&&e.id!=='modal-taskbar')e.style.display='none'})};return 1})()`);
    for (let i = k; i < WINS.length; i += N) {
        const [box, open, again, pre] = WINS[i]; let a = '', b = '';
        const go = (x) => wait(S.ev(`(async()=>{window.__al='';try{await ${/^__revs/.test(x) ? `(${x})` : x};return ''}catch(e){return '오류 '+e.message}})()`), 5000);   // 다 열릴 때까지(NAS 읽기를 기다리는 창이 있다)
        try {
            await S.ev('__shut()'); if (pre) { await go(pre); await sleep(pre.includes('planner') ? 2500 : 350); }
            await S.ev('__cover(1)');   // 처음 열 때도 다른 창이 이미 떠 있는 상황
            const e1 = await go(open); await sleep(700); a = await S.ev(`__top('${box}')`); await S.ev('__cover(0)');
            if (a === '안 열림') { a += ' ' + (e1 || await S.ev('window.__al')); } else {
                await S.ev('__cover(1)'); await go(again || open); await sleep(600); b = await S.ev(`__top('${box}')`);
                await S.ev('__cover(0)');
            }
        } catch (e) { b = '예외 ' + e.message.slice(0, 80); }
        res.push([i, box, a, b]);
    }
    await S.close();
}
await Promise.all(Array.from({ length: N }, (_, k) => run(k)));
res.sort((x, y) => x[0] - y[0]);
const bad = res.filter((r) => r[2] !== '안 열림' && !r[2].startsWith('안 열림') && (r[2] !== '앞' || r[3] !== '앞')), no = res.filter((r) => r[2].startsWith('안 열림'));
bad.forEach((r) => console.log('FAIL ' + r[1], '| 처음', r[2], '| 다시', r[3]));
console.log('못 잰 창 ' + no.length + ': ' + no.map((r) => r[1] + '(' + r[2].slice(5) + ')').join(', '));
console.log((res.length - bad.length - no.length) + '/' + (res.length - no.length));
process.exit(bad.length ? 1 : 0);
