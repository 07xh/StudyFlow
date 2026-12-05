const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
const {PlatformCourseList}=load("ui/PlatformCourseList.tsx");
const course=(id,platform="zhidao")=>({platform,course_id:id,title:id,progress_percent:0,progress_evidence:"unknown"});
const base={
 platform:"zhidao",state:{status:"connected",courses:[course("active-course"),course("other-course")]},
 query:"",feedback:{phase:"synced",error:""},yuketangSummaries:{},
 onQueryChange:()=>{},inspectCourse:()=>{},onLogin:()=>{}
};
test("directory separates confirmed running courses from verified non-running courses",()=>{
 const tasks=[
  {runner:"official",platform:"zhidao",state:"running",courseId:"active-course",runId:"r1",exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null}
 ];
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,runtimeTasks:tasks,runtimeLoading:false}));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/正在进行（1）/);
  assert.match(output,/未在运行（1）/);
  const active=view.root.findAllByType("button").find(button=>button.props["aria-label"]==="active-course，正在运行");
  assert.ok(active);
  assert.match(active.props.className,/is-running/);
 }finally{if(view)act(()=>view.unmount());}
});
test("directory does not label unmonitored platforms as not running",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,platform:"xuexitong",
   state:{status:"connected",courses:[course("x","xuexitong")]},
   runtimeTasks:[],runtimeLoading:false}));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/课程目录/);
  assert.doesNotMatch(output,/未在运行/);
 }finally{if(view)act(()=>view.unmount());}
});
