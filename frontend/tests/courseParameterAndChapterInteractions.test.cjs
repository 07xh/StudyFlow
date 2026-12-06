const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

function drawerStub(){
  return {
    ChapterDetailDrawer:({item,onRecheck,recheckBusy})=>item
      ?React.createElement("div",{
        id:"chapter-drawer",
        "data-status":item.status,
        "data-verified":item.verified,
        "data-verification-label":item.verificationLabel,
        "data-evidence-label":item.evidenceLabel,
        "data-scope":item.scopeLabel
      },React.createElement("button",{
        id:"recheck",disabled:recheckBusy,onClick:()=>onRecheck(item.id)
      },item.recheckLabel||"复核本节"))
      :null
  };
}
const ringStub={ActivityRing:({pct})=>React.createElement("span",null,pct===null?"未提供百分比":String(pct))};

test("shared parameter preset control exposes the active choice and invokes the selected preset",async()=>{
  const {CourseParameterPresets}=load("ui/CourseParameterPresets.tsx");
  let selected="";
  let view;
  await act(async()=>{
    view=create(React.createElement(CourseParameterPresets,{
      presets:[
        {id:"single",label:"单路",description:"单路执行"},
        {id:"dual",label:"双路",description:"双路执行"}
      ],
      activeId:"single",
      onSelect:id=>{selected=id;},
      description:"快捷调整并发",
      disabled:false
    }));
  });
  const buttons=view.root.findAllByType("button");
  assert.equal(buttons.length,2);
  assert.equal(buttons[0].props["aria-pressed"],true);
  assert.equal(buttons[1].props["aria-pressed"],false);
  await act(async()=>{buttons[1].props.onClick();});
  assert.equal(selected,"dual");
  act(()=>view.unmount());
});

test("Xuexitong chapter drawer reflects page evidence and re-reads only the selected chapter tasks",async()=>{
  let taskReads=0;
  const request=async message=>{
    if(message.operation==="xuexitong.chapters.list")return [
      {id:"chapter-1",title:"第一章",completed:false,locked:false}
    ];
    if(message.operation==="xuexitong.chapter.tasks"){
      assert.equal(message.course_id,"xxt-course");
      assert.equal(message.chapter_id,"chapter-1");
      taskReads++;
      return [{
        id:"task-1",type:"video",chapter_id:"chapter-1",title:"第一节视频",
        completed:taskReads===1?false:true
      }];
    }
    throw new Error("Unexpected request: "+message.operation);
  };
  const {XuexitongCourseDetailPanel}=load("components/XuexitongPanels.tsx",{
    "../bridge":{request,friendlyBridgeError:error=>String(error)},
    "../ui/ChapterDetailDrawer":drawerStub(),
    "../ui/ActivityRing":ringStub
  });
  const course={platform:"xuexitong",course_id:"xxt-course",title:"学习通课程",progress_percent:null};
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongCourseDetailPanel,{course,desktop:true}));});
    const chapter=view.root.findAllByType("button").find(node=>
      String(node.props["aria-label"]||"").includes("查看任务点"));
    assert.ok(chapter);
    await act(async()=>{chapter.props.onClick();});
    const task=view.root.findAllByType("button").find(node=>node.props.className==="sf-chapter-detail-link");
    assert.ok(task);
    await act(async()=>{task.props.onClick();});
    let drawer=view.root.findByProps({id:"chapter-drawer"});
    assert.equal(drawer.props["data-status"],"queued");
    assert.equal(drawer.props["data-verified"],true);
    assert.equal(drawer.props["data-verification-label"],"页面状态已读取");
    assert.equal(drawer.props["data-scope"],"当前课程 · 当前章节任务");
    await act(async()=>{view.root.findByProps({id:"recheck"}).props.onClick();});
    assert.equal(taskReads,2);
    drawer=view.root.findByProps({id:"chapter-drawer"});
    assert.equal(drawer.props["data-status"],"done");
    assert.equal(drawer.props["data-evidence-label"],"学习通页面标记已完成");
  }finally{
    if(view)await act(async()=>view.unmount());
  }
});

