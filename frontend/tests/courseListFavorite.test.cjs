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

test("zero-course platform state matches the prototype and opens the platform login controls",()=>{
 const {PlatformCourseList}=load("ui/PlatformCourseList.tsx");
 let opened=false,view;
 try{
  act(()=>{view=create(React.createElement(PlatformCourseList,{
   platform:"zhidao",
   state:{platform:"zhidao",status:"not_connected",message:"",courses:[]},
   query:"",feedback:{phase:"idle",error:""},yuketangSummaries:{},
   favoriteCourseIds:[],onToggleFavorite:()=>{},onQueryChange:()=>{},
   onOpenAccount:()=>{opened=true;},inspectCourse:()=>{}
  }));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/暂无真实课程数据/);
  assert.match(output,/先完成平台登录，连接验证通过后会自动同步真实课程。/);
  assert.equal(view.root.findAllByType("svg").length,1);
  const manage=view.root.findAllByType("button").find(node=>node.props.children==="管理平台登录");
  assert.ok(manage);
  act(()=>manage.props.onClick());
  assert.equal(opened,true);
  const css=fs.readFileSync(path.join(__dirname,"../src/ui/workspace-2.0.30.css"),"utf8");
  assert.match(css,/\.sf-platform-workspace-empty \.sf-master-pane-empty \.sf-empty-symbol\{width:44px;height:44px;border-radius:12px\}/);
 }finally{if(view)act(()=>view.unmount());}
});
