import type {LegacyTaskStatus} from "./legacyPlayback";

const UNCHANGED_MS=30_000;
// Polling is nominally two seconds. Do not count sleeping or suspended time.
const MAX_OBSERVATION_GAP_MS=8_000;

export const zhsUnchangedNotice="本地片段位置连续 30 秒未变化；无法据此判断播放状态或服务器进度。";

type Track={percent:number;since:number;last:number;unchanged:boolean};
export type ZhsObservationTracks=ReadonlyMap<string,Track>;

export function zhsSingleObservationKey(status:LegacyTaskStatus|null):string|null{
  const progress=status?.zhs_progress;
  if(!status?.run_id||!status.course_id||!progress||
      (progress.resource_index==null&&!progress.resource_name))return null;
  return JSON.stringify([status.course_id,status.run_id,"single",progress.resource_index,progress.resource_name]);
}

export function zhsQueueObservationKey(status:LegacyTaskStatus,taskId:string):string{
  return JSON.stringify([status.course_id,status.run_id,"queue",taskId]);
}

export function observeZhsPosition(
  previous:ZhsObservationTracks,status:LegacyTaskStatus|null,now:number
):ZhsObservationTracks{
  const next=new Map<string,Track>();
  if(!Number.isFinite(now)||!status?.run_id||!status.course_id||
      status.state!=="running"||status.zhs_stale)return next;
  function observe(key:string|null,percent:number|null){
    // 100% may legitimately be waiting for task exit or readback.
    if(!key||percent==null||!Number.isFinite(percent)||percent<0||percent>=100)return;
    const old=previous.get(key);
    const continuous=old&&old.percent===percent&&now>=old.last&&now-old.last<=MAX_OBSERVATION_GAP_MS;
    const since=continuous?old.since:now;
    next.set(key,{percent,since,last:now,unchanged:now-since>=UNCHANGED_MS});
  }
  if(status.zhs_queue){
    if(!status.zhs_queue.stale)for(const task of status.zhs_queue.tasks){
      if(task.kind==="video"&&task.state==="running"&&!task.stale&&
          task.playback_phase!=="paused"&&task.playback_phase!=="answering"){
        observe(zhsQueueObservationKey(status,task.task_id),task.percent);
      }
    }
  }else if(status.zhs_progress&&(!status.zhs_progress.resource_kind||status.zhs_progress.resource_kind==="video")){
    observe(zhsSingleObservationKey(status),status.zhs_progress.video_segment_percent);
  }
  return next;
}
