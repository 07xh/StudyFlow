const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const course={platform:"xuexitong",course_id:"10:20:30",title:"进度测试",progress_percent:null};
const task=(id,state,seconds,confirmed)=>({
  task_id:id,run_id:"abc",course_key:course.course_id,chapter_id:id,
  chapter:"第"+id+"章",title:"任务"+id,state,playing_time:seconds,duration:600,
  speed:1,last_send_state:state==="running"?"reported":"",sent_count:1,
  server_confirmed:confirmed,server_play_time:confirmed?600:0,
  reported_at:1,progress_seen_at:confirmed?2:0,confirmed_at:confirmed?3:0,
  end_reason:"",confirmed,resumable:false
});
const status={
  ok:true,running:true,paused:false,run_id:"abc",course_key:course.course_id,
  config:{speed:1,jobs:3,instant_complete:false,randomize_interval:true},
  task_count:2,tasks:[task("1","running",240,false),task("2","pending",0,true)],
  queue:{total_chapters:2,active_chapters:1,paused_chapters:0,
    queued_chapters:1,pending_tasks:1,running_tasks:1},
  heartbeats:{sent:1,server_confirmed:1},
  queue_controls:{pause:true,resume:false,stop:true}
};

test("runtime shows real active and queued counts without equating local time to completion",async()=>{
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "../bridge":{
      friendlyBridgeError:error=>String(error),
      request:async ({operation})=>{
        if(operation==="xuexitong.settings.get")return {
          playback_speed:1,concurrency:3,skip_completed:true,verify_after_run:true
        };
        if(operation==="xuexitong.heartbeat.logs")return {ok:true,events:[]};
        if(operation==="xuexitong.heartbeat.status")return status;
        throw Error("Unexpected IPC "+operation);
      }
    }
  });
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true}));});
    const json=JSON.stringify(view.toJSON());
    assert.match(json,/正在运行章节/);
    assert.match(json,/排队章节/);
    assert.match(json,/排队任务/);
    assert.match(json,/双轨进度（本机 \/ 平台）/);
    assert.match(json,/学习通返回进度/);
    assert.match(json,/学习通返回状态/);
    assert.match(json,/已上报 · 待核验/);
    assert.match(json,/平台已判通过/);
    assert.match(json,/排队中/);
    const liveBox=view.root.findByProps({className:"sf-xxt-live-progress"});
    assert.ok(liveBox,"live progress bar should render above collapsed details while running");
    const table=view.root.findByProps({className:"sf-task-table"});
    const bars=table.findAll(node=>node.props.role==="img"&&String(node.props["aria-label"]??"").includes("本机进度"));
    assert.equal(bars.length,2);
    assert.match(bars[0].props["aria-label"],/40\.0%/);
    assert.match(bars[1].props["aria-label"],/100%/);
    assert.equal(json.includes("首包申报整段完成"),true,
      "the existing first-packet setting must remain available");
    assert.equal(view.root.findAllByType("input").filter(item=>item.props.type==="checkbox").length,1,
      "inline parameters expose the existing first-packet setting");
    const metrics=view.root.findByProps({className:"sf-stat-grid"});
    const values=metrics.findAllByType("dd").flatMap(node=>node.children.filter(value=>typeof value==="string"));
    assert.ok(values.includes("1 / 2"),"active count must reflect actual running chapters");
  }finally{
    if(view)await act(async()=>{view.unmount();});
  }
});

test("runtime details auto-expand on start but preserve manual collapse across polling",async()=>{
  const originalWindow=global.window;
  let poll;
  let nextStatus={...status};
  global.window={
    setInterval(callback){poll=callback;return 1;},
    clearInterval(){}
  };
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "../bridge":{
      friendlyBridgeError:error=>String(error),
      request:async ({operation})=>{
        if(operation==="xuexitong.settings.get")return {
          playback_speed:1,concurrency:3,skip_completed:true,verify_after_run:true
        };
        if(operation==="xuexitong.heartbeat.logs")return {ok:true,events:[]};
        if(operation==="xuexitong.heartbeat.status")return nextStatus;
        throw Error("Unexpected IPC "+operation);
      }
    }
  });
  let view;
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const details=()=>view.root.findByProps({className:"sf-course-runtime-details"});
  try{
    await act(async()=>{
      view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true}));
      await flush();
    });
    assert.equal(details().props.open,true,"entering running should auto-expand details");

    await act(async()=>{
      details().props.onToggle({currentTarget:{open:false}});
    });
    assert.equal(details().props.open,false,"manual collapse should update details state");

    await act(async()=>{
      poll();
      await flush();
    });
    assert.equal(details().props.open,false,
      "a running status refresh must not reopen details after manual collapse");

    nextStatus={...status,running:false,paused:false};
    await act(async()=>{
      poll();
      await flush();
    });
    assert.equal(details().props.open,false);

    nextStatus={...status,running:true,paused:false,run_id:"next-run"};
    await act(async()=>{
      poll();
      await flush();
    });
    assert.equal(details().props.open,true,
      "a later transition into running should auto-expand details again");
  }finally{
    if(view)await act(async()=>{view.unmount();});
    if(originalWindow===undefined)delete global.window;
    else global.window=originalWindow;
  }
});

