const test=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {act,create}=require('react-test-renderer');
const load=require('./helpers/load.cjs');

const courseId='1001';
const identity='b'.repeat(64);
const unknown=(i)=>({id:String(i),verified_at:null,progress_percent:null,server_completed:null});
const complete=(i)=>({id:String(i),verified_at:'2026-12-12T08:10:00Z',progress_percent:100,server_completed:true});
const incomplete=(i)=>({...complete(i),progress_percent:42,server_completed:false});
const rows=(offset,row,count=8)=>Array.from({length:count},(_,i)=>row(offset+i));
const page=(offset,items,total,next=offset+items.length<total?offset+items.length:null)=>({
 course_id:courseId,offset,items,total,next_offset:next,
});

async function runRecovery(detail,{identityAt=()=>identity,scopeAt=()=>courseId,cloudCourse=courseId}={}){
 const oldWindow=global.window;
 const listeners=new Map();
 const record={version:1,platform:'yuketang',runId:'rain-1',startedAt:Date.now(),courseId:null,
  classroomId:courseId,universityId:'20',sessionMarker:identity,yuketangOptions:{}};
 let raw=JSON.stringify([record]),view,launches=0,identities=0,scopes=0;
 const offsets=[];
 global.window={
  addEventListener(name,fn){listeners.set(name,fn);},
  removeEventListener(name){listeners.delete(name);},
  dispatchEvent(event){listeners.get(event.type)?.();},
  localStorage:{getItem(){return raw;},setItem(_,value){raw=value;}},
 };
 const {TaskRecoveryPanel}=load('taskRecovery.tsx',{
  'legacyPlayback.ts':{
   validateOriginalOptions:()=>true,
   getLegacyStatus:async()=>({state:'exited',run_id:'rain-1',exit_code:0}),
   startLegacy:async(...args)=>{
    assert.equal(args[0],'yuketang');launches++;return {state:'running',run_id:'rain-2'};
   },
  },
  'bridge.ts':{request:async args=>{
   switch(args.operation){
    case 'yuketang.scope.get':
     return {classroom_id:scopeAt(++scopes),university_id:'20',has_session:true};
    case 'yuketang.session.marker':return {marker:identityAt(++identities)};
    case 'courses.list':return [{platform:'yuketang',course_id:cloudCourse}];
    case 'yuketang.course.detail':
     assert.equal(args.course_id,courseId);assert.equal(args.limit,8);
     offsets.push(args.offset);return detail(args.offset);
    default:throw Error('Unexpected operation');
   }
  }},
 });
 try{
  await act(async()=>{view=create(React.createElement(TaskRecoveryPanel,{
   desktop:true,consentAccepted:true,visible:true,tasks:[],loading:false,
   connected:{zhidao:false,yuketang:true},courses:[],onRefresh:async()=>{},
  }));});
  await act(async()=>{view.root.findAllByType('button')[0].props.onClick();});
  return {messages:JSON.stringify(view.toJSON()),records:JSON.parse(raw),launches,offsets};
 }finally{
  if(view)await act(async()=>{view.unmount();});
  if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
 }
}

test('Rain recovery uses independently verified incomplete evidence beyond the first page',async()=>{
 const r=await runRecovery(offset=>offset===0?page(0,rows(0,unknown),9):page(8,[incomplete(8)],9));
 assert.deepEqual(r.offsets,[0,8]);
 assert.equal(r.launches,1);assert.equal(r.records[0].runId,'rain-2');
});

test('Rain recovery dismisses only after all videos on all pages are independently complete',async()=>{
 const r=await runRecovery(offset=>offset===0?page(0,rows(0,complete),9):page(8,[complete(8)],9));
 assert.deepEqual(r.offsets,[0,8]);
 assert.equal(r.launches,0);assert.deepEqual(r.records,[]);
 assert.match(r.messages,/已全部完成，无需恢复/);
});

test('Rain recovery does not relaunch or dismiss from an exit code or partial completion',async()=>{
 const r=await runRecovery(offset=>offset===0?page(0,rows(0,unknown),9):page(8,[complete(8)],9));
 assert.deepEqual(r.offsets,[0,8]);assert.equal(r.launches,0);assert.equal(r.records[0].runId,'rain-1');
 assert.match(r.messages,/服务器进度未核验成功/);
});

test('Rain recovery rejects wrong pages, uncontrolled cursors, and changed course identity',async()=>{
 const faults=[
  {...page(0,rows(0,incomplete),9),course_id:'999'},
  {...page(0,rows(0,incomplete),9),offset:1},
  page(0,rows(0,incomplete),9,0),
  page(0,rows(0,incomplete),9,5001),
  page(0,rows(0,i=>incomplete(0)),9),
 ];
 for(const bad of faults){
  const r=await runRecovery(()=>bad);
  assert.deepEqual(r.offsets,[0]);assert.equal(r.launches,0);assert.equal(r.records.length,1);
 }
 const changed=await runRecovery(()=>page(0,[incomplete(0)],1),{cloudCourse:'999'});
 assert.equal(changed.launches,0);assert.deepEqual(changed.offsets,[]);
});

test('Rain recovery rechecks both account and classroom before acting on verified playback evidence',async()=>{
 const r=await runRecovery(()=>page(0,[incomplete(0)],1),{identityAt:n=>n===1?identity:'c'.repeat(64)});
 assert.equal(r.launches,0);assert.equal(r.records[0].runId,'rain-1');
 const s=await runRecovery(()=>page(0,[complete(0)],1),{scopeAt:n=>n===1?courseId:'999'});
 assert.equal(s.launches,0);assert.equal(s.records[0].runId,'rain-1');
});

test('Rain recovery evidence scan has a fixed page budget and never assumes the remaining videos complete',async()=>{
 const r=await runRecovery(offset=>page(offset,rows(offset,complete),48));
 assert.deepEqual(r.offsets,[0,8,16,24]);assert.equal(r.launches,0);assert.equal(r.records.length,1);
 assert.match(r.messages,/只核验到部分视频.*恢复记录已保留/);
});
