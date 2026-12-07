const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const React=require("react");
const ts=require("typescript");
const {act,create}=require("react-test-renderer");

function loadToolbar(){
  const code=ts.transpileModule(
    fs.readFileSync(path.join(__dirname,"../src/ui/CourseRecordViews.tsx"),"utf8"),{
      fileName:"CourseRecordViews.tsx",
      compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}
    }).outputText;
  const mod={exports:{}};
  new Function("module","exports","require",code)(mod,mod.exports,require);
  return mod.exports;
}
const views=loadToolbar();
const Toolbar=views.CourseRecordToolbar;

test("chapter groups follow the 2.0.30 default expansion and priority rules",()=>{
  const {shouldExpandChapterGroup,prioritizeIncompleteGroups}=views;
  assert.equal(shouldExpandChapterGroup("all",false,false),true,"unfinished groups stay open");
  assert.equal(shouldExpandChapterGroup("all",false,true),false,"fully completed groups collapse in the default view");
  assert.equal(shouldExpandChapterGroup("all",true,true),true,"search results stay visible");
  assert.equal(shouldExpandChapterGroup("done",false,true),true,"an explicit status filter stays visible");
  const groups=[["已完成",[]],["第二章",[]],["第一章",[]]];
  const ordered=prioritizeIncompleteGroups(groups,name=>name==="已完成");
  assert.deepEqual(ordered.map(([name])=>name),["第二章","第一章","已完成"]);
});
test("Zhidao and Rain Classroom both use the shared chapter presentation policy",()=>{
  for(const file of ["ZhidaoCourseDetailPanel.tsx","YuketangCourseDetailPanel.tsx"]){
    const source=fs.readFileSync(path.join(__dirname,"../src/components",file),"utf8");
    assert.match(source,/shouldExpandChapterGroup/);
    assert.match(source,/prioritizeIncompleteGroups/);
  }
});

const defaults={
  filters:[{id:"all",label:"全部",count:2},{id:"done",label:"已完成",count:1}],
  activeFilter:"all",onFilter:()=>{},chapters:["第一章"],chapter:"",onChapter:()=>{},
  onExpandAll:()=>{}
};

test("chapter search is visible by default and filters through one controlled field",async()=>{
 let latestSearch="";
 function Host(){
  const [search,setSearch]=React.useState("");
  latestSearch=search;
  return React.createElement(Toolbar,{...defaults,search,onSearch:setSearch});
 }
 let view;
 await act(async()=>{view=create(React.createElement(Host));});
 try{
  const input=view.root.findByProps({"aria-label":"筛选章节与学习内容"});
  assert.equal(input.props.placeholder,"筛选章节…");
  await act(async()=>{input.props.onChange({target:{value:"第一章"}});});
  assert.equal(latestSearch,"第一章");
  assert.equal(view.root.findAllByType("input").length,1);
 }finally{act(()=>view.unmount());}
});

test("Escape clears the visible chapter search without hiding the field",async()=>{
 let latestSearch="";
 function Host(){
  const [search,setSearch]=React.useState("第一章");
  latestSearch=search;
  return React.createElement(Toolbar,{...defaults,search,onSearch:setSearch});
 }
 let view;
 await act(async()=>{view=create(React.createElement(Host));});
 try{
  const input=view.root.findByProps({"aria-label":"筛选章节与学习内容"});
  let stopped=false;
  await act(async()=>{input.props.onKeyDown({key:"Escape",stopPropagation(){stopped=true;}});});
  assert.equal(stopped,true);
  assert.equal(latestSearch,"");
  assert.equal(view.root.findAllByType("input").length,1);
 }finally{act(()=>view.unmount());}
});

test("course record filters use prototype text tabs while retaining accessible counts",()=>{
 let view;
 try{
  act(()=>{view=create(React.createElement(Toolbar,{...defaults,search:"",onSearch:()=>{}}));});
  const tabs=view.root.findAllByType("button").filter(node=>String(node.props.className||"").includes("sf-text-tab"));
  assert.deepEqual(tabs.map(node=>node.props.children[0]),["全部","已完成"]);
  assert.equal(tabs[0].props["aria-label"],"全部 2");
  assert.equal(tabs[1].props["aria-label"],"已完成 1");
 }finally{if(view)act(()=>view.unmount());}
});

test("provider toolbars can replace chapter selectors and expand controls with native refresh actions",async()=>{
 let refreshed=0;
 let view;
 try{
  act(()=>{view=create(React.createElement(Toolbar,{
   ...defaults,search:"",onSearch:()=>{},showChapterSelect:false,showExpandAll:false,
   extraActions:React.createElement("button",{type:"button",onClick:()=>refreshed++},"刷新章节")
  }));});
  assert.equal(view.root.findAllByType("select").length,0);
  assert.equal(view.root.findAllByType("button").some(node=>node.props.children==="展开全部"),false);
  assert.equal(view.root.findAllByType("button").some(node=>node.props.children==="刷新章节"),true);
  await act(async()=>{view.root.findAllByType("button").find(node=>node.props.children==="刷新章节").props.onClick();});
  assert.equal(refreshed,1);
 }finally{if(view)act(()=>view.unmount());}
});

test("completed chapter groups receive the prototype completion badge and check icon",()=>{
 const Group=views.CourseChapterGroup;
 let view;
 try{
  act(()=>{view=create(React.createElement(Group,{
   title:"第一章",meta:"已完成 2 节",completedGroup:true,expanded:false,onToggle:()=>{}
  },React.createElement("p",null,"completed row")));});
  const toggle=view.root.findByProps({className:"sf-ykt-chapter-toggle"});
  assert.equal(toggle.props["aria-expanded"],false);
  assert.match(toggle.parent.props.className,/is-completed-group/);
  assert.match(JSON.stringify(view.toJSON()),/已完成 2 节/);
  assert.equal(view.root.findAllByType("svg").length,2);
 }finally{if(view)act(()=>view.unmount());}
});

test("course detail filters follow the 2.0.30 tab order and labels",()=>{
  const zhidao=fs.readFileSync(path.join(__dirname,"../src/components/ZhidaoCourseDetailPanel.tsx"),"utf8");
  const yuketang=fs.readFileSync(path.join(__dirname,"../src/components/YuketangCourseDetailPanel.tsx"),"utf8");
  assert.match(zhidao,/\{id:"incomplete",label:"待学",count:counts\.incomplete\},\s*\{id:"all",label:"全部",count:counts\.all\}/);
  assert.match(yuketang,/\{id:"pending",label:"待学",count:pending\},\s*\{id:"all",label:"全部",count:videos\.length\}/);
});

test("course switches remount shared toolbar rather than leaking open search",()=>{
  for(const platform of ["ZhidaoCourseDetailPanel.tsx","YuketangCourseDetailPanel.tsx"]){
    const panel=fs.readFileSync(path.join(__dirname,"../src/components",platform),"utf8");
    assert.match(panel,/<CourseRecordToolbar key=\{course.course_id\}/);
  }
});