test("course workspace keeps diagnostics closed and emits only current live chapters",async()=>{
  const originalWindow=global.window;
  let refresh;
  global.window={setInterval(callback){refresh=callback;return 1;},clearInterval(){}};
  const next={...status,preparing:true,tasks:[]};
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "../bridge":{friendlyBridgeError:String,request:async ({operation})=>{
      if(operation==="xuexitong.heartbeat.status")return {...next};
      if(operation==="xuexitong.heartbeat.logs")return [];
      if(operation==="xuexitong.settings.get")return {};
      throw Error(operation);
    }}
  });
  const events=[];
  const onLiveChapters=(_courseId,chapters)=>events.push(chapters);
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true,compact:true,onLiveChapters}));});
    const root=view.root;
    assert.equal(root.findAllByProps({className:"sf-course-runtime-row"}).length,0);
    assert.equal(root.findAllByProps({className:"sf-course-runtime-details"}).length,0);
    assert.deepEqual(events.at(-1),[]);
    next.preparing=false;
    next.tasks=[{...status.tasks[0],task_id:course.course_id+":1:object:job1"},status.tasks[1], {...task("3","running",60,false),run_id:"old"},
      {...task("4","running",60,false),course_key:"other"}];
    await act(async()=>refresh());
    assert.equal(root.findAllByProps({className:"sf-xxt-live-progress"}).length,0,
      "Compact course does not duplicate chapter rings with task bars");
    assert.deepEqual(events.at(-1),[{chapterId:"1",jobId:"job1",title:"任务1",percent:40,state:"running"}]);
    next.tasks[0]={...next.tasks[0],state:"paused",playing_time:120};
    next.paused=true;
    await act(async()=>refresh());
    assert.equal(events.at(-1)[0].percent,40,"pausing cannot regress known local progress");
    next.tasks[0]={...next.tasks[0],state:"running",playing_time:90,server_play_time:300};
    next.paused=false;
    await act(async()=>refresh());
    assert.equal(events.at(-1)[0].percent,50,"server readback provides a valid display baseline");
    assert.equal(events.at(-1)[0].basis,"readback");
    next.tasks[0]={...next.tasks[0],playing_time:95,server_play_time:0};
    await act(async()=>refresh());
    assert.equal(events.at(-1)[0].percent,50,"a missing server sample must not erase the last readback");
    next.running=false;
    next.tasks[0]={...next.tasks[0],state:"stopped",playing_time:240,sent_count:0};
    await act(async()=>refresh());
    assert.deepEqual(events.at(-1),[{chapterId:"1",jobId:"job1",title:"任务1",percent:50,state:"recorded",basis:"readback"}],
      "stopped local progress is still visible without any platform response");
    next.run_id="";
    await act(async()=>refresh());
    assert.equal(events.at(-1)[0].percent,40,"same-course persisted history stays visible after restart");
    next.running=true;
    next.run_id="new-run";
    next.tasks=[{...next.tasks[0],run_id:"new-run",state:"running",playing_time:0,server_play_time:0}];
    await act(async()=>refresh());
    assert.equal(events.at(-1)[0].percent,50);
    assert.equal(events.at(-1)[0].basis,"prior-readback","a new run labels previous server evidence separately");
    next.tasks[0]={...next.tasks[0],server_play_time:60};
    await act(async()=>refresh());
    assert.equal(events.at(-1)[0].percent,10,"a genuine new readback supersedes the prior snapshot");
  }finally{
    if(view)await act(async()=>view.unmount());
    global.window=originalWindow;
  }
});

test("compact task rows show report, observed position, and explicit confirmation separately",async()=>{
  const compactStatus={...status,tasks:[
    {...task("1","running",600,false),server_play_time:300,progress_seen_at:0},
    {...task("2","running",600,false),server_play_time:320,progress_seen_at:2},
    {...task("3","succeeded",600,true),confirmation_source:"readback"}
  ]};
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "react-dom":{createPortal:children=>children},
    "../bridge":{
      friendlyBridgeError:error=>String(error),
      request:async ({operation})=>{
        if(operation==="xuexitong.settings.get")return {playback_speed:1,concurrency:3};
        if(operation==="xuexitong.heartbeat.logs")return {ok:true,events:[]};
        if(operation==="xuexitong.heartbeat.status")return compactStatus;
        throw Error("Unexpected IPC "+operation);
      }
    }
  });
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{course,desktop:true,compact:true,diagnosticsSlot:{}}));});
    const table=view.root.findByProps({className:"sf-task-table sf-xxt-compact-table"});
    const rows=table.findByType("tbody").findAllByType("tr").map(row=>JSON.stringify(row.findAllByType("td").map(cell=>cell.findAllByType("small").map(el=>el.children))));
    assert.match(rows[0],/已上报 · 待核验/);
    assert.match(rows[0],/平台位置 5:00/);
    assert.doesNotMatch(rows[0],/见到变化|平台已判通过/);
    assert.match(rows[1],/平台位置已变化 · 待核验/);
    assert.match(rows[1],/平台位置 5:20/);
    assert.match(rows[2],/平台已判通过/);
    assert.match(rows[2],/只读回查/);
  }finally{
    if(view)await act(async()=>{view.unmount();});
  }
});
