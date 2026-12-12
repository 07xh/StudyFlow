import {useCallback,useEffect,useRef,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {getLegacyStatus,stopLegacy,type LegacyTaskState,type LegacyTaskStatus,type ZhsQueueSnapshot,type YuketangLiveProgress} from './legacyPlayback';
import {discardTaskRecovery} from './taskRecovery';
type LegacyPlatform = 'zhidao' | 'yuketang';
import type {Runner} from './activity';
export type ObservedSlot={id:string;name:string;kind:"video"|"resource";state:"running"|"preparing"|"paused"|"queued"};
export type ObservedSlots={items:ObservedSlot[];capacity:number|null};
export type RuntimeTask={runner:Runner;platform:LegacyPlatform;state:LegacyTaskState;courseId:string|null;runId:string|null;exitCode:number|null;unavailable?:boolean;slots?:ObservedSlots;localVideoPct?:number|null};
/** A course header can show one current video sample, never an estimate across lanes. */
export function observedZhsVideoPercent(status:LegacyTaskStatus):number|null{
 if(status.platform!=="zhidao"||status.state!=="running"||!status.run_id||!status.course_id||status.zhs_stale)return null;
 const queue=status.zhs_queue;
 if(queue&&(queue.stale||!Array.isArray(queue.tasks)))return null;
 const videos=queue?.tasks.filter(task=>task.kind==="video"&&task.state==="running"&&!task.stale);
 const percent=videos?videos.length===1?videos[0].percent:null:status.zhs_progress?.video_segment_percent;
 return typeof percent==="number"&&Number.isFinite(percent)&&percent>=0&&percent<=100?percent:null;
}
export function observeZhsSlots(queue:ZhsQueueSnapshot|null|undefined):ObservedSlots|undefined{
 if(!queue||queue.stale||!Array.isArray(queue.tasks))return undefined;
 return {capacity:Number.isInteger(queue.concurrency)&&queue.concurrency>0?queue.concurrency:null,
  items:queue.tasks.filter(task=>!task.stale&&(task.state==="running"||task.state==="queued")).map(task=>({
   id:task.task_id,name:task.name||task.chapter_name||"未命名资源",kind:task.kind==="video"?"video":"resource",
   state:task.state==="queued"?"queued":task.playback_phase==="paused"?"paused":task.playback_phase==="playing"?"running":"preparing"
  }))};
}
export function observeYuketangSlots(snapshot:YuketangLiveProgress):ObservedSlots|undefined{
 if(!snapshot.available||!Array.isArray(snapshot.worker_slots)||!Array.isArray(snapshot.video_tasks))return undefined;
 const slots=snapshot.worker_slots;
 const videos=new Map(snapshot.video_tasks.map(video=>[video.video_index,video]));
 return {capacity:slots.length||null,items:slots.filter(slot=>slot.video_index!==null&&(slot.state==="preparing"||slot.state==="watching")).flatMap(slot=>{
  const video=videos.get(slot.video_index!);
  if(!video||video.state!==slot.state)return [];
  return [{id:String(slot.slot)+":"+String(slot.video_index),name:video.name||"未命名视频",kind:"video" as const,state:slot.state==="watching"?"running" as const:"preparing" as const}];
 })};
}
export const runnerNames:Record<Runner,string>={official:'知到官方播放器',zhs:'知到 ZHS 原版',yuketang:'雨课堂批量任务'};
// One slow platform must not block live status from the others.
const runtimeRunners:Runner[]=['official','zhs','yuketang'];
const STATUS_TIMEOUT_MS=8000;
// Stable status snapshots should not rerender the entire App workspace every
// two seconds. A change in availability or task identity still propagates.
function sameRuntimeTask(left:RuntimeTask,right:RuntimeTask):boolean{
 return left.runner===right.runner && left.platform===right.platform &&
   left.state===right.state && left.courseId===right.courseId &&
   left.runId===right.runId && left.exitCode===right.exitCode &&
   Boolean(left.unavailable)===Boolean(right.unavailable) && left.localVideoPct===right.localVideoPct &&
   JSON.stringify(left.slots)===JSON.stringify(right.slots);
}
function upsertRuntimeTask(previous:RuntimeTask[], next:RuntimeTask):RuntimeTask[]{
 const current=previous.find(task=>task.runner===next.runner);
 if(current && sameRuntimeTask(current,next))return previous;
 const byRunner=new Map(previous.map(task=>[task.runner,task]));
 byRunner.set(next.runner,next);
 return runtimeRunners.flatMap(runner=>{const task=byRunner.get(runner);return task?[task]:[];});
}
export function useRuntimeTasks(desktop:boolean,statusTimeoutMs=STATUS_TIMEOUT_MS){
 const [tasks,setTasks]=useState<RuntimeTask[]>([]);
 const snapshot=useRef<RuntimeTask[]>([]);
 const [loading,setLoading]=useState(desktop);
 const loadingPending=useRef(desktop);
 const publish=useCallback((next:RuntimeTask)=>{
   const updated=upsertRuntimeTask(snapshot.current,next);
   if(updated===snapshot.current)return;
   snapshot.current=updated;
   setTasks(updated);
 },[]);
 const finishLoading=useCallback(()=>{
   if(!loadingPending.current)return;
   loadingPending.current=false;
   setLoading(false);
 },[]);
 const revision=useRef(0);
 // Guard each backend independently. A hanging player status must not
 // prevent polling the ZHS or rain-classroom runtime.
 const inFlight=useRef<Array<number|null>>([null,null,null]);
 const requestSequence=useRef(0);
 const cancelWaits=useRef(new Map<number,()=>void>());
 const refresh=useCallback(async()=>{
  if(!desktop)return;
  const generation=revision.current;
  const reads=[
   ()=>invoke<{state:LegacyTaskState;courseKey:string|null;runId:string|null;exitCode:number|null}>('zhidao_player_status'),
   ()=>getLegacyStatus('zhidao'),
   ()=>getLegacyStatus('yuketang')
  ] as const;
  const updates=reads.map(async(read,index)=>{
   if(inFlight.current[index]!==null)return;
   const token=++requestSequence.current;
   inFlight.current[index]=token;
   const runner=runtimeRunners[index];
   const platform:LegacyPlatform=index===2?'yuketang':'zhidao';
   // The UI wait is bounded, but keep ownership of the underlying IPC
   // invocation until it actually settles. A timeout must not queue duplicates.
   const release=()=>{if(inFlight.current[index]===token)inFlight.current[index]=null;};
   const pending=Promise.resolve().then(async()=>await read());
   void pending.then(release,release);
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{
    const deadline=new Promise<never>((_,reject)=>{
      const expire=()=>reject(new Error("TASK_STATUS_TIMEOUT"));
      cancelWaits.current.set(token,expire);
      timer=setTimeout(expire,statusTimeoutMs);
    });
    const value=await Promise.race([pending,deadline]);
    if(generation!==revision.current)return;
    finishLoading();
    const next:RuntimeTask='courseKey' in value
      ?{runner,platform,state:value.state,courseId:value.courseKey,runId:value.runId,exitCode:value.exitCode}
      :{runner,platform,state:value.state,courseId:value.course_id,runId:value.run_id??null,exitCode:value.exit_code,
        ...(runner==="zhs"?{localVideoPct:observedZhsVideoPercent(value)}:{}),
        ...(runner==="zhs"&&value.state==="running"&&value.run_id&&value.zhs_queue?{slots:observeZhsSlots(value.zhs_queue)}:{})};
    publish(next);
   }catch{
    if(generation!==revision.current)return;
    finishLoading();
    const prior=snapshot.current.find(task=>task.runner===runner);
    publish({
      ...(prior??{runner,platform,state:'idle' as const,courseId:null,runId:null,exitCode:null}),
      unavailable:true
    });
   }finally{
    if(timer!==undefined)clearTimeout(timer);
    cancelWaits.current.delete(token);
   }
  });
  await Promise.all(updates);
 },[desktop,finishLoading,publish,statusTimeoutMs]);
 useEffect(()=>{
  loadingPending.current=desktop;
  setLoading(desktop);
  void refresh();
  if(!desktop)return;
  const timer=window.setInterval(()=>void refresh(),2000);
  return ()=>{
   revision.current++;
   for(const cancel of cancelWaits.current.values())cancel();
   cancelWaits.current.clear();
   inFlight.current=[null,null,null];
   window.clearInterval(timer);
  };
 },[desktop,refresh]);
 return {tasks,refresh,loading};
}
export async function stopRuntime(task:RuntimeTask){
 if(!task.runId)throw Error("任务标识尚未确认，请刷新后再操作。");
 if(task.runner==='official'){
  const status=await invoke<{state:LegacyTaskState;runId:string|null;courseKey:string|null}>('zhidao_player_status');
  if(status.state!=='running'||status.runId!==task.runId||status.courseKey!==task.courseId)throw Error('运行任务已变化，请刷新后再操作。');
  await invoke('zhidao_player_stop',{expectedRunId:task.runId});
 }else{
  const status=await getLegacyStatus(task.platform);
  if(status.state!=='running'||status.run_id!==task.runId||status.course_id!==task.courseId)throw Error('运行任务已变化，请刷新后再操作。');
  await stopLegacy(task.platform,task.runId);
  discardTaskRecovery(task.platform,task.runId);
 }
}
