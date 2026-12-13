const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const root=path.resolve(__dirname,"../src");
const textOf=node=>typeof node==="string"?node:
  (node.children??[]).map(textOf).join("");
const key="b".repeat(64);
const defaults={
  speed:1.5,speed_cap:2,limit_minutes:0,learn_optional:false,
  max_videos:0,stop_on_error:false,concurrency:2,completion_threshold:null
};

test("selected course offers one parameter entry and hides duplicate ZHS entry",()=>{
  const app=fs.readFileSync(path.join(root,"App.tsx"),"utf8");
  const runtime=fs.readFileSync(path.join(root,"components/LegacyPlaybackPanel.tsx"),"utf8");
  const zhs=fs.readFileSync(path.join(root,"components/ZhsTaskSettingsPanel.tsx"),"utf8");
  const start=app.indexOf("const renderCourseWorkspace=");
  const end=app.indexOf("const activeSelectedCourse=",start);
  assert.ok(start>0&&end>start);
  const course=app.slice(start,end);
  assert.equal((course.match(/className="secondary sf-course-settings-action"/g)||[]).length,1);
  assert.match(course,/if\(course\.platform!=="yuketang"\)/);
  assert.match(course,/onCourseSettingsClose=\{\(\)=>setZhsCourseSettingsOpen\(false\)\}/);
  assert.match(runtime,/hideTrigger=\{detailMode\}/);
  assert.match(zhs,/!hideTrigger&&<button/);
  assert.doesNotMatch(course,/sf-course-platform-settings-action|>平台设置</);
  assert.match(course,/course\.platform==="ucampus"\?"本课监控":"本课设置"/);
  assert.match(course,/parametersOpen=\{zhsCourseSettingsOpen\}/);
  assert.match(zhs,/<SettingsDialog open=\{opened\} dark=\{dark\} title="本课设置" drawer/);
});

test("Yuketang and ZHS parameter editors use the 2.0.30 setting rows instead of legacy LightC form markup",()=>{
 const ykt=fs.readFileSync(path.join(root,"components/YuketangTaskArea.tsx"),"utf8");
 const zhs=fs.readFileSync(path.join(root,"components/ZhsTaskSettingsPanel.tsx"),"utf8");
 const css=fs.readFileSync(path.join(root,"ui/settingsDialog.css"),"utf8");
 assert.match(ykt,/sf-course-prototype-form sf-course-parameter-form sf-yuketang-settings-panel/);
 assert.match(zhs,/sf-course-prototype-form sf-course-parameter-form sf-zhs-settings-panel/);
 assert.doesNotMatch(ykt,/legacy-option-grid|legacy-flags|legacy-playback-panel sf-yuketang-settings-panel/);
 assert.doesNotMatch(zhs,/legacy-option-grid|legacy-flags|legacy-playback-panel/);
 assert.ok(css.includes(".sf-course-setting-control"));
 assert.ok(css.includes(".sf-course-setting-toggle"));
 assert.ok(css.includes(".sf-course-setting-feedback"));
});

