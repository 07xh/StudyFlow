const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("platform settings workspace exposes account, defaults and advanced sections with working navigation",()=>{
 const {PlatformSettingsView}=load("ui/PlatformSettingsView.tsx");
 let tab,back=false,logs=false,view;
 try{
  act(()=>{view=create(React.createElement(PlatformSettingsView,{
   platform:"yuketang",activeTab:"defaults",onTabChange:value=>tab=value,
   onBack:()=>{back=true;},onOpenLogs:()=>{logs=true;}
  },React.createElement("p",null,"default settings")));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/学习平台 \/ 雨课堂/);
  assert.match(output,/雨课堂设置/);
  assert.match(output,/平台默认参数/);
  assert.match(output,/default settings/);
  const tabs=view.root.findAllByType("button").filter(node=>String(node.props.className||"").includes("sf-platform-settings-tab"));
  assert.deepEqual(tabs.map(node=>node.props.children),["账号与连接","平台默认参数","高级管理"]);
  act(()=>tabs[2].props.onClick());
  assert.equal(tab,"advanced");
  const backButton=view.root.findAllByType("button").find(node=>String(node.props.className||"").includes("sf-platform-settings-back"));
  const logsButton=view.root.findAllByType("button").find(node=>String(node.props.className||"").includes("sf-platform-settings-logs"));
  act(()=>backButton.props.onClick());
  act(()=>logsButton.props.onClick());
  assert.equal(back,true);
  assert.equal(logs,true);
 }finally{if(view)act(()=>view.unmount());}
});

test("all four platform settings routes are wired to the platform-owned settings workspace",()=>{
 const app=fs.readFileSync(path.join(__dirname,"../src/App.tsx"),"utf8");
 const shell=fs.readFileSync(path.join(__dirname,"../src/ui/AppShell.tsx"),"utf8");
 for(const id of ["zhidao","yuketang","xuexitong","ucampus"]){
  assert.match(app,new RegExp('page==="platform-settings-'+id+'"&&renderPlatformSettings\\("'+id+'"\\)'));
  assert.match(shell,new RegExp('"platform-settings-'+id+'":"平台设置"'));
 }
 assert.match(app,/onClick=\{\(\)=>openPlatformSettings\(platform\)\}>平台设置<\/button>/);
 assert.match(app,/page==="platform-yuketang"\|\|page==="platform-settings-yuketang"\?"yuketang"/);
});

test("Yuketang platform defaults and advanced management reuse the existing real settings and scope components",()=>{
 const app=fs.readFileSync(path.join(__dirname,"../src/App.tsx"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"../src/ui/platformSettings.css"),"utf8");
 assert.match(app,/platformSettingsTab==="defaults"&&\([\s\S]*?<YuketangTaskArea courses=\{platforms\.yuketang\.courses\} view="settings"/);
 assert.match(app,/platformSettingsTab==="advanced"&&\([\s\S]*?<YuketangContentPanel config=\{config\}/);
 assert.match(css,/grid-template-columns:236px minmax\(0,1fr\)/);
 assert.match(css,/\.sf-platform-settings-content \.sf-course-setting-group/);
 assert.match(css,/@media\(max-width:760px\)/);
});
