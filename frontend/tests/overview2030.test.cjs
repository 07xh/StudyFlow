const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
const {RecentCourses,CourseMetrics,OverviewStats,RuntimeAttention,ActiveRuntimeOverview,PlatformOverview}=load("ui/HomeViews.tsx");
const known=(id,pct)=>({platform:"zhidao",course_id:id,title:id,progress_percent:pct,progress_evidence:"server_verified",verified_at:"2026-12-01T00:00:00Z"});
const records=[known("verified-partial",50),known("verified-complete",100),known("verified-zero",0),{...known("historical",100),stale:true},{...known("unverified",85),progress_evidence:"unknown"}];
const props={courses:records,yuketangSummaries:{},onOpenPlatforms:()=>{},inspectCourse:()=>{}};
const rows=view=>view.root.findAllByType("article").filter(node=>node.props.className?.includes("sf-overview-course-row"));
const buttons=view=>view.root.findAllByType("button");
test("overview filters retain verified zero, unknown, and stale distinctions",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(RecentCourses,{...props,filter:"unverified"}));});
  assert.equal(rows(view).length,2);
  assert.equal(view.root.findAllByProps({role:"progressbar"}).length,0);
  act(()=>view.update(React.createElement(RecentCourses,{...props,filter:"completed"})));
  assert.equal(rows(view).length,1);
  assert.match(JSON.stringify(view.toJSON()),/verified-complete/);
  assert.doesNotMatch(JSON.stringify(view.toJSON()),/historical/);
  act(()=>view.update(React.createElement(RecentCourses,{...props,filter:"learning"})));
  assert.equal(rows(view).length,1);
  assert.match(JSON.stringify(view.toJSON()),/verified-partial/);
  assert.doesNotMatch(JSON.stringify(view.toJSON()),/verified-zero/);
 }finally{if(view)act(()=>view.unmount());}
});
test("overview archives completed and read-only courses without duplicating active courses",()=>{
 let view;
 const active=known("active",30), pending=known("pending",0);
 const readonly={...known("monitor",null),platform:"ucampus"};
 const courses=[...records,active,pending,readonly];
 const runtimeTasks=[{runner:"official",platform:"zhidao",state:"running",courseId:"active"}];
 try{
  act(()=>{view=create(React.createElement(RecentCourses,{...props,courses,runtimeTasks}));});
  assert.equal(rows(view).length,4);
  const text=()=>JSON.stringify(view.toJSON());
  assert.doesNotMatch(text(),/verified-complete|monitor|title":"active"/);
  const more=buttons(view).find(b=>b.props.className?.includes("sf-overview-expand"));
  act(()=>more.props.onClick());
  assert.equal(rows(view).length,5);
  const archive=buttons(view).find(b=>b.props.className?.includes("sf-overview-archive-toggle"));
  assert.equal(archive.props["aria-expanded"],false);
  act(()=>archive.props.onClick());
  assert.match(text(),/verified-complete/);
  assert.match(text(),/monitor/);
  assert.doesNotMatch(text(),/title":"active"/);
  const card=buttons(view).find(b=>Array.isArray(b.props.children)&&b.props.children.includes("槽位卡片"));
  assert.ok(card);
  act(()=>card.props.onClick());
  assert.ok(rows(view).every(r=>r.props.className.includes("sf-t1-stage")));
  assert.equal(rows(view).length,7);
  act(()=>archive.props.onClick());
  assert.equal(rows(view).length,5);
 }finally{if(view)act(()=>view.unmount());}
});
test("recent course rows expose native keyboard-operable course open controls",()=>{
 let inspected,view;
 const course=known("keyboard-open",65);
 try{
  act(()=>{view=create(React.createElement(RecentCourses,{
   ...props,courses:[course],inspectCourse:value=>{inspected=value.course_id;}
  }));});
  const row=rows(view)[0];
  const open=row.findAllByType("button").find(button=>button.props.className==="sf-overview-course-open");
  assert.ok(open,"course surface is a native button");
  assert.equal(open.props.type,"button");
  assert.equal(open.props["aria-label"],"打开课程：keyboard-open");
  act(()=>open.props.onClick());
  assert.equal(inspected,"keyboard-open");
  const details=row.findAllByType("button").find(button=>button.props.className?.includes("sf-overview-details"));
  assert.ok(details,"course details remains a separate keyboard-operable button");
 }finally{if(view)act(()=>view.unmount());}
});

test("overview stat cells delegate selection without changing their counts",()=>{
 let view,selected;
 try{
  act(()=>{view=create(React.createElement(CourseMetrics,{courseCount:5,learningCount:1,completedCount:1,unverifiedCount:2,filter:"all",onFilter:v=>selected=v}));});
  const cells=buttons(view);
  assert.equal(cells.length,4);
  assert.equal(cells[0].props["aria-pressed"],true);
  act(()=>cells[3].props.onClick());
  assert.equal(selected,"unverified");
 }finally{if(view)act(()=>view.unmount());}
});

test("runtime overview reports only complete executor snapshots and preserves unknown queue state",()=>{
 const tasks=[
  {runner:"official",platform:"zhidao",state:"running",courseId:"verified-partial",runId:"r1",exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null},
  {runner:"yuketang",platform:"yuketang",state:"idle",courseId:null,runId:null,exitCode:null}
 ];
 let view;
 try{
  act(()=>{view=create(React.createElement(OverviewStats,{
   tasks,courses:records,verifiedCourseCount:3,desktop:true,loading:false,
   onOpenTasks:()=>{},onOpenCourses:()=>{},onOpenResting:()=>{}
  }));});
  const cells=buttons(view);
  assert.equal(cells.length,4);
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/运行中/);
  assert.match(output,/排队与暂停/);
  assert.match(output,/—/);
  assert.match(output,/全部课程/);
 }finally{if(view)act(()=>view.unmount());}
});
test("runtime attention excludes stale course identity when a runner is unavailable",()=>{
 const tasks=[{runner:"zhs",platform:"zhidao",state:"running",courseId:"verified-partial",runId:"r2",exitCode:null,unavailable:true}];
 let view;
 try{
  act(()=>{view=create(React.createElement(RuntimeAttention,{
   tasks,courses:records,desktop:true,loading:false,inspectCourse:()=>{},onOpenTasks:()=>{}
  }));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/知到 ZHS 原版/);
  assert.match(output,/状态待核实/);
  assert.doesNotMatch(output,/verified-partial/);
 }finally{if(view)act(()=>view.unmount());}
});

test("active runtime overview only renders available executors and server-verified progress",()=>{
 const tasks=[
  {runner:"official",platform:"zhidao",state:"running",courseId:"verified-partial",runId:"r1",exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"running",courseId:"verified-complete",runId:"r2",exitCode:null,unavailable:true},
  {runner:"yuketang",platform:"yuketang",state:"idle",courseId:null,runId:null,exitCode:null}
 ];
 let inspected,opened=false,view;
 try{
  act(()=>{view=create(React.createElement(ActiveRuntimeOverview,{
   tasks,courses:records,yuketangSummaries:{},desktop:true,loading:false,
   inspectCourse:course=>{inspected=course.course_id;},onOpenTasks:()=>{opened=true;}
  }));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/知到官方播放器/);
  assert.match(output,/verified-partial/);
  assert.doesNotMatch(output,/知到 ZHS 原版/,"unavailable runner state cannot be presented as live");
  assert.equal(view.root.findAllByProps({role:"progressbar"}).length,1,"only the server-verified course gets a progress bar");
  assert.equal(view.root.findByProps({className:"sf-activity-ring"}).props["aria-label"],"50.0%");
  const inspect=view.root.findAllByType("button").find(button=>button.props.children==="查看课程");
  assert.ok(inspect);
  act(()=>inspect.props.onClick());
  assert.equal(inspected,"verified-partial");
  const open=view.root.findAllByType("button").find(button=>button.props.children==="查看任务");
  assert.ok(open);
  act(()=>open.props.onClick());
  assert.equal(opened,true);
 }finally{if(view)act(()=>view.unmount());}
});

test("active runtime empty state distinguishes complete idle from unavailable or browser preview",()=>{
 const base={tasks:[
  {runner:"official",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null},
  {runner:"yuketang",platform:"yuketang",state:"idle",courseId:null,runId:null,exitCode:null}
 ],courses:[],yuketangSummaries:{},loading:false,inspectCourse:()=>{},onOpenTasks:()=>{}};
 let view;
 try{
  act(()=>{view=create(React.createElement(ActiveRuntimeOverview,{...base,desktop:true}));});
  assert.match(JSON.stringify(view.toJSON()),/当前没有正在运行的已接入任务/);
  act(()=>view.update(React.createElement(ActiveRuntimeOverview,{...base,desktop:false})));
  assert.match(JSON.stringify(view.toJSON()),/浏览器预览不模拟桌面执行器/);
  act(()=>view.update(React.createElement(ActiveRuntimeOverview,{...base,desktop:true,tasks:base.tasks.slice(0,1)})));
  assert.match(JSON.stringify(view.toJSON()),/状态尚未完整返回/);
 }finally{if(view)act(()=>view.unmount());}
});

test("compact platform overview uses the unified four-cell strip and preserves real actions",()=>{
 const state=(platform,status,courses=[])=>({platform,status,message:"",courses});
 const platforms={
  xuexitong:state("xuexitong","connected",[known("xkt",50)]),
  zhidao:state("zhidao","not_connected"),
  yuketang:state("yuketang","connecting"),
  ucampus:state("ucampus","error")
 };
 let entered=[],synced=[],loggedIn=[],view;
 try{
  act(()=>{view=create(React.createElement(PlatformOverview,{
   compact:true,platforms,desktop:true,busy:false,
   syncing:{xuexitong:false,zhidao:false,yuketang:false,ucampus:false},
   onRefresh:()=>{},onSync:id=>synced.push(id),onLogin:id=>loggedIn.push(id),
   onEnterCourses:id=>entered.push(id)
  }));});
  assert.equal(view.root.findAllByProps({className:"sf-platform-strip-cell"}).length,4);
  assert.equal(view.root.findAllByProps({className:"sf-platform-dock-card"}).length,0);
  const flattenText=node=>Array.isArray(node)?node.map(flattenText).join(""):node&&typeof node==="object"?flattenText(node.children??[]):typeof node==="string"?node:"";
  const output=flattenText(view.toJSON());
  assert.match(output,/已连接 · 1 门课程/);
  assert.match(output,/未连接 · 0 门课程/);
  assert.match(output,/连接中 · 0 门课程/);
  assert.match(output,/连接异常 · 0 门课程/);
  const links=view.root.findAllByProps({className:"sf-platform-strip-link"});
  act(()=>links[1].props.onClick());
  assert.deepEqual(entered,["zhidao"]);
  const actions=view.root.findAllByType("button").filter(button=>String(button.props.className||"").includes("sf-strip-account"));
  act(()=>actions[0].props.onClick());
  act(()=>actions[1].props.onClick());
  assert.deepEqual(synced,["xuexitong"]);
  assert.deepEqual(loggedIn,["zhidao"]);
  const badges=view.root.findAll(node=>String(node.props.className||"").includes("sf-strip-badge"));
  assert.deepEqual(badges.map(node=>flattenText(node.props.children)),["学","知","雨","U"]);
 }finally{if(view)act(()=>view.unmount());}
});

test("active cards group same-course runners and disclose observed resource states without inventing progress",()=>{
 const tasks=[
  {runner:"official",platform:"zhidao",state:"running",courseId:"verified-partial",runId:"a",exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"running",courseId:"verified-partial",runId:"b",exitCode:null,slots:{capacity:2,items:[{id:"one",name:"真实资源",kind:"video",state:"running"}]}}
 ];
 let view;
 try{
  act(()=>{view=create(React.createElement(ActiveRuntimeOverview,{tasks,courses:records,yuketangSummaries:{},desktop:true,loading:false,inspectCourse:()=>{},onOpenTasks:()=>{}}));});
  assert.equal(view.root.findAllByType("article").length,1);
  assert.equal(view.root.findAllByProps({role:"progressbar"}).length,1);
  assert.match(JSON.stringify(view.toJSON()),/真实资源/);
  assert.match(JSON.stringify(view.toJSON()),/当前无可确认的细粒度资源状态/);
  const collapse=buttons(view).find(b=>b.props.children==="收起槽位");
  act(()=>collapse.props.onClick());
  assert.doesNotMatch(JSON.stringify(view.toJSON()),/真实资源/);
 }finally{if(view)act(()=>view.unmount());}
});


test("single-platform control glyph badges use the prototype square geometry and provider colors",()=>{
 const css=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","src","ui","overview-2.0.30.css"),"utf8");
 assert.match(css, /\.sf-app-badge\{[\s\S]*?width:22px;height:22px;border-radius:6px;display:inline-flex/);
 assert.match(css, /\.sf-strip-badge\.xuexitong\{background:var\(--sf-brand-xuexitong\);color:#fff\}/);
 assert.match(css, /\.sf-strip-badge\.zhidao\{background:var\(--sf-brand-zhidao\);color:#fff\}/);
 assert.match(css, /\.sf-strip-badge\.yuketang\{background:var\(--sf-brand-yuketang\);color:#fff\}/);
 assert.match(css, /\.sf-strip-badge\.ucampus\{background:var\(--sf-brand-ucampus\);color:#fff\}/);
});
