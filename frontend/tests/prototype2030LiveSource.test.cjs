const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");
const {loadPlatformDirectory,loadCourseChapterDirectory}=load("prototype2030/readOnlySource.ts");
const platforms=["zhidao","yuketang","xuexitong","ucampus"];
const statuses=()=>platforms.map(platform=>({platform,status:"connected",message:"ok",courses:[]}));
const course=(platform,id="c")=>({platform,course_id:id,title:"真实课程",progress_percent:null,progress_evidence:null,verified_at:null});
function mock(overrides={}){
 const calls=[];
 return {calls,source:{
  fetchStatuses:async()=>statuses(),
  fetchCourses:async p=>[course(p)],
  request:async message=>{calls.push(message);const fn=overrides[message.operation];return fn?fn(message):[];}
 }};
}
test("platform directory reads only connected course lists and isolates partial failures",async()=>{
 const m=mock();m.source.fetchStatuses=async()=>statuses().map(s=>s.platform==="ucampus"?{...s,status:"not_connected"}:s);
 m.source.fetchCourses=async p=>{if(p==="yuketang")throw Error("PLATFORM_NOT_READY");return [course(p)];};
 const result=await loadPlatformDirectory(m.source);
 assert.equal(result.platforms.find(p=>p.platform==="ucampus").courses.length,0);
 assert.equal(result.platforms.find(p=>p.platform==="zhidao").courses.length,1);
 assert.equal(result.courseErrors.yuketang,"PLATFORM_NOT_READY");
 assert.equal(result.courseErrors.ucampus,undefined);
});
test("Zhidao, Xuexitong and UCampus use only their existing read-only directory operations",async()=>{
 const m=mock({
  "zhidao.course.detail":()=>({course_key:"c",title:"真实课程",course_type:"shared",verified:true,stale:false,verified_at:"2026-12-04T00:00:00Z",done:1,total:1,percent:100,items:[]}),
  "xuexitong.chapters.list":()=>[{id:"ch",title:"第一章",completed:false,locked:false}],
  "ucampus.units.list":()=>[{id:"u",title:"Unit 1",completed:null}]
 });
 const z=await loadCourseChapterDirectory(m.source,course("zhidao"));
 const x=await loadCourseChapterDirectory(m.source,course("xuexitong"));
 const u=await loadCourseChapterDirectory(m.source,course("ucampus"));
 assert.equal(z.platform,"zhidao");assert.equal(x.platform,"xuexitong");assert.equal(u.platform,"ucampus");
 assert.deepEqual(m.calls.map(c=>c.operation),["zhidao.course.detail","xuexitong.chapters.list","ucampus.units.list"]);
});
test("Rain Classroom pagination must be complete, sequential and bounded",async()=>{
 const m=mock({"yuketang.course.detail":message=>message.offset===0
  ?{course_id:"c",offset:0,total:2,next_offset:1,items:[{id:"v1",name:"V1",chapter:"C",progress_percent:100,server_completed:true,last_point_seconds:10,duration_seconds:10,verified_at:"2026-12-04T00:00:00Z"}]}
  :{course_id:"c",offset:1,total:2,next_offset:null,items:[{id:"v2",name:"V2",chapter:"C",progress_percent:0,server_completed:false,last_point_seconds:0,duration_seconds:10,verified_at:"2026-12-04T00:00:00Z"}]}});
 const result=await loadCourseChapterDirectory(m.source,course("yuketang"));
 assert.equal(result.platform,"yuketang");assert.equal(result.pages.length,2);
 assert.deepEqual(m.calls.map(c=>c.offset),[0,1]);
 const broken=mock({"yuketang.course.detail":()=>({course_id:"other",offset:0,total:1,next_offset:null,items:[]})});
 await assert.rejects(()=>loadCourseChapterDirectory(broken.source,course("yuketang")),/INVALID_IPC_RESPONSE/);
});
test("chapter directory responses reject malformed rows rather than fabricate data",async()=>{
 const x=mock({"xuexitong.chapters.list":()=>[{id:"",title:"bad",completed:false,locked:false}]});
 await assert.rejects(()=>loadCourseChapterDirectory(x.source,course("xuexitong")),/INVALID_IPC_RESPONSE/);
 const u=mock({"ucampus.units.list":()=>[{id:"u",title:"Unit",completed:"yes"}]});
 await assert.rejects(()=>loadCourseChapterDirectory(u.source,course("ucampus")),/INVALID_IPC_RESPONSE/);
});

