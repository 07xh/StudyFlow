const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const React=require("react");
const renderer=require("react-test-renderer");
const loadSource=require("./helpers/load.cjs");

function renderSync(element){
  let tree;
  renderer.act(()=>{tree=renderer.create(element);});
  return tree;
}
const noModalSideEffects={
  activateDialog:()=>()=>{},
  trapDialogTab:()=>{}
};

test("2.0.30 design tokens are loaded before the visual alignment layer",()=>{
  const main=fs.readFileSync(path.join(__dirname,"../src/main.tsx"),"utf8");
  const tokens=fs.readFileSync(path.join(__dirname,"../src/ui/tokens-2.0.30.css"),"utf8");
  assert.match(main,/import "\.\/ui\/tokens-2\.0\.30\.css";/);
  assert.match(main,/import "\.\/ui\/theme-2\.0\.30\.css";/);
  assert.match(tokens,/--sf-canvas:\s*#E9EFF8;/);
  assert.match(tokens,/--sf-canvas:\s*#0A0E17;/);
  assert.match(tokens,/--sf-accent:\s*#0062CC;/);
  assert.match(tokens,/--sf-accent:\s*#0066D6;/);
  assert.match(tokens,/--sf-spring:\s*cubic-bezier\(0\.16,\s*1,\s*0\.3,\s*1\)/);
});

test("ActivityRing clamps progress and exposes an accessible verified state",()=>{
  const {ActivityRing}=loadSource("ui/ActivityRing.tsx");
  const tree=renderSync(React.createElement(ActivityRing,{pct:135,label:"服务器核验"}));
  const json=JSON.stringify(tree.toJSON());
  assert.ok(json.includes("服务器核验")&&json.includes('"100"'),"The accessible label includes the clamped percentage");
  assert.match(json,/"role":"img"/);
  renderer.act(()=>tree.unmount());

  const verified=renderSync(React.createElement(ActivityRing,{pct:100,verifying:true}));
  assert.match(JSON.stringify(verified.toJSON()),/sf-check-path/);
  renderer.act(()=>verified.unmount());
});

test("DualTrackProgressBar keeps unavailable and invalid measurements absent",()=>{
  const {DualTrackProgressBar}=loadSource("ui/DualTrackProgressBar.tsx");
  const playback=fs.readFileSync(path.join(__dirname,"../src/components/LegacyPlaybackPanel.tsx"),"utf8");
  const theme=fs.readFileSync(path.join(__dirname,"../src/ui/theme-2.0.30.css"),"utf8");
  assert.match(playback,/DualTrackProgressBar/);
  assert.match(playback,/localPct=\{yktProgress\?\.simulation_percent\?\?null\}/);
  assert.match(playback,/serverPct=\{yktProgress\?\.server_percent\?\?null\}/);
  assert.match(theme,/\.sf-dual-progress-heading/);
  const empty=renderSync(React.createElement(DualTrackProgressBar,{
    localPct:null,serverPct:NaN,serverCompleted:false
  }));
  const emptyJson=JSON.stringify(empty.toJSON());
  assert.match(emptyJson,/本机计时/);
  assert.match(emptyJson,/平台返回/);
  assert.match(emptyJson,/暂无/);
  assert.doesNotMatch(emptyJson,/NaN|Infinity/);
  renderer.act(()=>empty.unmount());

  const measured=renderSync(React.createElement(DualTrackProgressBar,{
    localPct:71.2,serverPct:68.4,serverCompleted:false
  }));
  const measuredJson=JSON.stringify(measured.toJSON());
  assert.match(measuredJson,/71\.2%/);
  assert.match(measuredJson,/68\.4%/);
  assert.match(measuredJson,/本机计时不等于平台确认/);
  renderer.act(()=>measured.unmount());
});

test("CommandPalette hides batch actions until search and ignores IME Enter",()=>{
  const {CommandPalette}=loadSource("ui/CommandPalette.tsx",{"./modalInteraction":noModalSideEffects});
  let runs=0;
  const items=[
    {id:"home",category:"功能页面",title:"学习总览",description:"回到总览",onRun:()=>{runs++;}},
    {id:"batch",category:"批量操作",title:"批量执行",description:"需明确搜索后才显示",onRun:()=>{runs++;}}
  ];
  const tree=renderSync(React.createElement(CommandPalette,{open:true,items,onClose:()=>{}}));
  const initial=JSON.stringify(tree.toJSON());
  assert.match(initial,/学习总览/);
  assert.doesNotMatch(initial,/批量执行/);
  const input=tree.root.findByProps({"aria-label":"搜索课程或功能"});
  renderer.act(()=>input.props.onChange({target:{value:"批量"}}));
  assert.match(JSON.stringify(tree.toJSON()),/批量执行/);
  const dialog=tree.root.findByProps({role:"dialog"});
  const event={key:"Enter",keyCode:229,nativeEvent:{isComposing:true},preventDefault(){},stopPropagation(){}};
  renderer.act(()=>dialog.props.onKeyDown(event));
  assert.equal(runs,0,"IME composition must not trigger a command");
  renderer.act(()=>dialog.props.onKeyDown({key:"Enter",keyCode:13,nativeEvent:{isComposing:false},preventDefault(){},stopPropagation(){}}));
  assert.equal(runs,1,"A normal Enter may run the selected command");
  renderer.act(()=>tree.unmount());
});

test("ChapterDetailDrawer never renders an unverified or non-finite server percentage",()=>{
  const {ChapterDetailDrawer}=loadSource("ui/ChapterDetailDrawer.tsx",{"./modalInteraction":noModalSideEffects});
  const base={
    id:"chapter-1",courseTitle:"高等数学",platformLabel:"知到",
    group:"第一章",title:"1.1 函数与极限",kind:"视频",duration:"12:30",
    percent:86.5,statusLabel:"待核验",statusTone:"warn",verified:false
  };
  const pending=renderSync(React.createElement(ChapterDetailDrawer,{item:base,onClose:()=>{}}));
  const pendingJson=JSON.stringify(pending.toJSON());
  assert.match(pendingJson,/暂无可确认数值/);
  assert.doesNotMatch(pendingJson,/aria-valuenow/);
  assert.doesNotMatch(pendingJson,/86\.5%/);
  renderer.act(()=>pending.unmount());

  const verified=renderSync(React.createElement(ChapterDetailDrawer,{
    item:{...base,percent:86.5,verified:true,statusLabel:"已核验",statusTone:"done"},
    onClose:()=>{}
  }));
  const verifiedJson=JSON.stringify(verified.toJSON());
  assert.match(verifiedJson,/86\.5%/);
  assert.match(verifiedJson,/aria-valuenow/);
  renderer.act(()=>verified.unmount());
});
