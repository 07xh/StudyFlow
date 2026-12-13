const test=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {act,create}=require('react-test-renderer');
const load=require('./helpers/load.cjs');

const course={platform:'xuexitong',course_id:'10:20:30',title:'只读状态校验',progress_percent:null};
const settings={playback_speed:1,concurrency:2,skip_completed:true,verify_after_run:true};
const task=(runId,title)=>({
 task_id:'task-'+runId,run_id:runId,course_key:course.course_id,
 chapter_id:'42',chapter:'第一章',title,state:'running',playing_time:120,
 duration:600,speed:1,last_send_state:'reported',sent_count:2,
 server_confirmed:false,confirmation_source:"none",server_play_time:0,end_reason:'',confirmed:false,resumable:true
});
const status=(runId,title)=>({
 ok:true,running:true,paused:false,run_id:runId,course_key:course.course_id,
 config:{speed:1,jobs:2,instant_complete:false,randomize_interval:false},
 task_count:1,tasks:[task(runId,title)],
 queue:{total_chapters:1,active_chapters:1,paused_chapters:0,
  queued_chapters:0,pending_tasks:0,running_tasks:1},
 heartbeats:{sent:2,server_confirmed:0},
 queue_controls:{pause:true,resume:false,stop:true}
});
const buttons=view=>view.root.findAllByType('button');
const byLabel=(view,label)=>buttons(view).find(x=>x.props["aria-label"]===label||[x.props.children].flat().includes(label));

test('log API rejection cannot hide valid live task status',async()=>{
 const {XuexitongHeartbeatPanel}=load('components/XuexitongHeartbeatPanel.tsx',{
  '../bridge':{
   request:async({operation})=>{
    if(operation==='xuexitong.settings.get')return settings;
    if(operation==='xuexitong.heartbeat.status')return status('live','运行中的任务');
    if(operation==='xuexitong.heartbeat.logs')throw Error('logs unavailable');
    throw Error('unexpected IPC');
   },
   friendlyBridgeError:e=>String(e)
  }
 });
 let view;
 try{
  await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true}));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/运行中的任务/);
  assert.match(output,/日志暂不可用/);
  assert.doesNotMatch(output,/状态待核实/);
  assert.equal(byLabel(view,'暂停').props.disabled,false);
 }finally{if(view)await act(async()=>{view.unmount();});}
});

test('failed status poll hides cached run and blocks actions until retry succeeds',async()=>{
 let statusFails=false;
 const {XuexitongHeartbeatPanel}=load('components/XuexitongHeartbeatPanel.tsx',{
  '../bridge':{
   request:async({operation})=>{
    if(operation==='xuexitong.settings.get')return settings;
    if(operation==='xuexitong.heartbeat.status'){
     if(statusFails)throw Error('offline status');
     return status('live','先前任务');
    }
    if(operation==='xuexitong.heartbeat.logs')return {ok:true,events:[]};
    throw Error('unexpected IPC');
   },
   friendlyBridgeError:e=>String(e)
  }
 });
 let view;
 try{
  await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true}));});
  assert.match(JSON.stringify(view.toJSON()),/先前任务/);
  statusFails=true;
  await act(async()=>{byLabel(view,'刷新运行状态').props.onClick();});
  const stale=JSON.stringify(view.toJSON());
  assert.match(stale,/后台状态待核实/);
  assert.doesNotMatch(stale,/先前任务/);
  for(const label of ['启动任务','暂停','继续','停止'])
   assert.equal(byLabel(view,label).props.disabled,true,'stale status must block '+label);
  statusFails=false;
  await act(async()=>{byLabel(view,'刷新运行状态').props.onClick();});
  const restored=JSON.stringify(view.toJSON());
  assert.match(restored,/先前任务/);
  assert.doesNotMatch(restored,/后台状态待核实/);
  assert.equal(byLabel(view,'暂停').props.disabled,false);
 }finally{if(view)await act(async()=>{view.unmount();});}
});

