const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("third platform chapter UI reuses read-only IPC, filters and avoids redundant reads",async()=>{
  let chapterCalls=0,taskCalls=0,omitTaskPoints=false;
  const request=async message=>{
    if(message.operation==="xuexitong.chapters.list"){
      chapterCalls++;
      return [
        {id:"42",title:"第一节 电路基础",completed:false,locked:false,completion_status:false},
        {id:"43",title:"第二节 交流电",completed:true,locked:false}
      ];
    }
    if(message.operation==="xuexitong.chapter.tasks"){
      assert.equal(message.chapter_id,"42");
      taskCalls++;
      if(omitTaskPoints)return [];
      return [
        {id:"video:1",type:"video",chapter_id:"42",title:"讲解视频",completed:false},
        {id:"document:2",type:"document",chapter_id:"42",title:"实验讲义",completed:true},
        {id:"read:3",type:"read",chapter_id:"42",title:"课后阅读",completed:null}
      ];
    }
    throw new Error("Unexpected mock request: "+message.operation);
  };
  const {XuexitongCourseDetailPanel}=load("components/XuexitongPanels.tsx",{
    "../bridge":{request,friendlyBridgeError:()=> "读取失败"}
  });
  const course={
    platform:"xuexitong",course_id:"9:8:7",title:"电路基础",progress_percent:null
  };
  let view;
  try{
    await act(async()=>{
      view=create(React.createElement(XuexitongCourseDetailPanel,{course,desktop:true}));
    });
    assert.equal(chapterCalls,1);
    const showAllPill=view.root.findAllByType("button").find(node=>
      String(node.props.className||"").includes("sf-record-show-all-pill")
    );
    assert.ok(showAllPill,"unfinished default view offers a pill to expand hidden completed chapters");
    await act(async()=>{showAllPill.props.onClick();});
    const chapterProgress=view.root.findAll(node=>node.props.role==="progressbar"&&node.props["aria-label"]?.endsWith("学习通进度"));
    assert.equal(chapterProgress.length,1,"only a chapter explicitly marked complete receives a full ring");
    assert.equal(chapterProgress[0].props["aria-valuenow"],100);
    assert.ok(view.root.findAll(node=>node.props.role==="img"&&node.props["aria-label"]==="第一节 电路基础未完成，暂无可确认的百分比进度").length===1,
      "an incomplete chapter must not be misrepresented as zero percent");
    const button=label=>view.root.findAllByType("button").find(node=>
      node.props["aria-label"]?.includes(label)
    );
    assert.ok(button("查看任务点"));
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,{
      course,desktop:true,liveChapters:[{chapterId:"42",jobId:"1",title:"讲解视频",percent:40,state:"running"}]
    }));});
    const liveRing=view.root.findByProps({"aria-label":"讲解视频 · 本机任务进度"});
    assert.equal(liveRing.props["aria-valuenow"],40);
    assert.equal(chapterCalls,1);
    const updateLive=async(percent,state)=>act(async()=>view.update(React.createElement(XuexitongCourseDetailPanel,{
      course,desktop:true,liveChapters:[{chapterId:"42",jobId:"1",title:"讲解视频",percent,state}]
    })));
    await updateLive(null,"running");
    const indicator=view.root.findByProps({"aria-label":"讲解视频 · 本机任务进度 · 总时长未知"});
    assert.equal(indicator.props.role,"progressbar");
    assert.equal(indicator.props["aria-valuenow"],undefined);
    assert.equal(indicator.findAllByProps({className:"sf-activity-ring-spinner"}).length,1);
    await updateLive(null,"paused");
    assert.equal(view.root.findAllByProps({className:"sf-activity-ring-spinner"}).length,0);
    await updateLive(40,"running");

    await act(async()=>{button("查看任务点").props.onClick();});
    assert.equal(taskCalls,1);
    const rows=view.root.findAllByType("li").filter(node=>node.props.className?.split(" ").includes("sf-xxt-task-item"));
    assert.equal(rows.length,3);
    const activeRow=rows.find(row=>row.findAllByProps({className:"sf-chapter-detail-link"}).some(link=>link.children.includes("讲解视频")));
    assert.equal(activeRow.findByProps({"aria-label":"讲解视频 · 本机任务进度"}).props["aria-valuenow"],40,
      "the numeric ring belongs to the running video, not the whole chapter");
    for(const row of rows){
      assert.ok(row.props.className.split(" ").includes("sf-record-item"),"uses the same row styling as Zhidao");
      assert.equal(row.findAllByProps({className:"sf-activity-ring"}).length,1);
      const confirmed=row.findAll(node=>node.type==="span"&&node.props.role==="progressbar"&&node.props["aria-label"]?.endsWith("学习通进度"));
      assert.equal(confirmed.length,row.findAllByProps({"aria-label":"实验讲义学习通进度"}).length>0?1:0);
    }
    assert.equal(view.root.findAll(node=>node.props.role==="progressbar"&&node.props["aria-label"]?.endsWith("学习通进度")).length,2,
      "confirmed chapter and confirmed task keep their completed rings");
    const typeSelect=view.root.findAllByType("select").find(node=>
      node.findAllByType("option").some(option=>option.props.value==="video")
    );
    assert.ok(typeSelect);
    await act(async()=>{typeSelect.props.onChange({target:{value:"document"}});});
    assert.equal(view.root.findAllByType("li").filter(node=>node.props.className?.split(" ").includes("sf-xxt-task-item")).length,1);
    await act(async()=>{typeSelect.props.onChange({target:{value:"all"}});});
    const statusSelect=view.root.findAllByType("select").find(node=>
      node.findAllByType("option").some(option=>option.props.value==="unknown")
    );
    await act(async()=>{statusSelect.props.onChange({target:{value:"unknown"}});});
    assert.equal(view.root.findAllByType("li").filter(node=>node.props.className?.split(" ").includes("sf-xxt-task-item")).length,1);
    assert.match(JSON.stringify(view.toJSON()),/待核验/);
    await act(async()=>{button("收起任务点").props.onClick();});
    await act(async()=>{button("查看任务点").props.onClick();});
    assert.equal(taskCalls,1,"reopening a chapter should reuse recent server metadata");
    const refresh=view.root.findAllByType("button").find(node=>
      node.props.children==="刷新章节"
    );
    omitTaskPoints=true;
    await act(async()=>{refresh.props.onClick();});
    assert.equal(chapterCalls,2);
    await act(async()=>{button("查看任务点").props.onClick();});
    assert.equal(taskCalls,2,"explicit refresh invalidates previous task metadata");
    assert.match(JSON.stringify(view.toJSON()),/本章节未返回可识别的任务点/);
    assert.equal(view.root.findByProps({"aria-label":"讲解视频 · 本机任务进度"}).props["aria-valuenow"],40,
      "a real local sample remains on the chapter when no task point is returned");
  }finally{
    if(view)await act(async()=>{view.unmount();});
  }
});

