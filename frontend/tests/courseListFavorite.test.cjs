const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const course={
 platform:"zhidao",course_id:"course-1",title:"电路原理",stale:false,course_type:"shared",
 progress_percent:42,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"
};

test("platform course row keeps selection and favorite as separate accessible actions",()=>{
 const {CourseCard}=load("ui/CourseCard.tsx");
 let inspected=null,favorited=null,view;
 try{
  act(()=>{view=create(React.createElement(CourseCard,{
   course,onInspect:item=>{inspected=item;},favorite:false,
   onToggleFavorite:item=>{favorited=item;}
  }));});
  const buttons=view.root.findAllByType("button");
  assert.equal(buttons.length,2);
  assert.equal(buttons[0].props["aria-label"],"打开课程 电路原理");
  assert.equal(buttons[1].props["aria-label"],"收藏课程 电路原理");
  assert.equal(buttons[1].props["aria-pressed"],false);
  act(()=>buttons[1].props.onClick());
  assert.equal(favorited,course);
  act(()=>buttons[0].props.onClick());
  assert.equal(inspected,course);
  act(()=>view.update(React.createElement(CourseCard,{
   course,onInspect:item=>{inspected=item;},favorite:true,
   onToggleFavorite:item=>{favorited=item;}
  })));
  const star=view.root.findAllByType("button")[1];
  assert.equal(star.props["aria-pressed"],true);
  assert.equal(star.props.className,"sf-master-course-favorite is-favorite");
 }finally{if(view)act(()=>view.unmount());}
});

test("platform list receives persisted favorites from the app without adding fake task controls",()=>{
 const app=fs.readFileSync(path.join(__dirname,"../src/App.tsx"),"utf8");
 const list=fs.readFileSync(path.join(__dirname,"../src/ui/PlatformCourseList.tsx"),"utf8");
 assert.match(app,/favoriteCourseIds=\{favoriteCourseIds\} onToggleFavorite=\{toggleFavoriteCourse\}/);
 assert.match(app,/window\.localStorage\.setItem\(FAVORITE_COURSES_KEY,JSON\.stringify\(favoriteCourseIds\)\)/);
 assert.match(list,/favoriteCourseIds\?:string\[\]/);
 assert.match(list,/favorite=\{favoriteCourseIds\.includes\(course\.platform\+":"\+course\.course_id\)\}/);
 assert.match(list,/onToggleFavorite=\{onToggleFavorite\}/);
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,"../src/ui/CourseCard.tsx"),"utf8"),/data-toggle-course|启动本课|暂停本课/);
});

test("connected zero-course state distinguishes pending, verified empty and failed reads",()=>{
 const {PlatformCourseList}=load("ui/PlatformCourseList.tsx");
 let view,syncs=0,accounts=0,logouts=0;
 const props={
   platform:"zhidao",
   state:{platform:"zhidao",status:"connected",message:"",courses:[]},
   query:"",yuketangSummaries:{},favoriteCourseIds:[],onToggleFavorite:()=>{},
   onQueryChange:()=>{},inspectCourse:()=>{},onSync:()=>{syncs++;},onOpenAccount:()=>{accounts++;},onLogout:()=>{logouts++;}
 };
 const render=phase=>React.createElement(PlatformCourseList,{...props,feedback:{phase,error:phase==="failed"?"读取超时":""}});
 try{
  act(()=>{view=create(render("idle"));});
  assert.match(JSON.stringify(view.toJSON()),/已登录 · 等待同步/);
  assert.match(JSON.stringify(view.toJSON()),/课程数据尚未确认/);
  const sync=view.root.findByProps({"aria-label":"知到同步课程列表"});
  const account=view.root.findByProps({className:"sf-session-primary"});
  const logout=view.root.findByProps({className:"sf-session-logout"});
  assert.equal(sync.props.disabled,false);
  assert.equal(logout.props.disabled,false);
  act(()=>sync.props.onClick());act(()=>account.props.onClick());act(()=>logout.props.onClick());
  assert.equal(syncs,1);assert.equal(accounts,1);assert.equal(logouts,1);
  act(()=>view.update(render("syncing")));
  assert.equal(view.root.findByProps({"aria-label":"知到同步课程列表"}).props.disabled,true);
  assert.match(JSON.stringify(view.toJSON()),/正在同步课程/);
  act(()=>view.update(render("synced")));
  assert.match(JSON.stringify(view.toJSON()),/已登录 · 暂无课程/);
  act(()=>view.update(render("failed")));
  assert.match(JSON.stringify(view.toJSON()),/课程同步失败/);
  assert.match(JSON.stringify(view.toJSON()),/读取超时/);
  assert.equal(view.root.findByProps({"aria-label":"知到同步课程列表"}).props.disabled,false);
  assert.equal(view.root.findAllByProps({className:"sf-empty-symbol"}).length,1);
  const css=fs.readFileSync(path.join(__dirname,"../src/ui/workspace-2.0.30.css"),"utf8");
  assert.match(css,/\.sf-master-pane \.sf-empty-symbol\{width:36px;height:36px/);
 }finally{if(view)act(()=>view.unmount());}
});
