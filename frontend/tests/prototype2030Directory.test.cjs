const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");
const {adaptReadOnlyDirectory,connectionLabel}=load("prototype2030/directoryAdapter.ts");
const course=(id,pct,extra={})=>({platform:"xuexitong",course_id:id,title:id,progress_percent:pct,progress_evidence:"server_verified",verified_at:"2026-12-04T00:00:00Z",...extra});
const platform=(courses,status="connected")=>({platform:"xuexitong",status,courses});
test("read-only directory preserves zero and actual verification, rejects stale, missing or invalid progress",()=>{
 const input=platform([course("zero",0),course("partial",51.25),course("old",100,{stale:true}),course("invalid",101),course("none",50,{progress_evidence:null}),course("bad-date",75,{verified_at:"bad"}),course("missing",null)]);
 const snapshot=adaptReadOnlyDirectory([input]);
 assert.deepEqual(snapshot.courses.map(c=>c.percent),[0,51.25,null,null,null,null,null]);
 assert.deepEqual(snapshot.courses.map(c=>c.evidence),["server_verified","server_verified","unknown","unknown","unknown","unknown","unknown"]);
 assert.ok(snapshot.courses.every(c=>c.lessonsAvailable===false&&c.lessons.length===0));
 assert.equal(input.courses[2].progress_percent,100);
 assert.equal(connectionLabel(snapshot.platformStatus.xuexitong),"已连接");
});
test("read-only directory withholds ambiguous, disconnected and foreign records",()=>{
 const a=platform([course("dupe",50),course("dupe",60),course("foreign",99,{platform:"zhidao"}),course("cached",40)],"error");
 const result=adaptReadOnlyDirectory([a]);
 assert.deepEqual(result.courses.map(c=>[c.id,c.percent]),[["cached",null]]);
 assert.equal(adaptReadOnlyDirectory([a,a]).courses.length,0);
 assert.equal(connectionLabel(result.platformStatus.xuexitong),"连接异常");
});
test("workspace and data adapter are isolated from the fixture entry and backend",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const source=name=>fs.readFileSync(path.join(__dirname,"../src/prototype2030",name),"utf8");
 assert.match(source("main.tsx"),/from "\.\/fixtures"/);
 assert.doesNotMatch(source("Workspace.tsx"),/from "\.\/fixtures"/);
 assert.doesNotMatch(source("directoryAdapter.ts"),/\b(?:fetch|invoke|request)\s*\(/);
});
