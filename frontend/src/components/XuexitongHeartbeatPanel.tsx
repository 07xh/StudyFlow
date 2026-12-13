// 统一课程工作台内已接线的本地任务面板；沿用现有自定义后端模块。
// 通过 frontend/src/bridge.ts 的 IPC 访问 Tauri 长驻 Python Sidecar。
// 本组件只显示本地任务与服务器返回值，不把本地申报计为平台已完成。
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Pause,Play,RefreshCw,Square} from "lucide-react";
import type {Course} from "../types";
import {xuexitongRuntimeJobId,type XuexitongLiveChapter} from "../xuexitongCatalog";
import {friendlyBridgeError,request,type XuexitongSettings} from "../bridge";
import {DualTrackProgressBar} from "../ui/DualTrackProgressBar";
import {SettingsDialog} from "../ui/SettingsDialog";
import {ratioPercent} from "../percent";
import "./XuexitongHeartbeatPanel.css";

export type HeartbeatTaskView={
  task_id:string;run_id:string;course_key:string;chapter_id?:string;chapter:string;title:string;
  state:string;playing_time:number;duration:number;speed:number;
  last_send_state:string;sent_count:number;request_attempts?:number;server_confirmed:boolean;
  confirmation_source:"write_response"|"readback"|"none";
  server_play_time:number;reported_at:number;progress_seen_at:number;confirmed_at:number;
  end_reason:string;confirmed:boolean;resumable:boolean;
};

export type HeartbeatStatus={
  ok:boolean;running:boolean;paused:boolean;preparing?:boolean;preparation_error?:string;
  run_id:string;course_key:string;
  config:{speed:number;jobs:number;instant_complete:boolean;randomize_interval:boolean};
  task_count:number;tasks:HeartbeatTaskView[];
  queue?:{total_chapters:number;active_chapters:number;paused_chapters:number;
    queued_chapters:number;pending_tasks:number;running_tasks:number}|null;
  heartbeats:{sent:number;server_confirmed:number};
  queue_controls:{pause:boolean;resume:boolean;stop:boolean};
};

export type HeartbeatLog={event:string;at:number;[key:string]:unknown};

const stateLabels:Record<string,string>={
  pending:"排队中",not_started:"未启动",running:"运行中",paused:"已暂停",succeeded:"服务端已确认",
  failed:"失败",stopped:"已停止",interrupted:"中断待续"
};
const taskStateLabel=(task:HeartbeatTaskView):string=>
  task.state==="succeeded"&&!task.server_confirmed?"本地完成（未核验）":
    stateLabels[task.state]||task.state;

