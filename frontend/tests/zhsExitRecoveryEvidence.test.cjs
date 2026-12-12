const test=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {act,create}=require('react-test-renderer');
const load=require('./helpers/load.cjs');

test('ZHS recovery keeps unverified local intent and dismisses only after a fresh full result, never relaunching in either case',async()=>{
 const oldWindow=global.window;
 const key='a'.repeat(64);
 const record={version:1,platform:'zhidao',runId:'zhs-1',startedAt:Date.now(),courseId:key,zhsOptions:{completion_threshold:null}};
 let raw=JSON.stringify([record]);
 const listeners=new Map();
 global.window={
  addEventListener(name,fn){listeners.set(name,fn);},
  removeEventListener(name){listeners.delete(name);},
  dispatchEvent(event){listeners.get(event.type)?.();},
  localStorage:{getItem(){return raw;},setItem(_,value){raw=value;}}
 };
 let verified=false,calls=0,launches=0;
 const {TaskRecoveryPanel}=load('taskRecovery.tsx',{
  'legacyPlayback.ts':{
   validateZhsOptions:()=>true,
   getLegacyStatus:async()=>({state:'exited',run_id:'zhs-1',exit_code:0}),
   startLegacy:async()=>{launches++;throw Error('must not launch');}
  },
  'bridge.ts':{request:async args=>{
   assert.equal(args.operation,'zhidao.progress.verify');
   assert.equal(args.course_key,key);
   calls++;
   return {courses:[{platform:'zhidao',course_id:key,progress_percent:100,
                    progress_evidence:verified?'server_verified':'local',
                    verified_at:verified?'2026-12-12T08:10:00Z':null}]};
  }}
 });
 let view;
 try{
  await act(async()=>{view=create(React.createElement(TaskRecoveryPanel,{
   desktop:true,consentAccepted:true,visible:true,tasks:[],loading:false,
   connected:{zhidao:true,yuketang:false},courses:[{platform:'zhidao',course_id:key,title:'测试'}],
   onRefresh:async()=>{}
  }));});
  const check=()=>view.root.findAllByType('button')[0].props.onClick();
  await act(async()=>{check();});
  assert.equal(JSON.parse(raw).length,1);
  assert.match(JSON.stringify(view.toJSON()),/服务器进度未核验成功/);
  verified=true;
  await act(async()=>{check();});
  assert.deepEqual(JSON.parse(raw),[]);
  assert.equal(view.root.findAllByType('button').length,0);
  assert.match(JSON.stringify(view.toJSON()),/课程记录显示已全部完成/);
  assert.equal(calls,2);
  assert.equal(launches,0);
 }finally{
  if(view)await act(async()=>{view.unmount();});
  if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
 }
});
