const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const fs=require("node:fs");
const path=require("node:path");
const load=require("./helpers/load.cjs");

test("unchanged nested status replies are equal without discarding genuine progress or stale-state changes",()=>{
  const {sameStatusSnapshot}=load("statusSnapshot.ts");
  const first={state:"running",run_id:"r1",zhs_queue:{
    tasks:[{task_id:"1",state:"running",percent:15},{task_id:"2",state:"queued",percent:null}]
  }};
  assert.ok(sameStatusSnapshot(first,JSON.parse(JSON.stringify(first))));
  assert.equal(sameStatusSnapshot(first,{...first,zhs_queue:{tasks:[
    {...first.zhs_queue.tasks[0],percent:16},first.zhs_queue.tasks[1]
  ]}}),false);
  assert.equal(sameStatusSnapshot(first,{...first,state:"stopped"}),false);
  assert.equal(sameStatusSnapshot(first,{...first,zhs_queue:{tasks:[]}}),false);
  assert.ok(sameStatusSnapshot({state:"running",updated_at:"old"},
    {state:"running",updated_at:"new"},new Set(["updated_at"])));
  assert.equal(sameStatusSnapshot({state:"running",updated_at:"old"},
    {state:"error",updated_at:"new"},new Set(["updated_at"])),false);
});

test("identical global runner polls do not rerender App subscribers; state changes still do",async()=>{
  const oldWindow=global.window;
  let interval;
  let state="idle";
  global.window={setInterval:fn=>{interval=fn;return 1;},clearInterval:()=>{}};
  const {useRuntimeTasks}=load("runtimeTasks.ts",{
    "@tauri-apps/api/core":{invoke:async()=>({
      state,courseKey:null,runId:null,exitCode:null
    })},
    "legacyPlayback.ts":{
      getLegacyStatus:async()=>({
        state:"idle",course_id:null,run_id:null,exit_code:null
      }),stopLegacy:async()=>{}
    },
    "taskRecovery.ts":{readTaskRecovery:()=>[],discardTaskRecovery:()=>{}}
  });
  let renders=0;
  let current;
  function Viewer(){
    renders++;
    current=useRuntimeTasks(true);
    return React.createElement("div",null,String(current.tasks.length));
  }
  let view;
  try{
    await act(async()=>{view=create(React.createElement(Viewer));});
    assert.equal(current.tasks.length,3);
    const before=renders;
    await act(async()=>{interval();await Promise.resolve();});
    assert.equal(renders,before,"no App render when none of the three runners changed");
    state="running";
    await act(async()=>{interval();await Promise.resolve();});
    assert.ok(renders>before,"changed official runner must propagate");
    assert.equal(current.tasks.find(x=>x.runner==="official").state,"running");
  }finally{
    if(view)await act(async()=>view.unmount());
    if(oldWindow===undefined)delete global.window;
    else global.window=oldWindow;
  }
});

test("large opaque shell surfaces do not spend compositor time on blur for every frame",()=>{
  const css=fs.readFileSync(path.join(__dirname,"../src/ui/shell-2.0.30.css"),"utf8");
  const foundation=fs.readFileSync(path.join(__dirname,"../src/ui/foundation.css"),"utf8");
  for(const selector of [".sf-v2-shell .main{",".sf-v2-shell .sf-floating-nav{",".sf-v2-shell .sf-workspace-header{"]){
    const i=css.indexOf(selector);
    assert.ok(i>=0,selector+" should exist in the active shell stylesheet");
    const block=css.slice(i,css.indexOf("}",i));
    assert.doesNotMatch(block,/backdrop-filter\s*:\s*(?!none\b)[^;\s}]/,selector+" should not continuously blur the canvas");
  }
  assert.match(foundation,/@keyframes sf-zhs-progress-wait\{from\{transform:translateX\(0\)\}/,
    "indeterminate status animation should be compositor-driven, not left/width layout");
});

