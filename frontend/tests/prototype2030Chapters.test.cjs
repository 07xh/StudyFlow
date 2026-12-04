const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");
const {adaptChapterDirectory}=load("prototype2030/chapterAdapter.ts");
const {adaptReadOnlyDirectory}=load("prototype2030/directoryAdapter.ts");
const at="2026-12-04T00:00:00Z";
test("nullable platform flags never invent percentages or completion",()=>{
 const entry={platform:"xuexitong",courseId:"c",tasks:[{id:"a",title:"A",type:"video",chapter_id:"g",completed:true},{id:"b",title:"B",type:"text",chapter_id:"g",completed:null}]};
 const list=adaptChapterDirectory("xuexitong","c",[entry]);
 assert.deepEqual(list.map(l=>[l.percent,l.serverCompleted,l.evidence]),[[null,true,"platform_flag"],[null,null,"unknown"]]);
 assert.equal(adaptChapterDirectory("xuexitong","other",[entry]),null);
 assert.equal(adaptChapterDirectory("xuexitong","c",[entry,entry]),null);
});
test("Rain Classroom partial directory remains unavailable; verified zero is retained",()=>{
 const video={id:"v",name:"V",chapter:"G",progress_percent:0,server_completed:false,verified_at:at,duration_seconds:90};
 const entry={platform:"yuketang",courseId:"c",pages:[{course_id:"c",offset:0,total:2,next_offset:1,items:[video]}]};
 assert.equal(adaptChapterDirectory("yuketang","c",[entry]),null);
 entry.pages.push({course_id:"c",offset:1,total:2,next_offset:null,items:[{...video,id:"v2",verified_at:null,progress_percent:100,server_completed:true}]});
 const list=adaptChapterDirectory("yuketang","c",[entry]);
 assert.deepEqual(list.map(l=>[l.percent,l.serverCompleted]),[[0,false],[null,null]]);
});
test("directory chapter records are not attached to stale or disconnected courses",()=>{
 const course={platform:"xuexitong",course_id:"c",title:"C",progress_percent:null};
 const chapter={platform:"xuexitong",courseId:"c",tasks:[]};
 const project=(status,stale)=>adaptReadOnlyDirectory([{platform:"xuexitong",status,courses:[{...course,stale}]}],[chapter]).courses[0];
 assert.equal(project("connected",false).lessonsAvailable,true);
 assert.equal(project("connected",true).lessonsAvailable,false);
 assert.equal(project("error",false).lessonsAvailable,false);
});
test("reuse original course metric semantics",()=>{
 const course={platform:"zhidao",course_id:"c",title:"C",course_type:"ai",progress_metric:"knowledge_point_full",progress_percent:40,progress_evidence:"server_verified",verified_at:at};
 const result=adaptReadOnlyDirectory([{platform:"zhidao",status:"connected",courses:[course]}]).courses[0];
 assert.equal(result.metricLabel,"满进度知识点占比");
 assert.equal(result.percent,40);
});

test("actual chapter and unit directory rows remain unverified and never invent percentages",()=>{
 const {adaptChapterDirectory}=load("prototype2030/chapterAdapter.ts");
 const x=adaptChapterDirectory("xuexitong","c",[{platform:"xuexitong",courseId:"c",chapters:[{id:"ch",title:"第一章",completed:true,locked:false}]}]);
 const u=adaptChapterDirectory("ucampus","c",[{platform:"ucampus",courseId:"c",units:[{id:"unit",title:"Unit 1",completed:true}]}]);
 assert.deepEqual([x[0].percent,x[0].serverCompleted,x[0].evidence],[null,true,"platform_flag"]);
 assert.deepEqual([u[0].percent,u[0].serverCompleted,u[0].evidence],[null,null,"unknown"]);
});