const formatDuration=(seconds:number):string=>{
  const safe=Math.max(0,Math.floor(Number.isFinite(seconds)?seconds:0));
  return `${Math.floor(safe/60)}:${String(safe%60).padStart(2,"0")}`;
};
// 三个时刻分别代表：收到 200、只读回查看到位置变大、平台明确判过。互不替代。
const formatClock=(ts:number):string=>{
  if(!Number.isFinite(ts)||ts<=0)return "—";
  const d=new Date(ts*1000);
  return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}:${String(d.getSeconds()).padStart(2,"0")}`;
};
function TaskVerification({task,compact=false}:{task:HeartbeatTaskView;compact?:boolean}){
  const verdict=task.server_confirmed?"平台已判通过":
    task.progress_seen_at>0?"平台位置已变化 · 待核验":
    task.reported_at>0?"已上报 · 待核验":"待核验";
  const source=task.confirmation_source==="readback"?"只读回查":
    task.confirmation_source==="write_response"?"写入响应":"";
  return <>
    {compact?<small className="sf-xxt-task-chapter">{verdict}</small>:<strong>{verdict}</strong>}
    <small className="sf-xxt-task-chapter">
      {task.reported_at>0?`本机收到 200 ${formatClock(task.reported_at)}`:"本机未记录收到 200"}
    </small>
    <small className="sf-xxt-task-chapter">
      {task.server_play_time>0||task.progress_seen_at>0
        ?`平台位置 ${formatDuration(task.server_play_time)}${task.progress_seen_at>0?`（${formatClock(task.progress_seen_at)} 见到变化）`:""}`
        :"平台未回传可用位置"}
    </small>
    <small className="sf-xxt-task-chapter">
      {task.server_confirmed
        ?`平台确认 ${task.confirmed_at>0?formatClock(task.confirmed_at):"时刻未记录"}${source?` · ${source}`:""}`
        :"平台尚未确认完成"}
    </small>
  </>;
}
const localPercent=(task:HeartbeatTaskView):number|null=>
  ratioPercent(task.playing_time,task.duration);

// server_play_time comes from the platform status readback; an outbound request is not evidence.
const readbackPercent=(task:HeartbeatTaskView):number|null=>
  task.server_confirmed&&task.confirmation_source==="readback"?100:
    Number.isFinite(task.duration)&&task.duration>0&&Number.isFinite(task.server_play_time)&&task.server_play_time>0
      ?Math.max(0,Math.min(100,Math.round(task.server_play_time/task.duration*100))):null;

type VisibleTiming={duration:number;local:number|null;server:number|null;priorRun:boolean};
type LastReadback={duration:number;percent:number;runId:string};
type SessionTiming={courseId:string;runId:string;tasks:Map<string,VisibleTiming>;readbacks:Map<string,LastReadback>};
function scopedTiming(status:HeartbeatStatus,previous:SessionTiming|null):SessionTiming{
  const sameCourse=previous?.courseId===status.course_key?previous:null;
  const sameRun=sameCourse?.runId===status.run_id?sameCourse.tasks:null;
  // UI-only and scoped to the open course. Keep prior platform evidence separate
  // from the new run; it is never sent to the runner.
  const readbacks=new Map(sameCourse?.readbacks);
  const tasks=new Map<string,VisibleTiming>();
  if(status.run_id&&!status.preparing)for(const task of status.tasks){
    if(task.course_key!==status.course_key||task.run_id!==status.run_id)continue;
    const last=sameRun?.get(task.task_id);
    const prior=last?.duration===task.duration?last:undefined;
    const local=localPercent(task), server=readbackPercent(task);
    if(server!==null&&task.duration>0){
      readbacks.delete(task.task_id);
      readbacks.set(task.task_id,{duration:task.duration,percent:server,runId:status.run_id});
    }
    const lastServer=readbacks.get(task.task_id);
    const evidence=lastServer?.duration===task.duration?lastServer:undefined;
    tasks.set(task.task_id,{duration:task.duration,
      local:local===null?prior?.local??null:Math.max(local,prior?.local??0),
      server:server??evidence?.percent??null,
      priorRun:server===null&&Boolean(evidence&&evidence.runId!==status.run_id)});
  }
  while(readbacks.size>512){
    const oldest=readbacks.keys().next().value;
    if(oldest===undefined)break;
    readbacks.delete(oldest);
  }
  return {courseId:status.course_key,runId:status.run_id,tasks,readbacks};
}

const sendLabels:Record<string,string>={
  confirmed:"服务端确认",reported:"已发出未确认",forbidden:"风控拒绝(403)",
  captcha:"触发验证码",session_expired:"会话失效",protocol_error:"响应异常",
  http_error:"HTTP 错误",network_error:"网络异常",invalid_target:"参数无效","":"尚未发送"
};

export function XuexitongHeartbeatPanel({course,desktop,parametersOpen=true,onParametersClose,dark=false,onRuntimePercent,onLiveChapters,onRunSettled,selectedChapterIds,compact=false,headerActionSlot=null,headerStatusSlot=null,diagnosticsSlot=null}:{
  course:Course;desktop:boolean;parametersOpen?:boolean;onParametersClose?:()=>void;dark?:boolean;
  onRuntimePercent?:(courseId:string,percent:number|null)=>void;
  onLiveChapters?:(courseId:string,chapters:readonly XuexitongLiveChapter[])=>void;
  onRunSettled?:(courseId:string,chapterIds?:readonly string[])=>void;
  selectedChapterIds?:readonly string[]|null;
  compact?:boolean;
  headerActionSlot?:HTMLElement|null;
  headerStatusSlot?:HTMLElement|null;
  diagnosticsSlot?:HTMLElement|null;
}){
  const [speed,setSpeed]=useState(1);
  const [jobs,setJobs]=useState(2);
  // Only explicit course-level edits may override a newer global saved setting.
  const speedEdited=useRef(false);
  const jobsEdited=useRef(false);
  const skipEdited=useRef(false);
  const verifyEdited=useRef(false);
  const [skipCompleted,setSkipCompleted]=useState(true);
  const [verifyAfterRun,setVerifyAfterRun]=useState(true);
  const [instant,setInstant]=useState(false);
  const [mediaType,setMediaType]=useState<"all"|"Video"|"Audio">("all");
  const [status,setStatus]=useState<HeartbeatStatus|null>(null);
  const [logs,setLogs]=useState<HeartbeatLog[]>([]);
  const [message,setMessage]=useState("");
  const [statusError,setStatusError]=useState("");
  const [logsUnavailable,setLogsUnavailable]=useState(false);
  const [busy,setBusy]=useState(false);
  const [runtimeDetailsOpen,setRuntimeDetailsOpen]=useState(false);
  const wasRunning=useRef(false);
  const lastExpandedRunId=useRef("");
  const refreshInFlight=useRef(new Set<number>());
  const logsInFlight=useRef(new Map<number,string>());
  const activeRunId=useRef("");
  const courseRevision=useRef(0);
  const selectedCourse=useRef(course.course_id);
  const timing=useRef<SessionTiming|null>(null);
  selectedCourse.current=course.course_id;

  const refresh=useCallback(async()=>{
    // A slow response for course A must never block the first refresh for course B.
    // Guard each polling generation independently, including A -> B -> A navigation.
    const revision=courseRevision.current;
    if(refreshInFlight.current.has(revision))return;
    refreshInFlight.current.add(revision);
    const isCurrent=()=>courseRevision.current===revision&&selectedCourse.current===course.course_id;
    try{
      // Status is authoritative. A failed or slow *log* request must not
      // hold up fresh task state or leave obsolete action controls enabled.
      const nextStatus=await request<HeartbeatStatus>({
        operation:"xuexitong.heartbeat.status",course_id:course.course_id
      });
      if(!isCurrent())return;
      if(nextStatus.ok!==true||nextStatus.course_key!==course.course_id)throw new Error("INVALID_IPC_RESPONSE");
      timing.current=scopedTiming(nextStatus,timing.current);
      setStatus(nextStatus);
      setStatusError("");
      if(nextStatus.preparation_error)setMessage(friendlyBridgeError(nextStatus.preparation_error));
      if(activeRunId.current!==nextStatus.run_id){
        activeRunId.current=nextStatus.run_id;
        setLogs([]);
      }
      // Keep at most one log read per run and course generation. A new run
      // can still fetch its own logs even when an older log read is stuck.
      if(logsInFlight.current.get(revision)!==nextStatus.run_id){
        const requestedRun=nextStatus.run_id;
        logsInFlight.current.set(revision,requestedRun);
        void request<{ok:boolean;events:HeartbeatLog[]}>({
          operation:"xuexitong.heartbeat.logs",limit:30,course_id:course.course_id
        }).then(nextLogs=>{
          if(!isCurrent()||activeRunId.current!==requestedRun)return;
          setLogs(requestedRun?(nextLogs.events||[]).filter(entry=>entry.run_id===requestedRun):[]);
          setLogsUnavailable(false);
        }).catch(()=>{
          if(!isCurrent()||activeRunId.current!==requestedRun)return;
          setLogs([]);
          setLogsUnavailable(true);
        }).finally(()=>{
          if(logsInFlight.current.get(revision)===requestedRun)
            logsInFlight.current.delete(revision);
        });
      }
    }catch(error){
      if(isCurrent()){
        activeRunId.current="";
        timing.current=null;
        setStatus(null);
        setLogs([]);
        setStatusError(friendlyBridgeError(error));
      }
    }finally{refreshInFlight.current.delete(revision);}
  },[course.course_id]);

  useEffect(()=>{
    courseRevision.current++;
    activeRunId.current="";
    timing.current=null;
    setStatus(null);setLogs([]);setMessage("");
    setStatusError("");setLogsUnavailable(false);
    if(desktop)void refresh();
    // React's Node-based test renderer has no window. The desktop app does.
    if(typeof window==="undefined"||!desktop)return ()=>{courseRevision.current++;};
    const timer=window.setInterval(()=>{void refresh();},2000);
    return ()=>{
      courseRevision.current++;
      window.clearInterval(timer);
    };
  },[refresh,desktop]);

  useEffect(()=>{
    if(!desktop)return;
    let active=true;
    // Course-level edits are transient. A different course starts from the
    // latest saved local preset instead of inheriting the previous course's draft.
    speedEdited.current=false;jobsEdited.current=false;
    skipEdited.current=false;verifyEdited.current=false;
    setInstant(false);setMediaType("all");
    void request<XuexitongSettings>({operation:"xuexitong.settings.get"})
      .then(settings=>{
        if(active){
          if(!speedEdited.current)setSpeed(settings.playback_speed);
          if(!jobsEdited.current)setJobs(settings.concurrency);
          if(!skipEdited.current)setSkipCompleted(settings.skip_completed);
          if(!verifyEdited.current)setVerifyAfterRun(settings.verify_after_run);
        }
      }).catch(()=>{});
    return ()=>{active=false;};
  },[desktop,course.course_id]);

  const validConfig=Number.isFinite(speed)&&speed>=0.25&&speed<=2
    &&Number.isInteger(jobs)&&jobs>=1&&jobs<=4;
  // Do not expose controls for a previous course during navigation.
  const currentStatus=status?.course_key===course.course_id?status:null;
  const statusReady=currentStatus?.ok===true&&!statusError;
  const activeReports=desktop&&onRuntimePercent&&currentStatus?.ok&&currentStatus.running&&!currentStatus.paused&&currentStatus.run_id
    ?currentStatus.tasks.filter(task=>task.state==="running"&&task.course_key===course.course_id&&task.run_id===currentStatus.run_id)
    :[];
  const reportedTask=activeReports.find(task=>task.sent_count>0&&localPercent(task)!==null);
  const reportedPercent=reportedTask?localPercent(reportedTask):null;
  useEffect(()=>{
    onRuntimePercent?.(course.course_id,reportedPercent);
  },[course.course_id,onRuntimePercent,reportedPercent]);
  useEffect(()=>()=>onRuntimePercent?.(course.course_id,null),[course.course_id,onRuntimePercent]);
  const liveChapters=useMemo(()=>{
    if(!desktop||statusError||!currentStatus?.ok||currentStatus.preparing)return [];
    const byTask=new Map<string,XuexitongLiveChapter|null>();
    for(const task of currentStatus.tasks){
      if(task.course_key!==currentStatus.course_key||!task.chapter_id||
        (currentStatus.run_id&&task.run_id!==currentStatus.run_id))continue;
      const live=Boolean(currentStatus.running&&currentStatus.run_id)&&
        (task.state==="running"||task.state==="paused");
      const measured=timing.current?.courseId===task.course_key&&timing.current.runId===task.run_id?timing.current.tasks.get(task.task_id):undefined;
      const local=measured?.local??localPercent(task);
      const server=measured?.server??readbackPercent(task);
      const showsReadback=server!==null&&(local===null||server>=local);
      const percent=showsReadback?server:local;
      // A stopped/interrupted snapshot is a local record, never a live run or server evidence.
      if(!live&&(!["stopped","interrupted","failed","succeeded"].includes(task.state)||
        task.server_confirmed||percent===null||percent<=0))continue;
      byTask.set(task.task_id,byTask.has(task.task_id)?null:{
        chapterId:task.chapter_id,
        jobId:xuexitongRuntimeJobId(task.task_id,task.course_key,task.chapter_id),
        title:task.title||"当前任务",
        percent,
        ...(showsReadback?{basis:measured?.priorRun?"prior-readback" as const:"readback" as const}:{}),
        state:live?(currentStatus.paused||task.state==="paused"?"paused":"running"):"recorded"
      });
    }
    return [...byTask.values()].filter((item):item is XuexitongLiveChapter=>item!==null);
  },[currentStatus,desktop,statusError]);
  useEffect(()=>{onLiveChapters?.(course.course_id,liveChapters);},[course.course_id,liveChapters,onLiveChapters]);
  useEffect(()=>()=>onLiveChapters?.(course.course_id,[]),[course.course_id,onLiveChapters]);
  const control=async(action:"start"|"pause"|"resume"|"stop")=>{
    if(busy||!desktop)return;
    if(action==="start"&&!statusReady){
      setMessage("当前课程运行状态尚未确认，请先刷新运行状态。");
      return;
    }
    const actionCourse=course.course_id;
    setBusy(true);setMessage("");
    try{
      if(action==="start"){
        if(!validConfig)throw new Error("XUEXITONG_INVALID_PARAMETER");
        // Fresh preset is authoritative for fields this course view did not edit.
        const latest=await request<XuexitongSettings>({operation:"xuexitong.settings.get"});
        const launchSettings:XuexitongSettings={
          playback_speed:speedEdited.current?speed:latest.playback_speed,
          concurrency:jobsEdited.current?jobs:latest.concurrency,
          skip_completed:skipEdited.current?skipCompleted:latest.skip_completed,
          verify_after_run:verifyEdited.current?verifyAfterRun:latest.verify_after_run,
        };
        const settingsEdited=speedEdited.current||jobsEdited.current||skipEdited.current||verifyEdited.current;
        if(settingsEdited){
          const persisted=await request<XuexitongSettings>({
            operation:"xuexitong.settings.save",settings:launchSettings,
          });
          if(JSON.stringify(persisted)!==JSON.stringify(launchSettings))
            throw new Error("INVALID_IPC_RESPONSE");
        }
        speedEdited.current=false;jobsEdited.current=false;
        skipEdited.current=false;verifyEdited.current=false;
        setSpeed(launchSettings.playback_speed);setJobs(launchSettings.concurrency);
        setSkipCompleted(launchSettings.skip_completed);setVerifyAfterRun(launchSettings.verify_after_run);
        await request<{ok:boolean;run_id:string}>({
          operation:"xuexitong.heartbeat.start",course_id:actionCourse,
          speed:launchSettings.playback_speed,jobs:launchSettings.concurrency,
          settings:launchSettings,instant_complete:instant,
          ...(mediaType!=="all"?{dtype:mediaType}:{}),
          ...(selectedChapterIds&&selectedChapterIds.length>0?{chapter_ids:[...selectedChapterIds]}:{}),
        });
        if(!compact&&selectedCourse.current===actionCourse)setMessage("本地任务已启动，实际完成状态以平台核验为准。");
      }else{
        const runId=currentStatus?.run_id;
        if(!runId)throw new Error("XUEXITONG_RUN_ID_REQUIRED");
        if(action==="pause"){
          await request<{ok:boolean}>({operation:"xuexitong.heartbeat.pause",run_id:runId});
        }else if(action==="resume"){
          await request<{ok:boolean}>({operation:"xuexitong.heartbeat.resume",run_id:runId});
        }else{
          await request<{ok:boolean}>({operation:"xuexitong.heartbeat.stop",run_id:runId});
        }
      }
      await refresh();
    }catch(error){
      if(selectedCourse.current===actionCourse)setMessage(friendlyBridgeError(error));
    }finally{setBusy(false);}
  };

  const running=Boolean(currentStatus?.running);
  const settledRunRef=useRef<{courseId:string;running:boolean}>({courseId:"",running:false});
  useEffect(()=>{
    if(!currentStatus||statusError)return;
    const prev=settledRunRef.current;
    if(prev.courseId===course.course_id&&prev.running&&!running){
      const settledChapterIds=[...new Set(
        (currentStatus.tasks||[])
          .filter(task=>task.course_key===course.course_id&&(!currentStatus.run_id||task.run_id===currentStatus.run_id))
          .map(task=>task.chapter_id)
          .filter((id):id is string=>typeof id==="string"&&id.length>0)
      )];
      onRunSettled?.(course.course_id,settledChapterIds);
    }
    settledRunRef.current={courseId:course.course_id,running};
  },[course.course_id,currentStatus,statusError,running,onRunSettled]);
  // Expand once on a new run; preserve manual collapse across polls and transient status failures.
  useEffect(()=>{
    if(compact||!currentStatus||statusError)return;
    const runId=running?(currentStatus.run_id||""):"";
    const newRunStarted=running&&(
      !wasRunning.current||
      Boolean(runId&&lastExpandedRunId.current&&runId!==lastExpandedRunId.current)
    );
    if(newRunStarted)setRuntimeDetailsOpen(true);
    wasRunning.current=running;
    if(!running)lastExpandedRunId.current="";
    else if(runId)lastExpandedRunId.current=runId;
  },[compact,running,statusError,currentStatus?.run_id]);
  const paused=Boolean(currentStatus?.paused);
  const tasks=currentStatus?.tasks||[];
  const queue=currentStatus?.queue;
  const controls=currentStatus?.queue_controls;
  const waitingChapters=running&&!paused&&!currentStatus?.preparing&&queue?.running_tasks===0?queue.queued_chapters:0;
  // The chapter list may be filtered or scrolled. Show scoped active tasks
  // above it, never a pending/stopped task or a title from a different run.
  const activeTasks=statusReady&&running&&!currentStatus?.preparing&&currentStatus?.run_id
    ?[...new Map(tasks.filter(task=>task.course_key===course.course_id&&task.run_id===currentStatus.run_id&&
      (task.state==="running"||task.state==="paused")).map(task=>[task.task_id,task])).values()]
    :[];
  const parameterFields=(<div className="sf-settings-row sf-course-inline-fields">
      <label>速度
        <input type="number" min={0.25} max={2} step={0.25} value={speed}
          disabled={running||busy||!desktop}
          onChange={event=>{speedEdited.current=true;setSpeed(Number(event.target.value));}}/>
      </label>
      <label>并发章节
        <input type="number" min={1} max={4} step={1} value={jobs}
          disabled={running||busy||!desktop}
          onChange={event=>{jobsEdited.current=true;setJobs(Number(event.target.value));}}/>
      </label>
      <label>任务类型
        <select value={mediaType} disabled={running||busy||!desktop}
          onChange={event=>setMediaType(event.target.value as "all"|"Video"|"Audio")}>
          <option value="all">视频 + 音频</option>
          <option value="Video">仅视频</option>
          <option value="Audio">仅音频</option>
        </select>
      </label>
      <label className="sf-check">
        <input type="checkbox" checked={instant} disabled={running||busy||!desktop}
          onChange={event=>setInstant(event.target.checked)}/>
        首包申报整段完成
      </label>
    </div>);

  const statusLabel=statusError?"状态待核实":!currentStatus?"正在读取状态":!statusReady?"状态待核实":
    running?(currentStatus.preparing?"正在读取任务":paused?"已暂停":"运行中"):tasks.length?"本次任务已结束":"空闲";
  const queueSummary=currentStatus?.preparing?"正在读取章节与视频任务":
    queue?`运行 ${queue.active_chapters}/${queue.total_chapters} · 排队 ${queue.queued_chapters}`
    :tasks.length?`${tasks.length} 项记录`:"待命";

  const xxtIdlePorted=compact
    ?!currentStatus?.preparing&&!waitingChapters&&!statusError&&!message&&(!running||activeTasks.length>0&&activeTasks.every(task=>task.chapter_id))
    :Boolean(headerActionSlot)&&statusReady&&!running&&!statusError&&!message&&tasks.length===0;
  const headerCta=headerActionSlot?createPortal(
    running
      ?<>
        <button type="button" className="secondary sf-header-run-btn"
          aria-label={paused?"继续本课":"暂停本课"}
          disabled={busy||!desktop||!(paused?controls?.resume:controls?.pause)}
          onClick={()=>void control(paused?"resume":"pause")}>
          {paused?<Play size={14} aria-hidden={true}/>:<Pause size={14} aria-hidden={true}/>}
          {paused?"继续本课":"暂停本课"}
        </button>
        <button type="button" className="secondary sf-header-run-btn"
          disabled={busy||!desktop||!controls?.stop}
          onClick={()=>void control("stop")}><Square size={13} aria-hidden={true}/>停止本课</button>
      </>
      :<button type="button" className="primary sf-header-run-btn" disabled={busy||!desktop||!statusReady||running||!validConfig||Boolean(statusError)||(Array.isArray(selectedChapterIds)&&selectedChapterIds.length===0)} onClick={()=>void control("start")}><Play size={14} aria-hidden={true}/>{Array.isArray(selectedChapterIds)?`启动已选 (${selectedChapterIds.length})`:"启动本课"}</button>,
    headerActionSlot
  ):null;

  const diagnostics=(!compact||diagnosticsSlot)?(<div className="sf-course-runtime-details-body">
    {compact?((running||statusError||tasks.length===0)&&<p className="sf-xxt-diagnostic-summary" role="status">
      {statusLabel}{queue&&running?" · 运行 "+queue.active_chapters+" 章 · 排队 "+queue.queued_chapters+" 章":""}
    </p>):<>
    <h4 className="sf-xxt-section-heading">运行概览</h4>
    <dl className="sf-stat-grid">
      <div><dt>运行状态</dt><dd>{statusError?"状态待核实":!currentStatus?"尚未读取":running?(paused?"已暂停":"运行中"):tasks.length?"历史记录（未运行）":"空闲"}</dd></div>
      <div><dt>已响应请求</dt><dd>{currentStatus?.heartbeats.sent??0}</dd></div>
      <div><dt>服务端确认</dt><dd>{currentStatus?.heartbeats.server_confirmed??0}</dd></div>
      <div><dt>正在运行章节</dt><dd>{queue?`${queue.active_chapters} / ${queue.total_chapters}`:"—"}</dd></div>
      <div><dt>排队章节</dt><dd>{queue?queue.queued_chapters:"—"}</dd></div>
      <div><dt>排队任务</dt><dd>{queue?queue.pending_tasks:"—"}</dd></div>
      <div><dt>任务数</dt><dd>{currentStatus?.task_count??0}</dd></div>
      <div><dt>运行 ID</dt><dd>{currentStatus?.run_id||"—"}</dd></div>
      <div><dt>当前配置</dt><dd>{running&&currentStatus?`${currentStatus.config.speed}x / ${currentStatus.config.jobs} 并发`:"—"}</dd></div>
    </dl>
    </>}

    <div className="sf-xxt-section-heading">任务记录 <span>{tasks.length} 项</span></div>
    {tasks.length===0?<div className="sf-xxt-empty" role="status">{currentStatus?.preparing?"正在读取任务，稍后显示章节与视频状态。":"暂无任务记录，开始后将在这里显示执行状态。"}</div>:
    <div className="sf-xxt-table-scroll" role="region" aria-label="学习通任务状态表" tabIndex={0}>
    <table className={compact?"sf-task-table sf-xxt-compact-table":"sf-task-table"} aria-label="心跳任务状态">
      <thead>{compact?<tr><th>任务</th><th>状态</th><th>进度</th></tr>:
        <tr><th>任务与章节</th><th>运行状态</th><th>双轨进度（本机 / 平台）</th><th>学习通返回状态</th><th>最近一次请求</th></tr>}</thead>
      <tbody>
        {tasks.map(task=>{
          const shown=timing.current?.courseId===task.course_key&&timing.current.runId===task.run_id?timing.current.tasks.get(task.task_id):undefined;
          const percent=shown?.local??localPercent(task);
          const serverPercent=task.server_confirmed?100:shown?.server??readbackPercent(task);
          if(compact)return <tr key={task.task_id}>
            <td><strong>{task.title||task.task_id}</strong><small className="sf-xxt-task-chapter">{task.chapter||"未知章节"}</small></td>
            <td><span className={`sf-xxt-task-state sf-xxt-task-state--${task.state}`}
              title={[taskStateLabel(task),sendLabels[task.last_send_state]].filter(Boolean).join(" · ")}>
              {task.state==="succeeded"&&!task.server_confirmed?"本机完成":taskStateLabel(task)}</span>
              <TaskVerification task={task} compact/>
            </td>
            <td><div className="sf-xxt-compact-progress">
              <span title={task.duration>0?formatDuration(task.playing_time)+" / "+formatDuration(task.duration):undefined}>
                本机 {percent!==null?percent+"%":task.playing_time>0?formatDuration(task.playing_time):"—"}
              </span>
              <span title={shown?.priorRun?"上次平台回读记录":undefined}>{shown?.priorRun?"上次平台":"平台"} {serverPercent===null?"—":serverPercent+"%"}</span>
            </div></td>
          </tr>;
          return <tr key={task.task_id}>
            <td><strong>{task.title||task.task_id}</strong><small className="sf-xxt-task-chapter">{task.chapter||"未知章节"}</small></td>
            <td><span className={`sf-xxt-task-state sf-xxt-task-state--${task.state}`}>{taskStateLabel(task)}</span></td>
            <td>
              <div className="sf-xxt-local-time">
                <span>本地计时（非平台进度） · 本机 {formatDuration(task.playing_time)} / {task.duration>0?formatDuration(task.duration):"未知"}</span>
              </div>
              <DualTrackProgressBar sentPct={percent} confirmedPct={serverPercent}
                metricLabel="学习通返回进度" tone={task.server_confirmed?"done":"default"}/>
              <small className="sf-xxt-task-chapter">本地记录 · 已响应 {task.sent_count} 包 · 请求尝试 {(task.request_attempts??task.sent_count)} 次</small>
            </td>
            <td><TaskVerification task={task}/></td>
            <td>{sendLabels[task.last_send_state]||task.last_send_state}</td>
          </tr>;
        })}
      </tbody>
    </table>
    </div>}

    {(!compact||logs.length>0||logsUnavailable)&&<details className="sf-xxt-log">
      <summary>运行日志（最近 {logs.length} 条）{logsUnavailable?" · 日志暂不可用":""}</summary>
      <ul className="sf-log-list">
        {logs.map((entry,index)=><li key={`${entry.event}-${entry.at}-${index}`}>
          {entry.event}{entry.end_reason?` · ${String(entry.end_reason)}`:""}
          {entry.state?` · ${String(entry.state)}`:""}
        </li>)}
      </ul>
    </details>}
      </div>):null;
  return <>
    {headerCta}
    {headerStatusSlot&&statusReady&&running&&createPortal(
      <span role="status" className={"sf-xxt-header-badge"+(paused?" is-paused":"")}>
        {currentStatus?.preparing?"正在读取":paused?"已暂停":
          activeTasks.some(task=>task.state==="running")?activeTasks.filter(task=>task.state==="running").length+" 路运行中":
          waitingChapters?"排队 "+waitingChapters+" 章":"等待开始"}
      </span>,headerStatusSlot
    )}
    {compact&&diagnosticsSlot&&createPortal(
      <section className="sf-course-runtime-control sf-xxt-runtime" data-compact="true" aria-label="学习通运行诊断">
        <button type="button" className="secondary" disabled={busy} onClick={()=>void refresh()}>
          <RefreshCw aria-hidden="true" size={14}/>刷新运行状态
        </button>
        {diagnostics}
      </section>,diagnosticsSlot
    )}
    <section className="sf-course-runtime-control sf-xxt-runtime" data-compact={compact?"true":undefined} data-ported={headerActionSlot?"true":undefined} data-idle-ported={xxtIdlePorted?"true":undefined} aria-label="学习通执行状态">
    {!compact&&<div className="sf-course-runtime-row">
      <div className="sf-course-runtime-state">
        <span className={"sf-course-runtime-dot"+(statusError?" is-error":running?(paused?" is-paused":" is-running"):"")} aria-hidden="true"/>
        <div role={compact?"status":undefined}><strong>{statusLabel}</strong><small>{queueSummary}</small></div>
      </div>
      <div className="sf-course-runtime-actions">
        <button type="button" className="primary" disabled={busy||!desktop||!statusReady||running||!validConfig||Boolean(statusError)} onClick={()=>void control("start")}><Play size={14} aria-hidden={true}/>启动任务</button>
        <button type="button" className="secondary" disabled={busy||!desktop||!controls?.pause} onClick={()=>void control("pause")}><Pause size={14} aria-hidden={true}/>暂停</button>
        <button type="button" className="secondary" disabled={busy||!desktop||!controls?.resume} onClick={()=>void control("resume")}><Play size={14} aria-hidden={true}/>继续</button>
        <button type="button" className="secondary" disabled={busy||!desktop||!controls?.stop} onClick={()=>void control("stop")}><Square size={14} aria-hidden={true}/>停止</button>
        <button type="button" className="sf-runtime-icon-action" title="刷新运行状态" aria-label="刷新运行状态" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={14}/></button>
      </div>
    </div>}
    {onParametersClose?<SettingsDialog open={parametersOpen} dark={dark} drawer title="本课设置"
      kicker={"学习通 · "+course.title} onClose={onParametersClose}
      footer={<><span className="sf-course-settings-draft-note">当前修改用于下次启动</span><button type="button" className="primary" onClick={onParametersClose}>确定</button></>}>
      <section className="sf-course-parameter-form sf-course-prototype-form" aria-label="学习通本课参数">

        <div className="sf-course-setting-group">
          <div className="sf-course-setting-row">
            <div className="sf-course-setting-copy">
              <label htmlFor="sf-course-speed">播放倍速</label>
              <small>播放速度范围 0.25× 至 2.0×，步进 0.25</small>
            </div>
            <div className="sf-course-range-control">
              <input id="sf-course-speed" className="sf-course-range" type="range"
                min={0.25} max={2} step={0.25} value={speed} disabled={running||busy||!desktop}
                onChange={event=>{speedEdited.current=true;setSpeed(Number(event.target.value));}}/>
              <output htmlFor="sf-course-speed">{speed}×</output>
            </div>
          </div>
          <div className="sf-course-setting-row is-stacked">
            <div className="sf-course-setting-copy"><strong>独立章节并发</strong><small>本课并发设置（1–4 路）</small></div>
            <div className="sf-course-setting-segment" role="group" aria-label="独立章节并发">
              {[1,2,3,4].map(value=><button key={value} type="button" aria-pressed={jobs===value}
                disabled={running||busy||!desktop} onClick={()=>{jobsEdited.current=true;setJobs(value);}}>{value} 路</button>)}
            </div>
          </div>
          <div className="sf-course-setting-row is-stacked">
            <div className="sf-course-setting-copy"><strong>任务类型范围</strong><small>选择媒体任务类型</small></div>
            <div className="sf-course-setting-segment" role="group" aria-label="任务类型范围">
              {([["all","视频 + 音频"],["Video","仅视频"],["Audio","仅音频"]] as const).map(([value,label])=>
                <button key={value} type="button" aria-pressed={mediaType===value} disabled={running||busy||!desktop}
                  onClick={()=>setMediaType(value)}>{label}</button>)}
            </div>
          </div>
        </div>
        <details className="sf-course-setting-advanced">
          <summary>高级参数与播放器设置</summary>
          <div className="sf-course-setting-group">
            <div className="sf-course-setting-row">
              <div className="sf-course-setting-copy">
                <strong>首包申报整段完成</strong>
                <small>本机执行器选项；最终任务状态仍以学习通返回记录为准。</small>
              </div>
              <label className="sf-course-setting-toggle">
                <input type="checkbox" checked={instant} disabled={running||busy||!desktop}
                  onChange={event=>setInstant(event.currentTarget.checked)}/>
                <span>{instant?"开启":"关闭"}</span>
              </label>
            </div>
            <div className="sf-course-setting-row">
              <div className="sf-course-setting-copy">
                <strong>跳过服务器确认已完成的任务</strong>
                <small>启动前读取服务端终态记录，已确认完成的内容不再排队。</small>
              </div>
              <label className="sf-course-setting-toggle">
                <input type="checkbox" checked={skipCompleted} disabled={running||busy||!desktop}
                  onChange={event=>{skipEdited.current=true;setSkipCompleted(event.currentTarget.checked);}}/>
                <span>{skipCompleted?"开启":"关闭"}</span>
              </label>
            </div>
            <div className="sf-course-setting-row">
              <div className="sf-course-setting-copy">
                <strong>任务结束后自动核验</strong>
                <small>任务结束后回读平台状态；核验失败不会显示为已完成。</small>
              </div>
              <label className="sf-course-setting-toggle">
                <input type="checkbox" checked={verifyAfterRun} disabled={running||busy||!desktop}
                  onChange={event=>{verifyEdited.current=true;setVerifyAfterRun(event.currentTarget.checked);}}/>
                <span>{verifyAfterRun?"开启":"关闭"}</span>
              </label>
            </div>
          </div>
          <p className="sf-course-settings-draft-note">执行设置将在下次启动前保存到本机；服务器确认状态仍独立展示。</p>
        </details>
      </section>
    </SettingsDialog>:parametersOpen&&<section className="sf-course-inline-params" aria-label="本课参数">
      {parameterFields}
    </section>}
    {message&&<p className="sf-course-runtime-message" role="status">{message}</p>}
    {statusError&&<p className="sf-course-runtime-message is-error" role="alert">后台状态待核实，已隐藏过期数据；请刷新后操作。{statusError}</p>}
    {compact&&waitingChapters>0&&<p className="sf-course-runtime-message" role="status">排队 {waitingChapters} 章</p>}
    {running&&currentStatus?.preparing&&<p className="sf-course-runtime-message" role="status">
      {compact?"正在读取任务":"正在读取课程章节和视频任务，完成后会自动进入队列。此阶段可以停止任务。"}
    </p>}
    {compact&&statusReady&&running&&!currentStatus?.preparing&&!waitingChapters&&!activeTasks.length&&
      <p className="sf-course-runtime-message" role="status">{paused?"已暂停，暂无当前任务":"等待任务开始"}</p>}
    {(compact?activeTasks.filter(task=>!task.chapter_id):activeTasks).length>0&&
      <section className="sf-xxt-live-progress" aria-label="当前运行任务">
      {(compact?activeTasks.filter(task=>!task.chapter_id):activeTasks).map(task=>{
        const cached=timing.current?.tasks.get(task.task_id);
        const local=cached?.local??localPercent(task);
        const server=cached?.server??readbackPercent(task);
        const serverLabel=cached?.priorRun?"上次平台记录":"平台记录";
        const taskPaused=paused||task.state==="paused";
        return <div className="sf-xxt-live-item" key={task.task_id}>
          <div className="sf-course-runtime-state sf-xxt-live-heading">
            <span className={"sf-course-runtime-dot "+(taskPaused?"is-paused":"is-running")} aria-hidden="true"/>
            <div><small>{taskPaused?"已暂停":"正在运行"}</small>
              <strong>{task.title||task.chapter||"任务名称待返回"}</strong>
              {task.chapter&&task.chapter!==task.title&&task.title&&<small>{task.chapter}</small>}
            </div>
          </div>
          {!compact&&<div className="sf-xxt-live-tracks">
            <div className="sf-xxt-live-legend">
              <span className="sf-xxt-live-metric">本机任务进度 <strong>{local===null?"总时长未知":local+"%"}</strong></span>
              {server===null?<small>平台尚未返回时长</small>:
                <span className="sf-xxt-live-metric is-platform">{serverLabel} <strong>{server}%</strong></span>}
            </div>
            {(local!==null||!taskPaused||server!==null)&&<div className="sf-xxt-live-track">
              {(local!==null||!taskPaused)&&
                <progress aria-label="本机任务进度" max={100} value={local??undefined}/>}
              {server!==null&&
                <progress className="sf-xxt-platform-track" aria-label={serverLabel} max={100} value={server}/>}
            </div>}
            {local===null&&taskPaused&&<small>本机记录 {formatDuration(task.playing_time)}</small>}
          </div>}
        </div>;
      })}
    </section>}
    {!compact&&<details className="sf-course-runtime-details" open={runtimeDetailsOpen}
      onToggle={event=>setRuntimeDetailsOpen(event.currentTarget.open)}
      data-idle={!running&&tasks.length===0?"true":undefined}>
      <summary>运行详情与任务记录 <span>{tasks.length} 项</span></summary>
      {diagnostics}
    </details>}
  </section>
  </>;
}
