const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const React=require("react");
const {create,act}=require("react-test-renderer");

const read=relative=>fs.readFileSync(path.join(__dirname,"..","src",relative),"utf8");

test("2.0.30 workspace uses a 52px unified topbar and a full-height collapsible sidebar",()=>{
  const shell=read("ui/AppShell.tsx");
  const css=read("ui/shell-2.0.30.css");
  const sidebar=shell.indexOf('<aside className="sf-sidebar-shell sf-sidebar-bg sf-floating-nav" aria-label="主导航">');
  const header=shell.indexOf('<header className="sf-header sf-workspace-header"');
  const main=shell.indexOf('<main className="main" id="main-content">');
  assert.ok(sidebar>=0&&header>sidebar&&main>header);
  assert.match(shell,/const isPlatformCoursePage=/);
  assert.match(shell,/currentCourseTitle\?metricLabel/);
  assert.match(shell,/platformOverview\?\.label/);
  assert.match(shell,/selectedCourseId/);
  assert.match(shell,/全部课程/);
  assert.match(shell,/import "\.\/foundation\.css";\s*import "\.\/shell-2\.0\.30\.css";/);
  assert.match(css,/gap:0;width:100%;height:100vh/);
  assert.match(css,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.match(css,/border:0;border-right:1px solid var\(--line\);border-radius:0/);
  assert.match(css,/height:52px;min-height:52px/);
  assert.match(css,/\.sf-floating-nav\{[^}]*grid-column:1;grid-row:1 \/ -1/s);
  assert.match(css,/\.sf-workspace-header\{[^}]*grid-column:2;grid-row:1/s);
  assert.match(css,/\.main\{[^}]*grid-column:2;grid-row:2/s);
});

function loadCollapsibleSection(){
  const source=read("ui/CollapsibleSection.tsx");
  const compiled=ts.transpileModule(source,{compilerOptions:{
    jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020
  }}).outputText;
  const module={exports:{}};
  new Function("module","exports","require",compiled)(module,module.exports,name=>{
    if(name==="lucide-react")return {ChevronDown:()=>null};
    if(name.endsWith(".css"))return {};
    return require(name);
  });
  return module.exports.CollapsibleSection;
}

test("each fold remembers its choice and keeps mounted content hidden rather than removed",()=>{
  const previousWindow=global.window;
  const store=new Map();
  global.window={localStorage:{
    getItem:key=>store.has(key)?store.get(key):null,
    setItem:(key,value)=>store.set(key,value)
  }};
  const CollapsibleSection=loadCollapsibleSection();
  let tree;
  try{
    act(()=>{tree=create(React.createElement(CollapsibleSection,{
      id:"course:zhidao:one:runtime",title:"当前任务",defaultExpanded:true
    },React.createElement("span",{className:"keep-me-mounted"},"运行状态")));});
    let button=tree.root.findByType("button");
    assert.equal(button.props["aria-expanded"],true);
    act(()=>button.props.onClick());
    button=tree.root.findByType("button");
    assert.equal(button.props["aria-expanded"],false);
    assert.equal(tree.root.findByProps({className:"sf-fold-body"}).props.hidden,true);
    assert.equal(tree.root.findByProps({className:"keep-me-mounted"}).children[0],"运行状态");
    assert.equal(store.get("studyflow.section.expanded.v1.course:zhidao:one:runtime"),"false");
    act(()=>tree.unmount());
    act(()=>{tree=create(React.createElement(CollapsibleSection,{
      id:"course:zhidao:one:runtime",title:"当前任务",defaultExpanded:true
    },"again"));});
    assert.equal(tree.root.findByType("button").props["aria-expanded"],false);
    act(()=>tree.update(React.createElement(CollapsibleSection,{
      id:"course:zhidao:two:runtime",title:"当前任务",defaultExpanded:true
    },"different course")));
    assert.equal(tree.root.findByType("button").props["aria-expanded"],true);
  }finally{
    if(tree)act(()=>tree.unmount());
    if(previousWindow===undefined)delete global.window;
    else global.window=previousWindow;
  }
});

test("selected course uses one in-workspace evidence card without duplicating the global context strip",()=>{
  const app=read("App.tsx");
  assert.match(app,/const metric=courseMetric\(course,courseSummary\)/);
  assert.match(app,/<DualTrackProgressBar confirmedPct=\{metric\.percent\} sentPct=\{null\}/);
  assert.match(app,/hideCourseContext=\{Boolean\(workspaceCourse\)\}/);
  assert.match(app,/currentCourseTitle=\{workspaceCourse\?\.title\}/);
  assert.match(app,/courseProgress=\{activeCourseProgress\}/);
  assert.doesNotMatch(app,/headerTitle=\{workspaceCourse\?"课程详情":undefined\}/);
  assert.match(app,/const scope="course:"\+course\.platform\+":"\+course\.course_id\+":";/);
  assert.doesNotMatch(app,/sf-course-total-progress/);
  assert.match(app,/<section className="sf-course-playback-stage" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.match(app,/<SettingsDialog open=\{courseLogsOpen\}/);
});