test("mastery status polling is single-flight and ignores timestamp-only updates",async()=>{
  const oldWindow=global.window;
  let tick;
  let reads=0;
  let stamp=0;
  let hold=false;
  let release;
  global.window={
    setInterval:fn=>{tick=fn;return 1;},clearInterval:()=>{},
    setTimeout:()=>2,clearTimeout:()=>{}
  };
  const mock={
    friendlyBridgeError:e=>String(e?.message||e),
    masteryAutoControl:async()=>{throw Error("not used");},
    masteryAutoStart:async()=>{throw Error("not used");},
    masteryAutoStatus:async()=>{
      reads++;
      if(hold)await new Promise(resolve=>{release=resolve;});
      return {state:"running",total:3,processed:1,done:1,skipped:0,
        tasks:[{knowledge_id:"1",name:"K",theme:"Chapter",state:"done",mastery:100,rounds:1}],
        updated_at:"new-"+(++stamp),message:"工作中"};
    }
  };
  const {MasteryAutoPanel}=load("components/MasteryAutoPanel.tsx",{"bridge.ts":mock});
  let renders=0;
  let view;
  try{
    await act(async()=>{view=create(React.createElement(React.Profiler,{
      id:"mastery",onRender:()=>{renders++;}
    },React.createElement(MasteryAutoPanel,{courseKey:"a".repeat(64),desktop:true})));});
    assert.equal(reads,1);
    const before=renders;
    await act(async()=>{tick();await Promise.resolve();});
    assert.equal(reads,2);
    assert.equal(renders,before,"only updated_at changed, so no task-list reconciliation");
    hold=true;
    await act(async()=>{tick();tick();await Promise.resolve();});
    assert.equal(reads,3,"overlapping native reads must not be enqueued");
    await act(async()=>{release();await Promise.resolve();});
    hold=false;
    await act(async()=>{tick();await Promise.resolve();});
    assert.equal(reads,4,"next poll resumes after previous read completes");
    assert.equal(renders,before);
  }finally{
    if(view)await act(async()=>view.unmount());
    if(oldWindow===undefined)delete global.window;
    else global.window=oldWindow;
  }
});
test("low-frequency mastery and question-bank panels are code-split behind stable Suspense boundaries",()=>{
 const app=fs.readFileSync(path.join(__dirname,"../src/App.tsx"),"utf8");
 const workspace=fs.readFileSync(path.join(__dirname,"../src/ui/workspace-2.0.30.css"),"utf8");
 assert.match(app,/import \{lazy,Suspense,/);
 assert.match(app,/const MasteryPanel=lazy\(\(\)=>import\("\.\/components\/MasteryPanel"\)/);
 assert.match(app,/const MasteryAutoPanel=lazy\(\(\)=>import\("\.\/components\/MasteryAutoPanel"\)/);
 assert.match(app,/const QuestionBankSettingsPanel=lazy\(\(\)=>import\("\.\/components\/QuestionBankSettingsPanel"\)/);
 assert.match(app,/const LegacyPlaybackPanel=lazy\(\(\)=>import\("\.\/components\/LegacyPlaybackPanel"\)/);
 assert.match(app,/const XuexitongHeartbeatPanel=lazy\(\(\)=>import\("\.\/components\/XuexitongHeartbeatPanel"\)/);
 assert.match(app,/const AboutOpenSourcePanel=lazy\(\(\)=>import\("\.\/ui\/AboutOpenSourcePanel"\)/);
 assert.doesNotMatch(app,/import \{(?:MasteryPanel|MasteryAutoPanel|QuestionBankSettingsPanel|LegacyPlaybackPanel|XuexitongHeartbeatPanel|AboutOpenSourcePanel)\} from/);
 assert.match(app,/<Suspense fallback=\{<div className="sf-lazy-workspace-fallback"/);
 assert.match(workspace,/\.sf-lazy-workspace-fallback\{min-height:180px/);
 assert.match(workspace,/\.sf-lazy-workspace-fallback\.is-page\{min-height:320px\}/);
 assert.doesNotMatch(app,/GlobalSettingsModal/);
});
