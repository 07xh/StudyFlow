const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("QR login shows the first-party code and requires local account acceptance",async()=>{
  const original=global.window;
  let poll;
  global.window={setInterval(fn){poll=fn;return 1;},clearInterval(){}};
  const operations=[];
  let connected=0;
  const {XuexitongQrPanel}=load("components/XuexitongQrPanel.tsx",{"../bridge":{
    request:async({operation})=>{
      operations.push(operation);
      if(operation==="xuexitong.qr.start")return {stage:"ready",image:"data:image/jpeg;base64,AAAA"};
      if(operation==="xuexitong.qr.status")return {stage:"approved",image:null};
      if(operation==="xuexitong.qr.accept")return {stage:"verified",image:null};
      throw Error(operation);
    }
  }});
  let view;
  const action=label=>view.root.findAllByType("button").find(b=>[b.props.children].flat().includes(label));
  try{
    await act(async()=>{view=create(React.createElement(XuexitongQrPanel,{desktop:true,onVerified:()=>connected++}));});
    assert.deepEqual(operations,[],"opening the panel does not start an attempt");
    await act(async()=>action("生成二维码").props.onClick());
    assert.equal(view.root.findByType("img").props.alt,"本次学习通登录二维码");
    await act(async()=>poll());
    assert.equal(view.root.findAllByType("img").length,0);
    assert.equal(connected,0,"phone confirmation does not automatically replace another account");
    await act(async()=>action("使用此账号").props.onClick());
    assert.equal(connected,1);
    assert.deepEqual(operations,["xuexitong.qr.start","xuexitong.qr.status","xuexitong.qr.accept"]);
  }finally{
    if(view)await act(async()=>view.unmount());
    global.window=original;
  }
});