test("controlled ZHS drawer open from course toolbar and leave runner settings mounted when closed",async()=>{
  const previous=global.window;
  const storage=new Map();
  global.window={localStorage:{
    getItem:k=>storage.get(k)??null,
    setItem:(k,v)=>storage.set(k,v)
  }};
  const reads=[],ready=[];
  let closes=0;
  const Panel=load("components/ZhsTaskSettingsPanel.tsx",{
    "bridge.ts":{
      request:async req=>{
        if(req.operation==="zhidao.zhs.settings.get"){
          reads.push(req);return {...defaults};
        }
        if(req.operation==="zhidao.course.detail")
          return {course_key:key,verified:false,stale:false,items:[]};
        throw Error("Unexpected "+req.operation);
      },
      friendlyBridgeError:e=>String(e)
    },
    "legacyPlayback.ts":{
      originalZhsDefaults:defaults,
      validateZhsStoredOptions:x=>x?.speed===1.5&&x?.concurrency===2,
      validateZhsOptions:x=>x?.scope_mode==="all"
    },
    "ui/SettingsDialog.tsx":{
      SettingsDialog:({open,onClose,navigation,children,footer,drawer})=>open
        ?React.createElement("div",{id:"controlled-dialog","data-drawer":drawer},
          React.createElement("button",{id:"close-dialog",onClick:onClose},"关闭"),
          navigation,children,footer)
        :null
    }
  }).ZhsTaskSettingsPanel;
  let view;
  const make=open=>React.createElement(Panel,{
    desktop:true,courseId:key,courseType:"shared",settingsOpen:open,
    onSettingsClose:()=>{closes++;},hideTrigger:true,onReady:value=>ready.push(value)
  });
  try{
    await act(async()=>{view=create(make(false));});
    assert.equal(view.root.findAllByProps({id:"controlled-dialog"}).length,0);
    assert.ok(ready.some(x=>x?.scope_mode==="all"),
      "course runner should receive stored options even while dialog is hidden");
    assert.doesNotMatch(textOf(view.root),/点击设置/);
    const before=reads.length;
    await act(async()=>view.update(make(true)));
    assert.equal(view.root.findAllByProps({id:"controlled-dialog"}).length,1);
    assert.ok(reads.length>before,"opening should re-read the persisted course settings");
    const buttons=view.root.findAllByType("button");
    const buttonLabels=buttons.map(textOf);
    for(const label of ["1 路","2 路","3 路","跨章节并行","单章内并行"])
      assert.ok(buttonLabels.includes(label),"missing prototype control: "+label);
    assert.ok(view.root.findAllByType("input").some(node=>node.props.type==="range"),
      "ZHS request speed should be a native range control");
    assert.doesNotMatch(textOf(view.root),/快捷预设/);
    assert.equal(view.root.findAllByType("nav").length,0,"the prototype drawer has no tabbed settings navigation");
    assert.ok(!buttonLabels.includes("课程范围"),"scope is part of the continuous drawer, not a navigation tab");
    assert.match(textOf(view.root),/课程范围与资源选择/);
    assert.match(textOf(view.root),/本次选择的资源类型/);
    assert.match(textOf(view.root),/高级参数与播放器设置/);
    assert.equal(view.root.findByProps({id:"controlled-dialog"}).props["data-drawer"],true);
    await act(async()=>view.root.findByProps({id:"close-dialog"}).props.onClick());
    assert.equal(closes,1);
    await act(async()=>view.update(make(false)));
    assert.equal(view.root.findAllByProps({id:"controlled-dialog"}).length,0);
    assert.ok(ready.at(-1)?.scope_mode==="all",
      "hiding the editor must not erase the validated runner settings");
  }finally{
    if(view)await act(async()=>view.unmount());
    if(previous===undefined)delete global.window;else global.window=previous;
  }
});