test('hung old-run logs do not block a new-run status or its own log request',async()=>{
 let resolveOldLogs;const oldLogs=new Promise(resolve=>{resolveOldLogs=resolve;});
 let runId='old';let logCalls=0;
 const oldWindow=global.window;let tick;
 global.window={setInterval:fn=>{tick=fn;return 1;},clearInterval:()=>{}};
 const {XuexitongHeartbeatPanel}=load('components/XuexitongHeartbeatPanel.tsx',{
  '../bridge':{
   request:async({operation})=>{
    if(operation==='xuexitong.settings.get')return settings;
    if(operation==='xuexitong.heartbeat.status')return status(runId,runId+' task');
    if(operation==='xuexitong.heartbeat.logs'){
     logCalls++;
     if(logCalls===1)return oldLogs;
     return {ok:true,events:[{event:'new-log',at:12,run_id:'new'}]};
    }
    throw Error('unexpected IPC');
   },
   friendlyBridgeError:e=>String(e)
  }
 });
 let view;
 try{
  await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true}));});
  assert.equal(logCalls,1);
  runId='new';
  await act(async()=>{tick();});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/new task/);
  assert.match(output,/new-log/);
  assert.doesNotMatch(output,/old task/);
  assert.equal(logCalls,2,'new run should not wait for a previous log request');
  await act(async()=>{resolveOldLogs({ok:true,events:[{event:'obsolete',at:1,run_id:'old'}]});});
  assert.doesNotMatch(JSON.stringify(view.toJSON()),/obsolete/);
 }finally{
  if(view)await act(async()=>{view.unmount();});
  if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
 }
});

test('unknown initial status keeps the runtime panel visible and blocks launch until confirmed idle',async()=>{
 let resolveStatus;
 const pendingStatus=new Promise(resolve=>{resolveStatus=resolve;});
 const {XuexitongHeartbeatPanel}=load('components/XuexitongHeartbeatPanel.tsx',{
  '../bridge':{
   request:async({operation})=>{
    if(operation==='xuexitong.settings.get')return settings;
    if(operation==='xuexitong.heartbeat.status')return pendingStatus;
    if(operation==='xuexitong.heartbeat.logs')return {ok:true,events:[]};
    throw Error('unexpected IPC');
   },
   friendlyBridgeError:e=>String(e)
  },
  'react-dom':{createPortal:children=>children}
 });
 let view;
 try{
  await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{
   course,desktop:true,headerActionSlot:{}
  }));});
  const runtime=()=>view.root.findByProps({className:'sf-course-runtime-control sf-xxt-runtime'});
  const headerStart=()=>byLabel(view,'启动本课');
  assert.equal(runtime().props['data-idle-ported'],undefined,
   'the panel stays visible while the status request is pending');
  assert.equal(headerStart().props.disabled,true,
   'header launch is disabled until the current course status is confirmed');
  assert.equal(byLabel(view,'启动任务').props.disabled,true,
   'the in-panel launch is also disabled while status is unknown');
  await act(async()=>{
   resolveStatus({...status('',''),running:false,paused:false,task_count:0,tasks:[],
    queue_controls:{pause:false,resume:false,stop:false}});
   await pendingStatus;
  });
  assert.equal(runtime().props['data-idle-ported'],'true',
   'only a confirmed idle state may be ported out of the playback stage');
  assert.equal(headerStart().props.disabled,false,
   'launch becomes available after an authoritative idle response');
 }finally{if(view)await act(async()=>{view.unmount();});}
});

test('legacy local success is not presented as server-confirmed progress',async()=>{
 const localDone={...task('legacy','旧版本地完成'),state:'succeeded',confirmed:true,
  server_confirmed:false,confirmation_source:'none'};
 const localStatus={...status('legacy','旧版本地完成'),running:false,paused:false,
  tasks:[localDone],queue_controls:{pause:false,resume:false,stop:false}};
 const {XuexitongHeartbeatPanel}=load('components/XuexitongHeartbeatPanel.tsx',{
  '../bridge':{
   request:async({operation})=>{
    if(operation==='xuexitong.settings.get')return settings;
    if(operation==='xuexitong.heartbeat.status')return localStatus;
    if(operation==='xuexitong.heartbeat.logs')return {ok:true,events:[]};
    throw Error('unexpected IPC');
   },
   friendlyBridgeError:e=>String(e)
  }
 });
 let view;
 try{
  await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true}));});
  const output=JSON.stringify(view.toJSON());
  assert.match(output,/本地完成（未核验）/);
  assert.doesNotMatch(output,/服务端已确认/);
  assert.match(output,/未确认完成/);
 }finally{if(view)await act(async()=>{view.unmount();});}
});
