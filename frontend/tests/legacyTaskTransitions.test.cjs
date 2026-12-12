const test=require('node:test'),assert=require('node:assert/strict');
const React=require('react'),{create,act}=require('react-test-renderer');
const load=require('./helpers/load.cjs');
const words=n=>typeof n==='string'?n:(n.children??[]).map(words).join('');
const course={platform:'zhidao',course_id:'A',title:'Course A',course_type:'shared'};
const running={platform:'zhidao',state:'running',course_id:'A',run_id:'run-A',exit_code:null,zhs_stale:false,zhs_progress:{video_segment_percent:48.5}};
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function setup(overrides={},bridge={}){
 const previous=global.window;let tick;
 global.window={setInterval:fn=>{tick=fn;return 1;},clearInterval:()=>{}};
 const Panel=load('components/LegacyPlaybackPanel.tsx',{
  'bridge.ts':{friendlyBridgeError:String,...bridge},
  'legacyPlayback.ts':{getLegacyStatus:async()=>running,legacyError:String,legacyExitMessage:()=>'',originalYktDefaults:{},...overrides},
  // Isolate task-state assertions from settings child while preserving a loaded default.
  'components/ZhsTaskSettingsPanel.tsx':{ZhsTaskSettingsPanel:({onReady})=>{
    React.useEffect(()=>{onReady?.({speed:1.5,speed_cap:2,limit_minutes:0,learn_optional:false,max_videos:0,stop_on_error:false,scope_mode:"all",selected_ids:[]});},[onReady]);
    return null;
  }}
 }).LegacyPlaybackPanel;
 return {Panel,tick:()=>tick(),restore:()=>{if(previous===undefined)delete global.window;else global.window=previous;}};
}
const props={platform:'zhidao',courses:[course],desktop:true,connected:true,courseId:'A',detailMode:true};
test('ZHS sample and stop controls remain scoped when viewing another course',async()=>{
 const env=setup();let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,courseId:'B',courses:[course,{...course,course_id:'B',title:'Course B'}]}));});
  assert.doesNotMatch(words(view.root),/48.5%/);
  assert.match(words(view.root),/其他课程任务运行中/);
  assert.equal(view.root.findAllByType('button').find(n=>words(n).trim()==='停止').props.disabled,true);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});
test('terminal ZHS verification runs once per run and records the actual course and run',async()=>{
 const calls=[],events=[],verified=[];
 const target={...course,progress_evidence:'server_verified',verified_at:'2026-11-14T18:00:00Z',progress_percent:40};
 const env=setup({getLegacyStatus:async()=>({...running,state:'exited',exit_code:0})},{request:async input=>{calls.push(input);return {courses:[target]};}});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,onCourseVerified:c=>verified.push(c),onEvent:(...args)=>events.push(args)}));});
  await act(async()=>env.tick());
  assert.equal(calls.length,1);assert.equal(calls[0].course_key,'A');assert.deepEqual(verified,[target]);
  assert.deepEqual(events[0][3],{courseId:'A',runId:'run-A',runner:'zhs'});
 }finally{if(view)act(()=>view.unmount());env.restore();}
});
test('switching courses cancels a late terminal verification result and hides its status',async()=>{
 const result=deferred(),verified=[];let requests=0;
 const env=setup({getLegacyStatus:async()=>({...running,state:'exited',exit_code:0})},{request:async()=>{requests++;return result.promise;}});let view;
 try{
  const base={...props,courses:[course,{...course,course_id:'B',title:'Course B'}],onCourseVerified:c=>verified.push(c)};
  await act(async()=>{view=create(React.createElement(env.Panel,base));});
  assert.equal(requests,1);
  await act(async()=>view.update(React.createElement(env.Panel,{...base,courseId:'B'})));
  await act(async()=>result.resolve({courses:[{...course,progress_evidence:'server_verified',verified_at:'2026-11-14T18:00:00Z'}]}));
  assert.deepEqual(verified,[]);assert.equal(requests,1);
  assert.doesNotMatch(words(view.root),/已读取当前课程的服务器学习记录|正在只读核验/);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});
test('expired ZHS telemetry retains last resource identity but no stale percentage',async()=>{
 const env=setup({getLegacyStatus:async()=>({...running,zhs_stale:true,zhs_progress:null,
  zhs_last_resource:{resource_kind:'video',resource_name:'第 3 讲',resource_index:2,resource_total:5}
 })});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,props));});
  assert.match(words(view.root),/本地进度输出已过期/);
  assert.match(words(view.root),/第 3 讲/);
  assert.match(words(view.root),/上次识别 · 视频/);
  assert.doesNotMatch(words(view.root),/48.5%/);
  const tracks=view.root.findAllByProps({role:'progressbar'});
  assert.equal(tracks.length,0,'compact runtime must not render a numeric or indeterminate track for expired telemetry');
 }finally{if(view)act(()=>view.unmount());env.restore();}
});
test('a poll issued before starting cannot overwrite the new run, while the event retains run ownership',async()=>{
 const oldPoll=deferred(),launch=deferred();let reads=0;const events=[];
 const env=setup({getLegacyStatus:async()=>{reads++;return reads===1?{...running,state:'idle',run_id:null,zhs_progress:null}:reads===2?oldPoll.promise:running;},startLegacy:async()=>launch.promise});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,onEvent:(...args)=>events.push(args)}));});
  act(()=>env.tick());
  act(()=>view.root.findAllByType('button').find(n=>words(n).includes('启动 ZHS')).props.onClick());
  await act(async()=>{oldPoll.resolve({...running,state:'exited',run_id:'old-run',exit_code:0});});
  assert.doesNotMatch(words(view.root),/原版进程已退出/);
  await act(async()=>{launch.resolve(running);});
  assert.match(words(view.root),/原版进程运行中/);
  assert.equal(events[0][3].runId,'run-A');
  assert.equal(events[0][3].courseId,'A');
 }finally{if(view)act(()=>view.unmount());env.restore();}
});

