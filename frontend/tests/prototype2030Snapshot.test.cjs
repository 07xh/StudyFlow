const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");
const {parseSnapshotFile}=load("prototype2030/snapshotFile.ts");
const envelope={schema:1,platforms:[{platform:"xuexitong",status:"connected",courses:[{platform:"xuexitong",course_id:"course",title:"联调测试",progress_percent:0,progress_evidence:"server_verified",verified_at:"2026-12-04T00:00:00Z"}]}],chapters:[{platform:"xuexitong",courseId:"course",tasks:[{id:"l",title:"章节测试",type:"video",chapter_id:"g",completed:null}]}]};
test("local file uses the existing read-only adapters without inventing progress",()=>{
 const s=parseSnapshotFile(JSON.stringify(envelope));
 assert.equal(s.courses[0].percent,0);
 assert.equal(s.courses[0].lessons[0].percent,null);
 assert.equal(s.courses[0].lessons[0].evidence,"unknown");
});
test("local file rejects unknown fields, credential fields and invalid structures",()=>{
 for(const data of [{...envelope,cookie:"not-allowed"},{...envelope,platforms:[{...envelope.platforms[0],token:"not-allowed"}]},{...envelope,chapters:[{...envelope.chapters[0],tasks:[{...envelope.chapters[0].tasks[0],completed:"true"}]}]},{schema:2,platforms:[]}])
  assert.throws(()=>parseSnapshotFile(JSON.stringify(data)),/文件结构/);
 assert.throws(()=>parseSnapshotFile("{"),/有效的 JSON/);
});

test("snapshot validator works with ES2020-compatible own-property checks",()=>{
 const original=Object.hasOwn;
 try{Object.hasOwn=undefined;assert.equal(parseSnapshotFile(JSON.stringify(envelope)).courses.length,1);}
 finally{Object.hasOwn=original;}
 assert.throws(()=>parseSnapshotFile('{"schema":1,"platforms":[],"__proto__":{}}'),/文件结构/);
});
