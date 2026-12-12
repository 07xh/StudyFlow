// 统一课程工作台内已接线的本地任务面板；沿用现有自定义后端模块。
// 通过 frontend/src/bridge.ts 的 IPC 访问 Tauri 长驻 Python Sidecar。
// 本组件只显示本地任务与服务器返回值，不把本地申报计为平台已完成。
import {useCallback,useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {RefreshCw} from "lucide-react";
import type {Course} from "../types";
import {friendlyBridgeError,request,type XuexitongSettings} from "../bridge";
import {DualTrackProgressBar} from "../ui/DualTrackProgressBar";
import {SettingsDialog} from "../ui/SettingsDialog";
import "./XuexitongHeartbeatPanel.css";

export type HeartbeatTaskView={
  task_id:string;run_id:string;course_key:string;chapter_id?:string;chapter:string;title:string;
  state:string;playing_time:number;duration:number;speed:number;
  last_send_state:string;sent_count:number;request_attempts?:number;server_confirmed:boolean;
  server_play_time:number;end_reason:string;confirmed:boolean;resumable:boolean;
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

const formatDuration=(seconds:number):string=>{
  const safe=Math.max(0,Math.floor(Number.isFinite(seconds)?seconds:0));
  return `${Math.floor(safe/60)}:${String(safe%60).padStart(2,"0")}`;
};
const isRecord=(value:unknown):value is Record<string,unknown>=>
  value!==null&&typeof value==="object"&&!Array.isArray(value);
const isCount=(value:unknown):value is number=>
  typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
const isFiniteNumber=(value:unknown):value is number=>
  typeof value==="number"&&Number.isFinite(value);

function parseHeartbeatStatus(value:unknown):HeartbeatStatus{
  if(!isRecord(value)||value.ok!==true
    ||typeof value.running!=="boolean"||typeof value.paused!=="boolean"
    ||typeof value.run_id!=="string"||typeof value.course_key!=="string"
    ||!isCount(value.task_count)||!Array.isArray(value.tasks)
    ||value.task_count!==value.tasks.length
    ||(value.preparing!==undefined&&typeof value.preparing!=="boolean")
    ||(value.preparation_error!==undefined&&typeof value.preparation_error!=="string"))
    throw new Error("INVALID_IPC_RESPONSE");
  const config=value.config;
  if(!isRecord(config)||!isFiniteNumber(config.speed)||config.speed<0.25||config.speed>2
    ||!isCount(config.jobs)||config.jobs<1||config.jobs>4
    ||typeof config.instant_complete!=="boolean"||typeof config.randomize_interval!=="boolean")
    throw new Error("INVALID_IPC_RESPONSE");
  const heartbeats=value.heartbeats;
  if(!isRecord(heartbeats)||!isCount(heartbeats.sent)||!isCount(heartbeats.server_confirmed))
    throw new Error("INVALID_IPC_RESPONSE");
  const controls=value.queue_controls;
  if(!isRecord(controls)||typeof controls.pause!=="boolean"
    ||typeof controls.resume!=="boolean"||typeof controls.stop!=="boolean")
    throw new Error("INVALID_IPC_RESPONSE");
  const queue=value.queue;
  if(queue!==null&&queue!==undefined&&(!isRecord(queue)
    ||!isCount(queue.total_chapters)||!isCount(queue.active_chapters)
    ||!isCount(queue.paused_chapters)||!isCount(queue.queued_chapters)
    ||!isCount(queue.pending_tasks)||!isCount(queue.running_tasks)))
    throw new Error("INVALID_IPC_RESPONSE");
  for(const item of value.tasks){
    if(!isRecord(item)||typeof item.task_id!=="string"||typeof item.run_id!=="string"
      ||typeof item.course_key!=="string"||typeof item.chapter!=="string"
      ||typeof item.title!=="string"||typeof item.state!=="string"
      ||!isCount(item.playing_time)||!isCount(item.duration)
      ||(item.duration===0&&item.playing_time!==0)
      ||(item.duration>0&&item.playing_time>item.duration)
      ||!isFiniteNumber(item.speed)||typeof item.last_send_state!=="string"
      ||!isCount(item.sent_count)
      ||(item.request_attempts!==undefined&&!isCount(item.request_attempts))
      ||typeof item.server_confirmed!=="boolean"
      ||!isCount(item.server_play_time)
      ||(item.duration===0&&item.server_play_time!==0)
      ||(item.duration>0&&item.server_play_time>item.duration)
      ||typeof item.end_reason!=="string"||typeof item.confirmed!=="boolean"
      ||typeof item.resumable!=="boolean"
      ||(item.chapter_id!==undefined&&typeof item.chapter_id!=="string"))
      throw new Error("INVALID_IPC_RESPONSE");
  }
  return value as unknown as HeartbeatStatus;
}
const localPercent=(task:HeartbeatTaskView):number|null=>
  task.duration>0&&Number.isFinite(task.playing_time)&&Number.isFinite(task.duration)
    ?Math.max(0,Math.min(100,Math.round(task.playing_time/task.duration*100)))
    :null;

const sendLabels:Record<string,string>={
  confirmed:"服务端确认",reported:"已发出未确认",forbidden:"风控拒绝(403)",
  captcha:"触发验证码",session_expired:"会话失效",protocol_error:"响应异常",
  http_error:"HTTP 错误",network_error:"网络异常",invalid_target:"参数无效",
  cancelled:"已停止，未发送","":"尚未发送"
};

export function XuexitongHeartbeatPanel({course,desktop,parametersOpen=true,onParametersClose,dark=false,onRuntimePercent,headerActionSlot=null}:{
  course:Course;desktop:boolean;parametersOpen?:boolean;onParametersClose?:()=>void;dark?:boolean;
  onRuntimePercent?:(courseId:string,percent:number|null)=>void;
  headerActionSlot?:HTMLElement|null;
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
  const lastAutoExpandedRunId=useRef("");
  const refreshInFlight=useRef(new Set<number>());
  const logsInFlight=useRef(new Map<number,string>());
  const activeRunId=useRef("");
  const courseRevision=useRef(0);
  const selectedCourse=useRef(course.course_id);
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
      const nextStatus=parseHeartbeatStatus(await request<unknown>({
        operation:"xuexitong.heartbeat.status",course_id:course.course_id
      }));
      if(!isCurrent())return;
      if(nextStatus.course_key!==course.course_id)throw new Error("INVALID_IPC_RESPONSE");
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
          if(!isRecord(nextLogs)||!Array.isArray(nextLogs.events)
            ||!nextLogs.events.every(entry=>isRecord(entry)&&typeof entry.event==="string"
              &&isFiniteNumber(entry.at)))
            throw new Error("INVALID_IPC_RESPONSE");
          setLogs(requestedRun?(nextLogs.events as HeartbeatLog[]).filter(entry=>entry.run_id===requestedRun):[]);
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
        setStatus(null);
        setLogs([]);
        setStatusError(friendlyBridgeError(error));
      }
    }finally{refreshInFlight.current.delete(revision);}
  },[course.course_id]);

  useEffect(()=>{
    courseRevision.current++;
    activeRunId.current="";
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
  const activeReports=desktop&&onRuntimePercent&&currentStatus?.ok&&currentStatus.running&&!currentStatus.paused&&currentStatus.run_id
    ?currentStatus.tasks.filter(task=>task.state==="running"&&task.course_key===course.course_id&&task.run_id===currentStatus.run_id)
    :[];
  const reportedPercent=activeReports.length===1&&activeReports[0].sent_count>0?localPercent(activeReports[0]):null;
  useEffect(()=>{
    onRuntimePercent?.(course.course_id,reportedPercent);
  },[course.course_id,onRuntimePercent,reportedPercent]);
  useEffect(()=>()=>onRuntimePercent?.(course.course_id,null),[course.course_id,onRuntimePercent]);
  const control=async(action:"start"|"pause"|"resume"|"stop")=>{
    if(busy||!desktop)return;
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
        const started=await request<unknown>({
          operation:"xuexitong.heartbeat.start",course_id:actionCourse,
          speed:launchSettings.playback_speed,jobs:launchSettings.concurrency,
          settings:launchSettings,instant_complete:instant,
          ...(mediaType!=="all"?{dtype:mediaType}:{}),
        });
        if(!isRecord(started)||started.ok!==true||started.started!==true
          ||typeof started.run_id!=="string"||!started.run_id)
          throw new Error("INVALID_IPC_RESPONSE");
        if(selectedCourse.current===actionCourse)setMessage("本地任务已启动，实际完成状态以平台核验为准。");
      }else{
        const runId=currentStatus?.run_id;
        if(!runId)throw new Error("XUEXITONG_RUN_ID_REQUIRED");
        if(action==="pause"){
          const result=await request<unknown>({operation:"xuexitong.heartbeat.pause",run_id:runId});
          if(!isRecord(result)||result.ok!==true||result.action!=="pause"||result.run_id!==runId)
            throw new Error("INVALID_IPC_RESPONSE");
        }else if(action==="resume"){
          const result=await request<unknown>({operation:"xuexitong.heartbeat.resume",run_id:runId});
          if(!isRecord(result)||result.ok!==true||result.action!=="resume"||result.run_id!==runId)
            throw new Error("INVALID_IPC_RESPONSE");
        }else{
          const result=await request<unknown>({operation:"xuexitong.heartbeat.stop",run_id:runId});
          if(!isRecord(result)||result.ok!==true||result.action!=="stop"||result.run_id!==runId)
            throw new Error("INVALID_IPC_RESPONSE");
        }
      }
      await refresh();
    }catch(error){
      if(selectedCourse.current===actionCourse)setMessage(friendlyBridgeError(error));
    }finally{setBusy(false);}
  };

  const running=Boolean(currentStatus?.running);
  const currentRunId=currentStatus?.run_id||"";
  // Expand once for a newly observed run; polling and transient status errors
  // must not override a user's manual collapse.
  useEffect(()=>{
    if(running&&currentRunId&&currentRunId!==lastAutoExpandedRunId.current){
      setRuntimeDetailsOpen(true);
      lastAutoExpandedRunId.current=currentRunId;
    }
  },[running,currentRunId]);
  const paused=Boolean(currentStatus?.paused);
  const tasks=currentStatus?.tasks||[];
  const queue=currentStatus?.queue;
  const controls=currentStatus?.queue_controls;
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

  const statusLabel=statusError?"状态待核实":!currentStatus?"尚未读取":
    running?(currentStatus.preparing?"正在读取任务":paused?"已暂停":"运行中"):tasks.length?"历史记录（未运行）":"空闲";
  const queueSummary=currentStatus?.preparing?"正在读取章节与视频任务":
    queue?`运行 ${queue.active_chapters}/${queue.total_chapters} · 排队 ${queue.queued_chapters}`
    :tasks.length?`${tasks.length} 项记录`:"待命";

  const xxtIdlePorted=Boolean(headerActionSlot)&&!running&&!statusError&&!message&&tasks.length===0;
  const headerCta=headerActionSlot?createPortal(
    running
      ?<button type="button" className="secondary sf-header-run-btn" disabled={busy||!desktop||!controls?.stop} onClick={()=>void control("stop")}>停止本课</button>
      :<button type="button" className="primary sf-header-run-btn sf-header-run-xxt" disabled={busy||!desktop||running||!validConfig||Boolean(statusError)} onClick={()=>void control("start")}>启动本课</button>,
    headerActionSlot
  ):null;

  return <>
    {headerCta}
    <section className="sf-course-runtime-control sf-xxt-runtime" data-ported={headerActionSlot?"true":undefined} data-idle-ported={xxtIdlePorted?"true":undefined} aria-label="学习通执行状态">
    <div className="sf-course-runtime-row">
      <div className="sf-course-runtime-state">
        <span className={"sf-course-runtime-dot"+(statusError?" is-error":running?(paused?" is-paused":" is-running"):"")} aria-hidden="true"/>
        <div><strong>{statusLabel}</strong><small>{queueSummary}</small></div>
      </div>
      <div className="sf-course-runtime-actions">
        <button type="button" className="primary" disabled={busy||!desktop||running||!validConfig||Boolean(statusError)} onClick={()=>void control("start")}>启动任务</button>
        <button type="button" className="secondary" disabled={busy||!desktop||!controls?.pause} onClick={()=>void control("pause")}>暂停</button>
        <button type="button" className="secondary" disabled={busy||!desktop||!controls?.resume} onClick={()=>void control("resume")}>继续</button>
        <button type="button" className="secondary" disabled={busy||!desktop||!controls?.stop} onClick={()=>void control("stop")}>停止</button>
        <button type="button" className="sf-runtime-icon-action" title="刷新运行状态" aria-label="刷新运行状态" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={14}/></button>
      </div>
    </div>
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
    {running&&currentStatus?.preparing&&<p className="sf-course-runtime-message" role="status">正在读取课程章节和视频任务，完成后会自动进入队列。此阶段可以停止任务。</p>}
    {running&&!currentStatus?.preparing&&(()=>{
      const activeTask=tasks.find(t=>t.state==="running")||tasks.find(t=>t.state==="paused")||tasks[0];
      if(!activeTask)return null;
      const liveSentPct=localPercent(activeTask);
      const liveServerPct=activeTask.server_confirmed?100:
        activeTask.duration>0&&Number.isFinite(activeTask.server_play_time)&&activeTask.server_play_time>0
          ?Math.max(0,Math.min(100,Math.round(activeTask.server_play_time/activeTask.duration*100)))
          :null;
      const doneCount=tasks.filter(t=>t.server_confirmed||t.state==="succeeded").length;
      return <div className="sf-xxt-live-progress" style={{marginTop:10}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:12,color:"var(--sf-ink-2)",marginBottom:6}}>
          <strong style={{color:"var(--sf-ink)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
            {activeTask.title||activeTask.task_id}
          </strong>
          <span style={{flex:"none",fontVariantNumeric:"tabular-nums"}}>
            本地模拟累计 {formatDuration(activeTask.playing_time)} / {activeTask.duration>0?formatDuration(activeTask.duration):"未知"} · 已响应操作 {activeTask.sent_count} 次 · 心跳 HTTP 尝试 {(activeTask.request_attempts??activeTask.sent_count)} 次
          </span>
        </div>
        <DualTrackProgressBar
          sentPct={liveSentPct}
          confirmedPct={liveServerPct}
          metricLabel="学习通返回进度"
          completedUnits={doneCount}
          totalUnits={tasks.length}
          tone={activeTask.server_confirmed?"done":"default"}
        />
      </div>;
    })()}
    <details className="sf-course-runtime-details" open={runtimeDetailsOpen}
      onToggle={event=>setRuntimeDetailsOpen(event.currentTarget.open)}
      data-idle={!running&&tasks.length===0?"true":undefined}>
      <summary>运行详情与任务记录 <span>{tasks.length} 项</span></summary>
      <div className="sf-course-runtime-details-body">
    <h4 className="sf-xxt-section-heading">运行概览</h4>
    <dl className="sf-stat-grid">
      <div><dt>运行状态</dt><dd>{statusLabel}</dd></div>
      <div><dt>已响应上报操作</dt><dd>{currentStatus?.heartbeats.sent??0}</dd></div>
      <div><dt>服务端确认</dt><dd>{currentStatus?.heartbeats.server_confirmed??0}</dd></div>
      <div><dt>正在运行章节</dt><dd>{queue?`${queue.active_chapters} / ${queue.total_chapters}`:"—"}</dd></div>
      <div><dt>排队章节</dt><dd>{queue?queue.queued_chapters:"—"}</dd></div>
      <div><dt>排队任务</dt><dd>{queue?queue.pending_tasks:"—"}</dd></div>
      <div><dt>任务数</dt><dd>{currentStatus?.task_count??0}</dd></div>
      <div><dt>运行 ID</dt><dd>{currentStatus?.run_id||"—"}</dd></div>
      <div><dt>当前配置</dt><dd>{running&&currentStatus?`${currentStatus.config.speed}x / ${currentStatus.config.jobs} 并发`:"—"}</dd></div>
    </dl>

    <div className="sf-xxt-section-heading">任务记录 <span>{tasks.length} 项</span></div>
    {tasks.length===0?<div className="sf-xxt-empty" role="status">{currentStatus?.preparing?"正在读取任务，稍后显示章节与视频状态。":"暂无任务记录，开始后将在这里显示执行状态。"}</div>:
    <div className="sf-xxt-table-scroll" role="region" aria-label="学习通任务状态表" tabIndex={0}>
    <table className="sf-task-table" aria-label="心跳任务状态">
      <thead><tr><th>任务与章节</th><th>运行状态</th><th>双轨进度（本机 / 平台）</th><th>学习通返回状态</th><th>最近一次请求</th></tr></thead>
      <tbody>
        {tasks.map(task=>{
          const percent=localPercent(task);
          const serverPercent=task.server_confirmed?100:
            task.duration>0&&Number.isFinite(task.server_play_time)&&task.server_play_time>0
              ?Math.max(0,Math.min(100,Math.round(task.server_play_time/task.duration*100)))
              :null;
          return <tr key={task.task_id}>
            <td><strong>{task.title||task.task_id}</strong><small className="sf-xxt-task-chapter">{task.chapter||"未知章节"}</small></td>
            <td><span className={`sf-xxt-task-state sf-xxt-task-state--${task.state}`}>{stateLabels[task.state]||task.state}</span></td>
            <td>
              <div className="sf-xxt-local-time">
                <span>本地计时（非平台进度） · 本机 {formatDuration(task.playing_time)} / {task.duration>0?formatDuration(task.duration):"未知"}</span>
              </div>
              <DualTrackProgressBar sentPct={percent} confirmedPct={serverPercent}
                metricLabel="学习通返回进度" tone={task.server_confirmed?"done":"default"}/>
              <small className="sf-xxt-task-chapter">本地记录 · 已响应 {task.sent_count} 包 · 请求尝试 {(task.request_attempts??task.sent_count)} 次</small>
            </td>
            <td>
              <strong>{task.server_confirmed?"已确认完成":task.last_send_state?"未确认完成":"待核验"}</strong>
              <small className="sf-xxt-task-chapter">
                {task.server_play_time>0?`平台返回 ${formatDuration(task.server_play_time)}`:"未获取可确认的平台观看时长"}
              </small>
            </td>
            <td>{sendLabels[task.last_send_state]||task.last_send_state}</td>
          </tr>;
        })}
      </tbody>
    </table>
    </div>}

    <details className="sf-xxt-log">
      <summary>运行日志（最近 {logs.length} 条）{logsUnavailable?" · 日志暂不可用":""}</summary>
      <ul className="sf-log-list">
        {logs.map((entry,index)=><li key={`${entry.event}-${entry.at}-${index}`}>
          {entry.event}{entry.end_reason?` · ${String(entry.end_reason)}`:""}
          {entry.state?` · ${String(entry.state)}`:""}
        </li>)}
      </ul>
    </details>
      </div>
    </details>
  </section>
  </>;
}