test('failed terminal verification can retry without replaying or resending heartbeats',async()=>{
 const calls=[],verified=[];
 const target={...course,progress_evidence:'server_verified',verified_at:'2026-11-15T10:00:00Z',progress_percent:45};
 const env=setup({getLegacyStatus:async()=>({...running,state:'exited',exit_code:0})},{
  request:async input=>{calls.push(input);if(calls.length===1)throw new Error('temporarily offline');return {courses:[target]};}
 });let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,onCourseVerified:c=>verified.push(c)}));});
  assert.equal(calls.length,1);
  const retry=view.root.findAllByType('button').find(n=>words(n).includes('重试服务器核验'));
  assert.ok(retry,'an unknown server result must be explicitly retryable');
  await act(async()=>retry.props.onClick());
  assert.equal(calls.length,2);
  assert.deepEqual(verified,[target]);
  assert.ok(calls.every(input=>input.operation==='zhidao.progress.verify'&&input.course_key==='A'));
 }finally{if(view)act(()=>view.unmount());env.restore();}
});


test('disabled ZHS launch gives a visible reason for an unsupported course type',async()=>{
 const env=setup({getLegacyStatus:async()=>({...running,state:'idle',run_id:null,zhs_progress:null})});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,courses:[{...course,course_type:null}]}));});
  const start=view.root.findAllByType('button').find(n=>words(n).includes('启动 ZHS'));
  assert.equal(start.props.disabled,true);
  assert.match(start.props.title,/缺少原版执行器支持的课程类型/);
  assert.match(words(view.root),/暂不能启动：当前课程缺少原版执行器支持的课程类型/);
  assert.ok(start.props['aria-describedby']);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});

test('disabled ZHS launch explains platform reconnection without treating server evidence as a login',async()=>{
 const env=setup({getLegacyStatus:async()=>({...running,state:'idle',run_id:null,zhs_progress:null})});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,connected:false}));});
  const start=view.root.findAllByType('button').find(n=>words(n).includes('启动 ZHS'));
  assert.equal(start.props.disabled,true);
  assert.match(start.props.title,/平台尚未确认连接/);
  assert.match(words(view.root),/暂不能启动：当前学习平台尚未确认连接/);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});

