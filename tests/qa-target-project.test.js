// AI 문답 '질문 대상' 프로젝트를 앱 데이터 도구(js/99 sourcesFor·js/108 앱 자료 찾기)가 따르는지 (2026-12-10)
// 사용: node tests/qa-target-project.test.js <프로젝트.json> <저장소 경로>  — 실제 프로젝트 파일은 저장소에 넣지 않는다(인자로)
// 가짜는 경계만: 색인(_msLoadProjectIndex)·NAS 읽기(nasAppFile.get)·DOM. js/99·js/108 은 진짜.
const fs=require('fs'),path=require('path');
const [,,file,repo]=process.argv;
global.window=global; window.currentLang='ko';
global.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({style:{},appendChild(){},setAttribute(){}}),body:{appendChild(){}}};
global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
window.addEventListener=()=>{};
const d=JSON.parse(fs.readFileSync(file,'utf8'));
window._deserializeGlobalDataForMerge=g=>g.map(r=>{ if(!r||typeof r!=='object'||!Array.isArray(r.data)) return r; const a=r.data.slice(); for(const k in r) if(k!=='data') a[k]=r[k]; return a;});
// 열린 프로젝트 = 빈 다른 프로젝트
window.currentDriveFileId='OPEN_ID'; window.projectMeta={프로젝트명:'열린 다른 프로젝트'}; window.globalData=[]; window.colIdx={}; window.tabData={summary:{volume:'열린 프로젝트 값 999대'}};
window._msLoadProjectIndex=async()=>[{drive_file_id:'OPEN_ID',file_name:'OPEN.json',team:'T'},{drive_file_id:'S32_ID',file_name:'LNW_STELLAR32_32.0.json',team:'개발3팀',model:'STELLAR32'}];
let reads=[]; window.nasAppFile={get:async(rel)=>{reads.push(rel); return rel.indexOf('STELLAR32')>=0?d:null;}};
window.sendGanttQaMessage=async()=>{};
eval(fs.readFileSync(path.join(repo,'js/99-qa-gantt-dates.js'),'utf8'));
eval(fs.readFileSync(path.join(repo,'js/108-qa-app-search.js'),'utf8'));
(async()=>{
  let r=await window._qaAppSearchTool({q:'1월 양산 수량 알려줘'}); console.log('[대상 없음]', r.summary.split('\n')[0]);
  window._ganttQaTargetProject={drive_file_id:'S32_ID',file_name:'LNW_STELLAR32_32.0.json',label:'STELLAR32'};
  r=await window._qaAppSearchTool({q:'1월 양산 수량 알려줘'}); console.log('[대상 STELLAR]', r.summary.split('\n')[0], '| 읽음', reads.join(','));
  console.log(r.summary.split('\n').slice(4,6).join('\n').slice(0,300));
  const s=await window._qaGanttSourcesFor('이번 주 마감 업무'); console.log('[sourcesFor]', s.srcs.map(x=>x.label+(x.open?'(열림)':'(파일)')).join(','));
  window._ganttQaTargetProject={drive_file_id:'OPEN_ID',file_name:'OPEN.json',label:'열린것'};
  const s2=await window._qaGanttSourcesFor('업무'); console.log('[대상=열린 프로젝트]', s2.srcs.map(x=>x.open).join(','));
})().catch(e=>console.log('ERR',e.stack));
