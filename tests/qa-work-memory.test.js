// node tests/qa-work-memory.test.js
const fs=require('fs');const src=fs.readFileSync(__dirname+'/../js/128-qa-work-memory.js','utf8');
// 진짜 파일을 최소 창 위에서 돌린다 — 가짜는 fetch·NAS·자료 원본·대화 그리기뿐
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} 10:00`};
const R=(from,to,sub,core,todo,n)=>{const r=['x'];r._level=1;r._origT1=core;r._mailRaw={sender:from,to,subject:sub,date:day(-n),key:sub+from+n};r.c=1;r[1]=JSON.stringify({core,todo});return r};
const gd=[[],
 R('나 <me@kortek.co.kr>','Kim <kim@supplier.co.kr>','유리 납기 문의 건입니다','유리 납기 문의','납기 회신 요청',5),
 R('Kim <kim@supplier.co.kr>','me@kortek.co.kr','도면 확인 부탁드립니다','도면 확인 요청','도면 확인 후 회신',4),
 R('나 <me@kortek.co.kr>','hong@kortek.co.kr','시료 전달 요청드립니다','시료 전달 요청','시료 전달 부탁',3),
 R('홍 <hong@kortek.co.kr>','me@kortek.co.kr','RE: 시료 전달 요청드립니다','시료 전달 회신','확인 바랍니다',2),
 R('Vlad <v@acmegames.com>','me@kortek.co.kr','Logo file needed now','로고 파일 요청','PNG 로고 파일 회신 필요',1),
 R('같은팀 <t@kortek.co.kr>','me@kortek.co.kr','팀 안 일 요청합니다','팀 요청','요청',1)];
const calls=[],store={};
global.localStorage={getItem:()=>null};global.document={getElementById:()=>({value:global.Q||''})};
global.fetch=async(u,o)=>{calls.push([u,o&&o.method||'GET',o&&o.body]);const j=/switch$/.test(u)?(o?{ok:true,task:true}:{ok:true,task:false}):{ok:true,id:'r1',personal:true};return{ok:true,json:async()=>j}};
const w=global.window={_storageMode:()=>'nas',_dailyMyKey:()=>'me',tabData:{addressBook:[{name:'나',email:'me@kortek.co.kr',dept:'개발3팀'},{name:'같은',email:'t@kortek.co.kr',dept:'개발3팀'},{name:'홍길',email:'hong@kortek.co.kr',dept:'구매팀'}]},nasAppFile:{get:async r=>store[r]?JSON.parse(JSON.stringify(store[r])):null,put:async(r,b)=>{store[r]=JSON.parse(JSON.stringify(b))}},
 _qaSourcesFor:async()=>({srcs:[{file:'ACME_P1.json',open:true,gd,ci:{content:1,status:2},meta:{}}]}),_mailContentParse:s=>JSON.parse(s),_nmMe:()=>({name:'나',email:'me@kortek.co.kr',telegramId:'1'}),_ganttQaHistory:[],
 _ganttQaShowConfirmButtons:(t,b)=>{w._ganttQaPendingConfirmButtons={id:'b'+Math.random(),buttons:b};w._ganttQaHistory.push({role:'ai',text:t,b})},sendGanttQaMessage:async()=>{w.passed=1}};
eval(src);
let ok=0,bad=0;const t=(n,c)=>{c?ok++:(bad++,console.log('FAIL',n))};
const ask=async q=>{const r=await w._workMemHandle(q);const l=w._ganttQaHistory[w._ganttQaHistory.length-1]||{};return{r,t:l.text||'',b:(l.b||[]).map(x=>x.value)}};
(async()=>{
 let a=await ask('공급사에 요청한 업무');t('공급사 요청한',a.r&&/1건 중 답이 안 온 것 1건/.test(a.t)&&/유리 납기/.test(a.t)&&/알람을 설정해 드릴까요/.test(a.t));
 t('팀 안 일은 안 섞임',!/팀 요청/.test(a.t));
 a=await ask('공급사에서 요청받은 업무');t('공급사 받은',/도면 확인/.test(a.t)&&/1건/.test(a.t));
 a=await ask('타부서 구매팀에 요청한 업무 전부');t('부서로 거르기',/구매팀/.test(a.t)&&/1건 중/.test(a.t));
 a=await ask('타부서 품질팀에 요청한 업무');t('없는 부서는 0건',/0건 중/.test(a.t));
 a=await ask('ACME 고객사에서 요청받은 업무');t('프로젝트로 거르기',/로고 파일/.test(a.t));
 a=await ask('타부서에 요청한 업무');t('타부서 답 옴',/1건 중 답이 안 온 것 0건/.test(a.t));
 a=await ask('타부서에 요청한 업무 전부');t('전부 보기',/✅/.test(a.t));
 a=await ask('고객사에서 요청받은 업무');t('고객사 받은',/로고 파일/.test(a.t)&&/Vlad \(acmegames/.test(a.t));
 a=await ask('⏰ 알람 1');t('며칠 후',/며칠 후부터/.test(a.t));
 a=await ask('3일 후');t('몇 시',/몇 시에/.test(a.t));
 a=await ask('10시 반');t('반복',/며칠마다, 몇 시간마다/.test(a.t));
 a=await ask('2일마다 3시간마다');t('언제까지',/언제까지/.test(a.t));
 a=await ask('⏰ 2주 동안');t('확인',/이렇게 등록할까요/.test(a.t)&&/2일마다 3시간 간격\(10:30~18:00\)/.test(a.t));
 t('확인 전엔 저장 0',!calls.some(c=>c[1]==='POST'));
 a=await ask('⏰ 등록');const p=JSON.parse(calls.find(c=>c[1]==='POST')[2]);t('등록',/등록했습니다/.test(a.t)&&p.personal&&p.dayInterval===2&&p.hourInterval===3&&p.hourStart==='10:30'&&p.hourEnd==='18:00'&&p.recipients.length===1&&p.startDate===day(3).slice(0,10)&&p.endDate===day(16).slice(0,10));
 t('스위치 꺼짐 안내',/꺼져 있어/.test(a.t)&&a.b.includes('⏰ 스위치 켜기'));
 t('기억 파일',store['App_Config/WorkMemory/me.json'].items.length===1);
 a=await ask('기억해줘: 금요일까지 도면 보내기');t('기억해줘',/기억했습니다/.test(a.t)&&store['App_Config/WorkMemory/me.json'].items.length===2);
 await ask('⏰ 그만');
 a=await ask('기억한 업무 보여줘');t('기억 목록',/2건/.test(a.t)&&/로고 파일/.test(a.t));
 a=await ask('기억 1번 끝났어');t('끝남+알람 지움',/알람도 멈췄/.test(a.t)&&calls.some(c=>c[1]==='DELETE'));
 a=await ask('요청 업무 관리해줘');t('여섯 칸',/타부서/.test(a.t)&&a.b.length===7);
 await w._workMemHandle('cirsa.com 은 고객사야');t('상대 고치기',store['App_Config/WorkMemory_Party.json']['cirsa.com']==='cust');
 for(const q of ['STELLAR32 고객이 요구한 거 정리','김대환이 보낸 요청 정리','이번 주 마감 업무 뭐야','공급사에 납기 재촉 메일 써줘','GABKJ-1 원인이 뭐였어','KGI 고객이 요청한 거','휴일 있어','제일 바쁜 사람'])t('안 가로챔: '+q,(await w._workMemHandle(q))===false);
 a=await ask('고객사에서 요청받은 업무');t('새 질문은 안내를 접고 지나감',(await w._workMemHandle('STELLAR32 일정 알려줘'))===false);
 console.log(ok+'/'+(ok+bad));
})();