test('ready idle ZHS task does not show an invented blocking reason',async()=>{
 const env=setup({getLegacyStatus:async()=>({...running,state:'idle',run_id:null,zhs_progress:null})});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,props));});
  const start=view.root.findAllByType('button').find(n=>words(n).includes('启动 ZHS'));
  assert.equal(start.props.disabled,false);
  assert.equal(start.props.title,undefined);
  assert.doesNotMatch(words(view.root),/暂不能启动：/);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});

test('transient status failure preserves owned run for safe stop but hides stale local progress',async()=>{
 const sent=[];let reads=0;
 const stopped={...running,state:'stopped',zhs_progress:null};
 const env=setup({
  getLegacyStatus:async()=>{
   reads++;
   if(reads===2)throw new Error('temporary transport failure');
   if(reads>=4)return stopped;
   return running;
  },
  stopLegacy:async(platform,expectedRunId)=>{sent.push([platform,expectedRunId]);return stopped;}
 },{request:async()=>({courses:[]})});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,props));});
  assert.match(words(view.root),/48.5%/);
  await act(async()=>env.tick());
  assert.match(words(view.root),/状态待核实/);
  assert.doesNotMatch(words(view.root),/48.5%/);
  const start=view.root.findAllByType('button').find(n=>words(n).includes('启动 ZHS'));
  assert.equal(start.props.disabled,true);
  const stop=view.root.findAllByType('button').find(n=>words(n).trim()==='停止');
  assert.equal(stop.props.disabled,false,'old run ID must remain available for verified stop');
  await act(async()=>stop.props.onClick());
  assert.deepEqual(sent,[['zhidao','run-A']]);
  assert.match(words(view.root),/已终止/);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});


test('stop then restart always uses a fresh run ID and never stops the previous run twice',async()=>{
 const stopped={...running,state:'stopped',zhs_progress:null};
 const restarted={...running,run_id:'run-B',zhs_progress:null};
 let current=running;
 const launches=[],stops=[],events=[];
 const env=setup({
  getLegacyStatus:async()=>current,
  startLegacy:async(platform,courseId)=>{launches.push([platform,courseId]);current=restarted;return current;},
  stopLegacy:async(platform,runId)=>{stops.push([platform,runId]);current={...current,state:'stopped',zhs_progress:null};return current;}
 },{request:async()=>({courses:[]})});
 let view;
 const click=fragment=>view.root.findAllByType('button').find(n=>words(n).includes(fragment)).props.onClick();
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,{...props,onEvent:(...args)=>events.push(args)}));});
  await act(async()=>click('停止'));
  assert.equal(stops.length,1);
  assert.deepEqual(stops[0],['zhidao','run-A']);
  assert.match(words(view.root),/已终止/);
  await act(async()=>click('启动 ZHS'));
  assert.deepEqual(launches,[['zhidao','A']]);
  assert.match(words(view.root),/原版进程运行中/);
  await act(async()=>click('停止'));
  assert.deepEqual(stops,[['zhidao','run-A'],['zhidao','run-B']]);
  assert.equal(events.filter(entry=>entry[0]==='启动原版任务').length,1);
 }finally{if(view)act(()=>view.unmount());env.restore();}
});

test('unchanged native responses accumulate only continuous local position observations',async()=>{
 const original=Object.getOwnPropertyDescriptor(global,'performance');
 let now=0, pollStatus={...running,zhs_progress:{resource_index:1,resource_kind:'video',video_segment_percent:48.5}};
 Object.defineProperty(global,'performance',{configurable:true,value:{now:()=>now}});
 const env=setup({getLegacyStatus:async()=>pollStatus});let view;
 try{
  await act(async()=>{view=create(React.createElement(env.Panel,props));});
  assert.doesNotMatch(words(view.root),/本地片段位置连续/);
  for(now=2000;now<=30000;now+=2000)await act(async()=>env.tick());
  assert.match(words(view.root),/本地片段位置连续 30 秒未变化；无法据此判断播放状态或服务器进度/);
  pollStatus={...pollStatus,zhs_progress:{...pollStatus.zhs_progress,video_segment_percent:49}};
  await act(async()=>env.tick());
  assert.doesNotMatch(words(view.root),/本地片段位置连续/);
  assert.match(words(view.root),/49.0%/);
 }finally{
  if(view)act(()=>view.unmount());
  env.restore();if(original)Object.defineProperty(global,'performance',original);else delete global.performance;
 }
});
