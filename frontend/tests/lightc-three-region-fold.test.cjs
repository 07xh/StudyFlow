const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const React=require("react");
const {create,act}=require("react-test-renderer");

const read=relative=>fs.readFileSync(path.join(__dirname,"..","src",relative),"utf8");

test("prototype sidebar and workspace share a full-height row with one topbar",()=>{
  const shell=read("ui/AppShell.tsx");
  const css=read("ui/prototype-shell.css");
  const sidebar=shell.indexOf('<aside id="sidebar"');
  const main=shell.indexOf('<main id="main-content"');
  const header=shell.indexOf('<header className="sf-prototype-chrome sf-prototype-topbar');
  assert.ok(sidebar>=0&&main>sidebar&&header>main);
  assert.match(shell,/currentCourseTitle\?courseProgress:platformOverview\?\.percent/);
  assert.match(shell,/platformOverview\?\.label/);
  assert.match(shell,/selectedCourseId/);
  assert.match(shell,/全部课程/);
  assert.match(css,/\.sf-sidebar-shell\s*\{\s*width:\s*248px/);
  assert.match(css,/\.sf-sidebar-shell\.is-collapsed\s*\{\s*width:\s*68px/);
  assert.match(css,/#app-shell\s*\{flex-direction:row/);
  assert.doesNotMatch(shell,/sf-floating-nav|sf-workspace-header/);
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

test("course progress uses verified evidence in header and is not repeated in body",()=>{
  const app=read("App.tsx");
  assert.match(app,/const activeCourseProgress=activeMetric\?\.percent\?\?null;/);
  assert.match(app,/courseProgress=\{activeCourseProgress\}/);
  assert.match(app,/const scope="course:"\+course\.platform\+":"\+course\.course_id\+":";/);
  assert.doesNotMatch(app,/sf-course-total-progress/);
  assert.match(app,/<section className="sf-course-playback-stage mt-4 pt-3 border-t sf-divider" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.match(app,/<SettingsDialog open=\{courseLogsOpen\}/);
});
