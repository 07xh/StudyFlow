const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");

test("P0-1: default course selection prioritizes running valid course, falls back to first valid course, and handles empty platform",()=>{
  const {selectDefaultPlatformCourse}=load("App.tsx");
  const courses=[
    {platform:"zhidao",course_id:"c-stale",title:"过期课程",stale:true,progress_percent:20,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"},
    {platform:"zhidao",course_id:"c-1",title:"高等数学",stale:false,progress_percent:30,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"},
    {platform:"zhidao",course_id:"c-2",title:"大学物理",stale:false,progress_percent:60,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"}
  ];
  const runningOtherPlatform=[
    {runner:"yuketang",platform:"yuketang",state:"running",unavailable:false,courseId:"c-2"}
  ];
  assert.equal(selectDefaultPlatformCourse("zhidao",courses,runningOtherPlatform)?.course_id,"c-1");

  const runningZhidao=[
    {runner:"zhs",platform:"zhidao",state:"running",unavailable:false,courseId:"c-2"}
  ];
  assert.equal(selectDefaultPlatformCourse("zhidao",courses,runningZhidao)?.course_id,"c-2");

  const unavailableTask=[
    {runner:"zhs",platform:"zhidao",state:"running",unavailable:true,courseId:"c-2"}
  ];
  assert.equal(selectDefaultPlatformCourse("zhidao",courses,unavailableTask)?.course_id,"c-1");
  assert.equal(selectDefaultPlatformCourse("zhidao",[],runningZhidao),null);
});

test("P0-1: user manual course selection is preserved across async refreshes and updates cleanly on platform switch",()=>{
  const {resolvePlatformSelectedCourse}=load("App.tsx");
  const c1={platform:"zhidao",course_id:"c-1",title:"高等数学",stale:false,progress_percent:30,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"};
  const c2={platform:"zhidao",course_id:"c-2",title:"大学物理",stale:false,progress_percent:60,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"};
  const c2Refreshed={...c2,progress_percent:68};
  const runningC1=[{runner:"zhs",platform:"zhidao",state:"running",unavailable:false,courseId:"c-1"}];

  // User manually selected c-2 while c-1 is running; async refresh must keep c-2 (with refreshed object).
  const kept=resolvePlatformSelectedCourse("zhidao",[c1,c2Refreshed],runningC1,c2);
  assert.equal(kept?.course_id,"c-2");
  assert.equal(kept?.progress_percent,68);

  // Switching to another platform selects that platform's default course.
  const ykt1={platform:"yuketang",course_id:"y-1",title:"近代史纲要",stale:false,progress_percent:15,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"};
  const switched=resolvePlatformSelectedCourse("yuketang",[ykt1],runningC1,c2);
  assert.equal(switched?.course_id,"y-1");

  // If the previously selected course disappears after sync, fall back to the running/first course.
  const fallback=resolvePlatformSelectedCourse("zhidao",[c1],runningC1,c2);
  assert.equal(fallback?.course_id,"c-1");

  const app=read("App.tsx");
  const enterFn=app.slice(app.indexOf("function enterCourses("),app.indexOf("function goPlatform("));
  assert.doesNotMatch(enterFn,/setSelectedCourse\(null\)/);
  assert.match(enterFn,/resolvePlatformSelectedCourse/);
});

test("P0-2: master pane stretches full desktop height, scrolls course list independently, pins session footer, and drops backdrop-filter",()=>{
  const css=read("ui/workspace-2.0.30.css");
  assert.match(css,/\.sf-platform-workspace-2030 \.sf-platform-split\{display:grid;grid-template-columns:276px minmax\(0,1fr\);gap:20px;align-items:stretch/);
  const masterRule=css.match(/\.sf-master-pane\s*\{[^}]+\}/);
  assert.ok(masterRule,"expected .sf-master-pane rule");
  assert.match(masterRule[0],/display:\s*flex/);
  assert.match(masterRule[0],/flex-direction:\s*column/);
  assert.doesNotMatch(masterRule[0],/backdrop-filter/);
  assert.match(css,/\.sf-desktop-2030 \.main \.sf-platform-workspace-2030 \.sf-platform-split \.sf-master-pane\{min-height:calc\(100vh - 96px\);max-height:calc\(100vh - 96px\)\}/);
  assert.match(css,/\.sf-master-course-groups\{[^}]*flex:1 1 auto;min-height:0;max-height:none;[^}]*overflow-y:auto/);
  assert.match(css,/\.sf-session-footer\{margin-top:auto;flex-shrink:0/);
});

test("P0-3: CourseCard puts title on first line, moves 智慧课程 to second-line meta, and renders 4px progress bar",()=>{
  const {CourseCard}=load("ui/CourseCard.tsx");
  const css=read("ui/workspace-2.0.30.css");
  assert.match(css,/\.sf-master-course-progress\{[^}]*height:4px/);
  assert.match(css,/\.sf-master-course-progress-fill\{[^}]*background:var\(--sf-accent\)/);
  assert.match(css,/\.sf-master-course-progress-fill\.is-done\{background:var\(--sf-ok\)\}/);

  const aiCourse={
    platform:"zhidao",course_id:"ai-1",title:"人工智能导论与实践应用",stale:false,course_type:"ai",
    progress_percent:64.5,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"
  };
  const doneCourse={
    platform:"zhidao",course_id:"ai-2",title:"离散数学",stale:false,course_type:"ai",
    progress_percent:100,progress_evidence:"server_verified",verified_at:"2026-12-06T00:00:00.000Z"
  };
  let view;
  try{
    act(()=>{view=create(React.createElement(CourseCard,{course:aiCourse,onInspect:()=>{}}));});
    const titleRow=view.root.findByProps({className:"sf-master-course-title-row"});
    assert.equal(titleRow.findAllByProps({className:"sf-master-course-type"}).length,0);
    const metaRow=view.root.findByProps({className:"sf-master-course-meta"});
    const badge=metaRow.findByProps({className:"sf-master-course-type"});
    assert.equal(badge.children.join(""),"智慧课程");
    const progress=view.root.findByProps({className:"sf-master-course-progress"});
    assert.equal(progress.props["data-state"],"active");
    const fill=view.root.findByProps({className:"sf-master-course-progress-fill"});
    assert.equal(fill.props.style.width,"64.5%");

    act(()=>{view.update(React.createElement(CourseCard,{course:doneCourse,onInspect:()=>{}}));});
    const doneProgress=view.root.findByProps({className:"sf-master-course-progress"});
    assert.equal(doneProgress.props["data-state"],"done");
    const doneFill=view.root.findByProps({className:"sf-master-course-progress-fill is-done"});
    assert.equal(doneFill.props.style.width,"100%");
  }finally{if(view)act(()=>view.unmount());}
});

test("P1-1: topbar search capsule collapses only at <=920px so 1024px and 1150px remain expanded",()=>{
  const css=read("ui/shell-2.0.30.css");
  assert.doesNotMatch(css,/@media\(max-width:1150px\)/);
  assert.match(css,/@media\(max-width:920px\)\{\s*\.sf-v2-shell \.sf-cmd-trigger span,\.sf-v2-shell \.sf-cmd-trigger kbd\{display:none\}/);
  const collapseBreakpoints=[...css.matchAll(/@media\(max-width:(\d+)px\)\{[^}]*\.sf-cmd-trigger span/g)].map(m=>Number(m[1]));
  assert.ok(collapseBreakpoints.includes(920));
  assert.ok(collapseBreakpoints.every(width=>width<=920),"search capsule must stay expanded at 1024px and 1150px");
});

test("P1-2: notification center routes to engine workspace logs tab instead of retired standalone logs page",()=>{
  const {AppShell}=load("ui/AppShell.tsx");
  const shellSource=read("ui/AppShell.tsx");
  const appSource=read("App.tsx");
  assert.doesNotMatch(shellSource,/onNavigate\("logs"\)/);
  assert.match(appSource,/onOpenEngineLogs=\{\(\)=>openEngineTab\("logs"\)\}/);

  const prevWindow=global.window;
  const prevDocument=global.document;
  global.window={
    localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},
    addEventListener:()=>{},
    removeEventListener:()=>{}
  };
  global.document={
    querySelector:()=>null,
    addEventListener:()=>{},
    removeEventListener:()=>{}
  };
  let navigated=[];
  let engineLogsOpened=0;
  let view;
  try{
    act(()=>{
      view=create(React.createElement(AppShell,{
        page:"home",
        onNavigate:next=>navigated.push(next),
        onOpenSettings:()=>{},
        onOpenEngineLogs:()=>{engineLogsOpened++;},
        dark:false,
        onThemeToggle:()=>{},
        onRefresh:()=>{},
        desktop:true,
        activity:[{id:"ev-1",at:"2026-12-07T00:00:00.000Z",platform:"知到",action:"同步课程",result:"success",detail:"已同步 3 门课程"}],
        notice:"",
        onDismissNotice:()=>{},
        compact:false
      },React.createElement("div",null,"body")));
    });
    const toggle=view.root.findByProps({title:"通知中心"});
    act(()=>toggle.props.onClick());
    const panel=view.root.findByProps({className:"sf-notification-panel"});
    const openItemBtn=panel.findByProps({className:"sf-notification-copy"});
    act(()=>openItemBtn.props.onClick());
    assert.equal(engineLogsOpened,1);
    assert.deepEqual(navigated,[]);
    // Reopen and verify footer action also routes to engine/logs without calling onNavigate("logs")
    act(()=>toggle.props.onClick());
    const footerBtn=view.root.findByProps({className:"sf-notification-footer"}).findByType("button");
    act(()=>footerBtn.props.onClick());
    assert.equal(engineLogsOpened,2);
    assert.deepEqual(navigated,[]);
  }finally{
    if(view)act(()=>view.unmount());
    if(prevWindow===undefined)delete global.window;else global.window=prevWindow;
    if(prevDocument===undefined)delete global.document;else global.document=prevDocument;
  }
});