test("inline course controls use a shared width, height and responsive row layout",()=>{
 const css=fs.readFileSync(path.join(root,"ui/workspace-2.0.30.css"),"utf8");
 assert.match(css,/--sf-course-control-height:32px;--sf-course-control-width:220px/);
 assert.match(css,/\.sf-xxt-runtime \.sf-course-inline-fields>label\{display:flex;align-items:center;justify-content:space-between;gap:14px/);
 assert.match(css,/--sf-course-number-width:96px/);
 assert.doesNotMatch(css,/\.sf-course-inline-params-(heading|nav|footer|body)\b/);
 assert.match(css,/width:var\(--sf-course-number-width\);max-width:100%;text-align:right/);
 assert.match(css,/@container\(max-width:380px\)/);
 assert.match(css,/\.sf-course-top-actions>\.secondary\{\s*min-width:0;min-height:32px/);
});


test("prototype switches retain native input and original 40 by 24 geometry",()=>{
 const css=fs.readFileSync(path.join(root,"ui/foundation.css"),"utf8");
 const component=fs.readFileSync(path.join(root,"ui/Switch.tsx"),"utf8");
 assert.match(component,/type="checkbox" role="switch"/);
 assert.match(css,/\.sf-switch\{[^}]*width:40px;height:24px/);
 assert.match(css,/\.sf-switch-thumb\{[^}]*width:20px;height:20px/);
 assert.match(css,/\.sf-switch input:checked\{background:var\(--sf-ok\)\}/);
 assert.doesNotMatch(css,/\.sf-switch\{width:42px;height:24px\}/);
});

test("course parameter drawer has independent scroll and a fixed footer",()=>{
 const css=fs.readFileSync(path.join(root,"ui/settingsDialog.css"),"utf8");
 assert.match(css,/sf-course-settings-overlay\{[^}]*justify-content:flex-end/);
 assert.match(css,/sf-settings-modal\.sf-course-settings-drawer\{[^}]*width:min\(100%,420px\);height:100%/);
 assert.match(css,/\.sf-course-settings-drawer \.sf-settings-modal-body\{flex:1 1 auto/);
 assert.match(css,/sf-drawer-enter 200ms var\(--sf-spring\)/);
 assert.match(css,/sf-course-settings-overlay\{[^}]*backdrop-filter:none/);
 assert.match(css,/\.sf-course-settings-drawer \.sf-settings-modal-close\{width:32px;height:32px/);
 assert.match(css,/\.sf-course-setting-group\{[^}]*border-radius:11px/);
});

test("course drawer playback preference uses native accessible range and prototype geometry",()=>{
 const source=fs.readFileSync(path.join(root,"components/XuexitongHeartbeatPanel.tsx"),"utf8");
 const css=fs.readFileSync(path.join(root,"ui/settingsDialog.css"),"utf8");
 assert.match(source,/className="sf-course-range" type="range"/);
 assert.match(source,/<output htmlFor="sf-course-speed">/);
 assert.match(source,/className="sf-course-setting-segment" role="group"/);
 assert.match(css,/\.sf-course-setting-segment\{[^}]*gap:2px;padding:2\.5px/);
 assert.match(css,/\.sf-course-range::-webkit-slider-thumb\{[^}]*width:17px;height:17px/);
});

test("UCampus course drawer displays evidence without adding editable or fabricated options",()=>{
 const app=fs.readFileSync(path.join(root,"App.tsx"),"utf8");
 const block=app.slice(app.indexOf('{course.platform==="ucampus"&&<SettingsDialog'),app.indexOf('{course.platform==="zhidao"&&<SettingsDialog'));
 assert.match(block,/title="本课监控"/);
 assert.match(block,/仅显示只读监控信息/);
 assert.match(block,/course\.progress_evidence==="server_verified"/);
 assert.match(block,/!course\.stale/);
 assert.doesNotMatch(block,/<(?:input|select|textarea)\b|operation:|保存参数|恢复默认/);
});
test("platform parameter controls follow their own 2.0.30 prototype interactions",()=>{
 const presets=fs.readFileSync(path.join(root,"ui/CourseParameterPresets.tsx"),"utf8");
 const zhs=fs.readFileSync(path.join(root,"components/ZhsTaskSettingsPanel.tsx"),"utf8");
 const ykt=fs.readFileSync(path.join(root,"components/YuketangTaskArea.tsx"),"utf8");
 const xxt=fs.readFileSync(path.join(root,"components/XuexitongHeartbeatPanel.tsx"),"utf8");
 assert.match(presets,/preset\.disabled===true/);
 assert.match(ykt,/id:"safe",label:"保守稳妥"/);
 assert.match(ykt,/id:"balanced",label:"平衡效率"/);
 assert.match(ykt,/aria-label="视频倍速快捷值"/);
 assert.match(ykt,/aria-label="并发数量快捷值"/);
 assert.equal((ykt.match(/className="sf-course-setting-number"/g)||[]).length,2);
 assert.match(ykt,/aria-label="当前课堂执行阈值"/);
 assert.match(zhs,/<CourseParameterPresets/);
 assert.match(zhs,/aria-label="同课最大并行"/);
 assert.match(zhs,/aria-label="并发调度模式"/);
 assert.match(zhs,/className="sf-course-range" type="range"/);
 assert.match(zhs,/settingRow\("speed-cap"/);
 assert.doesNotMatch(xxt,/CourseParameterPresets/);
 assert.match(xxt,/跳过服务器确认已完成的任务/);
 assert.match(xxt,/任务结束后自动核验/);
 assert.match(xxt,/settings:launchSettings/);
 assert.match(xxt,/\[desktop,course\.course_id\]/);
});
