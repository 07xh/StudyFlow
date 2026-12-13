const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const course={platform:"xuexitong",course_id:"course-1",title:"测试课程"};
const settings={playback_speed:1,concurrency:2,skip_completed:true,verify_after_run:true};

function setup(){
  const state={paused:false};
  const calls=[];
  const bridge={
    friendlyBridgeError:error=>String(error),
    request:async({operation})=>{
      calls.push(operation);
      if(operation==="xuexitong.settings.get")return settings;
      if(operation==="xuexitong.heartbeat.logs")return {ok:true,events:[]};
      if(operation==="xuexitong.heartbeat.status")return {
        ok:true,running:true,paused:state.paused,preparing:false,preparation_error:"",
        run_id:"run-1",course_key:course.course_id,
        config:{speed:1,jobs:2,instant_complete:false,randomize_interval:false},
        task_count:0,tasks:[],heartbeats:{sent:0,server_confirmed:0},
        queue_controls:{pause:!state.paused,resume:state.paused,stop:true},
        queue:{total_chapters:1,active_chapters:1,paused_chapters:state.paused?1:0,
          queued_chapters:0,pending_tasks:0,running_tasks:state.paused?0:1}
      };
      if(operation==="xuexitong.heartbeat.pause"){state.paused=true;return {ok:true};}
      if(operation==="xuexitong.heartbeat.resume"){state.paused=false;return {ok:true};}
      if(operation==="xuexitong.heartbeat.stop")return {ok:true};
      throw new Error("Unexpected IPC "+operation);
    }
  };
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "../bridge":bridge,
    "react-dom":{createPortal:children=>children}
  });
  return {XuexitongHeartbeatPanel,calls};
}

const button=(view,label)=>view.root.findAllByType("button")
  .find(node=>[node.props.children].flat().includes(label));

test("ported course header exposes pause, resume and stop without changing runtime actions",async()=>{
  const {XuexitongHeartbeatPanel,calls}=setup();
  let view;
  try{
    await act(async()=>{
      view=create(React.createElement(XuexitongHeartbeatPanel,{
        course,desktop:true,headerActionSlot:{}
      }));
    });
    assert.ok(button(view,"暂停本课"),"running course exposes pause in the header");
    assert.ok(button(view,"停止本课"),"running course exposes stop in the header");
    for(const label of ["暂停本课","停止本课"]){
      const icon=button(view,label).findByType("svg");
      assert.equal(icon.props["aria-hidden"],true);
    }
    assert.equal(button(view,"继续本课"),undefined);

    await act(async()=>{
      button(view,"暂停本课").props.onClick();
      await new Promise(resolve=>setTimeout(resolve,0));
    });
    assert.ok(calls.includes("xuexitong.heartbeat.pause"));
    assert.ok(button(view,"继续本课"),"paused course exposes resume in the header");
    assert.ok(button(view,"停止本课"),"stop remains available while paused");

    await act(async()=>{
      button(view,"继续本课").props.onClick();
      await new Promise(resolve=>setTimeout(resolve,0));
    });
    assert.ok(calls.includes("xuexitong.heartbeat.resume"));
    assert.ok(button(view,"暂停本课"),"resumed course exposes pause again");
  }finally{
    if(view)await act(async()=>{view.unmount();});
  }
});
