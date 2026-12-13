const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("selecting a course only recalculates metrics for the old and new selected rows",()=>{
  const actual=load("presentation.ts");
  let rows=0;
  const {PlatformCourseList}=load("ui/PlatformCourseList.tsx",{
    "presentation.ts":{...actual,courseMetric:(...args)=>{rows++;return actual.courseMetric(...args);}}
  });
  const courses=Array.from({length:200},(_,i)=>({
    platform:"xuexitong",course_id:"id-"+i,title:i===199?"Python 课程 199":"课程 "+i,
    progress_percent:null,progress_evidence:null
  }));
  let opened;
  const nop=()=>{};
  const props={platform:"xuexitong",state:{status:"connected",courses},query:"",
    feedback:{phase:"synced",error:""},yuketangSummaries:{},inspectCourse:c=>{opened=c;},
    onQueryChange:nop,onOpenAccount:nop,onLogout:nop,onSync:nop};
  const element=(id,extra={})=>React.createElement(PlatformCourseList,{...props,...extra,selectedCourseId:id});
  let view;
  try{
    act(()=>{view=create(element("id-1"));});
    assert.equal(rows,200);
    rows=0;
    act(()=>view.update(element("id-2")));
    assert.equal(rows,2);
    const active=view.root.findByProps({"aria-label":"打开课程 课程 2"});
    assert.equal(active.props["aria-pressed"],true);
    act(()=>active.props.onClick());
    assert.equal(opened,courses[2]);
    rows=0;
    act(()=>view.update(element("id-2",{runtimeTasks:[{platform:"zhidao",state:"running",courseId:"other"}]})));
    assert.equal(rows,0);
    act(()=>view.update(element("id-2",{query:" ID-199 "})));
    assert.equal(view.root.findAllByProps({"aria-label":"打开课程 课程 2"}).length,0);
    assert.equal(view.root.findAllByProps({"aria-label":"打开课程 Python 课程 199"}).length,1);
    act(()=>view.update(element("id-2",{query:" PyThOn ",favoriteCourseIds:["xuexitong:id-199"],
      onToggleFavorite:()=>{}})));
    assert.equal(view.root.findAllByProps({"aria-label":"打开课程 Python 课程 199"}).length,1);
    assert.equal(view.root.findByProps({"aria-label":"取消收藏课程 Python 课程 199"}).props["aria-pressed"],true);
  }finally{if(view)act(()=>view.unmount());}
});

test("expanding the home catalog does not recompute each course's cached evidence",()=>{
  const actual=load("presentation.ts");
  let rows=0;
  const {RecentCourses}=load("ui/HomeViews.tsx",{
    "presentation.ts":{...actual,courseMetric:(...args)=>{rows++;return actual.courseMetric(...args);}}
  });
  const courses=Array.from({length:30},(_,i)=>({
    platform:"xuexitong",course_id:"id-"+i,title:"课程 "+i,progress_percent:null
  }));
  let view;
  try{
    act(()=>{view=create(React.createElement(RecentCourses,{
      courses,yuketangSummaries:{},inspectCourse:()=>{},onOpenPlatforms:()=>{}
    }));});
    assert.equal(rows,30);
    const expand=view.root.findByProps({className:"sf-btn-ghost sf-overview-expand"});
    act(()=>expand.props.onClick());
    assert.equal(rows,30);
    assert.equal(view.root.findAllByProps({"aria-label":"打开课程：课程 29"}).length,1);
  }finally{if(view)act(()=>view.unmount());}
});

test("the closed command palette does not compile course actions; opening preserves exact IDs",()=>{
  const previousWindow=global.window;
  global.window={addEventListener(){},removeEventListener(){}};
  let entries, picked, builds=0;
  const {AppShell}=load("ui/AppShell.tsx",{
    "ui/CommandPalette.tsx":{CommandPalette:props=>{entries=props;return null;}}
  });
  const courseOptions=[{id:"xuexitong:123",platform:"xuexitong",get title(){builds++;return "Python";}}];
  const nop=()=>{};
  const props={page:"home",notice:"",desktop:false,dark:false,compact:false,courseOptions,
    onNavigate:nop,onOpenSettings:nop,onRefresh:nop,onThemeToggle:nop,onDismissNotice:nop,
    onCourseSelect:id=>{picked=id;}};
  let view;
  try{
    act(()=>{view=create(React.createElement(AppShell,props));});
    assert.equal(builds,0);
    act(()=>view.root.findByProps({"aria-label":"打开快捷指令面板"}).props.onClick());
    assert.equal(entries.open,true);
    assert.equal(builds,1);
    const item=entries.items.find(i=>i.id==="course:xuexitong:123");
    assert.equal(item.title,"Python");
    act(()=>item.onRun());
    assert.equal(picked,"xuexitong:123");
    act(()=>entries.onClose());
    assert.equal(builds,1);
  }finally{if(view)act(()=>view.unmount());global.window=previousWindow;}
});