test("UCampus unit and task drawers keep server pass evidence read-only and support targeted re-read",async()=>{
  let taskReads=0;
  const request=async message=>{
    if(message.operation==="ucampus.units.list")return [
      {id:"unit-1",title:"第一单元",completed:false}
    ];
    if(message.operation==="ucampus.unit.tasks"){
      assert.equal(message.course_id,"uc-course");
      assert.equal(message.unit_id,"unit-1");
      taskReads++;
      return [{
        id:"task-1",unit_id:"unit-1",title:"单元练习",type:"task",required:true,
        completed:taskReads===1?false:true
      }];
    }
    throw new Error("Unexpected request: "+message.operation);
  };
  const {UCampusCourseDetailPanel}=load("components/UCampusCourseDetailPanel.tsx",{
    "../bridge":{request,friendlyBridgeError:error=>String(error)},
    "../ui/ChapterDetailDrawer":drawerStub(),
    "../ui/ActivityRing":ringStub
  });
  const course={platform:"ucampus",course_id:"uc-course",title:"U校园课程",progress_percent:null};
  let view;
  try{
    await act(async()=>{view=create(React.createElement(UCampusCourseDetailPanel,{course,desktop:true}));});
    assert.match(JSON.stringify(view.toJSON()),/未通过/);
    const unit=view.root.findAllByType("button").find(node=>
      String(node.props["aria-label"]||"").includes("查看任务"));
    assert.ok(unit);
    await act(async()=>{unit.props.onClick();});
    const task=view.root.findAllByType("button").find(node=>node.props.className==="sf-chapter-detail-link");
    assert.ok(task);
    await act(async()=>{task.props.onClick();});
    let drawer=view.root.findByProps({id:"chapter-drawer"});
    assert.equal(drawer.props["data-status"],"queued");
    assert.equal(drawer.props["data-verified"],true);
    assert.equal(drawer.props["data-verification-label"],"服务器状态已返回");
    assert.equal(drawer.props["data-scope"],"只读目录 · 当前单元任务");
    await act(async()=>{view.root.findByProps({id:"recheck"}).props.onClick();});
    assert.equal(taskReads,2);
    drawer=view.root.findByProps({id:"chapter-drawer"});
    assert.equal(drawer.props["data-status"],"done");
    assert.equal(drawer.props["data-evidence-label"],"服务器标记已通过");
  }finally{
    if(view)await act(async()=>view.unmount());
  }
});
test("Xuexitong course parameter drafts reset to the latest global preset when switching courses",async()=>{
  let settingsReads=0;
  const request=async message=>{
    if(message.operation==="xuexitong.settings.get"){
      settingsReads++;
      return settingsReads===1
        ?{playback_speed:1,concurrency:2,skip_completed:true,verify_after_run:true}
        :{playback_speed:1.25,concurrency:3,skip_completed:true,verify_after_run:true};
    }
    if(message.operation==="xuexitong.heartbeat.status"){
      return {ok:true,running:false,paused:false,run_id:"",course_key:message.course_id,
        config:{speed:1,jobs:2,instant_complete:false,randomize_interval:false},
        task_count:0,heartbeats:{sent:0,server_confirmed:0},
        queue_controls:{pause:false,resume:false,stop:false},tasks:[]};
    }
    if(message.operation==="xuexitong.heartbeat.logs")return {ok:true,events:[]};
    throw new Error("Unexpected request: "+message.operation);
  };
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "../bridge":{request,friendlyBridgeError:error=>String(error)},
    "../ui/SettingsDialog":{SettingsDialog:({children})=>React.createElement("section",null,children)}
  });
  const makeCourse=id=>({platform:"xuexitong",course_id:id,title:"课程 "+id,progress_percent:null});
  const buttonText=node=>React.Children.toArray(node.props.children).join("");
  let view;
  try{
    await act(async()=>{
      view=create(React.createElement(XuexitongHeartbeatPanel,{
        course:makeCourse("course-a"),desktop:true,parametersOpen:true,onParametersClose:()=>{}
      }));
    });
    const fourLane=view.root.findAllByType("button").find(node=>node.props.children==="四路 · 1.5×");
    assert.ok(fourLane);
    await act(async()=>{fourLane.props.onClick();});
    assert.equal(view.root.findByProps({id:"sf-course-speed"}).props.value,1.5);
    assert.equal(view.root.findAllByType("button").find(node=>buttonText(node)==="4 路").props["aria-pressed"],true);
    await act(async()=>{
      view.update(React.createElement(XuexitongHeartbeatPanel,{
        course:makeCourse("course-b"),desktop:true,parametersOpen:true,onParametersClose:()=>{}
      }));
    });
    assert.equal(settingsReads,2);
    assert.equal(view.root.findByProps({id:"sf-course-speed"}).props.value,1.25);
    assert.equal(view.root.findAllByType("button").find(node=>buttonText(node)==="3 路").props["aria-pressed"],true);
    assert.equal(view.root.findAllByType("button").find(node=>node.props.children==="4 路").props["aria-pressed"],false);
  }finally{
    if(view)await act(async()=>view.unmount());
  }
});
