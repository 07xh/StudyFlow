const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
test("activity ring rejects invalid percentages rather than presenting completion",()=>{
 const {ActivityRing}=load("ui/ActivityRing.tsx");
 let view;
 try{
  act(()=>{view=create(React.createElement(ActivityRing,{pct:150}));});
  assert.equal(view.root.findByProps({role:"img"}).props["aria-label"],"暂无进度");
  act(()=>view.update(React.createElement(ActivityRing,{pct:99.999})));
  assert.equal(view.root.findByProps({role:"img"}).props["aria-label"],"99.9%");
  assert.equal(view.root.findAllByProps({className:"sf-check-path"}).length,0);
 }finally{if(view)act(()=>view.unmount());}
});
test("read-only dual track omits unverified or unavailable local progress",()=>{
 const {DualTrackProgressBar}=load("ui/DualTrackProgressBar.tsx");
 let view;
 try{
  act(()=>{view=create(React.createElement(DualTrackProgressBar,{confirmedPct:101,sentPct:20,tone:"readonly",metricLabel:"服务器观看进度"}));});
  assert.equal(view.root.findByProps({role:"img"}).props["aria-label"],"服务器观看进度 —");
  assert.equal(view.root.findAllByProps({className:"sf-track-sent"}).length,0);
  assert.match(JSON.stringify(view.toJSON()),/暂无已核验百分比/);
 }finally{if(view)act(()=>view.unmount());}
});

test("a 100% value awaiting verification never renders the completion check",()=>{
 const {ActivityRing}=load("ui/ActivityRing.tsx");
 let view;
 try{
  act(()=>{view=create(React.createElement(ActivityRing,{pct:100,verifying:true}));});
  assert.equal(view.root.findByProps({role:"img"}).props["aria-label"],"待核验 · 100%");
  assert.equal(view.root.findAllByProps({className:"sf-check-path"}).length,0);
  assert.equal(view.root.findAllByProps({stroke:"var(--sf-warn)"}).length,1);
  act(()=>view.update(React.createElement(ActivityRing,{pct:100,verifying:false})));
  assert.equal(view.root.findAllByProps({className:"sf-check-path"}).length,1);
 }finally{if(view)act(()=>view.unmount());}
});
