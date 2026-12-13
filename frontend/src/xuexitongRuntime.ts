import {useCallback,useEffect,useRef,useState} from "react";
import {request} from "./bridge";
import type {ObservedSlot,RuntimeTask} from "./runtimeTasks";

type XuexitongRuntimeTaskEntry={
  task_id:string;run_id?:string;course_key:string;chapter?:string;title?:string;state:string;
};
type XuexitongRuntimeStatus={
  running:boolean;paused?:boolean;run_id?:string;course_key?:string;
  tasks?:XuexitongRuntimeTaskEntry[];
  queue?:{running_tasks?:number;queued_chapters?:number};
};

export function observeXuexitongTask(status:XuexitongRuntimeStatus|null):RuntimeTask|null{
  if(!status||!status.running||!status.course_key)return null;
  const runId=status.run_id||null;
  const scoped=(status.tasks||[]).filter(item=>item.course_key===status.course_key&&(!runId||item.run_id===runId));
  const items:ObservedSlot[]=scoped
    .filter(item=>item.state==="running"||item.state==="paused"||item.state==="pending")
    .map(item=>({
      id:item.task_id,
      name:item.title||item.chapter||"未命名任务",
      kind:"video" as const,
      state:item.state==="paused"?"paused" as const:item.state==="running"?"running" as const:"queued" as const,
    }));
  const capacity=status.queue?.running_tasks!=null&&status.queue?.queued_chapters!=null
    ?Math.max(1,status.queue.running_tasks+status.queue.queued_chapters)
    :null;
  return {
    runner:"xuexitong",
    platform:"xuexitong",
    state:"running",
    courseId:status.course_key,
    runId,
    exitCode:null,
    paused:Boolean(status.paused),
    slots:{capacity,items},
  };
}

export async function togglePauseXuexitongRuntime(task:RuntimeTask){
  if(task.runner!=="xuexitong"||!task.runId)throw Error("当前任务不支持暂停或恢复。");
  await request<{ok:boolean}>({
    operation:task.paused?"xuexitong.heartbeat.resume":"xuexitong.heartbeat.pause",
    run_id:task.runId,
  });
}

export function useXuexitongRuntimeTask(enabled:boolean){
  const [task,setTask]=useState<RuntimeTask|null>(null);
  const inFlight=useRef(false);
  const activeRef=useRef(false);
  activeRef.current=Boolean(task);
  const refresh=useCallback(async()=>{
    if(!enabled||inFlight.current)return;
    inFlight.current=true;
    try{
      const status=await request<XuexitongRuntimeStatus>({operation:"xuexitong.heartbeat.status"});
      const next=observeXuexitongTask(status);
      setTask(previous=>{
        if(!next)return previous===null?null:null;
        if(previous&&previous.runId===next.runId&&previous.courseId===next.courseId&&
           Boolean(previous.paused)===Boolean(next.paused)&&
           JSON.stringify(previous.slots)===JSON.stringify(next.slots))return previous;
        return next;
      });
    }catch{/* Keep previous snapshot on transient IPC read error. */}
    finally{inFlight.current=false;}
  },[enabled]);
  useEffect(()=>{
    if(!enabled){setTask(null);return;}
    void refresh();
    const timer=window.setInterval(()=>{
      if(!activeRef.current&&typeof document!=="undefined"&&document.hidden)return;
      void refresh();
    },3000);
    return ()=>{window.clearInterval(timer);};
  },[enabled,refresh]);
  return {task,refresh};
}
