const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("official totals are checked on entry, explicit refresh, and settlement, never by a timer",async()=>{
  const oldWindow=global.window;
  let reads=0,timerCalls=0,hold=false,resolveRead;
  global.window={setInterval(){timerCalls++;return 1;},clearInterval(){}};
  const chapters=[{id:"42",title:"当前章节",completed:false,locked:false,completion_status:false}];
  const reply=()=>({chapters,progress:{completed:reads,total:96}});
  const {XuexitongCourseDetailPanel}=load("components/XuexitongPanels.tsx",{"../bridge":{
    friendlyBridgeError:String,request:req=>{
      if(req.operation==="xuexitong.chapter.tasks")return Promise.resolve([]);
      assert.equal(req.operation,"xuexitong.chapters.list");
      assert.equal(req.include_progress,true);
      reads++;
      return hold?new Promise(resolve=>{resolveRead=resolve;}):Promise.resolve(reply());
    }
  }});
  const course={platform:"xuexitong",course_id:"9:8:7",title:"课程",progress_percent:null};
  const current={chapterId:"42",title:"当前视频",state:"running",percent:40};
  const samples=[];
  const onCourseProgress=(_courseId,record)=>samples.push(record);
  const props=(liveChapters=[],refreshSignal=0)=>({course,desktop:true,liveChapters,refreshSignal,onCourseProgress});
  let view;
  try{
    await act(async()=>{view=create(React.createElement(XuexitongCourseDetailPanel,props()));});
    assert.equal(reads,1);
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([current])));});
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([{...current,percent:44}])));});
    assert.equal(timerCalls,0,"live local percentages must not start a platform check timer");
    assert.equal(reads,1);
    const toggle=()=>view.root.findAllByType("button").find(button=>button.props["aria-controls"]);
    await act(async()=>{toggle().props.onClick();});
    assert.equal(toggle().props["aria-expanded"],true);
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([],1)));});
    assert.equal(reads,2);
    assert.equal(samples.at(-1).completed,2);
    assert.equal(toggle().props["aria-expanded"],true,"settlement must not close the chapter");
    const refresh=view.root.findAllByType("button").find(button=>button.props.children==="刷新章节");
    hold=true;
    await act(async()=>{refresh.props.onClick();});
    assert.equal(reads,3);
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([],2)));});
    assert.equal(reads,3,"settlement waits for the manual in-flight read");
    hold=false;
    await act(async()=>{resolveRead(reply());});
    assert.equal(reads,4,"a single final read follows an in-flight pre-settlement sample");
    assert.equal(samples.at(-1).completed,4);
  }finally{
    if(view)await act(async()=>view.unmount());
    if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
  }
});