test("hung task recheck releases the drawer and shows timeout without changing prior evidence",async(t)=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  let calls=0, finishLate;
  function Drawer(){return null;}
  const {XuexitongCourseDetailPanel}=load("components/XuexitongPanels.tsx",{
    "../ui/ChapterDetailDrawer":{ChapterDetailDrawer:Drawer},
    "../bridge":{friendlyBridgeError:String,request:async({operation})=>{
      if(operation==="xuexitong.chapters.list")return [{id:"42",title:"第一节",completed:false,locked:false}];
      if(operation!=="xuexitong.chapter.tasks")throw Error(operation);
      if(++calls===1)return [{id:"v1",type:"video",chapter_id:"42",title:"视频",completed:null}];
      return new Promise(resolve=>{finishLate=resolve;});
    }}
  });
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongCourseDetailPanel,
      {course:{platform:"xuexitong",course_id:"9:8:7",title:"测试课程"},desktop:true}));});
    await act(async()=>view.root.findByProps({"aria-label":"第一节：查看任务点"}).props.onClick());
    await act(async()=>view.root.findByProps({className:"sf-chapter-detail-link"}).props.onClick());
    const drawer=()=>view.root.findByType(Drawer).props;
    await act(async()=>{void drawer().onRecheck("v1");});
    assert.equal(drawer().recheckBusy,true);
    await act(async()=>t.mock.timers.tick(25000));
    assert.equal(drawer().recheckBusy,false);
    assert.match(drawer().recheckFeedback?.text??"",/超时/);
    assert.equal(drawer().item.verified,false);
    await act(async()=>finishLate([{id:"v1",type:"video",chapter_id:"42",title:"视频",completed:true}]));
    assert.equal(drawer().item.verified,false,"a late result cannot overwrite the displayed evidence");
  }finally{
    if(view)await act(async()=>view.unmount());
  }
});
