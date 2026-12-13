const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");

const {
  chapterOverview,filterXuexitongChapters,filterXuexitongTasks
}=load("xuexitongCatalog.ts");

const chapters=[
  {id:"11",title:"第一章 电路基础",locked:false,completed:false,completion_status:false},
  {id:"12",title:"第二章 电阻",locked:false,completed:true},
  {id:"13",title:"第三章 安全要求",locked:true,completed:false},
  {id:"14",title:"第四章 特殊章节",locked:true,completed:true}
];
const tasks=[
  {id:"video:11",chapter_id:"11",type:"video",title:"课程视频",completed:false},
  {id:"document:12",chapter_id:"11",type:"document",title:"公式讲义",completed:true},
  {id:"workid:13",chapter_id:"11",type:"workid",title:"章节测验",completed:false},
  {id:"audio:14",chapter_id:"11",type:"audio",title:"课堂音频",completed:true},
  {id:"read:15",chapter_id:"11",type:"read",title:"阅读任务",completed:null},
];

test("chapter counts keep locked items distinct from completed markers",()=>{
  assert.deepEqual(chapterOverview(chapters),{
    total:4,locked:2,completed:1,pending:1,unverified:0,active:0
  });
  assert.deepEqual(chapterOverview([]),{
    total:0,locked:0,completed:0,pending:0,unverified:0,active:0
  });
});

test("chapter search supports title and ID without changing server status",()=>{
  assert.deepEqual(
    filterXuexitongChapters(chapters,"电路","all").map(c=>c.id),["11"]
  );
  assert.deepEqual(
    filterXuexitongChapters(chapters,"12","completed").map(c=>c.id),["12"]
  );
  assert.deepEqual(
    filterXuexitongChapters(chapters,"","unverified").map(c=>c.id),[]
  );
  assert.deepEqual(
    filterXuexitongChapters(chapters,"","pending").map(c=>c.id),["11"]
  );
  assert.equal(chapters.length,4,"pure filter must not mutate source");
});

test("tasks filter by independent type and server-marked status",()=>{
  assert.deepEqual(
    filterXuexitongTasks(tasks,"","video","all").map(t=>t.id),["video:11"]
  );
  assert.deepEqual(
    filterXuexitongTasks(tasks,"讲义","all","completed").map(t=>t.id),
    ["document:12"]
  );
  assert.deepEqual(
    filterXuexitongTasks(tasks,"","all","pending").map(t=>t.id),
    ["video:11","workid:13"]
  );
  assert.deepEqual(filterXuexitongTasks(tasks,"","other","all"),[]);
  assert.deepEqual(filterXuexitongTasks(tasks,"","all","unknown").map(t=>t.id),["read:15"]);
  assert.deepEqual(filterXuexitongTasks(tasks,"","all","pending").map(t=>t.id),["video:11","workid:13"]);
});

test("empty data produces no simulated progress or placeholder tasks",()=>{
  assert.deepEqual(filterXuexitongTasks([],"","all","all"),[]);
  assert.deepEqual(filterXuexitongChapters([],"","all"),[]);
});

test("all chapter lists prioritize pending study while preserving order within each state",()=>{
  const mixed=[chapters[1],chapters[2],chapters[0],chapters[3]];
  assert.deepEqual(filterXuexitongChapters(mixed,"","all").map(c=>c.id),["11","12","13","14"]);
  assert.deepEqual(mixed.map(c=>c.id),["12","13","11","14"],"sorting must not mutate server data");
});

test("running chapters stay visible without being counted as waiting to study",()=>{
  const all=[
    {id:"unknown",title:"未知",locked:false,completed:false},
    {id:"pending",title:"待学",locked:false,completed:false,completion_status:false},
    {id:"done",title:"完成",locked:false,completed:true,completion_status:true},
    {id:"live",title:"运行",locked:false,completed:false,completion_status:false},
    {id:"locked",title:"未解锁",locked:true,completed:false,completion_status:null}
  ];
  const active=new Set(["live"]);
  assert.deepEqual(filterXuexitongChapters(all,"","pending",active).map(c=>c.id),["live","pending"]);
  assert.deepEqual(filterXuexitongChapters(all,"","unverified",active).map(c=>c.id),["unknown"]);
  assert.deepEqual(filterXuexitongChapters(all,"","all",active).map(c=>c.id),["live","pending","unknown","done","locked"]);
  assert.deepEqual(chapterOverview(all,active),{total:5,locked:1,completed:1,pending:1,unverified:1,active:1});
});

test("prototype order keeps active units first and complete units last",()=>{
  const {groupXuexitongChapters}=load("xuexitongCatalog.ts");
  const make=(id,group,completion_status)=>({id,title:id,group,locked:false,completed:completion_status===true,completion_status});
  const items=[make("done","已学单元",true),make("next","当前单元",false),
    make("other","后续单元",null),make("running","当前单元",false),make("ungrouped",undefined,null)];
  const groups=groupXuexitongChapters(items,new Set(["running"]));
  assert.deepEqual(groups.map(group=>group.title),["当前单元","后续单元",null,"已学单元"]);
  assert.deepEqual(groups[0].items.map(item=>item.id),["running","next"]);
  assert.equal(groups[3].allDone,true);
});

test("the prototype keeps active chapters visible in 待学 without counting them as idle pending",()=>{
  const chapters=[
    {id:"pending",title:"待学",locked:false,completed:false,completion_status:false},
    {id:"unknown",title:"未核验",locked:false,completed:false,completion_status:null},
    {id:"active",title:"运行中",locked:false,completed:false,completion_status:null}
  ];
  const active=new Set(["active"]);
  assert.deepEqual(filterXuexitongChapters(chapters,"","pending",active).map(c=>c.id),["active","pending"]);
  assert.equal(chapterOverview(chapters,active).pending,1);
});
