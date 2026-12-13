const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("visible running course checks official totals once per minute and shares overlapping reads",async()=>{
  const oldWindow=global.window,oldDocument=global.document;
  let timer=null,readCount=0,hold=false,fail=false,resolveRead;
  global.window={setInterval(callback,delay){assert.equal(delay,60000);timer=callback;return 1;},
    clearInterval(){timer=null;}};
  global.document={visibilityState:"visible"};
  const chapters=[{id:"42",title:"当前章节",completed:false,locked:false,completion_status:false}];
  const reply=()=>({chapters,progress:{completed:readCount,total:96}});
  const {XuexitongCourseDetailPanel}=load("components/XuexitongPanels.tsx",{"../bridge":{
    friendlyBridgeError:String,request:req=>{
      if(req.operation==="xuexitong.chapter.tasks")return Promise.resolve([]);
      assert.equal(req.operation,"xuexitong.chapters.list");
      assert.equal(req.include_progress,true);
      readCount++;
      if(fail)return Promise.reject(Error("temporary read error"));
      return hold?new Promise(resolve=>{resolveRead=resolve;}):Promise.resolve(reply());
    }
  }});
  const course={platform:"xuexitong",course_id:"9:8:7",title:"课程",progress_percent:null};
  const live={chapterId:"42",title:"当前视频",state:"running",percent:40};
  const samples=[];
  const onCourseProgress=(_courseId,record)=>samples.push(record);
  let view;
  const props=(activity=[],refreshSignal=0)=>({course,desktop:true,liveChapters:activity,refreshSignal,onCourseProgress});
  try{
    await act(async()=>{view=create(React.createElement(XuexitongCourseDetailPanel,props()));});
    assert.equal(readCount,1);
    assert.equal(timer,null,"idle does not poll");
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([live])));});
    assert.equal(typeof timer,"function");
    assert.equal(readCount,1,"starting the timer does not immediately make another request");
    const toggle=()=>view.root.findAllByType("button").find(button=>button.props["aria-controls"]);
    await act(async()=>{toggle().props.onClick();});
    assert.equal(toggle().props["aria-expanded"],true);
    hold=true;
    await act(async()=>{timer();timer();});
    assert.equal(readCount,2,"an in-flight read is not duplicated");
    hold=false;
    await act(async()=>{resolveRead(reply());});
    assert.equal(samples.at(-1).completed,2);
    assert.equal(toggle().props["aria-expanded"],true,"quiet progress check does not close the chapter");
    global.document.visibilityState="hidden";
    await act(async()=>{timer();});
    assert.equal(readCount,2,"hidden windows do not poll");
    global.document.visibilityState="visible";
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([{...live,state:"paused"}])));});
    assert.equal(timer,null);
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([],1)));});
    assert.equal(readCount,3,"settlement does one read without restarting playback");
    assert.equal(toggle().props["aria-expanded"],true);
    await act(async()=>{view.update(React.createElement(XuexitongCourseDetailPanel,props([live],1)));});
    fail=true;
    await act(async()=>{timer();});
    assert.equal(readCount,4);
    assert.equal(samples.at(-1),null,"a failed read never presents an old number as fresh");
    await act(async()=>{timer();});
    assert.equal(readCount,4,"automatic checks stop after an error instead of retrying continuously");
    fail=false;
    const refresh=view.root.findAllByType("button").find(button=>button.props.children==="刷新章节");
    await act(async()=>{refresh.props.onClick();});
    assert.equal(readCount,5);
    await act(async()=>{timer();});
    assert.equal(readCount,6,"a manual success permits normal automatic checks again");
  }finally{
    if(view)await act(async()=>view.unmount());
    if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
    if(oldDocument===undefined)delete global.document;else global.document=oldDocument;
  }
});
