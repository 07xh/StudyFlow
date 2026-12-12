const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
const {PlatformCourseList}=load("ui/PlatformCourseList.tsx");
const {CourseCard}=load("ui/CourseCard.tsx");
const course=(id,platform="zhidao",extra={})=>({
 platform,course_id:id,title:id,progress_percent:0,progress_evidence:null,...extra
});
const base={
 platform:"zhidao",state:{status:"connected",courses:[course("active-course"),course("other-course")]},
 query:"",feedback:{phase:"synced",error:""},yuketangSummaries:{},
 onQueryChange:()=>{},inspectCourse:()=>{},onOpenAccount:()=>{},onLogout:()=>{}
};
const plain=node=>Array.isArray(node)?node.map(plain).join(""):node&&typeof node==="object"?plain(node.children??[]):typeof node==="string"?node:"";
test("directory separates confirmed running courses from verified non-running courses",()=>{
 const tasks=[
  {runner:"official",platform:"zhidao",state:"running",courseId:"active-course",runId:"r1",exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null}
 ];
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,runtimeTasks:tasks,runtimeLoading:false}));});
  const output=plain(view.toJSON());
  assert.match(output,/正在进行（1）/);
  assert.match(output,/未在运行（1）/);
  const active=view.root.findAllByType("button").find(button=>button.props["aria-label"]==="打开课程 active-course，正在运行");
  assert.ok(active);
  const activeRow=view.root.findAll(node=>node.type==="div"&&String(node.props.className||"").includes("sf-master-course-row"))[0];
  assert.ok(activeRow);
  assert.match(activeRow.props.className,/is-running/);
 }finally{if(view)act(()=>view.unmount());}
});
test("directory does not label unmonitored platforms as not running or add an unnecessary group heading",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,platform:"xuexitong",
   state:{status:"connected",courses:[course("x","xuexitong")]},
   runtimeTasks:[],runtimeLoading:false}));});
  const output=plain(view.toJSON());
  assert.doesNotMatch(output,/未在运行|课程目录/);
  assert.match(output,/x/);
 }finally{if(view)act(()=>view.unmount());}
});
test("incomplete executor state never labels the remaining catalog as idle",()=>{
 const tasks=[{runner:"official",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null,unavailable:true}];
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,runtimeTasks:tasks,runtimeLoading:false}));});
  const output=plain(view.toJSON());
  assert.match(output,/运行状态待核实/);
  assert.doesNotMatch(output,/未在运行/);
  assert.match(output,/active-course/);
 }finally{if(view)act(()=>view.unmount());}
});
test("complete idle executor state does not create an empty running group",()=>{
 const tasks=[
  {runner:"official",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null},
  {runner:"zhs",platform:"zhidao",state:"idle",courseId:null,runId:null,exitCode:null}
 ];
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,runtimeTasks:tasks,runtimeLoading:false}));});
  const output=plain(view.toJSON());
  assert.doesNotMatch(output,/正在进行（0）|未在运行（2）/);
  assert.match(output,/active-course/);
  assert.match(output,/other-course/);
 }finally{if(view)act(()=>view.unmount());}
});
test("course search stays hidden for short catalogs and appears when it can help",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{...base,runtimeTasks:[]}));});
  assert.equal(view.root.findAllByProps({"aria-label":"搜索当前平台课程"}).length,0);
  act(()=>{view.update(React.createElement(PlatformCourseList,{...base,
   state:{status:"connected",courses:[course("a"),course("b"),course("c")]},runtimeTasks:[]}));});
  assert.equal(view.root.findAllByProps({"aria-label":"搜索当前平台课程"}).length,1);
 }finally{if(view)act(()=>view.unmount());}
});
test("course rows show only server-verified percentages and preserve stale evidence",()=>{
 const verified=course("verified","zhidao",{
  progress_percent:83,progress_evidence:"server_verified",verified_at:"2026-12-05T10:00:00Z"
 });
 let inspected,view;
 try{
  act(()=>{view=create(React.createElement(CourseCard,{course:verified,onInspect:item=>{inspected=item.course_id;}}));});
  const output=plain(view.toJSON());
  assert.match(output,/平台记录进度/);
  assert.match(output,/83\.0%/);
  assert.doesNotMatch(output,/100%/);
  assert.equal(view.root.findByProps({className:"sf-master-course-progress-fill"}).props.style.width,"83%");
  act(()=>view.root.findByType("button").props.onClick());
  assert.equal(inspected,"verified","the row must open the exact selected course");
  act(()=>view.update(React.createElement(CourseCard,{course:course("almost","zhidao",{
   progress_percent:99.96,progress_evidence:"server_verified",verified_at:"2026-12-05T10:00:00Z"
  }),onInspect:()=>{}})));
  assert.match(plain(view.toJSON()),/99\.9%/,"near-complete progress must never round up to a false 100%");
  act(()=>view.update(React.createElement(CourseCard,{course:course("cached","zhidao",{
   progress_percent:100,progress_evidence:"server_verified",verified_at:"2026-12-04T10:00:00Z",stale:true
  }),onInspect:()=>{}})));
  const stale=plain(view.toJSON());
  assert.match(stale,/历史缓存待核验/);
  assert.doesNotMatch(stale,/100%/);
  assert.equal(view.root.findAllByProps({className:"sf-master-course-progress"}).length,0);
  act(()=>view.update(React.createElement(CourseCard,{course:{...verified,progress_percent:100},onInspect:()=>{}})));
  assert.equal(view.root.findByProps({className:"sf-master-course-progress-fill is-complete"}).props.style.width,"100%");
 }finally{if(view)act(()=>view.unmount());}
});

