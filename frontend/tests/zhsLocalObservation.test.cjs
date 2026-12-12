const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=require('./helpers/load.cjs');

const sample={platform:'zhidao',state:'running',run_id:'r1',course_id:'c1',zhs_stale:false,
 zhs_progress:{resource_index:1,resource_kind:'video',video_segment_percent:25}};
const precise=()=>load('zhsLocalObservation.ts');
function repeat(api,status,secs=30){
 let tracks=new Map();
 for(let ms=0;ms<=secs*1000;ms+=2000)tracks=api.observeZhsPosition(tracks,status,ms);
 return tracks;
}

test('repeated fresh snapshots are not position changes; new position, resource or run resets',()=>{
 const api=precise();
 const tracks=repeat(api,sample);
 const key=api.zhsSingleObservationKey(sample);
 assert.equal(tracks.get(key).unchanged,true);
 assert.equal(api.observeZhsPosition(tracks,{...sample,zhs_progress:{...sample.zhs_progress,video_segment_percent:25.1}},32000).get(key).unchanged,false);
 const other={...sample,zhs_progress:{...sample.zhs_progress,resource_index:2}};
 const anotherRun={...sample,run_id:'r2'};
 for(const obj of [other,anotherRun]){
  const next=api.observeZhsPosition(tracks,obj,32000);
  assert.equal(next.has(key),false);
  assert.equal(next.get(api.zhsSingleObservationKey(obj)).unchanged,false);
 }
});

test('stale, absent or interrupted observations and regressed clock cannot stretch observation duration',()=>{
 const api=precise();
 const tracks=repeat(api,sample,28);
 const key=api.zhsSingleObservationKey(sample);
 for(const status of [null,{...sample,zhs_stale:true},{...sample,zhs_progress:null},{...sample,state:'stopped'},{
   ...sample,zhs_progress:{...sample.zhs_progress,video_segment_percent:100}
 }])assert.equal(api.observeZhsPosition(tracks,status,30000).size,0);
 for(const now of [1000,80000,Number.NaN]){
  const next=api.observeZhsPosition(tracks,sample,now);
  assert.equal(Boolean(next.get(key)?.unchanged),false);
 }
});

test('queued video positions are independent and pause/answering remove their comparison baseline',()=>{
 const api=precise();
 const task=(id,percent)=>({task_id:id,state:'running',kind:'video',percent,stale:false,playback_phase:'playing'});
 const q=tasks=>({...sample,zhs_queue:{tasks,stale:false}});
 const base=q([task('one',12),task('two',45)]);
 const tracks=repeat(api,base);
 const one=api.zhsQueueObservationKey(base,'one');
 const two=api.zhsQueueObservationKey(base,'two');
 assert.equal(tracks.get(one).unchanged,true);
 const next=api.observeZhsPosition(tracks,q([{...task('one',12),playback_phase:'paused'},task('two',45)]),32000);
 assert.equal(next.has(one),false);
 assert.equal(next.get(two).unchanged,true);
 const resumed=api.observeZhsPosition(next,q([task('one',12),{...task('two',45),playback_phase:'answering'}]),34000);
 assert.equal(resumed.get(one).unchanged,false);
 assert.equal(resumed.has(two),false);
});
