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
test("Yuketang drawer uses the original safe/balanced scene presets and segmented parameter controls",async()=>{
  const defaults={
    video_speed:1.5,heartbeat_interval:5,max_concurrent_videos:3,completion_threshold:90,
    skip_completed:true,use_concurrent:true,test_mode:false,test_video_count:5,
    auto_richtext:false,debug:false,richtext_stay_seconds:3,richtext_skip_delay:1
  };
  const request=async message=>{
    if(message.operation==="yuketang.settings.get")return {...defaults};
    if(message.operation==="yuketang.scope.get")
      return {has_session:true,has_sign:true,classroom_id:"123",university_id:"456"};
    throw new Error("Unexpected operation: "+message.operation);
  };
  const {YuketangTaskArea}=load("components/YuketangTaskArea.tsx",{
    "../bridge":{request,friendlyBridgeError:error=>String(error)},
    "../legacyPlayback":{
      originalYktDefaults:defaults,
      validateOriginalOptions:()=>true,
      readYuketangCourseThreshold:()=>null,
      saveYuketangCourseThreshold:()=>{}
    },
    "./LegacyPlaybackPanel":{LegacyPlaybackPanel:()=>null}
  });
  const textOf=node=>React.Children.toArray(node.props.children).join("");
  let view;
  try{
    await act(async()=>{view=create(React.createElement(YuketangTaskArea,{
      courses:[],desktop:true,connected:true,view:"settings"
    }));});
    let buttons=view.root.findAllByType("button");
    const safe=buttons.find(node=>textOf(node)==="保守稳妥");
    const balanced=buttons.find(node=>textOf(node)==="平衡效率");
    const custom=buttons.find(node=>textOf(node)==="自定义"&&node.props.disabled);
    assert.ok(safe&&balanced&&custom);
    assert.equal(custom.props["aria-pressed"],true,
      "existing 1.5x / 3-lane platform defaults are shown as custom, not mislabelled as a prototype preset");
    await act(async()=>{safe.props.onClick();});
    let speed=view.root.findAllByType("input").find(node=>node.props.min===0.1&&node.props.max===4);
    let concurrency=view.root.findAllByType("input").find(node=>node.props.min===1&&node.props.max===32);
    let heartbeat=view.root.findAllByType("input").find(node=>node.props.min===1&&node.props.max===120);
    assert.equal(speed.props.value,1.5);
    assert.equal(concurrency.props.value,2);
    assert.equal(heartbeat.props.value,5);
    buttons=view.root.findAllByType("button");
    assert.equal(buttons.find(node=>textOf(node)==="保守稳妥").props["aria-pressed"],true);
    await act(async()=>{balanced.props.onClick();});
    speed=view.root.findAllByType("input").find(node=>node.props.min===0.1&&node.props.max===4);
    concurrency=view.root.findAllByType("input").find(node=>node.props.min===1&&node.props.max===32);
    assert.equal(speed.props.value,2);
    assert.equal(concurrency.props.value,3);
    assert.equal(view.root.findAllByProps({"aria-label":"视频倍速快捷值"}).length,1);
    assert.equal(view.root.findAllByProps({"aria-label":"并发数量快捷值"}).length,1);
    assert.equal(view.root.findAllByProps({"aria-label":"当前课堂执行阈值"}).length,1);
  }finally{
    if(view)await act(async()=>view.unmount());
  }
});

test("Xuexitong parameter drawer matches 2.0.30 controls and passes saved verification options to the runner",async()=>{
  const requests=[];
  let settings={playback_speed:1,concurrency:2,skip_completed:true,verify_after_run:true};
  const request=async message=>{
    requests.push(message);
    if(message.operation==="xuexitong.settings.get")return {...settings};
    if(message.operation==="xuexitong.settings.save"){settings={...message.settings};return {...settings};}
    if(message.operation==="xuexitong.heartbeat.status")return {
      ok:true,running:false,paused:false,run_id:"",course_key:message.course_id,
      config:{speed:1,jobs:2,randomize_interval:false},
      task_count:0,heartbeats:{sent:0,server_confirmed:0},
      queue_controls:{pause:false,resume:false,stop:false},tasks:[]
    };
    if(message.operation==="xuexitong.heartbeat.logs")return {ok:true,events:[]};
    if(message.operation==="xuexitong.heartbeat.start")return {ok:true,run_id:"run-1"};
    throw new Error("Unexpected operation: "+message.operation);
  };
  const {XuexitongHeartbeatPanel}=load("components/XuexitongHeartbeatPanel.tsx",{
    "../bridge":{request,friendlyBridgeError:error=>String(error)},
    "../ui/SettingsDialog":{SettingsDialog:({children})=>React.createElement("section",null,children)}
  });
  const course={platform:"xuexitong",course_id:"course-a",title:"学习通课程",progress_percent:null};
  const textOf=node=>React.Children.toArray(node.props.children).join("");
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongHeartbeatPanel,{
      course,desktop:true,parametersOpen:true,onParametersClose:()=>{}
    }));});
    const buttons=view.root.findAllByType("button");
    assert.ok(buttons.some(node=>textOf(node)==="1 路"));
    assert.ok(buttons.some(node=>textOf(node)==="4 路"));
    assert.ok(buttons.some(node=>textOf(node)==="仅视频"));
    assert.ok(buttons.some(node=>textOf(node)==="仅音频"));
    assert.equal(buttons.some(node=>textOf(node)==="四路 · 1.5×"),false);
    const speed=view.root.findByProps({id:"sf-course-speed"});
    await act(async()=>{speed.props.onChange({target:{value:"1.5"}});});
    await act(async()=>{view.root.findAllByType("button").find(node=>textOf(node)==="3 路").props.onClick();});
    const checks=view.root.findAllByType("input").filter(node=>node.props.type==="checkbox");
    assert.equal(checks.length,3);
    await act(async()=>{checks[0].props.onChange({currentTarget:{checked:true}});});
    await act(async()=>{checks[1].props.onChange({currentTarget:{checked:false}});});
    await act(async()=>{checks[2].props.onChange({currentTarget:{checked:false}});});
    const start=view.root.findAllByType("button").find(node=>[node.props.children].flat().includes("启动任务"));
    await act(async()=>{start.props.onClick();});
    const saved=requests.filter(message=>message.operation==="xuexitong.settings.save").at(-1);
    assert.deepEqual(saved.settings,{
      playback_speed:1.5,concurrency:3,skip_completed:false,verify_after_run:false
    });
    const launched=requests.filter(message=>message.operation==="xuexitong.heartbeat.start").at(-1);
    assert.equal(launched.settings.skip_completed,false);
    assert.equal(launched.settings.verify_after_run,false);
    assert.equal(launched.speed,1.5);
    assert.equal(launched.jobs,3);
    assert.equal(launched.instant_complete,true);
  }finally{
    if(view)await act(async()=>view.unmount());
  }
});