test("fresh unverified courses keep a neutral empty progress track without fabricating zero percent",()=>{
 let view;
 const unknown=course("unknown-course","zhidao",{progress_percent:0,progress_evidence:null,verified_at:null});
 try{
  act(()=>{view=create(React.createElement(CourseCard,{course:unknown,onInspect:()=>{}}));});
  const output=plain(view.toJSON());
  assert.match(output,/未核验/);
  const track=view.root.findByProps({className:"sf-master-course-progress is-unverified"});
  assert.equal(track.props.role,"img");
  assert.equal(track.props["aria-label"],"课程进度待核验");
  assert.doesNotMatch(output,/0%|0\.0%/);
  assert.equal(view.root.findAllByProps({role:"progressbar"}).length,0);
 }finally{if(view)act(()=>view.unmount());}
});

test("course type remains visible as a quiet label without changing course identity",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(CourseCard,{course:course("ai-course","zhidao",{course_type:"ai"}),onInspect:()=>{}}));});
  const meta=()=>view.root.findByProps({className:"sf-master-course-meta"});
  const label=()=>meta().findByProps({className:"sf-master-course-type"}).props.children;
  assert.equal(label(),"智慧课程");
  assert.equal(view.root.findByProps({className:"sf-master-course-title-row"}).findAllByType("small").length,0);
  act(()=>view.update(React.createElement(CourseCard,{course:course("shared-course","zhidao",{course_type:"shared"}),onInspect:()=>{}})));
  assert.equal(label(),"共享课程");
 }finally{if(view)act(()=>view.unmount());}
});


test("shared session footer dispatches separate account intents on all four platforms",()=>{
 for(const platform of ["zhidao","yuketang","xuexitong","ucampus"]){
  let view,reauth=0,logout=0;
  try{
   act(()=>{view=create(React.createElement(PlatformCourseList,{...base,platform,state:{status:"connected",courses:[]},onOpenAccount:()=>reauth++,onLogout:()=>logout++}));});
   const status=view.root.findByProps({className:"sf-session-status"});
   assert.equal(status.props["data-status"],"connected");
   assert.match(plain(view.toJSON()),/已登录/);
   act(()=>view.root.findByProps({className:"sf-session-primary"}).props.onClick());
   act(()=>view.root.findByProps({className:"sf-session-logout"}).props.onClick());
   assert.equal(reauth,1);assert.equal(logout,1);
  }finally{if(view)act(()=>view.unmount());}
 }
});


test("session footer preserves prior login evidence without claiming a failed recheck succeeded",()=>{
 const {PlatformSessionFooter}=load("ui/PlatformSessionFooter.tsx");
 const props={status:"connected",onReauthenticate:()=>{},onLogout:()=>{}};
 let view;
 try{
  act(()=>{view=create(React.createElement(PlatformSessionFooter,props));});
  assert.match(plain(view.toJSON()),/会话已验证/);
  act(()=>view.update(React.createElement(PlatformSessionFooter,{...props,checking:true})));
  assert.match(plain(view.toJSON()),/上次已登录.*正在重新验证/);
  assert.doesNotMatch(plain(view.toJSON()),/会话已验证/);
  act(()=>view.update(React.createElement(PlatformSessionFooter,{...props,checkFailed:true})));
  assert.match(plain(view.toJSON()),/上次已登录.*本次检测失败/);
  assert.doesNotMatch(plain(view.toJSON()),/会话已验证/);
  assert.equal(view.root.findByProps({className:"sf-session-logout"}).props.disabled,false);
  act(()=>view.update(React.createElement(PlatformSessionFooter,{...props,status:"not_connected"})));
  assert.match(plain(view.toJSON()),/未登录/);
  assert.equal(view.root.findByProps({className:"sf-session-logout"}).props.disabled,true);
 }finally{if(view)act(()=>view.unmount());}
});
