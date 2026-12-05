const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
const {RecentCourses,CourseMetrics,OverviewStats,RuntimeAttention}=load("ui/HomeViews.tsx");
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
test("overview layout switch and show-all preserve real rows",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(RecentCourses,props));});
  assert.equal(rows(view).length,4);
  const more=buttons(view).find(b=>b.props.className?.includes("sf-overview-expand"));
  act(()=>more.props.onClick());
  assert.equal(rows(view).length,5);
  const card=buttons(view).find(b=>Array.isArray(b.props.children)&&b.props.children.includes("卡片"));
  assert.ok(card);
  act(()=>card.props.onClick());
  assert.ok(rows(view).every(r=>r.props.className.includes("sf-t1-stage")));
  assert.equal(rows(view).length,5);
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