test("Xuexitong chapter and UCampus unit details use read-only task endpoints",async()=>{
 const m=mock({
  "xuexitong.chapter.tasks":()=>[{id:"t1",type:"video",title:"视频任务",chapter_id:"ch",completed:true}],
  "ucampus.unit.tasks":()=>[{id:"t2",unit_id:"u",title:"阅读任务",type:"text",required:true,completed:null}]
 });
 const {loadLessonTaskDetails}=load("prototype2030/readOnlySource.ts");
 const lesson={id:"ch",title:"第一章",group:"课程章节",kind:"章节",duration:"未知",status:"unknown",percent:null};
 const x=await loadLessonTaskDetails(m.source,course("xuexitong"),lesson);
 const u=await loadLessonTaskDetails(m.source,course("ucampus"),{...lesson,id:"u"});
 assert.deepEqual(x,[{id:"t1",title:"视频任务",kind:"video",completed:true}]);
 assert.deepEqual(u,[{id:"t2",title:"阅读任务",kind:"text",completed:null,required:true}]);
 assert.deepEqual(m.calls.map(c=>c.operation),["xuexitong.chapter.tasks","ucampus.unit.tasks"]);
});
test("malformed task detail responses are rejected",async()=>{
 const m=mock({"ucampus.unit.tasks":()=>[{id:"",unit_id:"u",title:"bad",type:"text",required:null,completed:null}]});
 const {loadLessonTaskDetails}=load("prototype2030/readOnlySource.ts");
 const lesson={id:"u",title:"Unit",group:"课程单元",kind:"单元",duration:"未知",status:"unknown",percent:null};
 await assert.rejects(()=>loadLessonTaskDetails(m.source,course("ucampus"),lesson),/INVALID_IPC_RESPONSE/);
});

test("live entry gates every bridge read behind the existing first-use consent",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const source=fs.readFileSync(path.join(__dirname,"../src/prototype2030/liveEntry.tsx"),"utf8");
 assert.match(source,/StudyFlowConsentGate/);
 assert.match(source,/if\(!consentAccepted\)return/);
 assert.match(source,/onAccepted=\{\(\)=>setConsentAccepted\(true\)\}/);
});

test("the live connection surface reuses all four existing platform login components",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const root=path.join(__dirname,"../src/prototype2030");
 const source=fs.readFileSync(path.join(root,"PlatformConnections.tsx"),"utf8");
 for(const name of ["ZhidaoLoginPanel","ZhidaoAccountTools","ZhidaoQrDialog","YuketangLoginPanel","YuketangContentPanel","XuexitongLoginPanel","XuexitongSettingsPanel","UCampusLoginPanel","ConfirmDialog"])assert.ok(source.includes(name),name);
 for(const operation of ["yuketang.scope.get","yuketang.configure","yuketang.scope.save","yuketang.clear","videos.list"])assert.ok(source.includes(operation),operation);
 assert.doesNotMatch(source,/operation:\s*["'](?:xuexitong\\.heartbeat|ucampus\\.fabricated|zhidao\\.mastery)/);
});
test("platform connection UI is opt-in per platform and stays behind the live consent gate",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const root=path.join(__dirname,"../src/prototype2030");
 const workspace=fs.readFileSync(path.join(root,"Workspace.tsx"),"utf8");
 const live=fs.readFileSync(path.join(root,"liveEntry.tsx"),"utf8");
 assert.match(workspace,/connectionsOpen/);assert.match(workspace,/renderConnectionPanel\?\.\(provider\.id\)/);
 assert.match(live,/desktop=\{desktop&&consentAccepted\}/);
});
